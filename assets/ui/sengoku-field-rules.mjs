export const FIELD_PROTOCOL = "sengoku-field-v1";
export const FIELD_SIZE = 480;
export const MAX_FIGHTERS = 4;
export const STEP = .05;
export const STARTING_WEAPONS = ["tanegashima", "uchigatana"];
export const WEAPONS = {
  tanegashima: { name: "種子島", kind: 0, use: "万能", detail: "素直な照準で中距離を狙える。", damage: 35, delay: .70, cycle: 1.65, capacity: 3, range: 92, spread: .012, size: 1 },
  pocket: { name: "短筒", kind: 0, use: "速射", detail: "取り回しの良い近距離の鉄砲。", damage: 23, delay: .34, cycle: 1.18, capacity: 4, range: 53, spread: .023, size: .62 },
  long: { name: "長筒", kind: 0, use: "遠距離", detail: "狙いを定めた一発が遠くまで届く。", damage: 58, delay: 1.02, cycle: 2.25, capacity: 2, range: 148, spread: .003, size: 1.28 },
  thunder: { name: "大筒", kind: 0, use: "散弾", detail: "近くでまとまって当たると大きな威力。", damage: 14, delay: 1.03, cycle: 1.95, capacity: 2, range: 40, spread: .052, pellets: 6, size: 1.16 },
  volley: { name: "連式筒", kind: 0, use: "弾数", detail: "弾数が多く、続けて攻めやすい。", damage: 16, delay: .24, cycle: 2.12, capacity: 7, range: 74, spread: .027, size: .88 },
  uchigatana: { name: "打刀", kind: 1, use: "万能", detail: "間合いと速さのバランス型。", damage: 36, delay: .58, range: 3, arc: .49, cost: 18, guard: .43, size: 1 },
  wakizashi: { name: "脇差", kind: 1, use: "連撃", detail: "短い間合いで素早く連撃。", damage: 25, delay: .33, range: 2.48, arc: .55, cost: 13, guard: .46, size: .74 },
  nodachi: { name: "野太刀", kind: 1, use: "長い間合い", detail: "間合いが広く一撃が重い。", damage: 56, delay: .91, range: 4.05, arc: .38, cost: 27, guard: .27, size: 1.48 },
  tachi: { name: "太刀", kind: 1, use: "横薙ぎ", detail: "振りの幅が広く、回り込む相手にも届く。", damage: 41, delay: .68, range: 3.5, arc: .69, cost: 21, guard: .37, size: 1.23 },
  kodachi: { name: "小太刀", kind: 1, use: "受け流し", detail: "構えると正面の攻撃を大きく軽減する。", damage: 29, delay: .49, range: 2.7, arc: .47, cost: 15, guard: .66, size: .84 }
};

export const SPAWNS = [[-124, -94], [122, -84], [-118, 99], [116, 129]];
export const LANDMARKS = [
  { name: "霧峰城", x: -73, z: -140 }, { name: "赤松峠", x: -157, z: 11 },
  { name: "川沿いの宿場", x: -40, z: 54 }, { name: "風見の竹林", x: 116, z: -41 },
  { name: "山門", x: 122, z: 100 }
];
const props = [
  ["keep", -68, -147, 21, 17, 15], ["keep", -91, -161, 12, 12, 9], ["keep", -42, -143, 10, 10, 7],
  ["wall", -89, -117, 26, 3, 3], ["wall", -48, -117, 25, 3, 3], ["gate", -68, -117, 10, 4.5, 6],
  ["wall", -109, -142, 2.8, 49, 3], ["wall", -30, -141, 2.8, 47, 3], ["wall", -70, -172, 79, 2.8, 3],
  ["hut", -49, 55, 12, 9, 4], ["hut", -31, 45, 10, 8, 4], ["hut", -72, 52, 13, 8, 4.5],
  ["hut", -58, 75, 10, 9, 4], ["hut", -30, 74, 11, 8, 4], ["hut", -76, 27, 11, 8, 4], ["hut", -14, 88, 11, 8, 4],
  ["gate", 123, 102, 12, 4.2, 7], ["hut", 144, 115, 13, 10, 5], ["hut", 140, 89, 11, 8, 4],
  ["rock", -130, -73, 12, 9, 5], ["rock", -137, -66, 6, 6, 3], ["rock", -169, -32, 13, 17, 8],
  ["rock", -136, 6, 10, 9, 4], ["rock", -158, 27, 11, 22, 8], ["rock", -90, 92, 6, 9, 6],
  ["rock", 71, -46, 9, 14, 7], ["rock", 100, -73, 10, 8, 4], ["rock", 114, 4, 7, 15, 5],
  ["rock", 98, 143, 10, 9, 6], ["rock", 62, 35, 10, 15, 6], ["rock", 167, 36, 22, 12, 7],
  ["rock", -185, 120, 19, 12, 8], ["rock", 58, -125, 8, 12, 6]
];
export const PROPS = props.map(([kind, x, z, width, depth, height]) => ({ kind, x, z, width, depth, height }));
export const BRIDGES = [-90, -2, 61, 122];
export const riverX = z => 19 + Math.sin(z * .024) * 12 + Math.sin(z * .053) * 5;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const wrap = n => Math.atan2(Math.sin(n), Math.cos(n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function groundHeight(x, z, withBridge = true) {
  const river = Math.abs(x - riverX(z));
  const hills = 1.28 * Math.sin(x * .023) * Math.cos(z * .019)
    + 2.8 * Math.exp(-((x + 142) ** 2 + (z + 22) ** 2) / 4500)
    + 3.0 * Math.exp(-((x - 146) ** 2 + (z - 27) ** 2) / 5600)
    + 1.4 * Math.exp(-((x + 67) ** 2 + (z + 144) ** 2) / 1800);
  const bank = clamp((river - 5.3) / 11, 0, 1);
  const bridge = withBridge && BRIDGES.some(spot => Math.abs(z - spot) < 3.3) && river < 9;
  return bridge ? Math.max(hills * bank - 1.22 * (1 - bank), .42)
    : hills * bank - 1.22 * (1 - bank);
}

export const FIELD_TREES = [];
let seed = 31702;
const placement = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
for (const [cx, cz, rx, rz, count, bamboo] of [
  [-153, -24, 65, 102, 87, false], [120, -26, 44, 69, 84, true],
  [-132, 139, 82, 60, 63, false], [161, 160, 76, 62, 68, false], [68, -174, 104, 44, 76, false]
]) {
  for (let i = 0; i < count; i++) {
    const x = cx + (placement() * 2 - 1) * rx, z = cz + (placement() * 2 - 1) * rz;
    const h = (bamboo ? 6.2 : 5.8) + placement() * (bamboo ? 6 : 8);
    if (Math.abs(x - riverX(z)) < 14 || SPAWNS.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 8)
        || PROPS.some(prop => Math.abs(prop.x - x) < prop.width / 2 + 6 && Math.abs(prop.z - z) < prop.depth / 2 + 6)
        || FIELD_TREES.some(tree => Math.hypot(tree.x - x, tree.z - z) < (bamboo ? 1.8 : 4.4))
        || Math.abs(z - (53 + (x + 40) * .08)) < 3.5) continue;
    FIELD_TREES.push({ x, z, h, bamboo, turn: placement() * Math.PI * 2 });
  }
}

function coverBox(p, width = p.width, depth = p.depth, x = p.x, z = p.z) {
  return { x, z, width, depth, y: groundHeight(x, z) - 1, top: groundHeight(x, z) + p.height };
}

const cover = PROPS.flatMap(p => p.kind === "gate"
  ? [-1, 1].map(side => coverBox(p, 1.45, 1.8, p.x + side * (p.width / 2 - .8)))
  : [coverBox(p)]).concat(FIELD_TREES.filter(tree => !tree.bamboo).map(tree =>
    coverBox({ x: tree.x, z: tree.z, width: .54, depth: .54, height: tree.h * .7 })));
const zones = [
  [0, 214, 0, 6], [26, 200, 0, 6], [53, 143, -18, 10],
  [84, 91, -17, 29], [117, 48, -14, 45], [144, 21, -10, 51], [177, 3, -15, 48], [215, .8, -15, 48]
];
export function safeZone(time) {
  const i = zones.findIndex(([at]) => time < at);
  const [at, radius, x, z] = i === -1 ? zones.at(-1) : zones[Math.max(0, i - 1)];
  if (i < 1) return { radius, x, z, wait: i === 0 ? 26 : 0 };
  const [end, endRadius, endX, endZ] = zones[i];
  const t = (time - at) / (end - at);
  return { radius: radius + (endRadius - radius) * t, x: x + (endX - x) * t, z: z + (endZ - z) * t, wait: Math.max(0, 26 - time) };
}

export function cleanInput(raw = {}) {
  const actions = raw && typeof raw === "object" ? raw : {};
  return {
    x: clamp(finite(actions.x), -1, 1), z: clamp(finite(actions.z), -1, 1),
    yaw: wrap(finite(actions.yaw)), pitch: clamp(finite(actions.pitch), -1.22, 1.22),
    fire: actions.fire === true, trigger: actions.trigger === true, aim: actions.aim === true, sprint: actions.sprint === true,
    jump: actions.jump === true, crouch: actions.crouch === true, reload: actions.reload === true,
    loot: actions.loot === true, slot: actions.slot === 0 || actions.slot === 1 ? actions.slot : null
  };
}

export function moveFighter(fighter, input, dt) {
  const { x, z, yaw, pitch, jump, crouch } = input;
  const inWater = groundHeight(fighter.x, fighter.z) < -.62;
  if (input.sprint && crouch && !fighter.crouch && z > .6 && !fighter.y && !inWater && fighter.stamina >= 24) {
    fighter.slide = .64;
    fighter.stamina -= 22;
  }
  fighter.slide = crouch ? Math.max(0, (fighter.slide ?? 0) - dt) : 0;
  fighter.yaw = yaw;
  fighter.pitch = pitch;
  fighter.crouch = crouch;
  fighter.aim = input.aim;
  const length = Math.max(1, Math.hypot(x, z));
  const running = input.sprint && z > 0 && !crouch && !input.aim && fighter.stamina > 1;
  const speed = (fighter.slide ? 8 + 18 * fighter.slide : running ? 14 : crouch ? 4.5 : input.aim ? 6 : 9) * (inWater ? .68 : 1);
  const dx = (Math.cos(yaw) * x + Math.sin(yaw) * z) * speed * dt / length;
  const dz = (Math.sin(yaw) * x - Math.cos(yaw) * z) * speed * dt / length;
  const clipped = (nx, nz) => cover.some(box => Math.abs(nx - box.x) < box.width / 2 + .58 && Math.abs(nz - box.z) < box.depth / 2 + .58);
  const nx = clamp(fighter.x + dx, -FIELD_SIZE / 2 + 4, FIELD_SIZE / 2 - 4);
  const nz = clamp(fighter.z + dz, -FIELD_SIZE / 2 + 4, FIELD_SIZE / 2 - 4);
  if (!clipped(nx, fighter.z)) fighter.x = nx;
  if (!clipped(fighter.x, nz)) fighter.z = nz;
  if (running) fighter.stamina = Math.max(0, fighter.stamina - dt * 19);
  else if (!fighter.slide) fighter.stamina = Math.min(100, fighter.stamina + dt * 16);
  if (jump && !fighter.jumpHeld && !fighter.y && !crouch && !inWater) fighter.vy = 5.5;
  fighter.jumpHeld = jump;
  fighter.vy = fighter.y || fighter.vy > 0 ? fighter.vy - dt * 14 : 0;
  fighter.y = Math.max(0, fighter.y + fighter.vy * dt);
}

const stashes = [
  [-121, -105, "pocket"], [-115, -91, "kodachi"], [111, -87, "long"], [126, -77, "tachi"],
  [-108, 100, "thunder"], [-113, 107, "nodachi"], [110, 127, "volley"], [123, 135, "wakizashi"],
  [-67, -109, "long"], [-102, -133, "tachi"], [-47, -102, "thunder"], [63, -109, "pocket"],
  [-146, 18, "nodachi"], [-126, 25, "volley"], [-94, -22, "kodachi"], [136, -25, "tachi"],
  [98, -31, "pocket"], [75, 12, "wakizashi"], [-48, 33, "tanegashima"], [-19, 51, "nodachi"],
  [-67, 63, "pocket"], [-41, 66, "kodachi"], [-15, 73, "thunder"], [44, 52, "uchigatana"],
  [110, 97, "long"], [134, 107, "volley"], [-6, 33, "med"], [-45, 85, "med"], [128, -62, "med"],
  [-108, -108, "med"], [120, 113, "med"], [-116, 83, "med"], [78, 53, "med"]
].map(([x, z, type], id) => ({ id, x, z, type, used: false }));

export function createField(players, random = Math.random) {
  const names = ["赤備え", "山の斥候", "黒母衣", "鉄砲足軽"];
  const all = [...players];
  const bots = MAX_FIGHTERS - players.length;
  for (let i = 0; i < bots; i++) all.push({ id: "cpu-" + i, name: names[i], bot: true });
  return {
    time: -3, random, loot: stashes.map(item => ({ ...item })), events: [], serial: 0, ended: false, winner: null,
    fighters: all.map((player, i) => {
      const [x, z] = SPAWNS[i];
      return {
        ...player, x, z, y: 0, vy: 0, yaw: Math.atan2(-x, z), pitch: 0, hp: 100, armor: 38, stamina: 100,
        crouch: false, aim: false, jumpHeld: false, slide: 0, slot: 0, weapons: [...STARTING_WEAPONS], ammo: WEAPONS.tanegashima.capacity,
        firedAt: -Infinity, reloadAt: 0, input: cleanInput({ yaw: Math.atan2(-x, z) }), alive: true, kills: 0, botDecision: 0
      };
    })
  };
}

export function nearestLoot(field, fighter) {
  let available = null;
  let near = 3.5;
  for (const item of field.loot) {
    const gap = distance(item, fighter);
    if (!item.used && gap < near && (item.type !== "med" || fighter.hp < 100 || fighter.armor < 38)) {
      available = item;
      near = gap;
    }
  }
  return available;
}

function event(field, detail) {
  field.events.push({ n: ++field.serial, ...detail });
  if (field.events.length > 24) field.events.shift();
}

function eye(fighter) {
  return groundHeight(fighter.x, fighter.z) + fighter.y + (fighter.crouch ? 1.23 : 1.77);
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

function castCover(origin, direction, range) {
  let end = range;
  for (const box of cover) {
    if (Math.abs(box.x - origin.x) > end + box.width / 2 || Math.abs(box.z - origin.z) > end + box.depth / 2) continue;
    const hit = rayBox(origin, direction, { x: box.x, y: (box.y + box.top) / 2, z: box.z },
      { x: box.width / 2, y: (box.top - box.y) / 2, z: box.depth / 2 }, end);
    if (hit !== null) end = hit;
  }
  for (let step = 1; step < end; step += 2) {
    if (origin.y + direction.y * step < groundHeight(origin.x + direction.x * step, origin.z + direction.z * step)) return step;
  }
  return end;
}

function knockOut(field, fighter, source) {
  if (!fighter.alive) return;
  fighter.alive = false;
  fighter.hp = 0;
  if (source) source.kills++;
  event(field, { type: "down", from: source?.id ?? null, to: fighter.id });
}

function hurt(field, fighter, source, amount) {
  const facing = wrap(Math.atan2(source.x - fighter.x, fighter.z - source.z) - fighter.yaw);
  if (fighter.aim && fighter.slot === 1 && fighter.stamina >= 8 && Math.abs(facing) < 1.05) {
    fighter.stamina -= 8;
    amount *= 1 - WEAPONS[fighter.weapons[1]].guard;
  }
  const absorbed = Math.min(fighter.armor, amount);
  fighter.armor -= absorbed;
  fighter.hp = Math.max(0, fighter.hp - (amount - absorbed));
  event(field, { type: "hit", from: source.id, to: fighter.id, damage: Math.round(amount) });
  if (!fighter.hp) knockOut(field, fighter, source);
}

function fire(field, fighter, weapon) {
  const origin = { x: fighter.x, y: eye(fighter), z: fighter.z };
  if (weapon.kind === 0) {
    fighter.ammo--;
    const damages = new Map();
    let trail;
    for (let i = 0; i < (weapon.pellets ?? 1); i++) {
      const spread = weapon.spread * (fighter.aim ? .32 : 1);
      const yaw = fighter.yaw + (field.random() - .5) * spread;
      const pitch = fighter.pitch + (field.random() - .5) * spread;
      const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
      let closest = castCover(origin, dir, weapon.range), target, headshot;
      for (const other of field.fighters) {
        if (other === fighter || !other.alive) continue;
        const feet = groundHeight(other.x, other.z) + other.y;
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
    if (gap > weapon.range || Math.abs(eye(other) - origin.y) > 1.8) continue;
    const yaw = Math.atan2(other.x - fighter.x, fighter.z - other.z);
    if (Math.abs(wrap(yaw - fighter.yaw)) > weapon.arc) continue;
    if (castCover(origin, { x: Math.sin(yaw), y: 0, z: -Math.cos(yaw) }, gap) >= gap) hurt(field, other, fighter, weapon.damage);
  }
}

function botInput(field, bot, zone) {
  const rivals = field.fighters.filter(other => other.alive && other !== bot).sort((a, b) => distance(bot, a) - distance(bot, b));
  const target = rivals[0];
  if (!target) return cleanInput();
  const gap = distance(bot, target);
  const near = gap < 82;
  const outside = distance(bot, zone) > zone.radius - 7;
  if (field.time >= bot.botDecision) {
    bot.botDecision = field.time + .22 + field.random() * .3;
    bot.botError = (field.random() - .5) * (.036 + Math.min(gap, 90) * .0011);
    bot.botStrafe = field.random() < .55 ? (field.random() < .5 ? -.56 : .56) : 0;
  }
  const loot = !near && field.time < 23 && field.loot.find(item => !item.used && distance(item, bot) < 17 && item.type !== "med");
  const order = outside ? zone : loot || (near ? target : LANDMARKS[(Number(bot.id.at(-1)) + 2) % LANDMARKS.length]);
  const yaw = Math.atan2(order.x - bot.x, bot.z - order.z);
  const aim = near && !outside && !loot;
  const slot = gap < 3.3 ? 1 : 0;
  const strafe = bot.botStrafe;
  const dir = { x: Math.sin(yaw), y: 0, z: -Math.cos(yaw) };
  const blocked = castCover({ x: bot.x, y: eye(bot), z: bot.z }, dir, Math.min(gap, 7)) < Math.min(gap, 7);
  return cleanInput({
    yaw: yaw + (aim ? bot.botError : 0), pitch: aim ? Math.atan2(eye(target) - .47 - eye(bot), gap) : 0,
    x: blocked ? (strafe > 0 ? 1 : -1) : aim ? strafe : 0, z: aim && gap < 34 && gap > 3.5 ? 0 : 1,
    aim: aim && gap > 5, fire: aim && gap <= (slot ? 3.6 : 70) && !blocked,
    slot, sprint: !aim, loot: Boolean(loot) || bot.hp < 72 || bot.armor < 26
  });
}

export function advanceField(field, dt = STEP) {
  if (field.ended) return;
  field.time += dt;
  if (field.time < 0) return;
  const zone = safeZone(field.time);
  for (const fighter of field.fighters) {
    if (!fighter.alive) continue;
    const input = fighter.bot ? botInput(field, fighter, zone) : fighter.input;
    moveFighter(fighter, input, dt);
    if (distance(fighter, zone) > zone.radius) {
      fighter.hp = Math.max(0, fighter.hp - dt * (3 + field.time * .061));
      if (!fighter.hp) { knockOut(field, fighter); continue; }
    }
    if (fighter.reloadAt && field.time >= fighter.reloadAt) {
      fighter.ammo = WEAPONS[fighter.weapons[0]].capacity;
      fighter.reloadAt = 0;
    }
    if (input.slot !== null) fighter.slot = input.slot;
    if (input.loot) {
      const item = nearestLoot(field, fighter);
      if (item && item.id !== fighter.lastPickup && (item.type === "med" || !fighter.weapons.includes(item.type))) {
        if (item.type === "med") {
          fighter.hp = Math.min(100, fighter.hp + 42);
          fighter.armor = Math.min(38, fighter.armor + 17);
          item.used = true;
        } else {
          const weapon = WEAPONS[item.type];
          [fighter.weapons[weapon.kind], item.type] = [item.type, fighter.weapons[weapon.kind]];
          fighter.slot = weapon.kind;
          if (weapon.kind === 0) {
            [fighter.ammo, item.ammo] = [item.ammo ?? weapon.capacity, fighter.ammo];
            fighter.reloadAt = 0;
          }
        }
        // One swap per approach or button press; holding the button cannot swap back.
        fighter.lastPickup = item.id;
        event(field, { type: "loot", from: fighter.id });
      }
    } else {
      fighter.lastPickup = null;
    }
    const weapon = WEAPONS[fighter.weapons[fighter.slot]];
    const attacking = input.fire || input.trigger;
    if (weapon.kind === 0 && !fighter.reloadAt && fighter.ammo < weapon.capacity && (input.reload || (attacking && !fighter.ammo))) {
      fighter.reloadAt = field.time + weapon.cycle;
      event(field, { type: "reload", from: fighter.id });
    }
    const ready = weapon.kind === 0 ? fighter.ammo > 0 && !fighter.reloadAt : fighter.stamina >= weapon.cost;
    if (attacking && ready && field.time - fighter.firedAt >= weapon.delay) {
      fighter.firedAt = field.time;
      fire(field, fighter, weapon);
    }
  }
  const living = field.fighters.filter(fighter => fighter.alive);
  if (living.length <= 1 || field.time >= 218) {
    field.ended = true;
    const finalists = living.sort((a, b) => (b.hp + b.armor) - (a.hp + a.armor) || b.kills - a.kills);
    field.winner = finalists[0]?.id ?? null;
    for (const remaining of finalists.slice(1)) knockOut(field, remaining);
  }
}

export function leaveField(field, id) {
  const fighter = field.fighters.find(peer => peer.id === id);
  if (fighter) knockOut(field, fighter);
}

export function fieldSnapshot(field) {
  const round = value => Math.round(value * 1000) / 1000;
  return {
    time: round(field.time), ended: field.ended, winner: field.winner,
    fighters: field.fighters.map(({ id, name, bot, x, z, y, vy, yaw, pitch, hp, armor, stamina, crouch, aim, jumpHeld, slide, slot, weapons, ammo, reloadAt, alive, kills }) => ({
      id, name, bot, x: round(x), z: round(z), y: round(y), vy: round(vy), yaw: round(yaw), pitch: round(pitch),
      hp: round(hp), armor: round(armor), stamina: round(stamina), crouch, aim, jumpHeld, slide: round(slide),
      slot, weapons: [...weapons], ammo, reloadAt, alive, kills
    })),
    loot: field.loot.filter(item => !item.used).map(({ id, x, z, type }) => ({ id, x, z, type })), events: field.events
  };
}
