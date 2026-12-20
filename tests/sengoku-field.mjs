import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  ARMOR, FIELD_PROTOCOL, MAX_FIGHTERS, MAX_HEALTH, MAX_PRACTICE_BOTS, ROOM_LIMIT, INVENTORY_SIZE, STEP, WEAPONS, createField, cleanInput,
  advanceField, canTake, fieldSnapshot, fieldViewClear, interpolateView, leaveField, moveFighter, nearestLoot, reserveAmmo, safeZone
} from "../assets/ui/sengoku-field-rules.mjs";
import { STAGES, riverX } from "../assets/ui/sengoku-field-stages.mjs";
import { FIELD_WAIT, SengokuField, fieldRequest } from "../server/ranking-api/sengoku-field.mjs";

const human = index => ({ id: "p" + index, name: "武将" + index, bot: false });
const fixed = () => .5;
const emptyBag = fighter => Array.isArray(fighter.inventory) && fighter.inventory.length === INVENTORY_SIZE
  && fighter.inventory.every(item => item === null);
const nearGun = (fighter, loot) => loot.some(item => !item.used && WEAPONS[item.type]?.kind === 0
  && Math.hypot(fighter.x - item.x, fighter.z - item.z) < 11);
const position = ({ x, z }) => x + "," + z;
assert.equal(MAX_FIGHTERS, 4);
assert.equal(ROOM_LIMIT, 16);
assert.equal(INVENTORY_SIZE, 5);
assert.equal(MAX_HEALTH, 200);
assert.equal(Object.values(WEAPONS).filter(weapon => weapon.kind === 0).length, 5);
assert.equal(WEAPONS.marksman, undefined);
assert.equal(Object.values(WEAPONS).filter(weapon => weapon.kind === 1).length, 5);
assert(safeZone(110).radius < safeZone(63).radius);
assert.equal(safeZone(-3).next.seconds, 26);
assert.equal(safeZone(25).next.radius, safeZone(26).radius);
assert.equal(safeZone(26).next.seconds, 27);
assert.equal(safeZone(218).next, null);
assert.equal(safeZone(26, STAGES.bamboo).radius, 200 * STAGES.bamboo.size / 480);
assert.equal(cleanInput({ x: 1000, slot: 8, hp: 500, fire: "on" }).x, 1);
assert.equal(cleanInput({ x: 1000, slot: 8, hp: 500, fire: "on" }).fire, false);
assert.equal(cleanInput({ x: 1000, slot: 8, hp: 500, fire: "on" }).slot, null);
const slider = createField([human(0)], fixed).fighters[0];
moveFighter(slider, cleanInput({ z: 1, sprint: true, crouch: true }), STEP);
assert(slider.slide > .5 && slider.stamina < 80);
moveFighter(slider, cleanInput({ z: 1 }), STEP);
assert.equal(slider.slide, 0);
const runner = createField([human(0)], fixed).fighters[0];
const dash = cleanInput({ z: 1, sprint: true });
const walk = cleanInput({ z: 1 });
for (let i = 0; i < 140; i++) moveFighter(runner, dash, STEP);
assert.equal(runner.stamina, 0);
assert.equal(runner.sprintExhausted, true);
moveFighter(runner, walk, STEP);
const recovered = runner.stamina;
assert(recovered > 0);
for (let i = 0; i < 20; i++) moveFighter(runner, dash, STEP);
assert.equal(runner.stamina, recovered, "holding dash cannot recover or repeatedly restart sprint");
for (let i = 0; i < 35; i++) moveFighter(runner, walk, STEP);
assert(runner.stamina >= 25);
assert.equal(runner.sprintExhausted, false);
const charged = runner.stamina;
moveFighter(runner, dash, STEP);
assert(runner.stamina < charged);
const framing = interpolateView({ x: 0, y: 0, z: 0, yaw: Math.PI - .12, pitch: 0, crouch: false },
  { x: 2, y: 1, z: 3, yaw: -Math.PI + .12, pitch: .4, crouch: true }, .5);
assert(Math.abs(Math.abs(framing.yaw) - Math.PI) < 1e-6);
assert.equal(framing.x, 1);
assert.equal(framing.eyeHeight, 1.5);

const field = createField([0, 1, 2, 3].map(human), fixed);
const [shooter, enemy, spare, reserve] = field.fighters;
assert.equal(field.time, -3);
assert(field.fighters.every(emptyBag));
assert(fieldSnapshot(field).fighters.every(emptyBag));
for (const stage of Object.keys(STAGES)) {
  const originalSpawns = STAGES[stage].spawns.map(point => point.join(","));
  const early = createField([human(0)], () => .02, { stage }).fighters[0];
  const late = createField([human(0)], () => .98, { stage }).fighters[0];
  assert.equal(position(early), originalSpawns[0]);
  assert.equal(position(late), originalSpawns.at(-1));
  const fullRoom = createField(Array.from({ length: ROOM_LIMIT }, (_, i) => human(i)), fixed, { stage });
  assert.equal(new Set(fullRoom.fighters.map(position)).size, ROOM_LIMIT);
  assert(fullRoom.fighters.every(fighter => emptyBag(fighter) && nearGun(fighter, fullRoom.loot)));
  assert(fullRoom.fighters.every(fighter => fighter.armor === null));
  assert(!fullRoom.fighters.some(fighter => position(fighter) === STAGES[stage].extraSpawn.join(",")));
  assert.deepEqual([...new Set(fullRoom.loot.filter(item => ARMOR[item.type]).map(item => item.type))].sort(), Object.keys(ARMOR));
  assert(fullRoom.loot.every(item => item.type !== "marksman" && item.gun !== "marksman"));
  assert.deepEqual(STAGES[stage].spawns.map(point => point.join(",")), originalSpawns);
  const shelters = STAGES[stage].props.filter(prop => prop.kind === "shelter");
  assert.equal(shelters.length, 8);
  const hut = shelters[0];
  const scout = { ...early, x: hut.x, z: hut.z + hut.depth / 2 + 2 };
  for (let i = 0; i < 25; i++) moveFighter(scout, cleanInput({ z: 1 }), STEP, STAGES[stage]);
  assert(Math.abs(scout.x - hut.x) < .1 && scout.z < hut.z + 1 && scout.z > hut.z - hut.depth / 2,
    "the shelter entrance is open and the back wall stops movement");
  assert(shelters.every(prop => Math.abs(prop.x - riverX(prop.z, STAGES[stage])) > 15));
  const practice = createField([human(0)], fixed, { stage, botCount: MAX_PRACTICE_BOTS });
  assert.equal(practice.fighters.filter(fighter => fighter.bot).length, 16);
  assert.equal(new Set(practice.fighters.map(position)).size, 17);
  assert.equal(new Set(practice.fighters.map(fighter => fighter.name)).size, 17);
  assert(practice.fighters.every(fighter => emptyBag(fighter) && nearGun(fighter, practice.loot)));
  const startZone = safeZone(0, STAGES[stage]);
  const [x, z] = STAGES[stage].extraSpawn;
  assert(Math.hypot(x - startZone.x, z - startZone.z) < startZone.radius);
}
assert.equal(createField([human(0)], fixed, { botCount: 1 }).fighters.length, 2);
assert.equal(createField([human(0)], fixed, { botCount: 99 }).fighters.length, 17);

const viewOrigin = { x: -23, y: 1, z: 15 }, viewTarget = { x: -23, y: 1, z: 1 };
const viewWall = { x: -23, z: 8, width: 4, depth: 1, y: -1, top: 2.5 };
assert(fieldViewClear({ ...STAGES.castle, cover: [] }, viewOrigin, viewTarget));
assert(!fieldViewClear({ ...STAGES.castle, cover: [viewWall] }, viewOrigin, viewTarget));
field.time = 1;
field.loot = [];
Object.assign(shooter, { x: -23, z: 16 });
Object.assign(enemy, { x: -23, z: 4 });
shooter.input = cleanInput({ fire: true });
advanceField(field);
assert(emptyBag(shooter));
assert.equal(enemy.hp, MAX_HEALTH);
assert(!field.events.some(event => event.type === "fire" || event.type === "hit"));
field.loot.push({ id: field.nextLoot++, x: shooter.x, z: shooter.z, type: "tanegashima", ammo: 3 });
shooter.input = cleanInput();
advanceField(field);
assert.equal(shooter.inventory[0].type, "tanegashima");
assert.equal(shooter.slot, 0);
shooter.input = cleanInput({ fire: true });
advanceField(field);
assert.equal(shooter.inventory[0].ammo, 2);
assert(enemy.hp < MAX_HEALTH && enemy.hp > 100);
assert.equal(enemy.armor, null);
assert(field.events.some(event => event.type === "hit" && event.from === shooter.id && event.to === enemy.id && event.damage > 0));
shooter.inventory[1] = { type: "uchigatana" };
shooter.input = cleanInput({ reload: true });
advanceField(field);
assert.equal(shooter.reloadAt, 0, "no reload without picked-up rounds");
field.loot.push({ id: field.nextLoot++, x: shooter.x, z: shooter.z, type: "ammo", gun: "tanegashima", count: 9 });
shooter.input = cleanInput();
advanceField(field);
assert.equal(reserveAmmo(shooter), 9);
assert.equal(shooter.inventory[2], null);
shooter.input = cleanInput({ reload: true });
advanceField(field);
assert(shooter.reloadAt > field.time);
while (shooter.reloadAt) advanceField(field);
assert.equal(shooter.inventory[0].ammo, 3);
assert.equal(reserveAmmo(shooter), 8);

const ammoFirst = createField([human(0), human(1)], fixed, { fill: false });
const [collector] = ammoFirst.fighters;
ammoFirst.time = 1;
ammoFirst.loot = [{ id: 0, x: collector.x, z: collector.z, type: "ammo", gun: "long", count: 9 }];
collector.input = cleanInput();
advanceField(ammoFirst);
assert(emptyBag(collector));
assert.equal(reserveAmmo(collector, "long"), 9);
assert.equal(reserveAmmo(collector, "pocket"), 0);
ammoFirst.loot.push({ id: 1, x: collector.x, z: collector.z, type: "long", ammo: 1 });
advanceField(ammoFirst);
assert.equal(collector.slot, 0);
assert.equal(collector.inventory[collector.slot].type, "long");
assert.equal(reserveAmmo(collector), 9);
assert.equal(fieldSnapshot(ammoFirst).fighters[0].ammoReserve.long, 9);

const acrossWall = createField([human(0), human(1)], fixed, { fill: false });
const [walker] = acrossWall.fighters;
acrossWall.time = 1;
acrossWall.stage = { ...STAGES.castle, cover: [{ ...viewWall, top: 5 }] };
acrossWall.loot = [{ id: 0, x: -23, z: 7, type: "bandage", count: 2 }];
Object.assign(walker, { x: -23, z: 10 });
advanceField(acrossWall);
assert(emptyBag(walker), "nearby loot behind a wall is not collected");
walker.z = 7.3;
advanceField(acrossWall);
assert.deepEqual(walker.inventory[0], { type: "bandage", count: 2 });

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
assert.equal(enemy.hp, 73);
assert(shooter.stamina < 90);

const withArmor = createField([human(0), human(1)], fixed, { fill: false });
const [attacker, guarded] = withArmor.fighters;
withArmor.time = 1;
withArmor.loot = [];
Object.assign(attacker, { x: -23, z: 25, input: cleanInput() });
Object.assign(guarded, { x: -23, z: 13.7, input: cleanInput() });
guarded.inventory.fill({ type: "med", count: 1 });
function addArmor(type) {
  const id = withArmor.nextLoot++;
  withArmor.loot.push({ id, type, x: guarded.x, z: guarded.z });
  return id;
}
addArmor("armor1");
advanceField(withArmor);
assert.equal(guarded.armor, "armor1");
assert(guarded.inventory.every(item => item.type === "med"), "armor can be equipped with a full inventory");
const upgrade = addArmor("armor4");
advanceField(withArmor);
assert.equal(guarded.armor, "armor1", "armor already equipped is only replaced by an exchange");
guarded.input = cleanInput({ loot: true, lootId: upgrade });
advanceField(withArmor);
assert.equal(guarded.armor, "armor4");
assert.equal(fieldSnapshot(withArmor).fighters[1].armor, "armor4");
assert(withArmor.loot.some(item => item.type === "armor1"));
assert(withArmor.events.some(entry => entry.type === "equip" && entry.item === "armor4" && entry.previous === "armor1"));
addArmor("armor2");
assert.equal(canTake(guarded, { type: "armor2" }), false);
assert.equal(nearestLoot(withArmor, guarded), null);
guarded.input = cleanInput();
advanceField(withArmor);
assert.equal(guarded.armor, "armor4");
attacker.z = 16;
attacker.inventory[0] = { type: "uchigatana" };
attacker.input = cleanInput({ fire: true });
advanceField(withArmor);
assert(Math.abs(guarded.hp - (MAX_HEALTH - 27 * .66)) < .001);
assert(withArmor.events.some(entry => entry.type === "hit" && entry.damage === 18 && entry.to === guarded.id));
leaveField(withArmor, guarded.id);
assert(withArmor.loot.some(item => item.type === "armor4"), "defeated players drop their equipment");

const lootRound = createField([human(0), human(1)], fixed, { fill: false, mode: "skirmish" });
const [looter, defeated] = lootRound.fighters;
lootRound.time = 1;
lootRound.loot = [];
const defeatedItems = [
  { type: "pocket", ammo: 2 }, { type: "wakizashi" }, { type: "med", count: 2 },
  { type: "grenade", count: 3 }, { type: "elixir", count: 2 },
  { type: "ammo", gun: "pocket", count: 17 }, { type: "ammo", gun: "long", count: 9 }, { type: "armor2" }
];
Object.assign(looter, { x: -23, z: 16, input: cleanInput({ fire: true }) });
looter.inventory[0] = { type: "uchigatana" };
Object.assign(defeated, { x: -23, z: 13.7, hp: 15, inventory: defeatedItems.slice(0, 5),
  armor: "armor2", ammoReserve: { pocket: 17, long: 9, thunder: 0 } });
advanceField(lootRound);
assert.equal(looter.kills, 1);
assert.equal(defeated.alive, false);
assert(emptyBag(defeated));
assert.deepEqual(defeated.ammoReserve, {});
assert.equal(defeated.armor, null);
const dropped = fieldSnapshot(lootRound).loot;
assert.deepEqual(dropped.map(({ id, x, z, blockedFor, blockedUntil, ...item }) => item), defeatedItems);
assert.equal(new Set(dropped.map(position)).size, defeatedItems.length);
assert(dropped.every(item => Math.hypot(item.x - defeated.x, item.z - defeated.z) < 3.5));
assert(lootRound.events.some(entry => entry.type === "down" && entry.to === defeated.id && entry.dropped === defeatedItems.length));

Object.assign(looter, { x: dropped[0].x, z: dropped[0].z, input: cleanInput() });
advanceField(lootRound);
assert.deepEqual(looter.inventory[1], { type: "pocket", ammo: 2 }, "the looted gun retains its loaded rounds");
Object.assign(looter, { x: dropped[6].x, z: dropped[6].z });
advanceField(lootRound);
assert.equal(reserveAmmo(looter, "long"), 9, "the looter can pick up a caliber the defeated fighter had no gun for");
looter.z = 30;
const uncollected = dropped.slice(1).filter(item => item.id !== dropped[6].id).map(item => item.id);
while (!defeated.alive) advanceField(lootRound);
assert(emptyBag(defeated) && defeated.armor === null && Object.keys(defeated.ammoReserve).length === 0);
assert.deepEqual(lootRound.loot.filter(item => uncollected.includes(item.id)).map(item => item.id), uncollected,
  "respawning preserves the original drop without duplicating it");

Object.assign(shooter, { x: -23, z: 16, slot: 0 });
Object.assign(enemy, { x: -23, z: 25 });
field.loot.push({ id: field.nextLoot++, x: shooter.x, z: shooter.z, type: "long", ammo: 1 });
shooter.inventory[0].ammo = 1;
shooter.input = cleanInput();
advanceField(field);
assert.equal(shooter.inventory[2].type, "long");
shooter.inventory[3] = { type: "grenade", count: 1 };
shooter.inventory[4] = { type: "med", count: 1 };
field.loot.push({ id: field.nextLoot++, x: shooter.x, z: shooter.z, type: "ammo", gun: "pocket", count: 9 });
advanceField(field);
assert.equal(shooter.inventory[0].type, "tanegashima");
assert.equal(reserveAmmo(shooter), 8);
assert.equal(reserveAmmo(shooter, "pocket"), 9);
field.loot.push({ id: field.nextLoot++, x: shooter.x, z: shooter.z, type: "long", ammo: 2 });
advanceField(field);
assert.equal(shooter.inventory[0].type, "tanegashima");
assert.equal(reserveAmmo(shooter, "long"), 2);
const pocket = { id: field.nextLoot++, x: shooter.x, z: shooter.z, type: "pocket", ammo: 4 };
const sword = { id: field.nextLoot++, x: shooter.x + .3, z: shooter.z, type: "tachi" };
field.loot.push(pocket, sword);
advanceField(field);
assert.equal(shooter.inventory[0].type, "tanegashima", "a full bag cannot automatically replace the current weapon");
assert(!pocket.used);
shooter.input = cleanInput({ loot: true, lootId: sword.id });
advanceField(field);
assert.equal(shooter.inventory[0].type, "tachi", "the button exchanges the named item even with a closer option");
shooter.input = cleanInput({ loot: true, lootId: sword.id });
advanceField(field);
assert.equal(shooter.inventory[0].type, "tachi", "a stale request cannot exchange a different item");
shooter.input = cleanInput({ loot: true, lootId: pocket.id });
advanceField(field);
assert.equal(shooter.inventory[0].type, "pocket");
assert.equal(reserveAmmo(shooter), 9);
assert.equal(shooter.inventory.length, INVENTORY_SIZE);
const swapped = field.loot.find(item => item.type === "tanegashima" && item.blockedFor === shooter.id);
assert.equal(swapped.ammo, 1, "quick swaps retain the dropped gun's loaded ammo");
assert.equal(swapped.blockedFor, shooter.id);
assert(fieldSnapshot(field).events.some(entry => entry.type === "swap"));
shooter.input = cleanInput();
advanceField(field);
assert.equal(shooter.inventory[0].type, "pocket", "the swap does not immediately pick up the dropped gun");
shooter.input = cleanInput({ drop: true });
advanceField(field);
assert.equal(shooter.inventory[0], null);
shooter.input = cleanInput();
for (let i = 0; i < 16; i++) advanceField(field);
assert.equal(shooter.inventory[0], null, "dropping an item does not immediately reclaim it");
shooter.z = 21;
advanceField(field);
Object.assign(shooter, { x: sword.x, z: 16 });
advanceField(field);
assert.equal(shooter.inventory[0]?.type, "tanegashima", "walking away and returning can reclaim a dropped item");
shooter.z = 21;
shooter.hp = 33;
shooter.input = cleanInput({ use: true });
advanceField(field);
assert.equal(shooter.hp, 33);
assert.equal(shooter.healing.type, "med");
shooter.input = cleanInput();
while (shooter.healing) advanceField(field);
assert.equal(shooter.hp, 75);
assert.equal(shooter.inventory[4], null);
shooter.inventory[4] = { type: "elixir", count: 1 };
shooter.input = cleanInput({ use: true });
advanceField(field);
assert.equal(shooter.healing.type, "elixir");
shooter.input = cleanInput({ slot: 4 });
advanceField(field);
assert.equal(shooter.hp, 75);
assert.equal(shooter.inventory[4].count, 1, "cancelled recovery does not consume an item");
shooter.input = cleanInput({ trigger: true });
advanceField(field);
shooter.input = cleanInput();
while (shooter.healing) advanceField(field);
assert.equal(shooter.hp, 155);
shooter.hp = 182;
shooter.inventory[4] = { type: "med", count: 2 };
shooter.input = cleanInput({ use: true });
advanceField(field);
shooter.input = cleanInput();
while (shooter.healing) advanceField(field);
assert.equal(shooter.hp, MAX_HEALTH);
shooter.input = cleanInput({ use: true });
advanceField(field);
assert.equal(shooter.healing, null);
assert.equal(shooter.inventory[4].count, 1);
assert(Object.values(fieldSnapshot(field).fighters[0]).every(value => typeof value !== "function"));

const beforeZone = spare.hp;
Object.assign(spare, { x: 225, z: 225 });
advanceField(field);
assert(spare.hp < beforeZone);
assert.equal(reserve.alive, true);

const grenadeField = createField([0, 1, 2, 3].map(human), fixed);
const [thrower, blastTarget] = grenadeField.fighters;
grenadeField.time = 1;
Object.assign(thrower, { x: -22, z: 16, slot: 2 });
thrower.inventory[2] = { type: "grenade", count: 2 };
thrower.input = cleanInput({ trigger: true });
advanceField(grenadeField);
assert.equal(thrower.inventory[2].count, 1);
assert.equal(grenadeField.grenades.length, 1);
const { end } = grenadeField.grenades[0];
Object.assign(blastTarget, { x: end.x, z: end.z, hp: 40 });
const protectedTarget = grenadeField.fighters[2];
Object.assign(protectedTarget, { x: end.x, z: end.z, armor: "armor3" });
thrower.input = cleanInput();
while (grenadeField.grenades.length) advanceField(grenadeField);
assert.equal(thrower.kills, 1);
assert.equal(blastTarget.alive, false);
assert.equal(protectedTarget.hp, MAX_HEALTH - 37, "armor also reduces explosive damage");
assert(grenadeField.events.some(entry => entry.type === "blast"));
assert(grenadeField.events.some(entry => entry.type === "hit" && entry.to === blastTarget.id && entry.damage === 50));
assert(fieldSnapshot(grenadeField, false, grenadeField.serial).events.length === 0);

const behindWall = grenadeField.fighters[2];
Object.assign(thrower, { x: -115, z: -133, firedAt: -10, hp: 100 });
Object.assign(behindWall, { x: -106, z: -133, hp: 100 });
thrower.input = cleanInput({ trigger: true, yaw: Math.PI / 2 });
advanceField(grenadeField);
thrower.input = cleanInput();
while (grenadeField.grenades.length) advanceField(grenadeField);
assert.equal(behindWall.hp, 100, "the castle wall blocks blast damage");

function cpuDuel(gap, cover = []) {
  const duel = createField([human(0), { ...human(1), bot: true }], fixed, { fill: false });
  const [target, cpu] = duel.fighters;
  duel.time = 2;
  duel.stage = { ...STAGES.castle, hills: [], cover };
  duel.loot = [];
  Object.assign(cpu, { x: -23, z: 16, yaw: 0 });
  Object.assign(target, { x: -23, z: 16 - gap });
  return { duel, target, cpu };
}

const emptyGun = cpuDuel(11);
emptyGun.cpu.inventory[0] = { type: "tanegashima", ammo: 0 };
emptyGun.cpu.inventory[1] = { type: "uchigatana" };
advanceField(emptyGun.duel);
assert.equal(emptyGun.cpu.slot, 1, "a CPU draws its sword on running out of shots");
for (let i = 0; i < 30 && emptyGun.target.hp === MAX_HEALTH; i++) advanceField(emptyGun.duel);
assert(emptyGun.target.hp < MAX_HEALTH, "the CPU closes to sword range and lands a hit");

const spareGun = cpuDuel(24);
spareGun.cpu.inventory[0] = { type: "tanegashima", ammo: 0 };
spareGun.cpu.inventory[1] = { type: "volley", ammo: 2 };
spareGun.cpu.inventory[2] = { type: "uchigatana" };
advanceField(spareGun.duel);
assert.equal(spareGun.cpu.slot, 1, "a CPU keeps fighting at range with another loaded gun");

const reloadDuel = cpuDuel(24);
reloadDuel.cpu.inventory[0] = { type: "tanegashima", ammo: 0 };
reloadDuel.cpu.inventory[1] = { type: "uchigatana" };
reloadDuel.cpu.ammoReserve.tanegashima = 3;
advanceField(reloadDuel.duel);
assert(reloadDuel.cpu.reloadAt > reloadDuel.duel.time, "a CPU reloads before shooting when the enemy is farther away");
while (reloadDuel.cpu.reloadAt) advanceField(reloadDuel.duel);
assert(reloadDuel.cpu.inventory[0].ammo > 0);
Object.assign(reloadDuel.target, { x: reloadDuel.cpu.x, z: reloadDuel.cpu.z - 2 });
advanceField(reloadDuel.duel);
assert.equal(reloadDuel.cpu.slot, 1, "with a loaded gun, the CPU can still choose a sword at close range");

const supplies = cpuDuel(36);
supplies.cpu.inventory[0] = { type: "tanegashima", ammo: 1 };
supplies.duel.loot.push(
  { x: -23, z: 16, type: "ammo", gun: "thunder", count: 9 },
  { x: -23, z: 14, type: "wakizashi" }
);
advanceField(supplies.duel);
assert.equal(supplies.cpu.inventory[1]?.type, "wakizashi", "prefer a backup blade to ammunition for another gun");
assert.equal(reserveAmmo(supplies.cpu, "thunder"), 0);

const shelter = cpuDuel(16, [{ x: -23, z: 8, width: 6, depth: 2, y: -2, top: 3 }]);
shelter.cpu.hp = 105;
shelter.cpu.inventory[0] = { type: "uchigatana" };
shelter.cpu.inventory[1] = { type: "med", count: 1 };
advanceField(shelter.duel);
assert.equal(shelter.cpu.healing?.type, "med", "the CPU uses medicine while in cover");
for (let i = 0; i < 120 && shelter.target.hp === MAX_HEALTH; i++) advanceField(shelter.duel);
assert(shelter.target.hp < MAX_HEALTH, "the CPU moves around the wall to reach the opponent");

function cpuAccuracy(gap) {
  const { duel, target, cpu } = cpuDuel(gap);
  let seed = 2754;
  duel.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  cpu.botDecision = 100;
  let hits = 0;
  for (let i = 0; i < 100; i++) {
    Object.assign(cpu, { x: -23, z: 16, yaw: 0, pitch: 0, firedAt: -Infinity });
    cpu.inventory[0] = { type: "tanegashima", ammo: 1 };
    target.hp = MAX_HEALTH;
    advanceField(duel);
    assert.equal(cpu.inventory[0].ammo, 0);
    if (target.hp < MAX_HEALTH) hits++;
  }
  return hits;
}
const nearHits = cpuAccuracy(10);
const farHits = cpuAccuracy(32);
assert(farHits >= 4 && farHits <= 35 && nearHits >= farHits + 25 && nearHits < 95,
  `CPU aim should miss regularly even with a stationary target, especially at range (${nearHits}/100, ${farHits}/100)`);

const cpuRound = createField([human(0)], fixed);
for (let i = 0; i < 4500 && !cpuRound.ended; i++) {
  const before = cpuRound.fighters.map(peer => peer.yaw);
  advanceField(cpuRound);
  for (const [index, peer] of cpuRound.fighters.entries()) {
    const delta = peer.yaw - before[index];
    if (peer.bot) assert(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) <= 3.8 * STEP + 1e-8);
  }
}
assert(cpuRound.ended);
assert(cpuRound.events.some(event => event.type === "down"));
assert.equal(new Set(fieldSnapshot(cpuRound).standings).size, MAX_FIGHTERS);

const survival = createField([0, 1, 2, 3].map(human), fixed, { fill: false });
leaveField(survival, "p1");
leaveField(survival, "p3");
leaveField(survival, "p0");
survival.time = 1;
advanceField(survival);
assert.equal(survival.winner, "p2");
const finalWithoutEvents = fieldSnapshot(survival, false, survival.serial);
assert.deepEqual(finalWithoutEvents.events, []);
assert.deepEqual(finalWithoutEvents.standings, ["p2", "p0", "p3", "p1"]);

const timeLimit = createField([0, 1, 2, 3].map(human), fixed, { fill: false });
timeLimit.time = 218;
Object.assign(timeLimit.fighters[0], { hp: 45, kills: 4 });
Object.assign(timeLimit.fighters[1], { hp: 85, kills: 2 });
Object.assign(timeLimit.fighters[2], { hp: 85, kills: 5 });
Object.assign(timeLimit.fighters[3], { hp: 30, kills: 5 });
advanceField(timeLimit);
assert.equal(timeLimit.winner, "p2");
assert.deepEqual(fieldSnapshot(timeLimit).standings, ["p2", "p1", "p0", "p3"]);
assert(timeLimit.events.some(entry => entry.type === "down" && entry.to === "p1" && entry.place === 2));

const skirmish = createField([0, 1, 2, 3].map(human), fixed, { fill: false, mode: "skirmish" });
skirmish.time = 150;
Object.assign(skirmish.fighters[0], { kills: 2, hp: 60 });
Object.assign(skirmish.fighters[1], { kills: 2, hp: 80 });
Object.assign(skirmish.fighters[2], { kills: 1 });
Object.assign(skirmish.fighters[3], { kills: 5 });
leaveField(skirmish, "p3");
advanceField(skirmish);
assert.equal(skirmish.winner, "p1");
assert.deepEqual(fieldSnapshot(skirmish).standings, ["p1", "p0", "p2"]);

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
const db = new DatabaseSync(":memory:");
const storage = { storage: { sql: { exec(query, ...args) {
  const statement = db.prepare(query);
  if (query.startsWith("SELECT")) return { toArray: () => statement.all(...args) };
  statement.run(...args);
} } } };
const tokenFor = i => (i + 1).toString(16).padStart(32, "0");
const hub = new SengokuField(storage, { clock: () => now, automatic: false });
function connect(i, mode) {
  const socket = new Socket();
  const peer = hub.attach(socket);
  assert.equal(socket.last("hello").protocol, FIELD_PROTOCOL);
  socket.emit({ type: "join", name: "隊員" + i, protocol: FIELD_PROTOCOL, mode, token: tokenFor(i) });
  return { peer, socket };
}
const first = connect(0);
assert.equal(first.socket.last("queue").count, 1);
assert.equal(first.socket.last("queue").rating, 1500);
assert.equal(first.socket.last("queue").seconds, null);
assert.equal(connect(0).socket.last("error").code, "ranked-player");
const group = [first, connect(1), connect(2), connect(3)];
for (const { socket } of group) {
  assert.equal(socket.last("start").state.fighters.length, 4);
  assert(socket.last("start").state.fighters.every(fighter => !fighter.bot && emptyBag(fighter)));
}
const fifth = connect(4);
assert.equal(fifth.socket.last("queue").count, 1);
assert.equal(fifth.socket.last("start"), undefined);
now += FIELD_WAIT;
hub.tick();
assert.equal(fifth.socket.last("start"), undefined, "rated play requires a real opponent");
const sixth = connect(5);
assert.equal(fifth.socket.last("start").state.fighters.filter(fighter => fighter.bot).length, 2);
assert(fifth.socket.last("start").state.fighters.every(emptyBag));
assert.notEqual(fifth.peer.match, first.peer.match);
first.socket.emit({ type: "input", actions: { z: 900, hp: 0, ammo: 999, fire: true } });
assert.equal(first.peer.fighter.input.z, 1);
assert.equal(first.peer.fighter.hp, MAX_HEALTH);
let ticks = 0;
while (ticks++ < 70) { now += STEP * 1000; hub.tick(); }
assert(group[0].socket.last("state")?.state.time >= 0);
const quickMatch = first.peer.match;
quickMatch.phase = 0;
quickMatch.field.loot = [];
Object.assign(first.peer.fighter, { x: -23, z: 16 });
Object.assign(group[1].peer.fighter, { x: -23, z: 4 });
first.peer.fighter.inventory[0] = { type: "tanegashima", ammo: 3 };
first.socket.emit({ type: "input", seq: 1, actions: { yaw: 0, trigger: true } });
now += STEP * 1000;
hub.tick();
assert(first.socket.last("state").state.events.some(entry => entry.type === "hit" && entry.to === group[1].peer.fighter.id),
  "a confirmed hit is sent on the tick it occurs");
assert.equal(first.socket.last("state").ack, 1);
assert.equal(group[1].socket.last("state").ack, 0, "acknowledgement belongs to the receiving player");
first.socket.emit({ type: "input", seq: 2, actions: { slot: 1, trigger: true } });
first.socket.emit({ type: "input", seq: 3, actions: { x: .5 } });
first.socket.emit({ type: "input", seq: 2, actions: { x: -1 } });
assert.equal(first.peer.fighter.input.x, .5);
now += STEP * 1000;
hub.tick();
assert.equal(first.peer.fighter.slot, 1, "a new movement packet cannot discard a pending button press");
assert.equal(first.peer.fighter.input.trigger, false);
assert.equal(first.socket.last("state").ack, 3);
const onlinePlayer = first.peer.fighter;
const rounds = { id: quickMatch.field.nextLoot++, type: "ammo", gun: "tanegashima", count: 5, x: onlinePlayer.x, z: onlinePlayer.z };
quickMatch.field.loot.push(rounds);
now += STEP * 1000;
hub.tick();
assert.equal(reserveAmmo(onlinePlayer, "tanegashima"), 5, "an online match collects ammo without a pickup packet");
onlinePlayer.inventory = [{ type: "tanegashima", ammo: 1 }, { type: "tachi" }, { type: "med", count: 1 },
  { type: "grenade", count: 1 }, { type: "bandage", count: 1 }];
const onlineSword = { id: quickMatch.field.nextLoot++, type: "nodachi", x: onlinePlayer.x, z: onlinePlayer.z };
quickMatch.field.loot.push(onlineSword);
first.socket.emit({ type: "input", seq: 4, actions: { loot: true, lootId: onlineSword.id } });
first.socket.emit({ type: "input", seq: 5, actions: {} });
now += STEP * 1000;
hub.tick();
assert.equal(onlinePlayer.inventory[1]?.type, "nodachi", "the server retains the specific exchange across movement packets");
assert.equal(onlinePlayer.input.lootId, null);
assert.equal(onlinePlayer.input.loot, false);
first.socket.close();
assert.equal(group[1].peer.match.field.fighters[0].alive, false);
assert.equal(connect(0).socket.last("error").code, "ranked-player", "a player cannot start a second rated match before settlement");
for (const [index, { peer }] of group.slice(1).entries()) peer.fighter.hp = 90 - index * 20;
quickMatch.field.time = 218;
now += STEP * 1000;
hub.tick();
assert.equal(group[1].socket.last("state").rating.change, 16);
assert.equal(group[2].socket.last("state").rating.change, 5);
assert.equal(group[3].socket.last("state").rating.change, -5);
assert.equal(hub.ratingBoard().player(tokenFor(0)).rating, 1484);
assert.equal(hub.ratingBoard().player(tokenFor(1)).wins, 1);
assert.equal(hub.ratingBoard().player(tokenFor(4)).games, 0);
for (const { socket } of [...group, fifth, sixth]) socket.close();
assert.equal(hub.peers.size, 0);
assert.equal(hub.matches.size, 0);
assert.equal(hub.ratingTokens.size, 0);

const persisted = new SengokuField(storage, { automatic: false });
const boardURL = "https://worker.example/play/field/ratings";
const board = await fieldRequest(new Request(boardURL, {
  headers: { Origin: "https://historykids.github.io", Authorization: "Bearer " + tokenFor(0) }
}), { SENGOKU_FIELD: { idFromName: name => name, get: () => persisted } },
(body, status = 200) => Response.json(body, { status }));
assert.deepEqual(await board.json(), {
  entries: [
    { name: "隊員1", rating: 1516, games: 1, wins: 1 }, { name: "隊員2", rating: 1505, games: 1, wins: 0 },
    { name: "隊員3", rating: 1495, games: 1, wins: 0 }, { name: "隊員0", rating: 1484, games: 1, wins: 0 }
  ],
  me: { rating: 1484, games: 1, wins: 0, place: 4 }
});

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
assert.equal(round.standings, undefined);
assert.equal(round.fighters.length, ROOM_LIMIT);
assert.equal(round.stage, "bamboo");
assert.equal(round.mode, "skirmish");
assert(round.fighters.every(fighter => !fighter.bot && emptyBag(fighter)));
assert.equal(new Set(round.fighters.map(position)).size, ROOM_LIMIT);
assert(round.loot.filter(item => WEAPONS[item.type]).length > fieldSnapshot(createField([human(0), human(1)], fixed, {
  stage: "bamboo", mode: "skirmish", fill: false
})).loot.filter(item => WEAPONS[item.type]).length);
assert.notEqual(STAGES.bamboo.cover.length, STAGES.castle.cover.length);
const current = roomHost.peer.match.field;
current.time = 4;
current.fighters[0].alive = false;
current.fighters[0].inventory[0] = { type: "uchigatana" };
current.fighters[0].armor = "armor3";
current.fighters[0].respawnAt = 4;
now += STEP * 1000;
hub.tick();
assert(current.fighters[0].alive && current.fighters[0].hp === MAX_HEALTH);
assert.equal(current.fighters[0].armor, null);
assert(emptyBag(current.fighters[0]) && nearGun(current.fighters[0], current.loot));
assert(current.events.some(event => event.type === "respawn"));
current.time = 150;
now += STEP * 1000;
hub.tick();
assert.equal(roomHost.socket.last("state").state.standings.length, ROOM_LIMIT);
assert.equal(roomHost.socket.last("state").rating, undefined);
assert.deepEqual(roomHost.socket.last("state").state.standings, guests[0].socket.last("state").state.standings);
assert.equal(roomHost.socket.last("room").room.active, false);
roomHost.socket.emit({ type: "leave-room" });
assert.equal(guests[0].socket.last("room").room.name, "隊員1のルーム");
for (const { socket } of [roomHost, ...guests, visitor]) socket.close();
assert.equal(hub.rooms.size, 0);

{
  const mobilityRound = createField([human(0), human(1)], fixed, { fill: false });
  assert(mobilityRound.loot.some(item => item.type === "swift"));
  assert(mobilityRound.loot.some(item => item.type === "leap"));
  const [runner] = mobilityRound.fighters;
  mobilityRound.time = 1;
  mobilityRound.loot = [{ id: 1, x: -23, z: 16, type: "swift", count: 1 }];
  Object.assign(runner, { x: -23, z: 16, input: cleanInput({ use: true }) });
  advanceField(mobilityRound);
  assert.equal(runner.inventory[0], null, "a picked-up movement item is consumed on use at full health");
  assert.equal(fieldSnapshot(mobilityRound).fighters[0].mobilityLeft, 5);
  const normal = { ...runner, mobility: null, mobilityLeft: 0 };
  const forward = cleanInput({ z: 1 });
  moveFighter(normal, forward, STEP);
  moveFighter(runner, forward, STEP);
  assert(Math.abs((16 - runner.z) / (16 - normal.z) - 1.35) < 1e-9);
  runner.inventory[0] = { type: "leap", count: 1 };
  runner.input = cleanInput({ trigger: true });
  advanceField(mobilityRound);
  assert.equal(runner.inventory[0].count, 1, "a second effect cannot stack");
  runner.input = cleanInput();
  while (runner.mobilityLeft) advanceField(mobilityRound);
  assert.equal(runner.mobility, null);
  runner.input = cleanInput({ trigger: true });
  advanceField(mobilityRound);
  runner.input = cleanInput({ jump: true });
  advanceField(mobilityRound);
  assert.equal(runner.inventory[0], null);
  assert(runner.vy > 7, "the second item raises jump velocity");
  assert.equal(fieldSnapshot(mobilityRound).fighters[0].mobility, "leap");

  const activityRound = createField([human(0), human(1), human(2)], fixed, { fill: false });
  const [attacker, defender, survivor] = activityRound.fighters;
  activityRound.time = 2;
  activityRound.loot = [];
  Object.assign(attacker, { x: -23, z: 16, input: cleanInput({ trigger: true }) });
  attacker.inventory[0] = { type: "tanegashima", ammo: 1 };
  Object.assign(defender, { x: -23, z: 4, hp: 22 });
  advanceField(activityRound);
  assert.equal(attacker.damageByRival.get(defender.id), 22, "overkill is not rating damage");
  assert.equal(attacker.rivalKnockouts, 1);
  activityRound.time = 218;
  attacker.hp = MAX_HEALTH - 10;
  advanceField(activityRound);
  assert.equal(activityRound.winner, survivor.id);
  const ratingPeers = activityRound.fighters.map((fighter, i) => ({
    id: fighter.id, name: fighter.name, ratingToken: tokenFor(40 + i)
  }));
  const activityRatings = hub.ratingBoard().record(ratingPeers, activityRound, now);
  assert.equal(activityRatings.get(survivor.id).placementChange, 16);
  assert.equal(activityRatings.get(attacker.id).placementChange, 0);
  assert(activityRatings.get(attacker.id).change > 0, "combat improves the rating of a player who did not win");
  assert(activityRatings.get(survivor.id).change > activityRatings.get(attacker.id).change, "placement stays the main factor");
}

const status = await fieldRequest(new Request("https://worker.example/play/field/status", {
  headers: { Origin: "https://historykids.github.io" }
}), { SENGOKU_FIELD: {} }, (body, status = 200) => Response.json(body, { status }));
assert.deepEqual(await status.json(), { protocol: FIELD_PROTOCOL, available: true, capacity: 4, roomCapacity: ROOM_LIMIT });
console.log("Sengoku Field passed: 16-CPU practice, cover visibility, combat, match standings, and 16-player rooms.");
