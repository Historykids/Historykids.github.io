import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { arcadeChatText, CHAT_GROUPS, CHAT_LIMIT } from "../assets/ui/arcade-chat-rules.mjs";
import {
  BATTLE_PROTOCOL, MAX_TURNS, WINDOW_MS, advanceBattle, battleSnapshot, chooseStrike,
  cpuTurn, createBattle, hitAccuracy, hitWindows, ratingDelta, submitTap, survivalDifficulty
} from "../assets/ui/busho-pvp-rules.mjs";
import { DEFAULT_CUSTOM, PARTS, ROSTER, SKILLS, STYLES, ULTIMATES, validFighter } from "../assets/ui/busho-pvp-fighters.mjs";
import { RUSH_FIGHTERS, advanceTraining, advanceWarrior, createTraining, requiredXP, rushFightersAt, selectUpgrade, warriorRank } from "../assets/ui/sengoku-rush-rules.mjs";
import { ArcadeHomeChat, BushoPvp, arcadeRequest } from "../server/ranking-api/arcade-sockets.mjs";

class TestSocket {
  callbacks = new Map();
  messages = [];
  addEventListener(type, callback) { this.callbacks.set(type, callback); }
  send(raw) { this.messages.push(JSON.parse(raw)); }
  receive(type, fields = {}) { this.callbacks.get("message")({ data: JSON.stringify({ type, ...fields }) }); }
  last(type) { return this.messages.findLast(message => message.type === type); }
  close() { this.callbacks.get("close")(); }
}

assert.equal(new Set(ROSTER.map(fighter => fighter.id)).size, 10);
assert.equal(validFighter({ id: "nobunaga", style: "power" }), ROSTER[0]);
const custom = validFighter({ id: "custom", name: "<桜>", style: "speed", helmet: "moon", color: 3 });
assert.deepEqual(custom, { ...DEFAULT_CUSTOM, name: "桜", style: "speed", helmet: "moon", color: 3, ultimateName: ULTIMATES.dawn.name });
assert.equal(validFighter({ ...DEFAULT_CUSTOM, skill: "秘伝の一撃", ultimateName: undefined }).ultimateName, "秘伝の一撃");
const designed = validFighter({ ...DEFAULT_CUSTOM, helmet: "none", skill: "rage", skillName: "<赤備え>",
  ultimate: "comet", ultimateName: "火球", parts: { height: 450, face: 83, hair: 2, skin: 5, arms: NaN } });
assert.equal(designed.parts.height, PARTS.height[2]);
assert.equal(designed.parts.face, 83);
assert.equal(designed.parts.hair, 2);
assert.equal(designed.parts.skin, 5);
assert.equal(designed.parts.arms, DEFAULT_CUSTOM.parts.arms);
assert.equal(designed.skillName, "赤備え");
assert.equal(designed.ultimateName, "火球");
assert.equal(Object.keys(SKILLS).length, 20);
assert.equal(Object.keys(ULTIMATES).length, 20);
assert.equal(new Set(ROSTER.map(fighter => fighter.ultimate)).size, ROSTER.length);
assert.equal(new Set(ROSTER.map(fighter => fighter.skill)).size, ROSTER.length);
assert.equal(validFighter({ ...custom, style: { toString: null } }), null);

const targetAt = turn => turn.startAt + turn.target * WINDOW_MS;
function play({ guard, strike = "slash", offset = 0 } = {}) {
  const battle = createBattle(ROSTER.slice(0, 2), 1000, { random: () => .5 });
  const turn = battle.turn;
  assert(chooseStrike(battle, 0, 1, strike, turn.readyAt));
  assert(!chooseStrike(battle, 1, 1, "slash", turn.readyAt));
  assert(!chooseStrike(battle, 0, 1, "heavy", turn.readyAt));
  assert(!chooseStrike(battle, 0, 1, "invalid", turn.readyAt));
  assert(!chooseStrike(battle, 0, 1, "slash", turn.startAt));
  assert(!submitTap(battle, 0, 1, turn.startAt - 1));
  assert(!submitTap(battle, 0, 0, targetAt(turn)));
  assert(submitTap(battle, 0, 1, targetAt(turn) + offset));
  assert(!submitTap(battle, 0, 1, targetAt(turn)));
  if (guard !== undefined) assert(submitTap(battle, 1, 1, targetAt(turn) + guard));
  assert(!Object.hasOwn(battleSnapshot(battle).turn, "taps"));
  assert(!advanceBattle(battle, turn.endAt - 1));
  assert(advanceBattle(battle, turn.endAt));
  assert.equal(battle.phase, "result");
  return battle;
}

assert.equal(play().result.damage, 32);
assert.equal(play().result.skillActivated[0], true);
assert.equal(play({ offset: 100 }).result.skillActivated[0], true);
assert.equal(play({ offset: 160 }).result.skillActivated[0], false);
assert.equal(play({ guard: 0 }).result.damage, 6);
assert.equal(play({ guard: 0, offset: 214 }).result.damage, 1);
assert.equal(play({ guard: 0, offset: 225 }).result.damage, 0);
assert.equal(ratingDelta(1500, 1500, 0), 16);
assert.equal(ratingDelta(1500, 1500, 1), -16);
assert.equal(ratingDelta(1500, 1500, null), 0);
assert(ratingDelta(1400, 1600, 0) > 16);
assert.equal(ratingDelta(100, 1500, 1), 0);
assert.equal(play({ guard: 134 }).result.damage, 14);
assert.equal(play({ offset: 160 }).result.damage, 12);
assert.equal(play({ offset: -160 }).result.damage, play({ offset: 160 }).result.damage);
const curve = [0, 35, 77, 109, 140, 185, 214].map(offset => play({ offset }).result.damage);
assert(curve.every((damage, index) => !index || damage < curve[index - 1]));
assert.equal(hitAccuracy(0, hitWindows(ROSTER[0], true)), 100);
assert.equal(hitAccuracy(222, hitWindows(ROSTER[0], true)), 0);

const special = createBattle(ROSTER.slice(0, 2), 100);
assert(!chooseStrike(special, 0, 1, "ultimate", special.turn.readyAt));
special.charge[0] = 100;
assert(chooseStrike(special, 0, 1, "ultimate", special.turn.readyAt));
submitTap(special, 0, 1, targetAt(special.turn));
submitTap(special, 1, 1, targetAt(special.turn));
advanceBattle(special, special.turn.endAt);
assert(special.result.damage > 0, "Oda's ultimate partially pierces perfect defense");
assert.equal(special.charge[0], 0);
assert(special.charge[1] > 0);
assert(special.nextAt - special.result.at > 2000);
const fullyCharged = createBattle([ROSTER[0], ROSTER[1]], 100, { carry: { hp: 110, charge: 100 } });
assert(fullyCharged.turn.startAt - fullyCharged.turn.readyAt > 2000);
const guards = createBattle([ROSTER[0], ROSTER.find(fighter => fighter.id === "ieyasu")], 100);
submitTap(guards, 0, 1, targetAt(guards.turn));
advanceBattle(guards, guards.turn.endAt);
assert.equal(guards.result.damage, 28);
assert.equal(guards.result.skillActivated[1], true);
assert(survivalDifficulty(0) > 2);
assert(Array.from({ length: 16 }, (_, i) => i).every(i => survivalDifficulty(i + 1) > survivalDifficulty(i)));
const gains = ROSTER.slice(0, 3).map(fighter => {
  const next = createBattle([fighter, ROSTER[4]], 100);
  submitTap(next, 0, 1, targetAt(next.turn));
  advanceBattle(next, next.turn.endAt);
  return next.charge[0];
});
assert.equal(new Set(gains).size, 3);
const carried = createBattle(ROSTER.slice(0, 2), 100, { carry: { hp: 42, charge: 72 } });
assert.deepEqual([carried.hp[0], carried.charge[0]], [70, 72]);
assert(hitWindows(ROSTER[1], true).perfect > hitWindows(ROSTER[0], true).perfect);
const lateSkill = { ...DEFAULT_CUSTOM, skill: "patient" };
const middle = createBattle([lateSkill, lateSkill], 0);
for (let number = 1; number <= 5; number++) {
  const { attacker, endAt } = middle.turn;
  submitTap(middle, attacker, number, targetAt(middle.turn));
  advanceBattle(middle, endAt);
  assert.deepEqual(middle.result.skillActivated, [number === 5, false]);
  advanceBattle(middle, middle.nextAt);
}
const dawn = { ...DEFAULT_CUSTOM, skill: "dawn" };
const firstCharge = createBattle([dawn, dawn], 0);
assert.deepEqual(battleSnapshot(firstCharge).charge, [0, 0]);
assert.equal(battleSnapshot(firstCharge).result, null);
advanceBattle(firstCharge, firstCharge.turn.endAt);
assert.deepEqual(firstCharge.result.skillActivated, [false, false]);
advanceBattle(firstCharge, firstCharge.nextAt);
submitTap(firstCharge, 1, 2, targetAt(firstCharge.turn) + 125);
advanceBattle(firstCharge, firstCharge.turn.endAt);
assert.deepEqual(firstCharge.result.skillActivated, [false, true]);
assert(firstCharge.charge[1] >= 34);
advanceBattle(firstCharge, firstCharge.nextAt);
submitTap(firstCharge, 1, 3, targetAt(firstCharge.turn));
advanceBattle(firstCharge, firstCharge.turn.endAt);
assert.equal(firstCharge.result.skillActivated[1], false);

const cpuOffset = level => {
  const duel = createBattle(ROSTER.slice(0, 2), 0);
  cpuTurn(duel, duel.turn.readyAt, level, () => .99);
  cpuTurn(duel, duel.turn.endAt, level);
  advanceBattle(duel, duel.turn.endAt);
  return Math.abs(duel.result.offsets[1]);
};
assert(cpuOffset(4) < cpuOffset(2));
assert(cpuOffset(4) <= 44);
const battle = play();
assert(advanceBattle(battle, battle.nextAt));
assert.equal(battle.turn.attacker, 1);
assert.equal(battle.turn.number, 2);
assert(Math.abs(battle.turn.target - play().turn.target) >= .1);
for (let turn = 2; turn <= MAX_TURNS; turn++) {
  assert(advanceBattle(battle, battle.turn.endAt));
  assert(advanceBattle(battle, battle.nextAt));
}
assert.equal(battle.winner, 0);
assert.equal(battle.finishReason, "health");
assert.equal(battle.phase, "finished");

const lesson = createBattle(ROSTER.slice(0, 2), 0, { lesson: true });
cpuTurn(lesson, lesson.turn.readyAt, 0);
cpuTurn(lesson, lesson.turn.endAt, 0);
advanceBattle(lesson, lesson.turn.endAt);
assert.equal(lesson.result.grades[1], 0);
advanceBattle(lesson, lesson.nextAt);
cpuTurn(lesson, lesson.turn.readyAt, 0);
cpuTurn(lesson, lesson.turn.endAt, 0);
advanceBattle(lesson, lesson.turn.endAt);
assert.equal(lesson.result.grades[1], 2);
advanceBattle(lesson, lesson.nextAt);
assert.equal(lesson.hp[0], STYLES[lesson.fighters[0].style].hp);

assert(CHAT_GROUPS.touge.at(-1)[1].length > 30);
assert.equal(arcadeChatText("touge", "ナイスドリフト！"), "ナイスドリフト！");
assert.equal(arcadeChatText("busho", "ナイスドリフト！"), "");
const db = new DatabaseSync(":memory:");
const chatStorage = { storage: { sql: { exec(query, ...args) {
  const prepared = db.prepare(query);
  if (query.startsWith("SELECT") || query.includes(" RETURNING ")) return { toArray: () => prepared.all(...args) };
  prepared.run(...args);
} } } };
const home = new ArcadeHomeChat(chatStorage);
let now = 10000;
home.clock = () => now;
const alpha = new TestSocket(), beta = new TestSocket();
home.attach(alpha, { game: "touge" });
home.attach(beta, { game: "touge" });
alpha.receive("join", { name: "A" });
beta.receive("join", { name: "B" });
assert.deepEqual(beta.last("history").entries, []);
alpha.receive("chat", { text: "自由入力" });
assert.equal(beta.last("chat"), undefined);
alpha.receive("chat", { text: "🏁" });
alpha.receive("chat", { text: "こんにちは！" });
assert.equal(beta.last("chat").entry.text, "🏁");
now += 1600;
alpha.receive("chat", { text: "こんにちは！" });
assert.equal(beta.last("chat").entry.text, "こんにちは！");
const gamma = new TestSocket();
home.attach(gamma, { game: "touge" });
gamma.receive("join", { name: "C" });
assert.equal(gamma.last("history").entries.length, 2);
assert.equal(gamma.last("history").before, null);

now += 31 * 60 * 1000;
for (let i = 0; i < CHAT_LIMIT * 2 + 5; i++) {
  alpha.receive("chat", { text: "🏁" });
  now += 1600;
}
const restartedHome = new ArcadeHomeChat(chatStorage);
restartedHome.clock = () => now;
const reopened = new TestSocket();
restartedHome.attach(reopened, { game: "touge" });
reopened.receive("join", { name: "履歴の確認" });
const recent = reopened.last("history");
assert.equal(recent.entries.length, CHAT_LIMIT);
assert.equal(recent.before, recent.entries[0].id);
reopened.receive("history-before", { before: -1 });
assert.equal(reopened.last("history-page"), undefined);

reopened.receive("chat", { text: "いい勝負！" });
assert(reopened.last("chat").entry.id > recent.entries.at(-1).id);
reopened.receive("history-before", { before: recent.before });
const older = reopened.last("history-page");
assert.equal(older.entries.length, CHAT_LIMIT);
assert.equal(older.entries.at(-1).id + 1, recent.entries[0].id);
reopened.receive("history-before", { before: older.before });
const oldest = reopened.last("history-page");
assert.equal(oldest.entries.length, 7);
assert.equal(oldest.before, null);
assert.deepEqual(oldest.entries.slice(0, 2).map(({ text }) => text), ["🏁", "こんにちは！"]);
db.close();

function arena() { return new BushoPvp(null, { clock: () => now, autoRun: false }); }
function join(group, label, mode, options = {}) {
  const socket = new TestSocket();
  const peer = group.connect(socket, { mode, ...options });
  socket.receive("join", { protocol: BATTLE_PROTOCOL, name: label, fighter: options.fighter ?? ROSTER[0], token: options.token });
  return { peer, socket };
}

const rooms = arena();
const missing = join(rooms, "早すぎる", "friend", { code: "AB2345" });
assert.equal(missing.socket.last("error").code, "room-not-found");
const host = join(rooms, "部屋主", "friend", { code: "AB2345", create: true, fighter: custom });
host.socket.receive("chat", { text: "いざ勝負！" });
const friend = join(rooms, "友達", "friend", { code: "AB2345" });
assert.equal(friend.socket.last("history").entries[0].text, "いざ勝負！");
assert.equal(friend.socket.last("match").players[0].fighter.name, "桜");
assert.equal(host.socket.last("match").id, friend.socket.last("match").id);
assert.equal(join(rooms, "3人目", "friend").socket.last("error").code, "room-full");
const duel = host.peer.duel;
const shared = host.socket.last("match").state.turn;
assert.equal(shared.number, 1);
const [attacker, defender] = shared.attacker === 0 ? [host, friend] : [friend, host];
attacker.socket.receive("ping", { probe: 1 });
assert.equal(attacker.socket.last("pong").time, now);
now = shared.readyAt;
attacker.socket.receive("strike", { id: duel.id, turn: 1, strike: "heavy" });
assert.equal(defender.socket.last("state"), undefined);
duel.battle.charge[shared.attacker] = 100;
attacker.socket.receive("strike", { id: duel.id, turn: 1, strike: "ultimate" });
assert.equal(defender.socket.last("state").state.turn.strike, "ultimate");
now = targetAt(shared);
attacker.socket.receive("tap", { id: duel.id + 1, turn: 1 });
assert.equal(attacker.socket.last("tapped"), undefined);
attacker.socket.receive("tap", { id: duel.id, turn: 1 });
assert.equal(attacker.socket.last("tapped").turn, 1);
assert.equal(defender.socket.last("tapped"), undefined);
now = shared.endAt;
rooms.tick();
assert.equal(host.socket.last("state").state.result.grades[shared.attacker], 2);
assert(host.socket.last("state").state.result.damage >= 40);
assert.equal(host.socket.last("state").state.charge[shared.attacker], 0);
assert(!("taps" in host.socket.last("state").state.turn));
friend.socket.close();
rooms.tick();
assert.equal(host.socket.last("state").state.winner, 0);
assert.equal(host.socket.last("state").state.reason, "left");

const scores = new DatabaseSync(":memory:");
const rankingCtx = { storage: { sql: { exec(query, ...args) {
  const stmt = scores.prepare(query);
  if (query.startsWith("SELECT")) return { toArray: () => stmt.all(...args) };
  stmt.run(...args);
} } } };
const matching = new BushoPvp(rankingCtx, { clock: () => now, autoRun: false });
const firstToken = "a".repeat(32), secondToken = "b".repeat(32);
const one = join(matching, "1人目", "match", { token: firstToken });
assert.deepEqual(one.socket.last("queue"), { type: "queue", count: 1, needed: 2, rating: 1500 });
assert.equal(join(matching, "重複", "match", { token: firstToken }).socket.last("error").code, "already-playing");
assert.equal(join(matching, "不明", "match", { token: "invalid" }).socket.last("error").code, "invalid-player");
const two = join(matching, "2人目", "match", { token: secondToken });
const thirdToken = "c".repeat(32);
const three = join(matching, "3人目", "match", { token: thirdToken });
one.socket.receive("chat", { text: "よろしく！" });
assert.equal(two.socket.last("chat").entry.name, one.peer.name);
assert.equal(three.socket.last("chat"), undefined);
assert.deepEqual(one.socket.last("match").players.map(player => player.rating), [1500, 1500]);
assert(one.socket.last("match").players.every(player => !("ratingToken" in player)));
assert.deepEqual(matching.ratingBoard().board(firstToken), {
  entries: [], me: { rating: 1500, wins: 0, losses: 0, draws: 0, place: null }
});
now = one.peer.duel.ratesFrom + 5;
const onlineBattle = one.peer.duel.battle;
onlineBattle.hp[1] = 0;
onlineBattle.phase = "result";
onlineBattle.nextAt = now;
matching.tick();
assert.equal(one.socket.last("state").rating.rating, 1516);
assert.equal(one.socket.last("state").rating.change, 16);
assert.equal(two.socket.last("state").rating.rating, 1484);
assert.equal(two.socket.last("state").rating.change, -16);
matching.tick();
const onlineBoard = matching.ratingBoard().board(secondToken);
assert.deepEqual(onlineBoard.entries.map(entry => entry.rating), [1516, 1484]);
assert(onlineBoard.entries.every(entry => !("token" in entry)));
assert.equal(onlineBoard.me.place, 2);
assert.equal(onlineBoard.me.losses, 1);
assert.equal(new BushoPvp(rankingCtx).ratingBoard().player(firstToken).wins, 1);
const four = join(matching, "4人目", "match", { token: "d".repeat(32) });
four.socket.close();
matching.tick();
assert.equal(three.socket.last("state").rating, null);
assert.equal(matching.ratingBoard().board(thirdToken).me.place, null);
one.socket.close();
two.socket.close();
three.socket.close();

const survival = new BushoPvp(rankingCtx, { clock: () => now, autoRun: false });
const token = "abc0".repeat(8);
const contender = join(survival, "挑戦者", "survival", { token, fighter: designed });
assert.deepEqual(survival.leaderboard(), []);
assert.equal(join(survival, "重複", "survival", { token }).socket.last("error").code, "already-playing");
assert.equal(join(survival, "不正なID", "survival", { token: "invalid" }).socket.last("error").code, "invalid-player");
const ranked = contender.peer.duel;
assert.equal(contender.socket.last("match").run.wins, 0);
contender.socket.receive("score", { id: ranked.id, wins: 999 });
assert.deepEqual(survival.leaderboard(), []);
ranked.battle.hp[0] = 65;
ranked.battle.charge[0] = 78;
ranked.battle.hp[1] = 0;
ranked.battle.phase = "result";
ranked.battle.nextAt = now;
survival.tick();
assert.deepEqual(contender.socket.last("state").run, { wins: 1, canContinue: true });
const [record] = survival.leaderboard();
assert.equal(record.wins, 1);
assert.equal(record.name, "挑戦者");
assert.equal(record.fighter, designed.name);
assert(!("token" in record));
contender.socket.receive("continue", { id: ranked.id });
const nextMatch = contender.socket.last("match");
assert.equal(nextMatch.run.wins, 1);
assert.equal(nextMatch.state.hp[0], 93);
assert.equal(nextMatch.state.charge[0], 78);
assert.notEqual(nextMatch.players[1].fighter.id, ranked.battle.fighters[1].id);
contender.socket.receive("continue", { id: ranked.id });
assert.equal(contender.socket.last("match").id, nextMatch.id);
contender.peer.duel.battle.hp[0] = 0;
contender.peer.duel.battle.phase = "result";
contender.peer.duel.battle.nextAt = now;
survival.tick();
assert.deepEqual(contender.socket.last("state").run, { wins: 1, canContinue: false });
assert.equal(new BushoPvp(rankingCtx).leaderboard()[0].wins, 1);

const origin = "https://historykids.github.io";
const env = { ARCADE_CHAT: {}, BUSHO_PVP: {} };
const reply = (data, status) => Response.json(data, { status });
const request = (path, headers = { Origin: origin }) => new Request("https://test.invalid" + path, { headers });
assert.deepEqual(await (await arcadeRequest(request("/play/status"), env, reply)).json(), { protocol: BATTLE_PROTOCOL, chat: true, battle: true });
assert.equal((await arcadeRequest(request("/play/chat/touge"), env, reply)).status, 426);
assert.equal((await arcadeRequest(request("/play/chat/touge", { Origin: "https://other.invalid" }), env, reply)).status, 403);
assert.equal((await arcadeRequest(request("/play/chat/touge/private"), env, reply)).status, 404);
assert.equal((await arcadeRequest(request("/play/busho/tournament"), env, reply)).status, 404);
const ratingEnv = {
  BUSHO_PVP: {
    idFromName(key) { assert.equal(key, "match"); return key; },
    get() { return matching; }
  }
};
const boardRequest = request("/play/busho/ratings", { Origin: origin, Authorization: "Bearer " + firstToken });
const boardResponse = await arcadeRequest(boardRequest, ratingEnv, reply);
assert.equal(boardResponse.status, 200);
assert.equal((await boardResponse.json()).me.place, 1);
const publicBoard = await arcadeRequest(request("/play/busho/ratings"), ratingEnv, reply);
assert(!("me" in await publicBoard.json()));
assert.equal((await arcadeRequest(request("/play/busho/ratings", { Origin: origin, Authorization: "Bearer bad" }), ratingEnv, reply)).status, 400);
scores.close();
const view = { width: 640, height: 420 };
const noMove = { x: 0, y: 0 };
const drill = createTraining(RUSH_FIGHTERS[0], 1, () => .5);
drill.spawn = 20;
drill.enemies.push({ x: drill.player.x + 42, y: drill.player.y, kind: "foot", hp: 15, xp: 2, pace: 55, damage: 9, hurt: 0 });
for (let i = 0; i < 30; i++) advanceTraining(drill, .03, noMove, view);
assert.equal(drill.kills, 1);
assert.equal(drill.earned, 2);
assert.equal(drill.xp, 2);
drill.xp = requiredXP(drill.lv);
advanceTraining(drill, .03, noMove, view);
assert.equal(drill.status, "upgrade");
assert.equal(drill.offers.length, 3);
assert(!selectUpgrade(drill, "unknown"));
const learned = drill.offers[0];
assert(selectUpgrade(drill, learned));
assert.equal(drill.active[learned], 1);
const oldX = drill.player.x;
advanceTraining(drill, .03, { x: 1, y: 0 }, view);
assert(drill.player.x > oldX);
drill.time = 59.99;
advanceTraining(drill, .03, noMove, view);
assert(drill.enemies.some(enemy => enemy.kind === "banner"));
drill.time = 179.99;
drill.bossAt = 180;
const earnedBefore = drill.earned;
advanceTraining(drill, .03, noMove, view);
assert(drill.time > 180);
assert.equal(drill.status, "active");
assert.equal(drill.bossAt, 240);
assert.equal(drill.earned, earnedBefore);
for (const skill of Object.keys(drill.active)) drill.active[skill] = 5;
drill.xp = requiredXP(drill.lv);
const powerBefore = drill.power, maxHPBefore = drill.player.maxHP;
advanceTraining(drill, .03, noMove, view);
assert.equal(drill.status, "active");
assert(drill.power > powerBefore && drill.player.maxHP > maxHPBefore);
drill.player.hp = 0;
advanceTraining(drill, .03, noMove, view);
assert.equal(drill.status, "defeat");
assert.equal(warriorRank(56).level, 2);
assert.equal(warriorRank(100000).level, 109);
assert.equal(warriorRank(5759).level, 24);
assert.equal(warriorRank(5760).level, 25);
assert.equal(warriorRank(6199).level, 25);
assert.equal(warriorRank(6200).level, 26);
const veteran = createTraining(RUSH_FIGHTERS[0], 2);
assert(veteran.player.maxHP > RUSH_FIGHTERS[0].hp && veteran.power > 1);
assert.equal(rushFightersAt(49).fighter.id, "nobunaga");
assert.equal(rushFightersAt(49).next.unlockLevel, 50);
assert.equal(rushFightersAt(50).fighter.id, "hideyoshi");
assert.equal(rushFightersAt(99).next.unlockLevel, 100);
assert.equal(rushFightersAt(100).fighter.id, "ieyasu");
assert.equal(rushFightersAt(150).fighter.id, "shingen");
const leveling = createTraining(RUSH_FIGHTERS[0], 49);
const beforeUnlock = leveling.player.maxHP;
advanceWarrior(leveling, 50, rushFightersAt(50).fighter);
assert.equal(leveling.fighter.id, "hideyoshi");
assert.equal(leveling.permanentLevel, 50);
assert(leveling.player.maxHP > beforeUnlock);
const laterWave = createTraining(RUSH_FIGHTERS[0], 1, () => .9);
laterWave.time = 300;
laterWave.spawn = 0;
laterWave.bossAt = 360;
advanceTraining(laterWave, .03, noMove, view);
const stronger = laterWave.enemies[0];
assert.equal(stronger.kind, "champion");
assert(stronger.maxHP > 15 && stronger.xp > 2);
const earned = stronger.xp;
laterWave.enemies = [stronger];
stronger.x = laterWave.player.x + 42;
stronger.y = laterWave.player.y;
stronger.hp = 1;
laterWave.cooldown.slash = 0;
advanceTraining(laterWave, .03, noMove, view);
assert.equal(laterWave.earned, earned);
assert.equal(laterWave.orbs[0].xp, earned);
const higherLevel = createTraining(rushFightersAt(50).fighter, 50, () => .9);
higherLevel.spawn = 0;
advanceTraining(higherLevel, .03, noMove, view);
assert.equal(higherLevel.enemies[0].kind, "elite");
console.log("Busho PvP and Sengoku Rush: guard chip damage, Elo, ranked matches, auto-attacks and warrior XP passed");
