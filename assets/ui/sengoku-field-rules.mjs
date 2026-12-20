import { STAGES, DEFAULT_STAGE, groundHeight, riverX } from "./sengoku-field-stages.mjs?v=3";

export const FIELD_PROTOCOL = "sengoku-field-v8";
export const MAX_FIGHTERS = 4;
export const STEP = .05;
export const ROOM_LIMIT = 16;
export const MAX_PRACTICE_BOTS = 16;
export const INVENTORY_SIZE = 5;
export const MAX_HEALTH = 200;
export const MODES = {
  survival: { name: "生き残り戦", summary: "縮まる戦域で最後の一人を目指す。" },
  skirmish: { name: "撃破数バトル", summary: "3秒で復帰。6撃破先取、または150秒で決着する。", seconds: 150, goal: 6 }
};
export const WEAPONS = {
  tanegashima: { name: "種子島", kind: 0, use: "万能", detail: "素直な照準で中距離を狙える。", damage: 26, delay: .70, cycle: 1.65, capacity: 3, range: 92, spread: .012, size: 1 },
  pocket: { name: "短筒", kind: 0, use: "速射", detail: "取り回しの良い近距離の鉄砲。", damage: 17, delay: .34, cycle: 1.18, capacity: 4, range: 53, spread: .023, size: .62 },
  long: { name: "長筒", kind: 0, use: "遠距離", detail: "狙いを定めた一発が遠くまで届く。", damage: 44, delay: 1.02, cycle: 2.25, capacity: 2, range: 148, spread: .003, size: 1.28 },
  thunder: { name: "大筒", kind: 0, use: "散弾", detail: "近くでまとまって当たると大きな威力。", damage: 11, delay: 1.03, cycle: 1.95, capacity: 2, range: 40, spread: .052, pellets: 6, size: 1.16 },
  volley: { name: "連式筒", kind: 0, use: "弾数", detail: "弾数が多く、続けて攻めやすい。", damage: 12, delay: .24, cycle: 2.12, capacity: 7, range: 74, spread: .027, size: .88 },
  uchigatana: { name: "打刀", kind: 1, use: "万能", detail: "間合いと速さのバランス型。", damage: 27, delay: .58, range: 3, arc: .49, cost: 18, guard: .43, size: 1 },
  wakizashi: { name: "脇差", kind: 1, use: "連撃", detail: "短い間合いで素早く連撃。", damage: 19, delay: .33, range: 2.48, arc: .55, cost: 13, guard: .46, size: .74 },
  nodachi: { name: "野太刀", kind: 1, use: "長い間合い", detail: "間合いが広く一撃が重い。", damage: 42, delay: .91, range: 4.05, arc: .38, cost: 27, guard: .27, size: 1.48 },
  tachi: { name: "太刀", kind: 1, use: "横薙ぎ", detail: "振りの幅が広く、回り込む相手にも届く。", damage: 31, delay: .68, range: 3.5, arc: .69, cost: 21, guard: .37, size: 1.23 },
  kodachi: { name: "小太刀", kind: 1, use: "受け流し", detail: "構えると正面の攻撃を大きく軽減する。", damage: 22, delay: .49, range: 2.7, arc: .47, cost: 15, guard: .66, size: .84 }
};
export const ARMOR = {
  armor1: { name: "足軽具足", rank: 1, reduction: 10, color: "#b8c9bf" },
  armor2: { name: "胴丸具足", rank: 2, reduction: 18, color: "#7bcac1" },
  armor3: { name: "赤備え具足", rank: 3, reduction: 26, color: "#ed8f7b" },
  armor4: { name: "金箔具足", rank: 4, reduction: 34, color: "#f5cc7a" }
};

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const wrap = n => Math.atan2(Math.sin(n), Math.cos(n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const lootReach = 3.5;
const zones = [
  [0, 214, 0, 6], [26, 200, 0, 6], [53, 143, -18, 10],
  [84, 91, -17, 29], [117, 48, -14, 45], [144, 21, -10, 51], [177, 3, -15, 48], [215, .8, -15, 48]
];
export function safeZone(time, stage = STAGES[DEFAULT_STAGE]) {
  const i = zones.findIndex(([at]) => time < at);
  const [at, radius, x, z] = i === -1 ? zones.at(-1) : zones[Math.max(0, i - 1)];
  const scale = stage.size / 480;
  const area = (radius, x, z) => ({ radius: radius * scale, x: x * scale + stage.zone[0], z: z * scale + stage.zone[1] });
  if (i < 0) return { ...area(radius, x, z), next: null };
  const [end, endRadius, endX, endZ] = zones[Math.max(i, 1)];
  const next = { ...area(endRadius, endX, endZ), seconds: end - Math.max(0, time) };
  if (i === 0) return { ...area(radius, x, z), next };
  const t = (time - at) / (end - at);
  return { ...area(radius + (endRadius - radius) * t, x + (endX - x) * t, z + (endZ - z) * t), next };
}

export function cleanInput(raw = {}) {
  const actions = raw && typeof raw === "object" ? raw : {};
  return {
    x: clamp(finite(actions.x), -1, 1), z: clamp(finite(actions.z), -1, 1),
    yaw: wrap(finite(actions.yaw)), pitch: clamp(finite(actions.pitch), -1.22, 1.22),
    fire: actions.fire === true, trigger: actions.trigger === true, aim: actions.aim === true, sprint: actions.sprint === true,
    jump: actions.jump === true, crouch: actions.crouch === true, reload: actions.reload === true,
    loot: actions.loot === true, use: actions.use === true, drop: actions.drop === true,
    lootId: Number.isSafeInteger(actions.lootId) && actions.lootId >= 0 ? actions.lootId : null,
    slot: Number.isInteger(actions.slot) && actions.slot >= 0 && actions.slot < INVENTORY_SIZE ? actions.slot : null
  };
}

export function moveFighter(fighter, input, dt, stage = STAGES[DEFAULT_STAGE]) {
  const { x, z, yaw, pitch, jump, crouch } = input;
  const inWater = groundHeight(fighter.x, fighter.z, true, stage) < -.62;
  if (input.sprint && crouch && !fighter.crouch && z > .6 && !fighter.y && !inWater &&
      !fighter.sprintExhausted && fighter.stamina >= 24) {
    fighter.slide = .64;
    fighter.stamina -= 22;
  }
  fighter.slide = crouch ? Math.max(0, (fighter.slide ?? 0) - dt) : 0;
  fighter.yaw = yaw;
  fighter.pitch = pitch;
  fighter.crouch = crouch;
  fighter.aim = input.aim;
  const length = Math.max(1, Math.hypot(x, z));
  const wantsSprint = input.sprint && z > 0 && !crouch && !input.aim;
  const running = wantsSprint && !fighter.sprintExhausted && fighter.stamina > 0;
  const mobility = fighter.mobilityLeft > 0 ? SUPPLIES[fighter.mobility]?.mobility : null;
  const speed = (fighter.slide ? 8 + 18 * fighter.slide : running ? 14 : crouch ? 4.5 : input.aim ? 6 : 9) * (inWater ? .68 : 1)
    * (!fighter.slide && !crouch && !input.aim ? mobility?.speed ?? 1 : 1);
  const dx = (Math.cos(yaw) * x + Math.sin(yaw) * z) * speed * dt / length;
  const dz = (Math.sin(yaw) * x - Math.cos(yaw) * z) * speed * dt / length;
  const clipped = (nx, nz) => stage.cover.some(box => Math.abs(nx - box.x) < box.width / 2 + .58 && Math.abs(nz - box.z) < box.depth / 2 + .58);
  const nx = clamp(fighter.x + dx, -stage.size / 2 + 4, stage.size / 2 - 4);
  const nz = clamp(fighter.z + dz, -stage.size / 2 + 4, stage.size / 2 - 4);
  if (!clipped(nx, fighter.z)) fighter.x = nx;
  if (!clipped(fighter.x, nz)) fighter.z = nz;
  if (running) fighter.stamina = Math.max(0, fighter.stamina - dt * 19);
  if (wantsSprint && fighter.stamina === 0) fighter.sprintExhausted = true;
  if (!wantsSprint && !fighter.slide) {
    fighter.stamina = Math.min(100, fighter.stamina + dt * 16);
    if (fighter.stamina >= 25) fighter.sprintExhausted = false;
  }
  if (jump && !fighter.jumpHeld && !fighter.y && !crouch && !inWater) fighter.vy = mobility?.jump ?? 5.5;
  fighter.jumpHeld = jump;
  fighter.vy = fighter.y || fighter.vy > 0 ? fighter.vy - dt * 14 : 0;
  fighter.y = Math.max(0, fighter.y + fighter.vy * dt);
  if (mobility) {
    fighter.mobilityLeft = Math.max(0, fighter.mobilityLeft - dt);
    if (fighter.mobilityLeft < 1e-6) {
      fighter.mobilityLeft = 0;
      fighter.mobility = null;
    }
  }
}

export const SUPPLIES = {
  ammo: { name: "鉄砲の弾", pile: 9, detail: "銃ごとに予備弾として保管。銃を拾う前でも集められ、インベントリの枠は使わない。" },
  bandage: { name: "手当て布", pile: 2, stack: 5, heal: 22, duration: .75, detail: "短い時間で体力を22回復する。" },
  med: { name: "回復薬", pile: 1, stack: 3, heal: 42, duration: 1.2, detail: "体力を42回復する。" },
  elixir: { name: "秘伝の丸薬", pile: 1, stack: 2, heal: 80, duration: 2.25, detail: "時間をかけて体力を最大80回復する。" },
  grenade: { name: "手りゅう弾", pile: 1, stack: 3, detail: "枠を選んで攻撃ボタンで投げる。爆発は壁などの遮蔽物で防げる。" },
  swift: { name: "早駆けの丸薬", pile: 1, stack: 2, mobility: { seconds: 5, speed: 1.35, color: "#6ee7dc" },
    detail: "5秒間、立って移動する速さが35％上がる。構え中・滑り込み中は加速しない。" },
  leap: { name: "跳躍の丸薬", pile: 1, stack: 2, mobility: { seconds: 8, jump: 8.2, color: "#c9a4ff" },
    detail: "8秒間、ジャンプが約2倍の高さになる。選んで使い、いつもどおりジャンプする。" }
};
const gunTypes = Object.keys(WEAPONS).filter(type => !WEAPONS[type].kind);
const bladeTypes = Object.keys(WEAPONS).filter(type => WEAPONS[type].kind);

export function activeWeapon(fighter) {
  return WEAPONS[fighter.inventory[fighter.slot]?.type];
}

export function reserveAmmo(fighter, gun = fighter.inventory[fighter.slot]?.type) {
  if (WEAPONS[gun]?.kind !== 0) return 0;
  if (fighter.ammoReserve) return fighter.ammoReserve[gun] ?? 0;
  return fighter.inventory.reduce((count, item) => count + (item?.type === "ammo" ? item.count : 0), 0);
}

export function interpolateView(from, to, fraction) {
  const t = clamp(fraction, 0, 1);
  const lerp = (a, b) => a + (b - a) * t;
  return { ...to, x: lerp(from.x, to.x), z: lerp(from.z, to.z), y: lerp(from.y, to.y),
    yaw: wrap(from.yaw + wrap(to.yaw - from.yaw) * t), pitch: lerp(from.pitch, to.pitch),
    eyeHeight: lerp(from.crouch ? 1.23 : 1.77, to.crouch ? 1.23 : 1.77) };
}

function stock(type) {
  if (SUPPLIES[type]) return { type, count: SUPPLIES[type].pile };
  return WEAPONS[type]?.kind === 0 ? { type, ammo: WEAPONS[type].capacity } : { type };
}

function placeLoot(field, type, [cx, cz], near, spread, gun) {
  const { stage, random, loot } = field;
  const usable = (x, z) => Math.abs(x) < stage.size / 2 - 7 && Math.abs(z) < stage.size / 2 - 7
    && Math.abs(x - riverX(z, stage)) > 10
    && !stage.cover.some(box => Math.abs(x - box.x) < box.width / 2 + 1.6 && Math.abs(z - box.z) < box.depth / 2 + 1.6)
    && !loot.some(item => !item.used && Math.hypot(item.x - x, item.z - z) < 2.8);
  for (let tries = 0; tries < 52; tries++) {
    const angle = random() * Math.PI * 2 + tries * 2.39996;
    const radius = near + (random() + (tries % 6) * .1) * spread;
    const x = Math.round(cx + Math.cos(angle) * radius), z = Math.round(cz + Math.sin(angle) * radius);
    if (!usable(x, z)) continue;
    loot.push({ id: field.nextLoot++, x, z, ...stock(type), ...(gun ? { gun } : {}) });
    return true;
  }
  return false;
}

function supplySpawn(field, spawn, gun) {
  const nearby = match => field.loot.find(item => !item.used && match(item) && distance(item, { x: spawn[0], z: spawn[1] }) < 10);
  const nearbyGun = nearby(item => WEAPONS[item.type]?.kind === 0);
  const gunType = nearbyGun?.type ?? gun;
  if (!nearbyGun && !placeLoot(field, gunType, spawn, 1.5, 1)) placeLoot(field, gunType, spawn, 3, 5);
  if (!nearby(item => item.type === "ammo" && item.gun === gunType)) placeLoot(field, "ammo", spawn, 3.5, 4, gunType);
}

function scatter(field) {
  const { stage, fighters } = field, count = fighters.length;
  const spawns = fighters.map(({ x, z }) => [x, z]);
  const anchors = [...stage.landmarks.map(({ x, z }) => [x, z]), ...spawns];
  const place = (...args) => placeLoot(field, ...args);
  for (const [i, spawn] of spawns.entries()) {
    supplySpawn(field, spawn, gunTypes[(i + 1) % gunTypes.length]);
    place(bladeTypes[(i + 2) % bladeTypes.length], spawn, 7, 7);
    place(i % 2 ? "med" : "bandage", spawn, 8, 7);
  }
  const extras = 8 + count * 2;
  for (let i = 0; i < extras; i++) {
    const types = i % 2 ? bladeTypes : gunTypes;
    place(types[(Math.floor(i / 2) + count) % types.length], anchors[i % anchors.length], 3, 21);
  }
  for (let i = 0; i < 8 + count * 2; i++) place("ammo", anchors[i % anchors.length], 3, 24, gunTypes[i % gunTypes.length]);
  for (let i = 0; i < 4; i++) place("med", anchors[i % anchors.length], 3, 18);
  for (let i = 0; i < 3 + count; i++) place("grenade", anchors[(i + 2) % anchors.length], 5, 22);
  for (let i = 0; i < 2 + Math.floor(count / 3); i++) place("elixir", anchors[(i * 2) % anchors.length], 6, 18);
  for (const spawn of spawns) place("armor1", spawn, 8, 8);
  const landmarks = stage.landmarks.length;
  const start = Math.floor(field.random() * landmarks);
  for (let i = 0; i < landmarks; i++) {
    const rank = i === 0 ? "armor4" : i % 2 ? "armor2" : "armor3";
    place(rank, anchors[(start + i) % landmarks], 5, 16);
  }
  for (const [i, spawn] of spawns.entries()) {
    place(i % 2 ? "leap" : "swift", spawn, 10, 7);
  }
  for (let i = 0; i < landmarks; i++) {
    place(i % 2 ? "swift" : "leap", anchors[i], 5, 18);
  }
  if (count > MAX_FIGHTERS) {
    for (let i = 0; i < count; i += 3) place(i === 0 ? "armor4" : "armor2", spawns[i], 12, 12);
  }
}

function deploy(fighter, [x, z]) {
  const yaw = Math.atan2(-x, z);
  Object.assign(fighter, {
    x, z, y: 0, vy: 0, yaw, pitch: 0, hp: MAX_HEALTH, stamina: 100, crouch: false, aim: false,
    jumpHeld: false, slide: 0, sprintExhausted: false, slot: 0, inventory: Array(INVENTORY_SIZE).fill(null), ammoReserve: {}, armor: null,
    mobility: null, mobilityLeft: 0, firedAt: -Infinity, threwAt: -Infinity, reloadAt: 0, healAt: 0, healing: null, input: cleanInput({ yaw }),
    alive: true, respawnAt: 0, botDecision: 0, botTarget: null, botPatrol: null, botStrafe: 0
  });
}

export function createField(players, random = Math.random, {
  stage: stageId = DEFAULT_STAGE, mode = "survival", fill = true, botCount = fill ? MAX_FIGHTERS - players.length : 0
} = {}) {
  const stage = STAGES[stageId];
  const names = ["赤備え", "山の斥候", "黒母衣", "鉄砲足軽"];
  const fighters = players.map(player => ({ ...player, kills: 0, damageByRival: new Map(), rivalKnockouts: 0 }));
  const spawns = [...stage.spawns];
  const bots = clamp(Math.trunc(finite(botCount)), 0, Math.min(MAX_PRACTICE_BOTS, spawns.length + 1 - fighters.length));
  for (let i = 0; i < bots; i++) {
    fighters.push({ id: "cpu-" + i, name: names[i] ?? "足軽 " + (i + 1), bot: true, kills: 0 });
  }
  if (fighters.length > spawns.length) spawns.push(stage.extraSpawn);
  for (const [i, fighter] of fighters.entries()) {
    const selected = i + Math.floor(random() * (spawns.length - i));
    [spawns[i], spawns[selected]] = [spawns[selected], spawns[i]];
    deploy(fighter, spawns[i]);
  }
  const field = { time: -3, stage, mode, random, loot: [], nextLoot: 0, grenades: [], nextGrenade: 0,
    events: [], serial: 0, ended: false, winner: null, fighters };
  scatter(field);
  return field;
}

function lootAvailable(field, fighter, item, exchange = false) {
  return !item.used && !(item.blockedFor === fighter.id && (item.blockedUntil === null ? !exchange : item.blockedUntil > field.time));
}

function lootAction(fighter, item) {
  if (ARMOR[item.type]) return canTake(fighter, item) ? (fighter.armor ? "exchange" : "pickup") : null;
  if (item.ammo === 0 && duplicateGun(fighter, item)) return null;
  return canTake(fighter, item) ? "pickup" : "exchange";
}

export function nearestLoot(field, fighter, action, id = null) {
  const stage = typeof field.stage === "string" ? STAGES[field.stage] : field.stage;
  let available = null, near = lootReach ** 2, origin;
  for (const item of field.loot) {
    if (id !== null && item.id !== id) continue;
    const gap = (item.x - fighter.x) ** 2 + (item.z - fighter.z) ** 2;
    if (gap >= near) continue;
    const kind = lootAction(fighter, item);
    if (!kind || (action && action !== kind) || !lootAvailable(field, fighter, item, kind === "exchange")) continue;
    origin ??= { x: fighter.x, y: eye(fighter, stage), z: fighter.z };
    const target = { x: item.x, y: groundHeight(item.x, item.z, true, stage) + .45, z: item.z };
    if (fieldViewClear(stage, origin, target)) {
      available = item;
      near = gap;
    }
  }
  return available;
}

export function canTake(fighter, item) {
  if (!item) return false;
  if (ARMOR[item.type]) return ARMOR[item.type].rank > (ARMOR[fighter.armor]?.rank ?? 0);
  if ((item.type === "ammo" && item.gun) || duplicateGun(fighter, item)) return true;
  return fighter.inventory.includes(null) ||
    Boolean(SUPPLIES[item.type] && fighter.inventory.some(slot => slot?.type === item.type && slot.count < SUPPLIES[item.type].stack));
}

function duplicateGun(fighter, item) {
  return WEAPONS[item.type]?.kind === 0 && fighter.inventory.some(slot => slot?.type === item.type);
}

function bagItem(item) {
  return SUPPLIES[item.type] ? { type: item.type, count: item.count }
    : WEAPONS[item.type].kind ? { type: item.type } : { type: item.type, ammo: item.ammo };
}

function drop(field, fighter, item, { x, z } = fighter, untilExit = false) {
  field.loot.push({ ...item, id: field.nextLoot++, x, z, blockedFor: fighter.id, blockedUntil: untilExit ? null : field.time + .5 });
}

function take(field, fighter, item) {
  if (ARMOR[item.type]) {
    if (!canTake(fighter, item)) return;
    const previous = fighter.armor;
    if (previous) drop(field, fighter, { type: previous }, item);
    fighter.armor = item.type;
    item.used = true;
    event(field, { type: "equip", from: fighter.id, item: item.type, previous });
    return;
  }
  if (item.type === "ammo" || duplicateGun(fighter, item)) {
    const gun = item.gun ?? item.type;
    fighter.ammoReserve[gun] = (fighter.ammoReserve[gun] ?? 0) + (item.count ?? item.ammo);
    item.used = true;
    event(field, { type: "loot", from: fighter.id });
    return;
  }
  if (!canTake(fighter, item)) {
    if (fighter.bot) return;
    const old = fighter.inventory[fighter.slot];
    fighter.inventory[fighter.slot] = bagItem(item);
    item.used = true;
    drop(field, fighter, old, item, true);
    fighter.reloadAt = 0;
    fighter.healing = null;
    event(field, { type: "swap", from: fighter.id, item: item.type });
    return;
  }
  const supply = SUPPLIES[item.type];
  if (supply) {
    let remaining = item.count;
    for (const slot of fighter.inventory) {
      if (slot?.type !== item.type) continue;
      const amount = Math.min(remaining, supply.stack - slot.count);
      slot.count += amount;
      remaining -= amount;
      if (!remaining) break;
    }
    const free = fighter.inventory.indexOf(null);
    if (remaining && free !== -1) { fighter.inventory[free] = { type: item.type, count: remaining }; remaining = 0; }
    item.count = remaining;
    item.used = !remaining;
  } else {
    const firstWeapon = !fighter.inventory.some(slot => WEAPONS[slot?.type]);
    const free = fighter.inventory.indexOf(null);
    fighter.inventory[free] = bagItem(item);
    if (firstWeapon) fighter.slot = free;
    item.used = true;
  }
  event(field, { type: "loot", from: fighter.id });
}

function heal(field, fighter, input) {
  if (fighter.healing && field.time >= fighter.healAt) {
    const { type, index } = fighter.healing;
    const item = fighter.inventory[index];
    if (item?.type === type) {
      if (!--item.count) fighter.inventory[index] = null;
      fighter.hp = Math.min(MAX_HEALTH, fighter.hp + SUPPLIES[type].heal);
      event(field, { type: "recovered", from: fighter.id, item: type });
    }
    fighter.healing = null;
  }
  const held = fighter.inventory[fighter.slot];
  if (SUPPLIES[held?.type]?.mobility) return;
  if (fighter.healing || fighter.hp >= MAX_HEALTH || (!input.use && !(input.trigger && SUPPLIES[held?.type]?.heal))) return;
  let index = fighter.slot;
  if (!SUPPLIES[held?.type]?.heal) {
    index = fighter.inventory.findIndex(item => SUPPLIES[item?.type]?.heal);
  }
  if (index === -1) return;
  const type = fighter.inventory[index].type;
  fighter.healing = { index, type };
  fighter.healAt = field.time + SUPPLIES[type].duration;
  fighter.reloadAt = 0;
}

function useMobility(field, fighter, input) {
  if ((!input.use && !input.trigger) || fighter.mobilityLeft > 0 || fighter.healing) return;
  const item = fighter.inventory[fighter.slot];
  const effect = SUPPLIES[item?.type]?.mobility;
  if (!effect) return;
  fighter.mobility = item.type;
  fighter.mobilityLeft = effect.seconds;
  if (!--item.count) fighter.inventory[fighter.slot] = null;
  event(field, { type: "mobility", from: fighter.id, item: item.type });
}

function event(field, detail) {
  field.events.push({ n: ++field.serial, ...detail });
  if (field.events.length > 64) field.events.shift();
}

function eye(fighter, stage) {
  return groundHeight(fighter.x, fighter.z, true, stage) + fighter.y + (fighter.crouch ? 1.23 : 1.77);
}

function rayBox(origin, dir, center, limits, range) {
  let near = 0, far = range;
  for (const axis of ["x", "y", "z"]) {
    const half = limits[axis];
    const delta = center[axis] - origin[axis];
    const velocity = dir[axis];
    if (Math.abs(velocity) < 1e-8) {
      if (Math.abs(delta) > half) return null;
      continue;
    }
    const a = (delta - half) / velocity, b = (delta + half) / velocity;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}

function castCover(stage, origin, direction, range) {
  let end = range;
  for (const box of stage.cover) {
    if (Math.abs(box.x - origin.x) > end + box.width / 2 || Math.abs(box.z - origin.z) > end + box.depth / 2) continue;
    const hit = rayBox(origin, direction, { x: box.x, y: (box.y + box.top) / 2, z: box.z },
      { x: box.width / 2, y: (box.top - box.y) / 2, z: box.depth / 2 }, end);
    if (hit !== null) end = hit;
  }
  for (let step = 1; step < end; step += 2) {
    if (origin.y + direction.y * step < groundHeight(origin.x + direction.x * step, origin.z + direction.z * step, true, stage)) return step;
  }
  return end;
}

export function fieldViewClear(stage, origin, point) {
  const x = point.x - origin.x, y = point.y - origin.y, z = point.z - origin.z;
  const length = Math.hypot(x, y, z);
  return length < .001 || castCover(stage, origin, { x: x / length, y: y / length, z: z / length }, length) >= length - .05;
}

function dropDefeatedGear(field, fighter) {
  const items = fighter.inventory.filter(Boolean);
  for (const [gun, count] of Object.entries(fighter.ammoReserve)) {
    if (count > 0) items.push({ type: "ammo", gun, count });
  }
  if (fighter.armor) items.push({ type: fighter.armor });

  const { stage } = field;
  const origin = { x: fighter.x, z: fighter.z, y: groundHeight(fighter.x, fighter.z, true, stage) + .9 };
  const limit = stage.size / 2 - 4;
  for (const item of items) {
    let spot = origin;
    for (let attempt = 0; attempt < 40; attempt++) {
      const angle = attempt * 2.39996;
      const radius = .85 + Math.floor(attempt / 12) * .56;
      const direction = { x: Math.cos(angle), y: 0, z: Math.sin(angle) };
      const candidate = { x: origin.x + direction.x * radius, z: origin.z + direction.z * radius };
      const { x, z } = candidate;
      if (Math.abs(x) > limit || Math.abs(z) > limit) continue;
      if (stage.cover.some(box => Math.abs(x - box.x) < box.width / 2 + .48 && Math.abs(z - box.z) < box.depth / 2 + .48)) continue;
      if (field.loot.some(loot => !loot.used && distance(loot, candidate) < .92)) continue;
      if (castCover(stage, origin, direction, radius) < radius) continue;
      spot = candidate;
      break;
    }
    drop(field, fighter, item, spot);
  }
  fighter.inventory.fill(null);
  fighter.ammoReserve = {};
  fighter.armor = null;
  fighter.reloadAt = 0;
  return items.length;
}

function knockOut(field, fighter, source) {
  if (!fighter.alive) return;
  fighter.alive = false;
  fighter.hp = 0;
  fighter.healing = null;
  const dropped = dropDefeatedGear(field, fighter);
  if (source && source !== fighter) {
    source.kills++;
    if (!source.bot && !fighter.bot) source.rivalKnockouts++;
  }
  if (field.mode === "skirmish" && !fighter.left) fighter.respawnAt = field.time + 3;
  const place = field.fighters.filter(peer => peer.alive).length + 1;
  if (field.mode === "survival") fighter.place = place;
  event(field, { type: "down", from: source?.id ?? null, to: fighter.id, place, dropped });
}

function hurt(field, fighter, source, amount, blockable = true) {
  const facing = wrap(Math.atan2(source.x - fighter.x, fighter.z - source.z) - fighter.yaw);
  const blade = activeWeapon(fighter);
  if (blockable && fighter.aim && blade?.kind === 1 && fighter.stamina >= 8 && Math.abs(facing) < 1.05) {
    fighter.stamina -= 8;
    amount *= 1 - blade.guard;
  }
  amount *= 1 - (ARMOR[fighter.armor]?.reduction ?? 0) / 100;
  const before = fighter.hp;
  fighter.hp = Math.max(0, fighter.hp - amount);
  if (!source.bot && !fighter.bot && source !== fighter) {
    const previous = source.damageByRival.get(fighter.id) ?? 0;
    // Count actual health lost, capped at one health bar per rival.
    source.damageByRival.set(fighter.id, Math.min(MAX_HEALTH, previous + before - fighter.hp));
  }
  fighter.healing = null;
  event(field, { type: "hit", from: source.id, to: fighter.id, damage: Math.round(amount) });
  if (!fighter.hp) knockOut(field, fighter, source);
}

function fire(field, fighter, weapon) {
  const { stage } = field;
  const origin = { x: fighter.x, y: eye(fighter, stage), z: fighter.z };
  if (weapon.kind === 0) {
    fighter.inventory[fighter.slot].ammo--;
    const damages = new Map();
    const rival = fighter.bot && field.fighters.find(other => other.id === fighter.botTarget);
    const gap = rival ? Math.min(65, distance(fighter, rival)) : 0;
    // Vary the shot without jolting the bot's view or averaging the error across pellets.
    const aimYaw = fighter.yaw + (rival ? (field.random() - .5) * (.18 + gap * .0023) : 0);
    const aimPitch = fighter.pitch + (rival ? (field.random() - .5) * (.115 + gap * .0015) : 0);
    let trail;
    for (let i = 0; i < (weapon.pellets ?? 1); i++) {
      const spread = weapon.spread * (fighter.aim ? .32 : 1);
      const yaw = aimYaw + (field.random() - .5) * spread;
      const pitch = aimPitch + (field.random() - .5) * spread;
      const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
      let closest = castCover(stage, origin, dir, weapon.range), target, headshot;
      for (const other of field.fighters) {
        if (other === fighter || !other.alive) continue;
        const feet = groundHeight(other.x, other.z, true, stage) + other.y;
        const height = other.crouch ? 1.36 : 1.94;
        const hit = rayBox(origin, dir, { x: other.x, y: feet + height / 2, z: other.z }, { x: .59, y: height / 2, z: .59 }, closest);
        if (hit === null) continue;
        closest = hit;
        target = other;
        headshot = origin.y + dir.y * hit > feet + height - .27;
      }
      if (target) {
        const falloff = 1 - .45 * Math.max(0, closest / weapon.range - .24);
        damages.set(target, (damages.get(target) ?? 0) + weapon.damage * falloff * (headshot ? 1.35 : 1));
      }
      trail ??= [origin.x + dir.x * closest, origin.y + dir.y * closest, origin.z + dir.z * closest];
    }
    event(field, { type: "fire", from: fighter.id, x: origin.x, y: origin.y, z: origin.z, trail });
    for (const [target, damage] of damages) hurt(field, target, fighter, damage);
    return;
  }
  fighter.stamina -= weapon.cost;
  event(field, { type: "slash", from: fighter.id });
  for (const other of field.fighters) {
    if (fighter === other || !other.alive) continue;
    const gap = distance(fighter, other);
    if (gap > weapon.range || Math.abs(eye(other, stage) - origin.y) > 1.8) continue;
    const yaw = Math.atan2(other.x - fighter.x, fighter.z - other.z);
    if (Math.abs(wrap(yaw - fighter.yaw)) > weapon.arc) continue;
    if (castCover(stage, origin, { x: Math.sin(yaw), y: 0, z: -Math.cos(yaw) }, gap) >= gap) hurt(field, other, fighter, weapon.damage);
  }
}

function throwGrenade(field, fighter) {
  if (field.time - fighter.threwAt < .7) return;
  const held = fighter.inventory[fighter.slot], { stage } = field;
  if (!--held.count) fighter.inventory[fighter.slot] = null;
  fighter.threwAt = field.time;
  const aim = { x: Math.sin(fighter.yaw), y: 0, z: -Math.cos(fighter.yaw) };
  const start = { x: fighter.x, y: eye(fighter, stage), z: fighter.z };
  const range = 21 + Math.max(-.6, Math.min(.6, fighter.pitch)) * 13;
  const flight = Math.max(0, castCover(stage, start, aim, range) - .45);
  const limit = stage.size / 2 - 4;
  const x = clamp(start.x + aim.x * flight, -limit, limit), z = clamp(start.z + aim.z * flight, -limit, limit);
  const end = { x, y: groundHeight(x, z, true, stage) + .14, z };
  const grenade = { id: ++field.nextGrenade, from: fighter.id, start, end, at: field.time, until: field.time + 1.25 };
  field.grenades.push(grenade);
  event(field, { type: "throw", from: fighter.id });
}

function explodeGrenades(field) {
  const pending = [];
  for (const grenade of field.grenades) {
    if (grenade.until > field.time) { pending.push(grenade); continue; }
    const { stage } = field, { end, from } = grenade;
    const source = field.fighters.find(fighter => fighter.id === from);
    event(field, { type: "blast", from, ...end });
    for (const fighter of field.fighters) {
      const gap = distance(fighter, end);
      if (!fighter.alive || gap > 9) continue;
      const origin = { ...end, y: end.y + .42 };
      const dy = eye(fighter, stage) - .42 - origin.y;
      const length = Math.hypot(gap, dy);
      if (length > .001) {
        const dir = { x: (fighter.x - end.x) / length, y: dy / length, z: (fighter.z - end.z) / length };
        if (castCover(stage, origin, dir, length) < length - .025) continue;
      }
      hurt(field, fighter, source, 50 * (1 - gap / 10), false);
    }
  }
  field.grenades = pending;
}

function botSupplies(field, bot, zone, guns, gun, sword, hasHeal, threatened) {
  let pickup = null, best = Infinity;
  const radius = !gun && !sword ? 62 : threatened ? lootReach : 28;
  for (const item of field.loot) {
    if (!lootAvailable(field, bot, item)) continue;
    const gap = distance(bot, item);
    if (gap >= radius || (zone && distance(zone, item) >= zone.radius)) continue;
    const weapon = WEAPONS[item.type];
    let priority;
    if (weapon?.kind === 0 && item.ammo > 0 && !gun) {
      priority = 3;
    } else if (weapon?.kind === 1 && !sword) {
      priority = 3;
    } else if (item.type === "ammo" && item.count > 0 && guns.some(gun =>
      gun.type === item.gun && reserveAmmo(bot, gun.type) < WEAPONS[gun.type].capacity)) {
      priority = 2;
    } else if (ARMOR[item.type] || (SUPPLIES[item.type]?.heal && !hasHeal)) {
      priority = 1;
    } else {
      continue;
    }
    const score = gap - priority * 7;
    if (score < best && canTake(bot, item)) { pickup = item; best = score; }
  }
  return pickup;
}

function botDetour(stage, bot, heading, range) {
  const origin = { x: bot.x, y: 0, z: bot.z };
  const direction = { x: Math.sin(heading), y: 0, z: -Math.cos(heading) };
  let wall, nearest = Math.min(range, 5);
  for (const box of stage.cover) {
    if (Math.abs(box.x - bot.x) > nearest + box.width / 2 + .7 ||
        Math.abs(box.z - bot.z) > nearest + box.depth / 2 + .7) continue;
    const hit = rayBox(origin, direction, { x: box.x, y: 0, z: box.z },
      { x: box.width / 2 + .7, y: 1, z: box.depth / 2 + .7 }, nearest);
    if (hit !== null) { wall = box; nearest = hit; }
  }
  if (!wall) return 0;
  const side = (wall.x - bot.x) * Math.cos(heading) + (wall.z - bot.z) * Math.sin(heading);
  return side >= 0 ? -1 : 1;
}

function botInput(field, bot, zone, dt) {
  const { stage } = field;
  const rivals = field.fighters.filter(other => other.alive && other !== bot).sort((a, b) => distance(bot, a) - distance(bot, b));
  const nearest = rivals[0];
  if (!nearest) return cleanInput({ yaw: bot.yaw, pitch: bot.pitch });
  const previous = rivals.find(other => other.id === bot.botTarget);
  const target = previous && distance(bot, previous) <= distance(bot, nearest) + 5 ? previous : nearest;
  bot.botTarget = target.id;
  const gap = distance(bot, target);
  const outside = zone && distance(bot, zone) > zone.radius - Math.min(7, zone.radius * .3);
  if (field.time >= bot.botDecision) {
    bot.botDecision = field.time + .5 + field.random() * .4;
    bot.botStrafe = field.random() < .5 ? -.55 : .55;
  }
  const guns = bot.inventory.filter(item => WEAPONS[item?.type]?.kind === 0);
  const held = bot.inventory[bot.slot];
  const loaded = guns.includes(held) && held.ammo > 0 ? held : guns.find(item => item.ammo > 0);
  const reloadable = guns.includes(held) && reserveAmmo(bot, held.type) ? held : guns.find(item => reserveAmmo(bot, item.type));
  const gun = loaded ?? reloadable;
  const blade = bot.inventory.findIndex(item => WEAPONS[item?.type]?.kind === 1);
  const sword = WEAPONS[bot.inventory[blade]?.type];
  const armed = Boolean(gun || sword);
  const origin = { x: bot.x, y: eye(bot, stage), z: bot.z };
  const targetPoint = { x: target.x, y: eye(target, stage) - .47, z: target.z };
  const dy = targetPoint.y - origin.y;
  const visible = gap < 82 && fieldViewClear(stage, origin, targetPoint);
  const hasHeal = bot.inventory.some(item => SUPPLIES[item?.type]?.heal);
  const healing = !outside && Boolean(bot.healing || (hasHeal && bot.hp < MAX_HEALTH * .69 && (!visible || gap > 44)));
  const loot = !outside && !healing && botSupplies(field, bot, zone, guns, gun, sword, hasHeal, visible && gap < 27);
  const engaging = !outside && !loot && !healing && armed && gap < 82;
  const melee = sword && (!gun || (engaging && gap <= (loaded ? sword.range : sword.range + 4)));
  const slot = melee ? blade : bot.inventory.indexOf(gun);
  const weapon = melee ? sword : WEAPONS[gun?.type];
  const landmarks = stage.landmarks;
  bot.botPatrol ??= (field.fighters.indexOf(bot) + 1) % landmarks.length;
  if (distance(bot, landmarks[bot.botPatrol]) < 3) bot.botPatrol = (bot.botPatrol + 1) % landmarks.length;
  const goal = outside ? zone : loot || (engaging ? target : landmarks[bot.botPatrol]);
  const remaining = distance(bot, goal);
  const heading = remaining > .15 ? Math.atan2(goal.x - bot.x, bot.z - goal.z) : bot.yaw;
  const turn = wrap(heading - bot.yaw);
  const yaw = wrap(bot.yaw + clamp(turn, -3.8 * dt, 3.8 * dt));
  const pitch = engaging ? Math.atan2(dy, gap) : 0;
  const nextPitch = bot.pitch + clamp(pitch - bot.pitch, -2.8 * dt, 2.8 * dt);
  let forward = remaining > (loot ? lootReach - .2 : .5) ? 1 : 0;
  if (healing || Math.abs(turn) > 1.15) forward = 0;
  else if (engaging && visible) {
    if (melee) forward = gap > weapon.range * .62 ? 1 : 0;
    else if (gap < 8) forward = -1;
    else if (gap <= clamp(weapon.range * .32, 13, 31)) forward = 0;
  }
  const detour = forward > 0 ? botDetour(stage, bot, heading, remaining) : 0;
  const guarding = engaging && visible && melee && gap < sword.range + 1 && bot.stamina >= 8 &&
    (bot.stamina < sword.cost || field.time - bot.firedAt < sword.delay * .55);
  const attackRange = melee ? sword.range - .18 : weapon && Math.min(55, weapon.range * .78);
  const aligned = Math.abs(wrap(heading - yaw)) < .11 && Math.abs(pitch - nextPitch) < .12;
  const reload = gun && !melee && !healing && (gun.ammo === 0 || (!visible && gun.ammo < weapon.capacity));
  return {
    ...cleanInput({
      yaw, pitch: nextPitch, x: detour || (engaging && visible && !melee ? bot.botStrafe : 0),
      z: detour ? 0 : forward, aim: guarding || (engaging && visible && !melee && gap > 5),
      fire: engaging && visible && aligned && gap <= attackRange && !guarding,
      slot: bot.healing ? null : slot, reload: Boolean(reload),
      sprint: !bot.sprintExhausted && (!engaging || !visible || (melee && gap > sword.range + 4)),
      use: healing
    }),
    pickup: loot
  };
}

function respawn(field, fighter) {
  const points = field.stage.spawns;
  const spawn = points.reduce((best, candidate) => {
    const clear = ([x, z]) => Math.min(...field.fighters.filter(peer => peer.alive).map(peer => distance(peer, { x, z })));
    return clear(candidate) > clear(best) ? candidate : best;
  });
  deploy(fighter, spawn);
  supplySpawn(field, spawn, "tanegashima");
  event(field, { type: "respawn", to: fighter.id });
}

export function advanceField(field, dt = STEP) {
  if (field.ended) return;
  field.time += dt;
  if (field.time < 0) return;
  const { stage, mode } = field;
  const zone = mode === "survival" ? safeZone(field.time, stage) : null;
  for (const fighter of field.fighters) {
    if (!fighter.alive) {
      if (fighter.respawnAt && field.time >= fighter.respawnAt && !fighter.left) respawn(field, fighter);
      continue;
    }
    const input = fighter.bot ? botInput(field, fighter, zone, dt) : fighter.input;
    moveFighter(fighter, input, dt, stage);
    if (zone && distance(fighter, zone) > zone.radius) {
      fighter.hp = Math.max(0, fighter.hp - dt * (3 + field.time * .061));
      if (!fighter.hp) { knockOut(field, fighter); continue; }
    }
    if (input.slot !== null && input.slot !== fighter.slot) {
      fighter.slot = input.slot;
      fighter.reloadAt = 0;
      fighter.healing = null;
    }
    if (input.drop && fighter.inventory[fighter.slot]) {
      drop(field, fighter, fighter.inventory[fighter.slot], fighter, true);
      fighter.inventory[fighter.slot] = null;
      fighter.reloadAt = 0;
      fighter.healing = null;
    } else if (fighter.bot) {
      if (input.pickup && distance(input.pickup, fighter) < lootReach) take(field, fighter, input.pickup);
    } else {
      const requested = input.loot && nearestLoot(field, fighter, input.lootId === null ? undefined : "exchange", input.lootId);
      const exchange = requested && lootAction(fighter, requested) === "exchange";
      const item = exchange ? requested : nearestLoot(field, fighter, "pickup");
      if (item) take(field, fighter, item);
    }
    const attacking = input.fire || input.trigger;
    heal(field, fighter, input);
    if (fighter.healing) continue;
    const selected = fighter.inventory[fighter.slot];
    useMobility(field, fighter, input);
    if (selected?.type === "grenade" && input.trigger) throwGrenade(field, fighter);
    const weapon = activeWeapon(fighter);
    if (!weapon) continue;
    if (!weapon.kind) {
      if (fighter.reloadAt && field.time >= fighter.reloadAt) {
        const rounds = Math.min(reserveAmmo(fighter), weapon.capacity - selected.ammo);
        selected.ammo += rounds;
        fighter.ammoReserve[selected.type] -= rounds;
        fighter.reloadAt = 0;
      }
      if (!fighter.reloadAt && selected.ammo < weapon.capacity && reserveAmmo(fighter) && (input.reload || (attacking && !selected.ammo))) {
        fighter.reloadAt = field.time + weapon.cycle;
        event(field, { type: "reload", from: fighter.id });
      }
    }
    const ready = weapon.kind ? fighter.stamina >= weapon.cost : selected.ammo > 0 && !fighter.reloadAt;
    if (attacking && ready && field.time - fighter.firedAt >= weapon.delay) {
      fighter.firedAt = field.time;
      fire(field, fighter, weapon);
      if (mode === "skirmish" && fighter.kills >= MODES.skirmish.goal) break;
    }
  }
  explodeGrenades(field);
  if (field.loot.some(item => item.used)) field.loot = field.loot.filter(item => !item.used);
  for (const item of field.loot) {
    if (item.blockedUntil !== null) continue;
    const owner = field.fighters.find(fighter => fighter.id === item.blockedFor);
    if (!owner?.alive || distance(owner, item) >= lootReach) {
      delete item.blockedFor;
      delete item.blockedUntil;
    }
  }
  const living = field.fighters.filter(fighter => fighter.alive);
  if (mode === "survival" && (living.length <= 1 || field.time >= 218)) {
    field.ended = true;
    living.sort((a, b) => b.hp - a.hp || b.kills - a.kills);
    const winner = living.shift();
    field.winner = winner?.id ?? null;
    if (winner) winner.place = 1;
    for (const finalist of living.reverse()) knockOut(field, finalist);
    field.standings = [...field.fighters].sort((a, b) => a.place - b.place).map(fighter => fighter.id);
  } else if (mode === "skirmish") {
    const ranks = field.fighters.filter(fighter => !fighter.left).sort((a, b) => b.kills - a.kills || b.hp - a.hp);
    if (ranks.length < 2 || field.time >= MODES.skirmish.seconds || ranks[0]?.kills >= MODES.skirmish.goal) {
      field.ended = true;
      field.winner = ranks[0]?.id ?? null;
      field.standings = ranks.map(fighter => fighter.id);
    }
  }
}

export function leaveField(field, id) {
  const fighter = field.fighters.find(peer => peer.id === id);
  if (fighter) {
    fighter.forfeited ||= fighter.alive;
    fighter.left = true;
    knockOut(field, fighter);
  }
}

export function fieldSnapshot(field, includeLoot = true, after = 0) {
  const round = value => Math.round(value * 1000) / 1000;
  return {
    time: round(field.time), ended: field.ended, winner: field.winner, stage: field.stage.id, mode: field.mode,
    ...(field.ended ? { standings: field.standings } : {}),
    fighters: field.fighters.map(({ id, name, bot, x, z, y, vy, yaw, pitch, hp, stamina, crouch, aim, jumpHeld, slide, sprintExhausted, slot, inventory,
      ammoReserve, armor, reloadAt, healing, healAt, alive, kills, respawnAt, left, mobility, mobilityLeft }) => ({
      id, name, bot, x: round(x), z: round(z), y: round(y), vy: round(vy), yaw: round(yaw), pitch: round(pitch),
      hp: round(hp), stamina: round(stamina), crouch, aim, jumpHeld, slide: round(slide), sprintExhausted, slot,
      inventory: inventory.map(item => item && { ...item }), ammoReserve: { ...ammoReserve }, armor,
      reloadAt, healing: healing?.type, healAt, alive, kills, respawnAt, left, mobility, mobilityLeft: round(mobilityLeft)
    })),
    ...(includeLoot ? { loot: field.loot.map(item => ({ ...item })) } : {}), grenades: field.grenades,
    events: after ? field.events.filter(entry => entry.n > after) : field.events
  };
}
