import { playerName } from "./arcade-chat-rules.mjs";

export const BATTLE_PROTOCOL = "busho-v1";
export const STEP = 1 / 30;
export const ROUND_SECONDS = 75;
export const ARENA_RADIUS = 10.8;
export const FRIEND_CODE = /^[A-Z2-9]{6}$/;
export const ACTION = { attack: 1, skill: 2, dodge: 4 };
export const IDLE = Object.freeze({ x: 0, z: 0, guard: false, actions: 0 });

export const STYLES = {
  balanced: { label: "万能", speed: 5.1, hp: 100, reach: 3.65, power: 24, fast: 10 },
  speed: { label: "俊敏", speed: 5.85, hp: 94, reach: 3.2, power: 20, fast: 10 },
  power: { label: "豪腕", speed: 4.55, hp: 110, reach: 3.55, power: 29, fast: 11 },
  reach: { label: "間合い", speed: 4.9, hp: 98, reach: 4.6, power: 22, fast: 9 }
};

export const COLORS = ["#c64d42", "#496fc2", "#4a9277", "#9a6ab1", "#c88d3c", "#4c879b", "#626c81", "#b95e80"];
export const HELMETS = { horns: "鍬形", moon: "三日月", antlers: "鹿角", crest: "前立て" };

const roster = [
  ["nobunaga", "織田信長", "balanced", 0, "horns", "天下布武"],
  ["hideyoshi", "豊臣秀吉", "speed", 4, "crest", "日輪連斬"],
  ["ieyasu", "徳川家康", "power", 2, "crest", "三つ葉葵"],
  ["shingen", "武田信玄", "power", 0, "antlers", "風林火山"],
  ["kenshin", "上杉謙信", "reach", 5, "crest", "毘沙門の太刀"],
  ["masamune", "伊達政宗", "balanced", 1, "moon", "独眼竜"],
  ["yukimura", "真田幸村", "reach", 7, "antlers", "六文銭の一閃"],
  ["mitsuhide", "明智光秀", "speed", 3, "horns", "桔梗の舞"],
  ["tadakatsu", "本多忠勝", "reach", 6, "antlers", "蜻蛉切"],
  ["motonari", "毛利元就", "balanced", 2, "moon", "三矢の太刀"]
];
export const ROSTER = roster.map(([id, name, style, color, helmet, skill]) => ({ id, name, style, color, helmet, skill }));
export const DEFAULT_CUSTOM = { id: "custom", name: "自作武将", style: "balanced", color: 0, helmet: "horns" };

export function validFighter(value) {
  const preset = ROSTER.find(fighter => fighter.id === value?.id);
  if (preset) return preset;
  if (value?.id !== "custom") return null;
  const name = playerName(value.name);
  if (!name || typeof value.style !== "string" || !Object.hasOwn(STYLES, value.style) ||
      !Number.isInteger(value.color) || !COLORS[value.color] ||
      typeof value.helmet !== "string" || !Object.hasOwn(HELMETS, value.helmet)) return null;
  return { id: "custom", name, style: value.style, color: value.color, helmet: value.helmet, skill: "秘伝の一撃" };
}

function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }

export function cleanInput(value) {
  const x = Number.isFinite(value?.x) ? clamp(value.x, -1, 1) : 0;
  const z = Number.isFinite(value?.z) ? clamp(value.z, -1, 1) : 0;
  const length = Math.max(1, Math.hypot(x, z));
  return { x: x / length, z: z / length, guard: value?.guard === true, actions: Number.isInteger(value?.actions) ? value.actions & 7 : 0 };
}

function fighterState(fighter, side) {
  return {
    fighter, x: side === 0 ? -3.5 : 3.5, z: 0, yaw: side === 0 ? Math.PI / 2 : -Math.PI / 2,
    hp: STYLES[fighter.style].hp, energy: 40, guard: false, moving: false,
    cooldown: 0, pendingActions: 0, buffer: 0, dash: 0, dashX: 0, dashZ: 0, swing: null, flash: 0
  };
}

export function createBattle(fighters) {
  return { remaining: ROUND_SECONDS, players: fighters.map(fighterState), winner: null, finished: false };
}

export function finishBattle(battle, winner) {
  battle.finished = true;
  battle.winner = winner;
}

function advanceFighter(player, rival, input, dt) {
  const style = STYLES[player.fighter.style];
  player.cooldown = Math.max(0, player.cooldown - dt);
  player.flash = Math.max(0, player.flash - dt);
  player.dash = Math.max(0, player.dash - dt);
  player.energy = Math.min(100, player.energy + (player.guard ? 9 : 19) * dt);
  player.buffer = Math.max(0, player.buffer - dt);
  if (!player.buffer) player.pendingActions = 0;
  if (input.actions) {
    player.pendingActions = input.actions;
    player.buffer = 0.42;
  }
  player.yaw = Math.atan2(rival.x - player.x, rival.z - player.z);
  player.guard = !player.swing && !player.dash && input.guard;
  if (!player.swing && !player.dash && !player.cooldown) {
    const actions = player.pendingActions;
    if ((actions & ACTION.dodge) && player.energy >= 23) {
      const length = Math.hypot(input.x, input.z);
      player.guard = false;
      player.energy -= 23;
      player.dash = 0.24;
      player.cooldown = 0.38;
      player.dashX = length > 0.1 ? input.x / length : -Math.sin(player.yaw);
      player.dashZ = length > 0.1 ? input.z / length : -Math.cos(player.yaw);
    } else if (!player.guard && (actions & ACTION.skill) && player.energy >= 42) {
      player.energy -= 42;
      player.swing = { kind: "skill", windup: 0.35, left: 0.65, hit: false };
      player.cooldown = 0.74;
    } else if (!player.guard && (actions & ACTION.attack)) {
      player.swing = { kind: "attack", windup: 0.11, left: 0.30, hit: false };
      player.cooldown = 0.34;
    }
    if (player.cooldown) player.pendingActions = 0;
  }
  let x = input.x, z = input.z, speed = style.speed;
  if (player.dash) {
    ({ dashX: x, dashZ: z } = player);
    speed = 14;
  } else if (player.guard) speed *= 0.45;
  else if (player.swing) speed *= 0.49;
  player.moving = Math.hypot(x, z) > 0.08;
  player.x += x * speed * dt;
  player.z += z * speed * dt;
  const distance = Math.hypot(player.x, player.z);
  if (distance <= ARENA_RADIUS) return;
  player.x *= ARENA_RADIUS / distance;
  player.z *= ARENA_RADIUS / distance;
}

function applyAttack(player, rival, dt) {
  const swing = player.swing;
  if (!swing) return;
  swing.left -= dt;
  swing.windup -= dt;
  if (!swing.hit && swing.windup <= 0) {
    swing.hit = true;
    const style = STYLES[player.fighter.style];
    const skill = swing.kind === "skill";
    if (!rival.dash && Math.hypot(player.x - rival.x, player.z - rival.z) <= (skill ? style.reach : 2.25)) {
      const damage = skill ? style.power : style.fast;
      rival.hp = Math.max(0, rival.hp - (rival.guard ? Math.ceil(damage * 0.24) : damage));
      rival.flash = rival.guard ? 0.11 : 0.21;
      player.energy = Math.min(100, player.energy + (rival.guard ? 3 : 6));
    }
  }
  if (swing.left <= 0) player.swing = null;
}

export function stepBattle(battle, inputs, dt = STEP, practice = false) {
  if (battle.finished) return;
  const [first, second] = battle.players;
  advanceFighter(first, second, inputs[0], dt);
  advanceFighter(second, first, inputs[1], dt);
  applyAttack(first, second, dt);
  applyAttack(second, first, dt);
  battle.remaining = Math.max(0, battle.remaining - dt);
  if (practice || (battle.remaining > 0 && first.hp && second.hp)) return;

  if (!first.hp || !second.hp) {
    finishBattle(battle, first.hp === second.hp ? null : first.hp > second.hp ? 0 : 1);
    return;
  }
  const scores = battle.players.map(player => Math.round(player.hp / STYLES[player.fighter.style].hp * 1000));
  finishBattle(battle, scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1);
}

export function cpuInput(battle, side, level = 1) {
  const player = battle.players[side];
  const rival = battle.players[1 - side];
  const distance = Math.hypot(rival.x - player.x, rival.z - player.z) || 0.01;
  const towards = { x: (rival.x - player.x) / distance, z: (rival.z - player.z) / distance };
  const time = ROUND_SECONDS - battle.remaining;
  const threat = rival.swing && !rival.swing.hit && distance < 4.4;
  const guard = Boolean(threat && (level > 1 || Math.sin(time * 6) > 0.4));
  const skill = player.energy >= 46 && distance < STYLES[player.fighter.style].reach - 0.18 && Math.sin(time * 3) > 0.25;
  const attack = distance < 2.15 && Math.sin(time * (3 + level)) > -0.25;
  const dodge = guard && level > 1 && Math.sin(time * 7) > 0.82;
  if (guard || distance > 2.05) {
    const direction = guard ? -1 : 1;
    return { x: towards.x * direction, z: towards.z * direction, guard, actions: dodge ? ACTION.dodge : skill ? ACTION.skill : 0 };
  }
  return { x: -towards.z * 0.32, z: towards.x * 0.32, guard, actions: skill ? ACTION.skill : attack ? ACTION.attack : 0 };
}

export function battleSnapshot(battle) {
  return {
    remaining: Math.round(battle.remaining * 10) / 10,
    winner: battle.winner,
    players: battle.players.map(({ x, z, yaw, hp, energy, guard, moving, dash, swing, flash }) => ({
      x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(2), hp, energy: Math.floor(energy), guard,
      moving, dash: Boolean(dash), swing: swing ? { kind: swing.kind, hit: swing.hit } : null, flash: Boolean(flash)
    }))
  };
}
