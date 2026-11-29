import { playerName } from "./arcade-chat-rules.mjs";

export const BATTLE_PROTOCOL = "busho-v2";
export const FRIEND_CODE = /^[A-Z2-9]{6}$/;
export const MAX_TURNS = 12;
export const WINDOW_MS = 1700;
const PREP_MS = 950;
const RESULT_MS = 1050;

export const STYLES = {
  balanced: { label: "万能", hp: 110, power: 0, focus: 0, guard: 0 },
  speed: { label: "俊敏", hp: 104, power: -1, focus: 20, guard: 0 },
  power: { label: "豪腕", hp: 116, power: 4, focus: -12, guard: 0 },
  reach: { label: "堅守", hp: 108, power: 0, focus: 0, guard: 20 }
};
export const STRIKES = {
  slash: { label: "斬撃", damage: 25, perfect: 83, good: 215 },
  heavy: { label: "大技", damage: 42, perfect: 57, good: 147 }
};
export const GRADES = ["MISS", "GOOD", "PERFECT"];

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

export function hitWindows(fighter, attacking, strike = "slash", lesson = false) {
  const style = STYLES[fighter.style];
  const base = attacking ? STRIKES[strike] : { perfect: 88, good: 220 };
  const bonus = (attacking ? style.focus : style.guard) + (lesson ? 75 : 0);
  return { perfect: base.perfect + bonus, good: base.good + bonus };
}

export function gradeHit(difference, windows) {
  const offset = Math.abs(difference);
  if (offset <= windows.perfect) return 2;
  return offset <= windows.good ? 1 : 0;
}

function openTurn(battle, number, readyAt) {
  const target = battle.lesson ? 0.66 : 0.54 + battle.random() * 0.24;
  battle.turn = {
    number, attacker: (battle.first + number - 1) % 2, readyAt,
    startAt: readyAt + PREP_MS, endAt: readyAt + PREP_MS + WINDOW_MS,
    target: Math.round(target * 1000) / 1000, strike: "slash", taps: [null, null]
  };
  battle.phase = "turn";
}

export function createBattle(fighters, now, { first = 0, lesson = false, random = Math.random } = {}) {
  const battle = {
    fighters, hp: fighters.map(fighter => STYLES[fighter.style].hp),
    first, lesson, random, phase: "turn", result: null, winner: null, finishReason: "", nextAt: 0
  };
  openTurn(battle, 1, now);
  return battle;
}

export function chooseStrike(battle, side, turn, strike, now) {
  const active = battle.turn;
  if (battle.phase !== "turn" || turn !== active.number || side !== active.attacker ||
      typeof strike !== "string" || !Object.hasOwn(STRIKES, strike) || now < active.readyAt || now >= active.startAt) return false;
  active.strike = strike;
  return true;
}

export function submitTap(battle, side, turn, now) {
  const active = battle.turn;
  if (battle.phase !== "turn" || side !== 0 && side !== 1 || turn !== active.number ||
      now < active.startAt || now >= active.endAt || active.taps[side] !== null) return false;
  active.taps[side] = now;
  return true;
}

export function finishBattle(battle, winner, reason) {
  battle.winner = winner;
  battle.finishReason = reason;
  battle.phase = "finished";
}

function bestHealth(battle) {
  const [left, right] = battle.hp.map((hp, side) => hp / STYLES[battle.fighters[side].style].hp);
  return left === right ? null : left > right ? 0 : 1;
}

export function advanceBattle(battle, now) {
  if (battle.phase === "turn" && now >= battle.turn.endAt) {
    const turn = battle.turn;
    const { attacker, strike } = turn;
    const defender = 1 - attacker;
    const targetAt = turn.startAt + turn.target * WINDOW_MS;
    const grades = turn.taps.map((tap, side) => tap === null ? 0 :
      gradeHit(tap - targetAt, hitWindows(battle.fighters[side], side === attacker, strike, battle.lesson)));
    const base = STRIKES[strike].damage + STYLES[battle.fighters[attacker].style].power;
    const damage = Math.round(base * [0, 0.63, 1][grades[attacker]] * [1, 0.54, 0][grades[defender]]);
    battle.hp[defender] = Math.max(0, battle.hp[defender] - damage);
    battle.result = { attacker, strike, damage, grades, at: now };
    battle.nextAt = now + RESULT_MS;
    battle.phase = "result";
    return true;
  }
  if (battle.phase !== "result" || now < battle.nextAt) return false;
  if (!battle.lesson && (battle.hp.includes(0) || battle.turn.number >= MAX_TURNS)) {
    finishBattle(battle, bestHealth(battle), battle.hp.includes(0) ? "ko" : "health");
  } else {
    if (battle.lesson) battle.hp = battle.fighters.map(fighter => STYLES[fighter.style].hp);
    openTurn(battle, battle.turn.number + 1, now + 160);
  }
  return true;
}

export function cpuTurn(battle, now, level, random = Math.random) {
  if (battle.phase !== "turn" || now < battle.turn.readyAt) return;
  const turn = battle.turn;
  if (turn.cpuAt === undefined) {
    if (turn.attacker === 1 && !battle.lesson && random() < [0.10, 0.29, 0.40][level]) {
      chooseStrike(battle, 1, turn.number, "heavy", now);
    }
    const drift = (random() * 2 - 1) * [470, 310, 210][level];
    turn.cpuAt = turn.startAt + turn.target * WINDOW_MS + (battle.lesson ? (turn.attacker === 1 ? 95 : 500) : drift);
  }
  if (now >= turn.cpuAt && !turn.cpuSent) {
    turn.cpuSent = true;
    submitTap(battle, 1, turn.number, turn.cpuAt);
  }
}

export function battleSnapshot(battle) {
  const { number, attacker, readyAt, startAt, endAt, target, strike } = battle.turn;
  return {
    phase: battle.phase, hp: [...battle.hp], turn: { number, attacker, readyAt, startAt, endAt, target, strike },
    result: battle.result, nextAt: battle.nextAt, winner: battle.winner, reason: battle.finishReason
  };
}
