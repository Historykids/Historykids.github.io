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
