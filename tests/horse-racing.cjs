const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');
const M = require('../assets/ui/amounts.js');
const rules = require('../assets/ui/horse-rules.js');

function wallet() {
  const { window } = new JSDOM('', { url: 'https://historykids.github.io/', runScripts: 'outside-only' });
  for (const name of ['amounts', 'horse-rules', 'wallet']) {
    window.eval(readFileSync('assets/ui/' + name + '.js', 'utf8'));
  }
  return { window, call: (name, ...args) => new Promise((resolve, reject) => window.HKWallet[name](...args, resolve, reject)) };
}

test('race cards, fixed odds, and finish times agree with single and place tickets', () => {
  for (const seed of [0, 21, 20261207, 0xffffffff]) {
    const card = rules.card(seed);
    assert.deepEqual(card, rules.card(seed));
    const winner = rules.draw(seed, 1, 'win', () => 0);
    assert.deepEqual(winner.order, [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(rules.payout(110, winner), card[0].odds.win * 11);
    assert.equal(rules.payout(110, { ...winner, horse: 3 }), 0);
    assert.equal(rules.payout(110, { ...winner, horse: 3, kind: 'place' }), card[2].odds.place * 11);
    assert.equal(rules.payout(110, { ...winner, horse: 4, kind: 'place' }), 0);
    assert.equal(rules.valid({ ...winner, kind: ['win'] }), false);
    const time = rules.finishTimes(winner);
    for (const [i, horse] of card.entries()) {
      if (i) assert(time[i] > time[i - 1]);
      assert(rules.distanceAt(time[i] - .005, time[i], horse.style) < 1);
      assert.equal(rules.distanceAt(time[i], time[i], horse.style), 1);
    }
  }
});

test('horse ticket uses the shared wallet with exact amounts, recovery, boost and idempotent payout', async () => {
  const a = wallet(), b = wallet();
  try {
    const stake = '1000000000000000001', opening = M.mul(stake, 9);
    a.window.localStorage.setItem('hk_wallet_v2', JSON.stringify({
      version: 2, balance: opening, rebirths: 7, pending: null, history: []
    }));
    const data = rules.draw(47, 1, 'win', () => 0), payout = rules.payout(stake, data);
    const round = await a.call('begin', 'horse', stake, () => ({ data, payout }));
    assert.equal(a.window.HKWallet.snapshot().balance, M.sub(opening, stake));
    await assert.rejects(a.call('begin', 'janken', 1, () => ({ data: {}, payout: 0 })), /pending-round/);

    const saved = a.window.localStorage.getItem('hk_wallet_v2');
    b.window.localStorage.setItem('hk_wallet_v2', saved);
    assert.equal(b.window.HKWallet.snapshot().pending.id, round.id);
    const result = await b.call('finish', round.id);
    const boosted = M.rebirth.casinoBoost(payout, 7, 'standard');
    assert.equal(result.creditedPayout, boosted);
    const balance = M.add(M.sub(opening, stake), boosted);
    assert.equal(b.window.HKWallet.snapshot().balance, balance);
    assert.equal((await b.call('finish', round.id)).already, true);
    assert.equal(b.window.HKWallet.snapshot().balance, balance);

    const bad = JSON.parse(saved);
    bad.pending.data.order[1] = bad.pending.data.order[0];
    b.window.localStorage.setItem('hk_wallet_v2', JSON.stringify(bad));
    assert.equal(b.window.HKWallet.snapshot().unavailable, true);
    await assert.rejects(a.call('begin', 'horse', stake, () => ({ data, payout: 0 })), /pending-round/);
    await a.call('finish', round.id);
    await assert.rejects(a.call('begin', 'horse', stake, () => ({ data, payout: 0 })), /invalid-payout/);
  } finally {
    a.window.close();
    b.window.close();
  }
});

test('seven markets have the correct ordered or unordered winning combinations', () => {
  const order = [4, 2, 5, 1, 3, 7, 6, 8];
  for (const [kind, good, bad] of [
    ['win', [4], [2]], ['place', [5], [1]],
    ['quinella', [2, 4], [4, 5]], ['exacta', [4, 2], [2, 4]], ['wide', [5, 2], [4, 3]],
    ['trio', [5, 2, 4], [1, 2, 4]], ['trifecta', [4, 2, 5], [4, 5, 2]]
  ]) {
    assert.equal(rules.wins(kind, good, order), true, kind);
    assert.equal(rules.wins(kind, bad, order), false, kind);
    assert(rules.odds(42, kind, good) >= 10);
  }
  assert.equal(rules.offers(95, 'trifecta').length, 336);
  assert.equal(rules.selections('trifecta', [4, 2, 5], 'box').length, 6);
  assert.deepEqual(rules.selections('trifecta', [4, 2, 5], 'wheel'), [[4, 2, 5], [4, 5, 2]]);
  assert.deepEqual(rules.selections('trio', [4, 2, 5], 'box'), [[2, 4, 5]]);
  assert.deepEqual(rules.selections('wide', [4, 4, 5], 'box'), []);
});

test('the 1600m timeline crosses the finish at the official order and is monotonic', () => {
  for (const seed of [0, 84, 999999, 0xFFFFFFFF]) {
    const data = rules.watch(seed, () => 0);
    const time = rules.finishTimes(data);
    const winner = Math.min(...time);
    assert(winner >= 92 && winner < 96);
    assert(time.every((value, i) => !i || value > time[i - 1]));
    for (const [i, horse] of rules.card(seed).entries()) {
      const advance = t => rules.progressAt(t, time[i], horse.style, horse.number, seed);
      assert.equal(advance(0), 0);
      assert(advance(time[i] - .005) < 1);
      assert.equal(advance(time[i]), 1);
      for (let t = 1; t < time[i]; t++) assert(advance(t) > advance(t - 1));
    }
    assert.equal(rules.sector(800), '向正面');
    assert.equal(rules.sector(1599), '最後の直線');
    assert.equal(rules.sector(1600), '入線');
    const line = rules.point(rules.course.start + 1600), goal = rules.point(rules.course.goal);
    assert(Math.abs(line.x - goal.x) < 1e-9 && Math.abs(line.z - goal.z) < 1e-9);
  }
});

test('a multi-ticket race withdraws and pays all entries once, including long odds', async () => {
  const a = wallet(), b = wallet();
  try {
    a.window.localStorage.setItem('money_v1', '1000');
    const entries = [
      { kind: 'trifecta', horses: [1, 2, 3], stake: 50 },
      { kind: 'place', horses: [3], stake: 7 },
      { kind: 'exacta', horses: [2, 1], stake: 3 }
    ];
    const data = rules.drawTickets(98, entries, () => 0);
    const payout = rules.payout(60, data);
    assert(payout > 60 * 250);
    assert.throws(() => rules.payout(59, data), /invalid-bet/);
    assert.equal(rules.valid({ ...data, tickets: [...entries, { ...entries[0] }] }), false);
    assert.equal(rules.valid({ ...data, tickets: [{ ...entries[0], horses: [1, 2, 2] }] }), false);
    await assert.rejects(a.call('begin', 'horse', 59, () => ({ data, payout })), /invalid-payout/);
    const round = await a.call('begin', 'horse', 60, () => ({ data, payout }));
    const save = a.window.localStorage.getItem('hk_wallet_v2');
    b.window.localStorage.setItem('hk_wallet_v2', save);
    assert.equal(b.window.HKWallet.snapshot().balance, 940);
    assert.deepEqual(Array.from(b.window.HKWallet.snapshot().pending.data.tickets, ticket => ticket.stake), entries.map(ticket => ticket.stake));
    assert.equal((await b.call('finish', round.id)).creditedPayout, payout);
    assert.equal((await b.call('finish', round.id)).already, true);
    assert.equal(b.window.HKWallet.snapshot().balance, 940 + payout);
  } finally {
    a.window.close();
    b.window.close();
  }
});
