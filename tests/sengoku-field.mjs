import assert from "node:assert/strict";
import {
  FIELD_PROTOCOL, MAX_FIGHTERS, STEP, WEAPONS, createField, cleanInput, advanceField, fieldSnapshot, moveFighter, safeZone
} from "../assets/ui/sengoku-field-rules.mjs";
import { FIELD_WAIT, SengokuField, fieldRequest } from "../server/ranking-api/sengoku-field.mjs";

const human = index => ({ id: "p" + index, name: "武将" + index, bot: false });
const fixed = () => .5;
assert.equal(MAX_FIGHTERS, 4);
assert.equal(Object.values(WEAPONS).filter(weapon => weapon.kind === 0).length, 5);
assert.equal(Object.values(WEAPONS).filter(weapon => weapon.kind === 1).length, 5);
assert(safeZone(110).radius < safeZone(63).radius);
assert.equal(cleanInput({ x: 1000, slot: 8, hp: 500, fire: "on" }).x, 1);
assert.equal(cleanInput({ x: 1000, slot: 8, hp: 500, fire: "on" }).fire, false);
assert.equal(cleanInput({ x: 1000, slot: 8, hp: 500, fire: "on" }).slot, null);
const slider = createField([human(0)], fixed).fighters[0];
moveFighter(slider, cleanInput({ z: 1, sprint: true, crouch: true }), STEP);
assert(slider.slide > .5 && slider.stamina < 80);
moveFighter(slider, cleanInput({ z: 1 }), STEP);
assert.equal(slider.slide, 0);

const field = createField([0, 1, 2, 3].map(human), fixed);
const [shooter, enemy, spare, reserve] = field.fighters;
assert.equal(field.time, -3);
shooter.input = cleanInput({ fire: true });
advanceField(field);
assert.equal(shooter.ammo, 3);
field.time = 1;
Object.assign(shooter, { x: -23, z: 16 });
Object.assign(enemy, { x: -23, z: 4 });
advanceField(field);
assert.equal(shooter.ammo, 2);
assert(enemy.armor < 38);
assert(field.events.some(event => event.type === "hit" && event.to === enemy.id));
shooter.input = cleanInput({ reload: true });
advanceField(field);
assert(shooter.reloadAt > field.time);
while (shooter.reloadAt) advanceField(field);
assert.equal(shooter.ammo, 3);

Object.assign(shooter, { x: -117, z: -133, firedAt: -10 });
Object.assign(enemy, { x: -102, z: -133, hp: 100, armor: 38 });
shooter.input = cleanInput({ yaw: Math.PI / 2, fire: true });
advanceField(field);
assert.equal(enemy.armor, 38, "the castle wall blocks the shot");
const beforeWall = shooter.x;
shooter.input = cleanInput({ yaw: Math.PI / 2, z: 1, sprint: true });
for (let i = 0; i < 24; i++) advanceField(field);
assert(shooter.x > beforeWall && shooter.x < -110.5, "wall collision stops movement");

Object.assign(shooter, { x: -23, z: 16, slot: 1, firedAt: -10 });
Object.assign(enemy, { x: -23, z: 13.7 });
shooter.input = cleanInput({ fire: true });
advanceField(field);
assert.equal(enemy.armor, 2);
assert(shooter.stamina < 90);

const stash = field.loot.find(item => item.type === "long");
Object.assign(shooter, { x: stash.x, z: stash.z, slot: 0, ammo: 1 });
shooter.input = cleanInput({ loot: true });
advanceField(field);
advanceField(field);
assert.equal(shooter.weapons[0], "long");
assert.equal(stash.type, "tanegashima");
shooter.input = cleanInput();
advanceField(field);
shooter.input = cleanInput({ loot: true });
advanceField(field);
assert.equal(shooter.weapons[0], "tanegashima");
assert.equal(shooter.ammo, 1, "swapping cannot refill a dropped weapon");
assert(Object.values(fieldSnapshot(field).fighters[0]).every(value => typeof value !== "function"));

const beforeZone = spare.hp;
Object.assign(spare, { x: 225, z: 225 });
advanceField(field);
assert(spare.hp < beforeZone);
assert.equal(reserve.alive, true);

const cpuRound = createField([human(0)], fixed);
for (let i = 0; i < 4500 && !cpuRound.ended; i++) advanceField(cpuRound);
assert(cpuRound.ended);
assert(cpuRound.events.some(event => event.type === "down"));

class Socket {
  callbacks = new Map();
  messages = [];
  addEventListener(type, callback) { this.callbacks.set(type, callback); }
  send(raw) { this.messages.push(JSON.parse(raw)); }
  emit(value) { this.callbacks.get("message")({ data: JSON.stringify(value) }); }
  last(type) { return this.messages.findLast(message => message.type === type); }
  close() { this.callbacks.get("close")?.(); }
}

let now = 3000;
const hub = new SengokuField(null, { clock: () => now, automatic: false });
function connect(i) {
  const socket = new Socket();
  const peer = hub.attach(socket);
  assert.equal(socket.last("hello").protocol, FIELD_PROTOCOL);
  socket.emit({ type: "join", name: "隊員" + i, protocol: FIELD_PROTOCOL });
  return { peer, socket };
}
const first = connect(0);
assert.equal(first.socket.last("queue").count, 1);
const group = [first, connect(1), connect(2), connect(3)];
for (const { socket } of group) {
  assert.equal(socket.last("start").state.fighters.length, 4);
  assert(socket.last("start").state.fighters.every(fighter => !fighter.bot));
}
const fifth = connect(4);
assert.equal(fifth.socket.last("queue").count, 1);
assert.equal(fifth.socket.last("start"), undefined);
now += FIELD_WAIT;
hub.tick();
assert.equal(fifth.socket.last("start").state.fighters.filter(fighter => fighter.bot).length, 3);
assert.notEqual(fifth.peer.match, first.peer.match);
first.socket.emit({ type: "input", actions: { z: 900, hp: 0, ammo: 999, fire: true } });
assert.equal(first.peer.fighter.input.z, 1);
assert.equal(first.peer.fighter.hp, 100);
let ticks = 0;
while (ticks++ < 70) { now += STEP * 1000; hub.tick(); }
assert(group[0].socket.last("state")?.state.time >= 0);
first.socket.emit({ type: "input", actions: { slot: 1, trigger: true } });
first.socket.emit({ type: "input", actions: { x: .5 } });
now += STEP * 1000;
hub.tick();
assert.equal(first.peer.fighter.slot, 1, "a new movement packet cannot discard a pending button press");
assert.equal(first.peer.fighter.input.trigger, false);
first.socket.close();
assert.equal(group[1].peer.match.field.fighters[0].alive, false);
for (const { socket } of [...group, fifth]) socket.close();
assert.equal(hub.peers.size, 0);
assert.equal(hub.matches.size, 0);

const status = await fieldRequest(new Request("https://worker.example/play/field/status", {
  headers: { Origin: "https://historykids.github.io" }
}), { SENGOKU_FIELD: {} }, (body, status = 200) => Response.json(body, { status }));
assert.deepEqual(await status.json(), { protocol: FIELD_PROTOCOL, available: true, capacity: 4 });
console.log("Sengoku Field passed: 10 weapons, movement and cover, combat, loot, zone, CPU match, 4-player queue and separate matches.");
