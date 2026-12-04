import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import worker from "../server/ranking-api/worker.mjs";
import { ArcadeHomeChat, BushoPvp } from "../server/ranking-api/arcade-sockets.mjs";
import { SengokuField } from "../server/ranking-api/sengoku-field.mjs";
import { NeonSnakeArena } from "../server/ranking-api/neon-snake.mjs";
import { WealthPoker } from "../server/ranking-api/poker.mjs";
import { TougeRaceHub } from "../server/ranking-api/touge-racing-hub.mjs";
import { BATTLE_PROTOCOL } from "../assets/ui/busho-pvp-rules.mjs";
import { FIELD_PROTOCOL } from "../assets/ui/sengoku-field-rules.mjs";
import { TRACKS } from "../assets/ui/touge-racing-tracks.mjs";

const origin = "https://historykids.github.io";
let now = Date.now();
function context() {
  const db = new DatabaseSync(":memory:");
  return { storage: { sql: { exec(query, ...args) {
    const statement = db.prepare(query);
    if (/^(SELECT|PRAGMA)/i.test(query)) return { toArray: () => statement.all(...args) };
    statement.run(...args);
  } } } };
}
function binding(objects) {
  return { idFromName: name => name, get: name => objects[name] };
}

class Socket {
  events = {};
  addEventListener(key, handler) { this.events[key] = handler; }
  send() {}
  close() { this.events.close?.(); }
  emit(data) { this.events.message({ data: JSON.stringify(data) }); }
}

const chat = new ArcadeHomeChat(context());
const race = new TougeRaceHub(context());
const field = new SengokuField(context(), { clock: () => now, automatic: false });
const poker = new WealthPoker(context().storage, {});
const snake = new NeonSnakeArena(null, { clock: () => now, autoRun: false });
const env = {
  ARCADE_CHAT: binding({ "online-waiting": chat }),
  RACING_HUB: binding({ "touge-racing-hub": race }),
  SENGOKU_FIELD: binding({ matchmaking: field }),
  SNAKE_ARENA: binding({ "neon-arena-2": snake }),
  LEADERBOARD: binding({ "alltime-v1": { fetch: async () => Response.json({ rooms: poker.waitingCount() }) } })
};
const busho = new BushoPvp(context(), { clock: () => now, autoRun: false, ARCADE_CHAT: env.ARCADE_CHAT });
const friend = new BushoPvp(context(), { clock: () => now, autoRun: false, ARCADE_CHAT: env.ARCADE_CHAT });
env.BUSHO_PVP = binding({ match: busho });
const request = (path, options = {}) => worker.fetch(new Request("https://worker.test" + path, {
  ...options, headers: { Origin: origin, ...options.headers }
}), env);
async function counts(game, extra = "") {
  const result = await request("/play/waiting?game=" + game + extra);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("Cache-Control"), "no-store");
  return result.json();
}

const racer = (id, players, phase) => race.updateRoom({ id, track: TRACKS[0].id, host: "匿名", players, phase });
assert(racer("ABC234", 2, "lobby").ok);
assert(racer("ABC235", 4, "racing").ok);
assert(racer("ABC236", 3, "lobby").ok);
race.sql.exec("UPDATE race_rooms SET expires=0 WHERE id=?", "ABC236");
assert.deepEqual(await counts("touge"), { rooms: 2 });
race.updateRoom({ id: "ABC234", phase: "closed" });
assert.deepEqual(await counts("touge"), { rooms: 0 });

function joinBusho(hub, mode, id, create = false) {
  const socket = new Socket();
  hub.connect(socket, { mode, code: "BUSHO2", create });
  socket.emit({ type: "join", protocol: BATTLE_PROTOCOL, name: "武将", fighter: { id: "nobunaga" },
    token: String(id).padStart(32, "0") });
  return socket;
}
const watching = new Socket();
busho.connect(watching, { mode: "match" });
assert.deepEqual(await counts("busho"), { rating: 0, rooms: 0 });
const ranked = joinBusho(busho, "match", 1);
const host = joinBusho(friend, "friend", 2, true);
await friend.presenceUpdate;
assert.deepEqual(await counts("busho"), { rating: 1, rooms: 1 });
const guest = joinBusho(friend, "friend", 3);
await friend.presenceUpdate;
assert.deepEqual(await counts("busho"), { rating: 1, rooms: 0 });
for (const socket of [ranked, host, guest, watching]) socket.close();
assert.deepEqual(await counts("busho"), { rating: 0, rooms: 0 });

function joinField(mode, id) {
  const socket = new Socket();
  field.attach(socket);
  socket.emit({ type: "join", protocol: FIELD_PROTOCOL, name: "武将", mode, token: String(id).padStart(32, "0") });
  return socket;
}
const queue = joinField("queue", 1), builder = joinField("rooms", 2), roomGuest = joinField("rooms", 3);
builder.emit({ type: "create-room", stage: "castle", mode: "survival", limit: 16 });
assert.deepEqual(await counts("field"), { rating: 1, rooms: 1 });
roomGuest.emit({ type: "join-room", roomId: "1" });
assert.deepEqual(await counts("field"), { rating: 1, rooms: 2 });
builder.emit({ type: "start-room" });
assert.deepEqual(await counts("field"), { rating: 1, rooms: 0 });
queue.close();
assert.deepEqual(await counts("field"), { rating: 0, rooms: 0 });

const seated = { paid: true, seenAt: now, joinedAt: now };
poker.now = () => now;
poker.sql.exec("UPDATE poker_room SET state=?", JSON.stringify({ ...poker.empty(), players: [seated, { ...seated, paid: false }] }));
poker.sql.exec("INSERT INTO poker_rooms VALUES (2,?), (3,?), (4,?)",
  JSON.stringify({ ...poker.empty(), phase: "playing", players: [seated, seated] }),
  JSON.stringify({ ...poker.empty(), players: [seated, { ...seated, joinedAt: now - 121000 }] }),
  JSON.stringify({ ...poker.empty(), players: [seated, seated], startAt: now - 5 }));
assert.deepEqual(await counts("poker"), { rooms: 2 });
snake.arena.snakes.push({ bot: false, alive: true }, { bot: false, alive: false });
assert.deepEqual(await counts("snake", "&arena=2"), { playing: 1 });

const beacon = (seat, waiting) => request("/play/reflex/presence", {
  method: "POST", body: new URLSearchParams({ room: "Q7NX", seat, waiting: waiting ? "1" : "0" })
});
await beacon("host", true);
await beacon("host", true);
await beacon("guest", true);
assert.deepEqual(await counts("reflex"), { rooms: 2 });
await beacon("host", false);
assert.deepEqual(await counts("reflex"), { rooms: 1 });
chat.presence.clock = () => Date.now() + 46000;
assert.deepEqual(await counts("reflex"), { rooms: 0 });
assert.equal((await beacon("bad-seat", true)).status, 400);
assert.equal((await request("/play/waiting?game=snake&arena=4")).status, 400);
assert.equal((await request("/play/waiting?game=poker", { headers: { Origin: "https://elsewhere.test" } })).status, 403);
assert.equal((await request("/internal/online-waiting")).status, 404);

const client = readFileSync(new URL("../assets/ui/online-waiting.js", import.meta.url), "utf8");
const flush = () => new Promise(resolve => setImmediate(resolve));
const dom = new JSDOM(`<main data-waiting-home><select id="arena"><option value="1">1</option><option value="2">2</option></select>
  <output id="a" data-waiting-game="busho" data-waiting-key="rating" hidden></output>
  <output id="b" data-waiting-game="busho" data-waiting-key="rooms" hidden></output>
  <output id="c" data-waiting-game="snake" data-waiting-key="playing" data-waiting-arena="arena" hidden></output></main>`,
  { pretendToBeVisual: true, runScripts: "outside-only" });
try {
  const win = dom.window;
  const $ = id => win.document.getElementById(id);
  win.HKRankingConfig = { endpoint: "https://worker.test/ranking" };
  win.AbortSignal = AbortSignal;
  win.AbortController = AbortController;
  const reads = [];
  let rate = 1, poll;
  win.setInterval = callback => { poll = callback; };
  win.fetch = async value => {
    const url = new URL(value);
    const game = url.searchParams.get("game");
    reads.push(game);
    return Response.json(game === "busho" ? { rating: rate, rooms: 0 } : { playing: Number(url.searchParams.get("arena")) });
  };
  win.eval(client);
  await flush();
  assert.deepEqual(reads, ["busho", "snake"], "each mode on a home shares one network read");
  assert.equal($("a").textContent, "1人が待機中");
  assert($("b").hidden);
  assert.equal($("c").textContent, "1人が対戦中");
  rate = 0;
  $("arena").value = "2";
  $("arena").dispatchEvent(new win.Event("change"));
  await flush();
  assert($("a").hidden);
  assert.equal($("c").textContent, "2人が対戦中");
  win.document.querySelector("main").hidden = true;
  await flush();
  const previous = reads.length;
  poll();
  assert.equal(reads.length, previous);
} finally { dom.window.close(); }
const edo = new JSDOM(readFileSync(new URL("../edogames.html", import.meta.url), "utf8"), { runScripts: "outside-only" });
try {
  const win = edo.window;
  let connection, pulse;
  const posts = [];
  win.firebase = { initializeApp() {}, database: () => ({ ref: () => ({ on(_mode, update) { connection = update; } }) }) };
  win.setInterval = callback => { pulse = callback; return 1; };
  win.HKOnlineWaiting = { reflexPresence(...args) { posts.push(args); } };
  const script = [...win.document.scripts].find(element => element.textContent.includes("var fbapp ="));
  win.eval(script.textContent);
  connection({ val: () => true });
  assert.equal(posts.length, 0);
  win.currentGame = "reflex";
  win.roomCode = "Q7NX";
  win.myRole = "host";
  win.showScreen("s-lobby-wait");
  await flush();
  pulse();
  await flush();
  win.showScreen("s-reflex");
  await flush();
  assert.deepEqual(posts, [["Q7NX", "host", true], ["Q7NX", "host", true], ["Q7NX", "host", false]]);
} finally { edo.window.close(); }
console.log("Online home counts passed for all six games, including room starts, stale seats, and arena selection.");
