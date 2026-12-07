const assert = require('node:assert/strict');
const { test } = require('node:test');
const { harness, M } = require('./holdem-harness.cjs');
const R = require('../assets/ui/horse-rules.js');

const path = '/wealth/horse-payouts';
const amount = '10000000000000000010';

function horseRound(stake, raceId = 'derby', credited) {
  const data = R.drawEvent(raceId, 8, [{ kind: 'trifecta', horses: [1, 2, 3], stake }], () => 0);
  const basePayout = R.payout(stake, data), payout = M.rebirth.casinoBoost(basePayout, 2, 'standard', 2);
  return {
    id: crypto.randomUUID(), game: 'horse', variant: 'standard', stake, data, basePayout, payout,
    creditedPayout: credited ?? payout, rebirths: 2, boostVersion: 2, at: 10000, settledAt: 10001
  };
}

function progress(history = [], horseBest) {
  return { version: 1, values: { hk_wallet_v2: JSON.stringify({ version: 2, balance: '50000',
    rebirths: 2, pending: null, history, ...(horseBest ? { horseBest } : {}) }) } };
}

async function request(h, route, body, token) {
  const response = await h.fetch('https://api.example' + route, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return { status: response.status, body: await response.json() };
}

async function create(h, username, index, save = progress()) {
  const result = await request(h, '/wealth/account/register', { username, password: 'horse-test-pass', progress: save }, h.tokens[index]);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  return result.body;
}

test('payoff board is readable as a guest and publishes only the signed-in account’s highest saved payout', async () => {
  const h = await harness();
  try {
    const board = await request(h, path);
    assert.deepEqual(board.body, { protocol: 'horse-payouts-v1', entries: [], own: null });
    assert.equal((await request(h, path + '/register', {}, h.tokens[0])).status, 401);
    const round = horseRound('50000000000000000', 'derby', amount);
    const lower = horseRound(10, 'arima');
    const player = await create(h, 'aoba_runner', 0, progress([lower], round));
    const inadequate = await create(h, 'race_guest', 1);
    assert.equal((await request(h, path + '/register', {}, inadequate.token)).body.error, 'horse-no-payout');
    assert.equal((await request(h, path + '/register', { amount: '90000000' }, player.token)).body.error, 'horse-payout-input');
    const first = await request(h, path + '/register', {}, player.token);
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.own, { name: 'aoba_runner', amount, stake: '50000000000000000', race: '日本ダービー', rank: 1 });
    assert(first.body.updated);
    const saved = await request(h, '/wealth/account/save', { revision: player.revision, progress: progress([lower]) }, player.token);
    assert.equal(saved.status, 200);
    h.restart();
    const repeat = await request(h, path + '/register', {}, player.token);
    assert.equal(repeat.body.updated, false);
    assert.equal(repeat.body.own.amount, amount);
    const anonymous = await request(h, path);
    assert.deepEqual(anonymous.body.entries, [first.body.own]);
    assert.equal(anonymous.body.own, null);
    assert.equal((await request(h, path, {}, player.token)).status, 405);
    assert.equal((await request(h, path + '/register', undefined, player.token)).status, 405);
  } finally { h.close(); }
});

test('recomputes saved ticket outcomes and sorts exact amounts with shared ranks', async () => {
  const h = await harness();
  try {
    const round = horseRound('50000000000000000', 'tenno-spring', amount);
    const bad = [
      { ...round, payout: M.add(round.payout, 1) },
      { ...round, creditedPayout: M.add(round.payout, 1) },
      { ...round, stake: M.add(round.stake, 1) },
      { ...round, data: { ...round.data, order: [8, 7, 6, 5, 4, 3, 2, 1] } }
    ];
    const wrong = await create(h, 'race_invalid', 0, progress(bad));
    assert.equal((await request(h, path + '/register', {}, wrong.token)).body.error, 'horse-no-payout');
    const a = await create(h, 'race_one', 1, progress([round]));
    const b = await create(h, 'race_two', 2, progress([{ ...round, creditedPayout: M.add(amount, 1) }]));
    const c = await create(h, 'race_three', 3, progress([round]));
    for (const player of [a, b, c]) assert.equal((await request(h, path + '/register', {}, player.token)).status, 200);
    const list = await request(h, path, undefined, a.token);
    assert.deepEqual(list.body.entries.map(x => x.amount), [M.add(amount, 1), amount, amount].map(M.full));
    assert.deepEqual(list.body.entries.map(x => x.rank), [1, 2, 2]);
    assert.equal(list.body.own.rank, 2);
    const renamed = await request(h, '/wealth/account/rename', {
      username: 'new_race_name', password: 'horse-test-pass', requestId: crypto.randomUUID()
    }, a.token);
    assert.equal(renamed.status, 200);
    assert.equal((await request(h, path, undefined, a.token)).body.own.name, 'new_race_name');
    h.db.prepare('INSERT INTO wealth_moderation(id,banned,nameBlocked) VALUES(?,1,0)').run(a.owner);
    assert.equal((await request(h, path + '/register', {}, a.token)).status, 403);
    assert.equal((await request(h, path)).body.entries.length, 2);
  } finally { h.close(); }
});

test('the board accepts payouts from an expanded field using the saved gate numbers', async () => {
  const h = await harness();
  try {
    const stake = 30;
    const data = R.drawFullEvent('derby', 42, 18, [{ kind: 'trifecta', horses: [18, 17, 16], stake }], max => max - 1);
    const basePayout = R.payout(stake, data);
    const payout = M.rebirth.casinoBoost(basePayout, 2, 'standard', 2);
    const round = { ...horseRound(stake), data, basePayout, payout, creditedPayout: payout };
    const player = await create(h, 'full_field', 0, progress([], round));
    const result = await request(h, path + '/register', {}, player.token);
    assert.equal(result.status, 200);
    assert.equal(result.body.own.amount, M.full(payout));
    assert.equal(result.body.own.race, '日本ダービー');
  } finally { h.close(); }
});
