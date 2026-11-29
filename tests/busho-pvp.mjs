import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { arcadeChatText, CHAT_GROUPS } from "../assets/ui/arcade-chat-rules.mjs";
import {
  ACTION, BATTLE_PROTOCOL, IDLE, ROSTER, cleanInput, createBattle, finishBattle, stepBattle, validFighter
} from "../assets/ui/busho-pvp-rules.mjs";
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
assert.deepEqual(custom, { id: "custom", name: "桜", style: "speed", helmet: "moon", color: 3, skill: "秘伝の一撃" });
assert.equal(validFighter({ ...custom, style: { toString: null } }), null);
assert.equal(cleanInput({ actions: { toString: null } }).actions, 0);

function attack({ guard = false, dodge = false, skill = false, distance = 2 } = {}) {
  const battle = createBattle(ROSTER.slice(0, 2));
  battle.players[0].x = 0;
  battle.players[0].energy = 100;
  battle.players[1].x = distance;
  stepBattle(battle, [{ ...IDLE, actions: skill ? ACTION.skill : ACTION.attack }, { ...IDLE, guard, actions: dodge ? ACTION.dodge : 0 }]);
  for (let i = 0; i < 11; i++) stepBattle(battle, [IDLE, { ...IDLE, guard }]);
  return battle;
}
assert.equal(attack().players[1].hp, 84);
assert.equal(attack({ guard: true }).players[1].hp, 91);
assert.equal(attack({ dodge: true }).players[1].hp, 94);
assert.equal(attack({ distance: 3 }).players[1].hp, 94);
assert.equal(attack({ skill: true, distance: 3 }).players[1].hp, 70);
assert(attack({ skill: true }).players[0].energy < 80);
const buffered = createBattle(ROSTER.slice(0, 2));
buffered.players[0].energy = 100;
stepBattle(buffered, [{ ...IDLE, actions: ACTION.dodge }, IDLE]);
stepBattle(buffered, [{ ...IDLE, actions: ACTION.skill }, IDLE]);
for (let i = 0; i < 12; i++) stepBattle(buffered, [IDLE, IDLE]);
assert.equal(buffered.players[0].swing?.kind, "skill");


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
  socket.receive("join", { protocol: BATTLE_PROTOCOL, name: label, fighter: options.fighter ?? ROSTER[0] });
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
const { startAt, battle } = host.peer.duel;
now = startAt + 10;
host.socket.receive("input", { input: { ...IDLE, x: 1 } });
rooms.tick();
assert(battle.players[0].x > -3.5);
friend.socket.close();
rooms.tick();
assert.equal(host.socket.last("result").winner, 0);
assert.equal(host.socket.last("result").opponentLeft, true);

const matching = arena();
const one = join(matching, "1人目", "match");
assert.deepEqual(one.socket.last("queue"), { type: "queue", count: 1, needed: 2 });
const two = join(matching, "2人目", "match");
const three = join(matching, "3人目", "match");
one.socket.receive("chat", { text: "よろしく！" });
assert.equal(two.socket.last("chat").entry.name, one.peer.name);
assert.equal(three.socket.last("chat"), undefined);

const tournament = arena();
const [a, b, c, d] = ["A", "B", "C", "D"].map(label => join(tournament, label, "tournament"));
assert.equal(c.socket.last("queue").needed, 4);
assert.deepEqual(a.socket.last("bracket").rounds.map(round => round.players.map(player => player.name)), [["A", "B"], ["C", "D"], []]);
now = a.peer.duel.startAt + 10;
finishBattle(a.peer.duel.battle, null);
tournament.tick();
assert.equal(a.socket.last("match").suddenDeath, true);
assert.equal(a.socket.last("match").state.players[0].hp, 1);
now = a.peer.duel.startAt + 10;
finishBattle(a.peer.duel.battle, 0);
finishBattle(c.peer.duel.battle, 1);
tournament.tick();
assert.equal(b.socket.last("result").winner, 0);
assert.equal(c.socket.last("result").winner, 1);
assert.deepEqual(d.socket.last("match").players.map(player => player.name), ["A", "D"]);
now = d.peer.duel.startAt + 10;
finishBattle(d.peer.duel.battle, 1);
tournament.tick();
assert.equal(a.socket.last("result").advancing, false);
assert.equal(a.socket.last("bracket").rounds[2].winner, d.peer.id);

const origin = "https://historykids.github.io";
const env = { ARCADE_CHAT: {}, BUSHO_PVP: {} };
const reply = (data, status) => Response.json(data, { status });
const request = (path, headers = { Origin: origin }) => new Request("https://test.invalid" + path, { headers });
assert.deepEqual(await (await arcadeRequest(request("/play/status"), env, reply)).json(), { protocol: BATTLE_PROTOCOL, chat: true, battle: true });
assert.equal((await arcadeRequest(request("/play/chat/touge"), env, reply)).status, 426);
assert.equal((await arcadeRequest(request("/play/chat/touge", { Origin: "https://other.invalid" }), env, reply)).status, 403);
assert.equal((await arcadeRequest(request("/play/chat/touge/private"), env, reply)).status, 404);
console.log("Busho PvP: fighter profiles, combat, chat, friend rooms, matchmaking, and tournament progression passed");
