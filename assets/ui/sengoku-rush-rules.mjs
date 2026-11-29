const roster = [
  ["nobunaga", "織田信長", "#c75149", 100],
  ["hideyoshi", "豊臣秀吉", "#cb9b42", 104],
  ["ieyasu", "徳川家康", "#5a9a69", 108],
  ["shingen", "武田信玄", "#b45145", 110],
  ["kenshin", "上杉謙信", "#79aed4", 112],
  ["masamune", "伊達政宗", "#737dd5", 114],
  ["yukimura", "真田幸村", "#cf648a", 116],
  ["mitsuhide", "明智光秀", "#a37ad2", 118],
  ["tadakatsu", "本多忠勝", "#8993a0", 120],
  ["motonari", "毛利元就", "#77af93", 122],
  ["muneshige", "立花宗茂", "#d6a985", 125]
];
export const RUSH_FIGHTERS = roster.map(([id, name, color, hp], index) =>
  ({ id, name, color, hp, unlockLevel: index === 0 ? 1 : index * 50 }));

export function rushFightersAt(level) {
  const next = RUSH_FIGHTERS.findIndex(fighter => fighter.unlockLevel > level);
  return next === -1 ? { fighter: RUSH_FIGHTERS.at(-1) }
    : { fighter: RUSH_FIGHTERS[Math.max(0, next - 1)], next: RUSH_FIGHTERS[next] };
}

export const GROUND = { width: 1800, height: 1250 };
const TECHNIQUES = {
  slash: { unlock: 1, interval: 10 },
  falcon: { unlock: 3, interval: 6 },
  thunder: { unlock: 6, interval: 8 },
  sparks: { unlock: 10, interval: 10 }
};
export const ENEMY = {
  foot: { radius: 13, hp: 15, pace: 55, damage: 9, xp: 2, color: "#50727d" },
  scout: { radius: 11, hp: 18, pace: 100, damage: 11, xp: 4, color: "#aa635d" },
  guard: { radius: 17, hp: 36, pace: 61, damage: 15, xp: 8, color: "#aa865b" },
  elite: { radius: 21, hp: 75, pace: 77, damage: 21, xp: 16, color: "#ad8adc" },
  champion: { radius: 24, hp: 126, pace: 87, damage: 26, xp: 28, color: "#ef986d" },
  banner: { radius: 29, hp: 180, pace: 58, damage: 32, xp: 50, color: "#d2726a" }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const levelCost = level => 8 * (level - 1) * (level + 5);
const enemyTiers = [
  ["foot", 1], ["scout", 2], ["guard", 3], ["elite", 6], ["champion", 11]
];

function enemyKind(threat, roll) {
  const strongest = enemyTiers.findLastIndex(([, unlock]) => threat >= unlock);
  const tier = Math.max(0, strongest - (roll < .17 ? 2 : roll < .47 ? 1 : 0));
  return enemyTiers[tier][0];
}

export function warriorRank(xp) {
  const amount = Number.isSafeInteger(xp) ? Math.max(0, xp) : 0;
  let level = 1 + Math.floor(Math.sqrt(amount / 8 + 9) - 3);
  if (amount < levelCost(level)) level--;
  else if (amount >= levelCost(level + 1)) level++;
  return { level, xp: amount, current: amount - levelCost(level), needed: levelCost(level + 1) - levelCost(level) };
}

export function warriorStats(fighter, level) {
  const veteran = Math.max(0, level - 1);
  const active = Object.fromEntries(Object.entries(TECHNIQUES).map(([name, { unlock, interval }]) =>
    [name, clamp(1 + Math.floor((level - unlock) / interval), 0, 5)]));
  return { maxHP: fighter.hp + veteran * 2, power: 1 + veteran * .024,
    speed: 170 + 70 * veteran / (veteran + 35), cadence: 1 - .38 * veteran / (veteran + 20), active };
}

export function createTraining(fighter, permanentLevel = 1, random = Math.random) {
  const stats = warriorStats(fighter, permanentLevel);
  return {
    fighter, permanentLevel, stats, random, time: 0, status: "active", enemies: [], bolts: [], effects: [],
    player: { x: GROUND.width / 2, y: GROUND.height / 2, hp: stats.maxHP, maxHP: stats.maxHP, angle: -Math.PI / 2, hurt: 0 },
    earned: 0, kills: 0, wave: 1, bossAt: 60, spawn: .18,
    cooldown: { slash: .20, falcon: .3, thunder: 1, sparks: 0 }
  };
}

export function advanceWarrior(run, level, fighter) {
  if (level <= run.permanentLevel) return;
  const stats = warriorStats(fighter, level);
  if (run.player.hp > 0) run.player.hp += stats.maxHP - run.player.maxHP;
  run.player.maxHP = stats.maxHP;
  run.stats = stats;
  run.permanentLevel = level;
  run.fighter = fighter;
}

function flash(run, effect) {
  if (run.effects.length < 100) run.effects.push(effect);
}

function spawnEnemy(run, view, kind, threat, first = false) {
  const p = run.player;
  const angle = run.random() * Math.PI * 2;
  const r = first ? 104 + run.random() * 112 : Math.min(510, Math.min(view.width, view.height) * .66 + 115);
  const x = clamp(p.x + Math.cos(angle) * r, 24, GROUND.width - 24);
  const y = clamp(p.y + Math.sin(angle) * r, 24, GROUND.height - 24);
  const stats = ENEMY[kind];
  const maxHP = Math.round(stats.hp * (1 + .12 * (threat - 1)));
  const xp = Math.ceil(stats.xp * (1 + .42 * (threat - 1)));
  const pressure = Math.min(threat - 1, 11);
  run.enemies.push({
    kind, x, y, hp: maxHP, maxHP, xp, hurt: 0, pace: stats.pace + pressure * 5, damage: stats.damage + pressure * 2
  });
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
  enemy.hp -= damage * run.stats.power;
  enemy.hurt = .12;
  if (enemy.hp > 0) return;
  const { color } = ENEMY[enemy.kind];
  const xp = enemy.xp;
  run.kills++;
  run.earned += xp;
  flash(run, { type: "burst", x: enemy.x, y: enemy.y, color, xp, left: .62, life: .62 });
}

export function orbitPoints(run) {
  const points = [];
  const sparks = run.stats.active.sparks;
  const size = sparks + 1;
  for (let i = 0; i < size; i++) {
    const angle = run.time * (2.15 + sparks * .14) + i * Math.PI * 2 / size;
    points.push({ x: run.player.x + Math.cos(angle) * 67, y: run.player.y + Math.sin(angle) * 67 });
  }
  return points;
}

function autoAttacks(run, dt) {
  const p = run.player, { cooldown } = run;
  const { active, cadence } = run.stats;
  for (const skill of Object.keys(cooldown)) cooldown[skill] = Math.max(0, cooldown[skill] - dt);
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
      cooldown.slash = Math.max(.31, .82 - .06 * active.slash) * cadence;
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
    cooldown.falcon = 1.15 * cadence;
  }
  if (active.thunder && cooldown.thunder <= 0 && nearest(run, 225)) {
    const radius = 112 + active.thunder * 18;
    for (const enemy of run.enemies) if (dist2(p, enemy) < radius ** 2) strike(run, enemy, 14 + active.thunder * 9);
    flash(run, { type: "thunder", x: p.x, y: p.y, range: radius, left: .45, life: .45 });
    cooldown.thunder = 2.65 * cadence;
  }
  if (active.sparks && cooldown.sparks <= 0) {
    for (const point of orbitPoints(run)) {
      for (const enemy of run.enemies) if (dist2(point, enemy) < (ENEMY[enemy.kind].radius + 15) ** 2) strike(run, enemy, 8 + 5 * active.sparks);
    }
    cooldown.sparks = .18 * cadence;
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
  const threat = run.wave + Math.floor((run.permanentLevel - 1) / 5);
  p.hurt = Math.max(0, p.hurt - dt);
  const length = Math.max(1, Math.hypot(input.x, input.y));
  const speed = run.stats.speed;
  if (input.x || input.y) p.angle = Math.atan2(input.y, input.x);
  p.x = clamp(p.x + input.x / length * speed * dt, 22, GROUND.width - 22);
  p.y = clamp(p.y + input.y / length * speed * dt, 22, GROUND.height - 22);
  run.spawn -= dt;
  if (run.spawn <= 0 && run.enemies.length < 165) {
    const size = Math.min(8, run.wave + 2, 165 - run.enemies.length);
    for (let i = 0; i < size; i++) {
      spawnEnemy(run, view, enemyKind(threat, run.random()), threat, run.time < 4);
    }
    run.spawn = Math.max(.72, 2.45 - run.wave * .24);
  }
  if (run.time >= run.bossAt && run.enemies.length < 165) {
    spawnEnemy(run, view, "banner", threat);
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
        p.hp = Math.max(0, p.hp - enemy.damage);
        p.hurt = .72;
      }
    } else {
      const stride = enemy.pace * dt / Math.max(1, distance);
      enemy.x += dx * stride;
      enemy.y += dy * stride;
    }
  }
  run.enemies = run.enemies.filter(enemy => enemy.hp > 0);
  separateCrowd(run.enemies, dt);
  for (const effect of run.effects) effect.left -= dt;
  run.effects = run.effects.filter(effect => effect.left > 0);
  if (!p.hp) run.status = "defeat";
}
