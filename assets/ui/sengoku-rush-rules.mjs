const roster = [
  ["nobunaga", "織田信長", "#c75149", 100, 170],
  ["hideyoshi", "豊臣秀吉", "#cb9b42", 94, 181],
  ["ieyasu", "徳川家康", "#5a9a69", 108, 160],
  ["shingen", "武田信玄", "#b45145", 110, 158],
  ["kenshin", "上杉謙信", "#79aed4", 103, 169],
  ["masamune", "伊達政宗", "#737dd5", 99, 177],
  ["yukimura", "真田幸村", "#cf648a", 102, 172],
  ["mitsuhide", "明智光秀", "#a37ad2", 94, 185],
  ["tadakatsu", "本多忠勝", "#8993a0", 109, 161],
  ["motonari", "毛利元就", "#77af93", 99, 175],
  ["custom", "遊撃の武者", "#d6a985", 100, 170]
];
export const RUSH_FIGHTERS = roster.map(([id, name, color, hp, speed]) => ({ id, name, color, hp, speed }));

export const GROUND = { width: 1800, height: 1250 };
export const UPGRADES = {
  slash: { name: "風切り", text: "斬撃の範囲と威力を上げる" },
  falcon: { name: "鷹の矢", text: "近い敵を自動で射抜く。強化で矢が増える" },
  thunder: { name: "雷陣", text: "周囲に雷を落とし、まとめて攻撃" },
  sparks: { name: "火輪", text: "周囲を回る火が、触れた敵にダメージ" },
  pace: { name: "足軽の歩法", text: "移動速度と経験値の回収範囲を上げる" },
  armor: { name: "鋼の備え", text: "最大体力を上げ、体力も回復" },
  frenzy: { name: "攻めの拍子", text: "すべての技の発動間隔を短くする" }
};
export const ENEMY = {
  foot: { radius: 13, hp: 15, pace: 55, damage: 9, xp: 2, color: "#50727d" },
  scout: { radius: 11, hp: 14, pace: 100, damage: 9, xp: 2, color: "#aa635d" },
  guard: { radius: 17, hp: 32, pace: 51, damage: 15, xp: 4, color: "#aa865b" },
  banner: { radius: 29, hp: 180, pace: 58, damage: 23, xp: 25, color: "#d2726a" }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
export const requiredXP = level => 10 + level * 7;
const levelCost = level => 8 * (level - 1) * (level + 5);
const wavePressure = wave => Math.min(wave - 1, 11);

export function warriorRank(xp) {
  const amount = Number.isSafeInteger(xp) ? Math.max(0, xp) : 0;
  let level = 1 + Math.floor(Math.sqrt(amount / 8 + 9) - 3);
  if (amount < levelCost(level)) level--;
  else if (amount >= levelCost(level + 1)) level++;
  return { level, xp: amount, current: amount - levelCost(level), needed: levelCost(level + 1) - levelCost(level) };
}

export function createTraining(fighter, permanentLevel = 1, random = Math.random) {
  const veteran = Math.max(0, permanentLevel - 1);
  const hp = fighter.hp + veteran * 2;
  return {
    fighter, random, time: 0, status: "active", enemies: [], orbs: [], bolts: [], effects: [],
    player: { x: GROUND.width / 2, y: GROUND.height / 2, hp, maxHP: hp, angle: -Math.PI / 2, hurt: 0 },
    power: 1 + veteran * .024, speed: fighter.speed,
    lv: 1, xp: 0, earned: 0, kills: 0, wave: 1, bossAt: 60, spawn: .18,
    active: { slash: 1, falcon: 0, thunder: 0, sparks: 0, pace: 0, armor: 0, frenzy: 0 },
    cooldown: { slash: .20, falcon: .3, thunder: 1, sparks: 0 },
    offers: []
  };
}

function flash(run, effect) {
  if (run.effects.length < 100) run.effects.push(effect);
}

function spawnEnemy(run, view, kind, first = false) {
  const p = run.player;
  const angle = run.random() * Math.PI * 2;
  const r = first ? 104 + run.random() * 112 : Math.min(510, Math.min(view.width, view.height) * .66 + 115);
  const x = clamp(p.x + Math.cos(angle) * r, 24, GROUND.width - 24);
  const y = clamp(p.y + Math.sin(angle) * r, 24, GROUND.height - 24);
  const stats = ENEMY[kind];
  const maxHP = Math.round(stats.hp * (1 + .12 * wavePressure(run.wave)));
  run.enemies.push({ kind, x, y, hp: maxHP, maxHP, hurt: 0 });
}

function nearest(run, radius, from = run.player, ignored) {
  let best, limit = radius ** 2;
  for (const enemy of run.enemies) {
    if (enemy.hp <= 0 || ignored?.has(enemy)) continue;
    const d = dist2(from, enemy);
    if (d <= limit) { best = enemy; limit = d; }
  }
  return best;
}

function strike(run, enemy, damage) {
  if (enemy.hp <= 0) return;
  enemy.hp -= damage * run.power;
  enemy.hurt = .12;
  if (enemy.hp > 0) return;
  const { xp, color } = ENEMY[enemy.kind];
  run.kills++;
  run.earned += enemy.kind === "banner" ? 24 : 2;
  run.orbs.push({ x: enemy.x, y: enemy.y, xp });
  if (run.orbs.length > 400) run.orbs.shift();
  flash(run, { type: "burst", x: enemy.x, y: enemy.y, color, left: .36, life: .36 });
}

export function orbitPoints(run) {
  const points = [];
  const size = run.active.sparks + 1;
  for (let i = 0; i < size; i++) {
    const angle = run.time * (2.15 + run.active.sparks * .14) + i * Math.PI * 2 / size;
    points.push({ x: run.player.x + Math.cos(angle) * 67, y: run.player.y + Math.sin(angle) * 67 });
  }
  return points;
}

function autoAttacks(run, dt) {
  const p = run.player, { active, cooldown } = run;
  const pace = 1 - active.frenzy * .09;
  for (const skill of Object.keys(cooldown)) cooldown[skill] -= dt;
  const range = 103 + 17 * active.slash;
  if (cooldown.slash <= 0) {
    const target = nearest(run, range);
    if (target) {
      const angle = Math.atan2(target.y - p.y, target.x - p.x);
      p.angle = angle;
      const arc = .94 + .16 * active.slash;
      for (const enemy of run.enemies) {
        const facing = Math.atan2(enemy.y - p.y, enemy.x - p.x) - angle;
        if (dist2(p, enemy) <= range ** 2 && Math.abs(Math.atan2(Math.sin(facing), Math.cos(facing))) <= arc) {
          strike(run, enemy, 19 + 7 * active.slash);
        }
      }
      flash(run, { type: "slash", x: p.x, y: p.y, range, angle, arc, left: .27, life: .27 });
      cooldown.slash = Math.max(.31, .82 - .06 * active.slash) * pace;
    }
  }
  if (active.falcon && cooldown.falcon <= 0) {
    const targets = new Set();
    for (let i = 0; i < active.falcon; i++) {
      const enemy = nearest(run, 390, p, targets);
      if (!enemy) break;
      targets.add(enemy);
      const angle = Math.atan2(enemy.y - p.y, enemy.x - p.x);
      run.bolts.push({ x: p.x, y: p.y, angle, damage: 14 + active.falcon * 7, ttl: .78 });
    }
    cooldown.falcon = 1.15 * pace;
  }
  if (active.thunder && cooldown.thunder <= 0 && nearest(run, 225)) {
    const radius = 112 + active.thunder * 18;
    for (const enemy of run.enemies) if (dist2(p, enemy) < radius ** 2) strike(run, enemy, 14 + active.thunder * 9);
    flash(run, { type: "thunder", x: p.x, y: p.y, range: radius, left: .45, life: .45 });
    cooldown.thunder = 2.65 * pace;
  }
  if (active.sparks && cooldown.sparks <= 0) {
    for (const point of orbitPoints(run)) {
      for (const enemy of run.enemies) if (dist2(point, enemy) < (ENEMY[enemy.kind].radius + 15) ** 2) strike(run, enemy, 8 + 5 * active.sparks);
    }
    cooldown.sparks = .18 * pace;
  }
  for (const bolt of run.bolts) {
    bolt.x += Math.cos(bolt.angle) * 535 * dt;
    bolt.y += Math.sin(bolt.angle) * 535 * dt;
    bolt.ttl -= dt;
    const enemy = nearest(run, 22, bolt);
    if (enemy) { strike(run, enemy, bolt.damage); bolt.ttl = 0; }
  }
  run.bolts = run.bolts.filter(bolt => bolt.ttl > 0);
}

function getOffers(run) {
  const pool = Object.keys(UPGRADES).filter(key => run.active[key] < 5);
  const picked = [];
  if (run.lv <= 3) {
    const moves = ["falcon", "thunder", "sparks"].filter(key => run.active[key] === 0);
    if (moves.length) picked.push(moves[Math.floor(run.random() * moves.length)]);
  }
  while (picked.length < 3 && pool.length) {
    const key = pool.splice(Math.floor(run.random() * pool.length), 1)[0];
    if (!picked.includes(key)) picked.push(key);
  }
  return picked;
}

export function selectUpgrade(run, key) {
  if (run.status !== "upgrade" || !run.offers.includes(key)) return false;
  run.active[key]++;
  if (key === "armor") { run.player.maxHP += 12; run.player.hp = Math.min(run.player.maxHP, run.player.hp + 29); }
  run.offers = [];
  run.status = "active";
  return true;
}

function separateCrowd(enemies, dt) {
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (a.hp <= 0) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (b.hp <= 0) continue;
      const dx = a.x - b.x, dy = a.y - b.y;
      const gap = (ENEMY[a.kind].radius + ENEMY[b.kind].radius) * .71;
      const squared = dx * dx + dy * dy;
      if (!squared || squared >= gap * gap) continue;
      const distance = Math.sqrt(squared);
      const force = (gap - distance) * dt * 6 / distance;
      a.x += dx * force;
      a.y += dy * force;
      b.x -= dx * force;
      b.y -= dy * force;
    }
    a.x = clamp(a.x, 14, GROUND.width - 14);
    a.y = clamp(a.y, 14, GROUND.height - 14);
  }
}

export function advanceTraining(run, dt, input, view) {
  if (run.status !== "active") return;
  const p = run.player;
  run.time += dt;
  run.wave = 1 + Math.floor(run.time / 30);
  const pressure = wavePressure(run.wave);
  p.hurt = Math.max(0, p.hurt - dt);
  const length = Math.max(1, Math.hypot(input.x, input.y));
  const speed = run.speed + run.active.pace * 15;
  if (input.x || input.y) p.angle = Math.atan2(input.y, input.x);
  p.x = clamp(p.x + input.x / length * speed * dt, 22, GROUND.width - 22);
  p.y = clamp(p.y + input.y / length * speed * dt, 22, GROUND.height - 22);
  run.spawn -= dt;
  if (run.spawn <= 0 && run.enemies.length < 165) {
    const size = Math.min(8, run.wave + 2);
    for (let i = 0; i < size; i++) {
      const roll = run.random();
      const kind = run.wave >= 3 && roll > .73 ? "guard" : run.wave >= 2 && roll > .58 ? "scout" : "foot";
      spawnEnemy(run, view, kind, run.time < 4);
    }
    run.spawn = Math.max(.72, 2.45 - run.wave * .24);
  }
  if (run.time >= run.bossAt && run.enemies.length < 165) {
    spawnEnemy(run, view, "banner");
    run.bossAt = (Math.floor(run.time / 60) + 1) * 60;
  }
  autoAttacks(run, dt);
  for (const enemy of run.enemies) {
    if (enemy.hp <= 0) continue;
    const stats = ENEMY[enemy.kind];
    const dx = p.x - enemy.x, dy = p.y - enemy.y, distance = Math.hypot(dx, dy);
    enemy.hurt = Math.max(0, enemy.hurt - dt);
    if (distance < stats.radius + 14) {
      if (!p.hurt) {
        p.hp = Math.max(0, p.hp - stats.damage - pressure * 2);
        p.hurt = .72;
      }
    } else {
      const stride = (stats.pace + pressure * 5) * dt / Math.max(1, distance);
      enemy.x += dx * stride;
      enemy.y += dy * stride;
    }
  }
  run.enemies = run.enemies.filter(enemy => enemy.hp > 0);
  separateCrowd(run.enemies, dt);
  const pickup = 85 + run.active.pace * 23;
  run.orbs = run.orbs.filter(orb => {
    const dx = p.x - orb.x, dy = p.y - orb.y, distance = Math.hypot(dx, dy);
    if (distance < 18) { run.xp += orb.xp; return false; }
    if (distance < pickup) {
      const drift = Math.min(1, 325 * dt / distance);
      orb.x += dx * drift;
      orb.y += dy * drift;
    }
    return true;
  });
  for (const effect of run.effects) effect.left -= dt;
  run.effects = run.effects.filter(effect => effect.left > 0);
  if (!p.hp) {
    run.status = "defeat";
    return;
  }
  if (run.xp >= requiredXP(run.lv)) {
    run.xp -= requiredXP(run.lv);
    run.lv++;
    run.offers = getOffers(run);
    if (run.offers.length) run.status = "upgrade";
    else {
      run.power += .08;
      p.maxHP += 6;
      p.hp += 6;
    }
  }
}
