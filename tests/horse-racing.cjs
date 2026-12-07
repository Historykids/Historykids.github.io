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

test('each graded race uses its own venue, distance, course geometry and steady finish speed', () => {
  assert.deepEqual(rules.events.slice(0, 5).map(({ id, course }) => [id, course.venue, course.metres, course.direction]), [
    ['derby', '東京競馬場', 2400, -1], ['takarazuka', '阪神競馬場', 2200, 1],
    ['mile', '京都競馬場', 1600, 1], ['japan-cup', '東京競馬場', 2400, -1], ['arima', '中山競馬場', 2500, 1]
  ]);
  for (const event of rules.events) {
    const data = rules.drawEvent(event.id, 12, [], () => 0);
    const route = rules.meeting(data).course;
    const goal = rules.point(route.goal, 0, route), finish = rules.racePoint(route, route.metres);
    assert(Math.hypot(goal.x - finish.x, goal.y - finish.y, goal.z - finish.z) < 1e-7);
    const start = rules.racePoint(route, 0), next = rules.racePoint(route, .01);
    assert(Math.hypot(start.x - next.x, start.y - next.y, start.z - next.z) < .02);
    assert.equal(rules.sector(route.metres - 1, route), '最後の直線');
    const time = rules.finishTimes(data)[0], horse = rules.card(12, event.id)[0];
    assert(time >= event.seconds && time <= event.seconds + 3.8);
    const p = t => rules.progressAt(t, time, horse.style, horse.number, data.seed);
    const h = .0001;
    assert(Math.abs((p(time) - p(time - h)) / h - (p(time + h) - p(time)) / h) < .00002);
  }
});

test('a new card changes all horse names, and past form is coherent and reproducible', () => {
  const derby = rules.card(671, 'derby');
  assert.deepEqual(derby, rules.card(671, 'derby'));
  assert(derby.every(horse => horse.age === 3));
  const next = rules.card(rules.nextSeed(671), 'arima');
  assert.equal(new Set(next.map(horse => horse.name)).size, 8);
  assert(next.every(horse => !derby.some(old => old.name === horse.name)));
  for (const horse of next) {
    assert(horse.wins <= horse.placed && horse.placed <= horse.runs);
    assert(horse.recent.length <= horse.runs);
    assert(horse.recent.every(result => result.finish >= 1 && result.finish <= result.field));
  }
});

test('venue-specific tickets restore their exact lineup and payout from the shared wallet', async () => {
  const a = wallet(), b = wallet();
  try {
    a.window.localStorage.setItem('money_v1', '1000');
    const entries = [{ kind: 'win', horses: [1], stake: 100 }, { kind: 'trifecta', horses: [1, 2, 3], stake: 10 }];
    const data = rules.drawEvent('mile', 8, entries, () => 0);
    const payout = rules.payout(110, data);
    assert.equal(rules.valid({ ...data, event: 'unknown' }), false);
    await assert.rejects(a.call('begin', 'horse', 109, () => ({ data, payout })), /invalid-payout/);
    const round = await a.call('begin', 'horse', 110, () => ({ data, payout }));
    b.window.localStorage.setItem('hk_wallet_v2', a.window.localStorage.getItem('hk_wallet_v2'));
    assert.equal(b.window.HKWallet.snapshot().pending.data.event, 'mile');
    assert.equal((await b.call('finish', round.id)).creditedPayout, payout);
    assert.equal(b.window.HKWallet.snapshot().balance, 890 + payout);
    const winner = rules.card(8, 'mile')[0];
    const record = () => b.window.HKWallet.snapshot().horseForm[winner.id];
    assert.equal(record().runs, 1);
    assert.equal(record().wins, 1);
    assert.equal(record().recent[0].event, 'mile');
    assert.equal((await b.call('finish', round.id)).already, true);
    assert.equal(record().runs, 1);
    assert.equal(b.window.HKWallet.snapshot().horseBest.id, round.id);
    for (let i = 0; i < 9; i++) {
      const turn = await b.call('begin', 'janken', 1, () => ({ data: { player: 0, opponent: 0, multiplier: 1 }, payout: 1 }));
      await b.call('finish', turn.id);
    }
    assert.equal(b.window.HKWallet.snapshot().history.some(r => r.id === round.id), false);
    assert.equal(rules.bestPayout(b.window.HKWallet.snapshot()).id, round.id);
  } finally {
    a.window.close();
    b.window.close();
  }
});


test('all 22 turf grades can be drawn, including repeated events, and have eligible fields', () => {
  assert.equal(rules.events.length, 22);
  assert.equal(new Set(rules.events.map(event => event.id)).size, 22);
  assert.equal(new Set(rules.events.map(event => event.course.venue)).size, 5);
  assert.equal(Math.min(...rules.events.map(event => event.course.metres)), 1200);
  assert.equal(Math.max(...rules.events.map(event => event.course.metres)), 3200);
  for (const [i, event] of rules.events.entries()) {
    const pick = size => {
      assert.equal(size, 22);
      return i;
    };
    assert.equal(rules.randomEvent(pick), event);
    assert.equal(rules.randomEvent(pick), event);
    for (let group = 0; group < 8; group++) {
      const field = rules.card(group + 320, event.id);
      assert.equal(new Set(field.map(horse => horse.name)).size, 8);
      const age = Number(event.eligibility[0]);
      assert(field.every(horse => (event.eligibility.includes('以上') ? horse.age >= age : horse.age === age) &&
        (!event.eligibility.endsWith('牝') || horse.sex === '牝')));
    }
  }
});

test('expanding the calendar preserves the exact card and odds of the original five releases', () => {
  const expected = {
    derby: [[76, 70, 99, 116, 87, 84, 40, 131], 4195],
    takarazuka: [[54, 93, 107, 112, 61, 126, 105, 125], 6080],
    mile: [[66, 97, 95, 102, 49, 114, 93, 137], 4516],
    'japan-cup': [[50, 89, 103, 116, 57, 122, 109, 121], 6781],
    arima: [[50, 87, 101, 118, 55, 120, 107, 121], 6856]
  };
  for (const [id, [weights, odds]] of Object.entries(expected)) {
    assert.deepEqual(rules.card(8, id).map(horse => horse.weight), weights);
    assert.equal(rules.odds(8, 'trifecta', [1, 2, 3], id), odds);
  }
});

test('expanded fields fill every gate with a distinct eligible runner', () => {
  const expected = [18, 18, 18, 18, 16, 18, 15, 18, 18, 15, 18, 18, 18, 17, 16, 17, 18, 17, 18, 18, 14, 16];
  assert.deepEqual(rules.events.map(event => event.field), expected);
  for (const event of rules.events) {
    const roster = rules.card(21, event.id, event.field);
    const next = rules.card(rules.nextSeed(21), event.id, event.field);
    assert.deepEqual(roster.map(horse => horse.number), Array.from({ length: event.field }, (_, i) => i + 1));
    assert.equal(new Set(roster.map(horse => horse.name)).size, event.field);
    assert(next.every(horse => !roster.some(previous => previous.name === horse.name)));
    const age = Number(event.eligibility[0]);
    assert(roster.every(horse => (event.eligibility.includes('以上') ? horse.age >= age : horse.age === age) &&
      (!event.eligibility.endsWith('牝') || horse.sex === '牝')));
    assert.deepEqual([...new Set(roster.map(horse => horse.frame))], [1, 2, 3, 4, 5, 6, 7, 8]);
  }
});

test('an 18-horse trifecta box survives wallet recovery and pays the winning combination once', async () => {
  const a = wallet(), b = wallet();
  try {
    const field = 18, seed = 42, event = 'derby';
    const runners = rules.card(seed, event, field);
    const offered = rules.offers(seed, 'trifecta', event, field);
    const entries = rules.selections('trifecta', runners.map(horse => horse.number), 'box')
      .map(horses => ({ kind: 'trifecta', horses, stake: 1 }));
    assert.equal(entries.length, 4896);
    assert.equal(offered.length, entries.length);
    const data = rules.drawFullEvent(event, seed, field, entries, max => max - 1);
    assert.deepEqual(data.order.slice(0, 3), [18, 17, 16]);
    assert(JSON.stringify(data).length < 15000);
    assert.deepEqual(rules.tickets(entries.length, data), entries);
    const winning = offered.at(-1);
    assert.deepEqual(winning.horses, data.order.slice(0, 3));
    assert.equal(rules.payout(entries.length, data), rules.quote(1, winning.units));
    assert.equal(rules.valid({ ...data, field: 17 }), false);
    assert.equal(rules.valid({ ...data, groups: [{ kind: 'trifecta', stake: 1, codes: '112' }] }), false);
    assert.throws(() => rules.drawFullEvent('asahi-fs', seed, 14, [{ kind: 'win', horses: [18], stake: 1 }]), /invalid-bet/);
    const payout = rules.payout(entries.length, data);
    a.window.localStorage.setItem('money_v1', '5000');
    const round = await a.call('begin', 'horse', entries.length, () => ({ data, payout }));
    b.window.localStorage.setItem('hk_wallet_v2', a.window.localStorage.getItem('hk_wallet_v2'));
    assert.equal(rules.fieldFor(b.window.HKWallet.snapshot().pending.data), field);
    assert.equal((await b.call('finish', round.id)).creditedPayout, payout);
    assert.equal((await b.call('finish', round.id)).already, true);
    const saved = b.window.HKWallet.snapshot();
    assert.equal(saved.balance, 5000 - entries.length + payout);
    assert.equal(saved.horseBest.id, round.id);
    assert.deepEqual(JSON.parse(JSON.stringify(saved.horseForm[runners[0].id].recent[0])), { event, finish: 18, field });
  } finally {
    a.window.close();
    b.window.close();
  }
});
