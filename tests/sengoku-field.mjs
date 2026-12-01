import assert from "node:assert/strict";
import {
  FIELD_PROTOCOL, MAX_FIGHTERS, ROOM_LIMIT, INVENTORY_SIZE, STEP, WEAPONS, createField, cleanInput, advanceField, fieldSnapshot, moveFighter, reserveAmmo, safeZone
} from "../assets/ui/sengoku-field-rules.mjs";
import { STAGES } from "../assets/ui/sengoku-field-stages.mjs";
import { FIELD_WAIT, SengokuField, fieldRequest } from "../server/ranking-api/sengoku-field.mjs";

const human = index => ({ id: "p" + index, name: "武将" + index, bot: false });
const fixed = () => .5;
assert.equal(MAX_FIGHTERS, 4);
assert.equal(ROOM_LIMIT, 16);
assert.equal(INVENTORY_SIZE, 5);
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
assert.equal(shooter.inventory[0].ammo, 3);
field.time = 1;
Object.assign(shooter, { x: -23, z: 16 });
Object.assign(enemy, { x: -23, z: 4 });
advanceField(field);
assert.equal(shooter.inventory[0].ammo, 2);
assert(enemy.hp < 100);
assert(!Object.hasOwn(enemy, "armor"));
assert(field.events.some(event => event.type === "hit" && event.to === enemy.id));
shooter.input = cleanInput({ reload: true });
advanceField(field);
assert.equal(shooter.reloadAt, 0, "no reload without picked-up rounds");
field.loot.push({ id: field.nextLoot++, x: shooter.x, z: shooter.z, type: "ammo", count: 9 });
shooter.input = cleanInput({ loot: true });
advanceField(field);
assert.equal(reserveAmmo(shooter), 9);
shooter.input = cleanInput({ reload: true });
advanceField(field);
assert(shooter.reloadAt > field.time);
while (shooter.reloadAt) advanceField(field);
assert.equal(shooter.inventory[0].ammo, 3);
assert.equal(reserveAmmo(shooter), 8);

Object.assign(shooter, { x: -117, z: -133, firedAt: -10 });
Object.assign(enemy, { x: -102, z: -133, hp: 100 });
shooter.input = cleanInput({ yaw: Math.PI / 2, fire: true });
advanceField(field);
assert.equal(enemy.hp, 100, "the castle wall blocks the shot");
const beforeWall = shooter.x;
shooter.input = cleanInput({ yaw: Math.PI / 2, z: 1, sprint: true });
for (let i = 0; i < 24; i++) advanceField(field);
assert(shooter.x > beforeWall && shooter.x < -110.5, "wall collision stops movement");

Object.assign(shooter, { x: -23, z: 16, slot: 1, firedAt: -10 });
Object.assign(enemy, { x: -23, z: 13.7, hp: 100 });
shooter.input = cleanInput({ fire: true });
advanceField(field);
assert.equal(enemy.hp, 64);
assert(shooter.stamina < 90);

const stash = field.loot.find(item => item.type === "long");
Object.assign(shooter, { x: stash.x, z: stash.z, slot: 0 });
shooter.inventory[0].ammo = 1;
shooter.input = cleanInput({ loot: true });
advanceField(field);
assert.equal(shooter.inventory[3].type, "long");
shooter.inventory[4] = { type: "med", count: 1 };
field.loot.push({ id: field.nextLoot++, x: shooter.x, z: shooter.z, type: "pocket", ammo: 4 });
advanceField(field);
assert(!shooter.inventory.some(item => item?.type === "pocket"), "full inventory preserves its five items");
shooter.input = cleanInput({ drop: true });
advanceField(field);
assert.equal(shooter.inventory[0], null);
assert.equal(field.loot.find(item => item.type === "tanegashima" && item.x === shooter.x && item.z === shooter.z).ammo, 1);
shooter.hp = 33;
shooter.input = cleanInput({ use: true });
advanceField(field);
assert.equal(shooter.hp, 75);
assert.equal(shooter.inventory[4], null);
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
function connect(i, mode) {
  const socket = new Socket();
  const peer = hub.attach(socket);
  assert.equal(socket.last("hello").protocol, FIELD_PROTOCOL);
  socket.emit({ type: "join", name: "隊員" + i, protocol: FIELD_PROTOCOL, mode });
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

const roomHost = connect(0, "rooms");
roomHost.socket.emit({ type: "create-room", stage: "bamboo", mode: "skirmish", limit: 17 });
assert.equal(roomHost.socket.last("room-error").reason, "settings");
roomHost.socket.emit({ type: "create-room", stage: "bamboo", mode: "skirmish", limit: ROOM_LIMIT });
const room = roomHost.socket.last("room").room;
assert.equal(room.name, "隊員0のルーム");
roomHost.socket.emit({ type: "start-room" });
assert.equal(roomHost.socket.last("room-error").reason, "cannot-start");
const guests = Array.from({ length: ROOM_LIMIT - 1 }, (_, i) => connect(i + 1, "rooms"));
for (const { socket } of guests) {
  assert.equal(socket.last("room-list").rooms[0].name, "隊員0のルーム");
  socket.emit({ type: "join-room", roomId: room.id });
}
const visitor = connect(17, "rooms");
visitor.socket.emit({ type: "join-room", roomId: room.id });
assert.equal(visitor.socket.last("room-error").reason, "room-unavailable");
guests[0].socket.emit({ type: "start-room" });
assert.equal(guests[0].socket.last("room-error").reason, "cannot-start");
roomHost.socket.emit({ type: "start-room" });
const round = roomHost.socket.last("start").state;
assert.equal(round.fighters.length, ROOM_LIMIT);
assert.equal(round.stage, "bamboo");
assert.equal(round.mode, "skirmish");
assert(round.fighters.every(fighter => !fighter.bot && fighter.inventory.length === INVENTORY_SIZE));
assert(round.loot.filter(item => WEAPONS[item.type]).length > fieldSnapshot(createField([human(0), human(1)], fixed, {
  stage: "bamboo", mode: "skirmish", fill: false
})).loot.filter(item => WEAPONS[item.type]).length);
assert.notEqual(STAGES.bamboo.cover.length, STAGES.castle.cover.length);
const current = roomHost.peer.match.field;
current.time = 4;
current.fighters[0].alive = false;
current.fighters[0].respawnAt = 4;
now += STEP * 1000;
hub.tick();
assert(current.fighters[0].alive && current.fighters[0].hp === 100);
assert(current.events.some(event => event.type === "respawn"));
current.time = 150;
now += STEP * 1000;
hub.tick();
assert.equal(roomHost.socket.last("room").room.active, false);
roomHost.socket.emit({ type: "leave-room" });
assert.equal(guests[0].socket.last("room").room.name, "隊員1のルーム");
for (const { socket } of [roomHost, ...guests, visitor]) socket.close();
assert.equal(hub.rooms.size, 0);

const status = await fieldRequest(new Request("https://worker.example/play/field/status", {
  headers: { Origin: "https://historykids.github.io" }
}), { SENGOKU_FIELD: {} }, (body, status = 200) => Response.json(body, { status }));
assert.deepEqual(await status.json(), { protocol: FIELD_PROTOCOL, available: true, capacity: 4, roomCapacity: ROOM_LIMIT });
console.log("Sengoku Field passed: 10 weapons, movement and cover, combat, five-slot inventory, ammunition, CPU queue, and public rooms with 16 actual players.");
