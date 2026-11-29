import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { arcadeChatText, CHAT_GROUPS } from "../assets/ui/arcade-chat-rules.mjs";
import {
  BATTLE_PROTOCOL, MAX_TURNS, WINDOW_MS, advanceBattle, battleSnapshot, chooseStrike,
  cpuTurn, createBattle, hitAccuracy, hitWindows, submitTap
} from "../assets/ui/busho-pvp-rules.mjs";
import { DEFAULT_CUSTOM, PARTS, ROSTER, SKILLS, STYLES, ULTIMATES, validFighter } from "../assets/ui/busho-pvp-fighters.mjs";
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
  assert(!chooseStrike(battle, 1, 1, "heavy", turn.readyAt));
  assert(!chooseStrike(battle, 0, 1, "invalid", turn.readyAt));
  assert(!chooseStrike(battle, 0, 1, "heavy", turn.startAt));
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
assert.equal(play({ guard: 0 }).result.damage, 0);
assert.equal(play({ guard: 134 }).result.damage, 14);
assert.equal(play({ strike: "heavy" }).result.damage, 49);
assert.equal(play({ strike: "heavy", offset: 160 }).result.damage, 0);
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
const home = new ArcadeHomeChat({ storage: { sql: { exec(query, ...args) {
  const prepared = db.prepare(query);
  if (query.startsWith("SELECT")) return { toArray: () => prepared.all(...args) };
  prepared.run(...args);
} } } });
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
assert.equal(defender.socket.last("state").state.turn.strike, "heavy");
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
assert(!("taps" in host.socket.last("state").state.turn));
friend.socket.close();
rooms.tick();
assert.equal(host.socket.last("state").state.winner, 0);
assert.equal(host.socket.last("state").state.reason, "left");

const matching = arena();
const one = join(matching, "1人目", "match");
assert.deepEqual(one.socket.last("queue"), { type: "queue", count: 1, needed: 2 });
const two = join(matching, "2人目", "match");
const three = join(matching, "3人目", "match");
one.socket.receive("chat", { text: "よろしく！" });
assert.equal(two.socket.last("chat").entry.name, one.peer.name);
assert.equal(three.socket.last("chat"), undefined);

const scores = new DatabaseSync(":memory:");
const rankingCtx = { storage: { sql: { exec(query, ...args) {
  const stmt = scores.prepare(query);
  if (query.startsWith("SELECT")) return { toArray: () => stmt.all(...args) };
  stmt.run(...args);
} } } };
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
scores.close();

const origin = "https://historykids.github.io";
const env = { ARCADE_CHAT: {}, BUSHO_PVP: {} };
const reply = (data, status) => Response.json(data, { status });
const request = (path, headers = { Origin: origin }) => new Request("https://test.invalid" + path, { headers });
assert.deepEqual(await (await arcadeRequest(request("/play/status"), env, reply)).json(), { protocol: BATTLE_PROTOCOL, chat: true, battle: true });
assert.equal((await arcadeRequest(request("/play/chat/touge"), env, reply)).status, 426);
assert.equal((await arcadeRequest(request("/play/chat/touge", { Origin: "https://other.invalid" }), env, reply)).status, 403);
assert.equal((await arcadeRequest(request("/play/chat/touge/private"), env, reply)).status, 404);
assert.equal((await arcadeRequest(request("/play/busho/tournament"), env, reply)).status, 404);
console.log("Busho PvP: timing windows, alternating turns, CPU, chat, friend rooms and matchmaking passed");
