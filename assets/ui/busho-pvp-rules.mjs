import { CHARGE, SKILLS, STYLES, ULTIMATES } from "./busho-pvp-fighters.mjs?v=6";

export const BATTLE_PROTOCOL = "busho-v5";
export const INITIAL_RATING = 1500;
export const FRIEND_CODE = /^[A-Z2-9]{6}$/;
export const RUN_TOKEN = /^[0-9a-f]{32}$/;
export const MAX_TURNS = 12;
export const WINDOW_MS = 1700;
const PREP_MS = 1150;
const RESULT_MS = 1450;

export const STRIKES = {
  slash: { label: "斬撃", power: 25, perfect: 83, good: 215 },
  ultimate: { label: "必殺技", perfect: 67, good: 171 }
};
export const GRADES = ["MISS", "GOOD", "PERFECT"];

function passiveFocus(fighter, attacking, strike) {
  const skill = SKILLS[fighter.skill];
  if (!attacking) return skill.guardFocus || 0;
  return (skill.aim || 0) + ((strike === "ultimate" ? skill.ultimateFocus : skill.slashFocus) || 0);
}

export function hitWindows(fighter, attacking, strike = "slash", lesson = false) {
  const style = STYLES[fighter.style];
  const base = attacking ? STRIKES[strike] : { perfect: 88, good: 220 };
  const innate = attacking ? style.focus + (strike === "ultimate" ? ULTIMATES[fighter.ultimate].focus : 0) : style.guard;
  const bonus = (lesson ? 75 : 0) + innate + passiveFocus(fighter, attacking, strike);
  return { perfect: base.perfect + bonus, good: base.good + bonus };
}

export function gradeHit(difference, windows) {
  const offset = Math.abs(difference);
  if (offset <= windows.perfect) return 2;
  return offset <= windows.good ? 1 : 0;
}

export function hitAccuracy(difference, windows) {
  const offset = Math.abs(difference);
  if (offset > windows.good) return 0;
  const ratio = offset / windows.good;
  return Math.max(1, Math.round(100 - ratio * (28 + 55 * ratio)));
}

function openTurn(battle, number, readyAt) {
  const target = battle.lesson ? .66 : number === 1 ? .23 + battle.random() * .57
    : .23 + ((battle.turn.target - .23 + .11 + battle.random() * .35) % .57 + .57) % .57;
  const attacker = (battle.first + number - 1) % 2;
  const startAt = readyAt + PREP_MS + (battle.charge[attacker] === 100 ? 1300 : 0);
  battle.turn = {
    number, attacker, readyAt, startAt, endAt: startAt + WINDOW_MS,
    target: Math.round(target * 1000) / 1000, strike: "slash", taps: [null, null]
  };
  battle.phase = "turn";
}

export function createBattle(fighters, now, { first = 0, lesson = false, random = Math.random, carry } = {}) {
  const battle = {
    fighters, hp: fighters.map(fighter => STYLES[fighter.style].hp),
    charge: [0, 0], firstChargeUsed: [false, false],
    first, lesson, random, phase: "turn", result: null, winner: null, finishReason: "", nextAt: 0
  };
  if (carry) {
    battle.hp[0] = Math.min(battle.hp[0], carry.hp + Math.ceil(battle.hp[0] * .25));
    battle.charge[0] = carry.charge;
  }
  if (lesson) battle.charge[0] = 100;
  openTurn(battle, 1, now);
  return battle;
}

export function chooseStrike(battle, side, turn, strike, now) {
  const active = battle.turn;
  if (battle.phase !== "turn" || turn !== active.number || side !== active.attacker ||
      typeof strike !== "string" || !Object.hasOwn(STRIKES, strike) || now < active.readyAt || now >= active.startAt ||
      (strike === "ultimate" && battle.charge[side] < 100)) return false;
  active.strike = strike;
  return true;
}

export function submitTap(battle, side, turn, now) {
  const active = battle.turn;
  if (battle.phase !== "turn" || (side !== 0 && side !== 1) || turn !== active.number ||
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

function scoreTurn(battle, now) {
  const { attacker, strike, number, startAt, target, taps } = battle.turn;
  const defender = 1 - attacker;
  const [attackingFighter, defendingFighter] = [battle.fighters[attacker], battle.fighters[defender]];
  const attackSkill = SKILLS[attackingFighter.skill];
  const guardSkill = SKILLS[defendingFighter.skill];
  const ultimate = strike === "ultimate" ? ULTIMATES[attackingFighter.ultimate] : null;
  const maxHP = battle.fighters.map(fighter => STYLES[fighter.style].hp);
  const low = side => battle.hp[side] * 2 <= maxHP[side];
  const targetAt = startAt + target * WINDOW_MS;
  const offsets = taps.map(tap => tap === null ? null : Math.round(tap - targetAt));
  const windows = battle.fighters.map((fighter, side) => hitWindows(fighter, side === attacker, strike, battle.lesson));
  const grades = offsets.map((offset, side) => offset === null ? 0 : gradeHit(offset, windows[side]));
  const accuracy = offsets.map((offset, side) => offset === null ? 0 : hitAccuracy(offset, windows[side]));
  const aimed = accuracy[attacker] >= 90;
  const guarded = grades[defender];
  const skillAim = accuracy[attacker] >= 74;
  const retaliating = battle.result?.attacker === defender && battle.result.damage > 0;
  const pressured = side => battle.hp[side] <= maxHP[side] * .80;
  const skillPower = (skillAim ? attackSkill.accuracyDamage || 0 : 0)
    + (pressured(attacker) || retaliating ? attackSkill.lowDamage || 0 : 0)
    + (pressured(defender) || guarded < 2 ? attackSkill.pursuit || 0 : 0)
    + (number <= 4 ? attackSkill.earlyDamage || 0 : 0) + (number >= 5 ? attackSkill.lateDamage || 0 : 0);
  const power = (ultimate?.power ?? STRIKES[strike].power) + STYLES[attackingFighter.style].power + skillPower
    + (aimed ? ultimate?.accuracyDamage || 0 : 0) + (low(attacker) ? ultimate?.lowDamage || 0 : 0);
  const shield = guarded === 2 ? .18 : guarded === 1 ? 1 - accuracy[defender] * .009 : 1;
  const incoming = power * accuracy[attacker] / 100;
  const minimum = incoming > 0 ? Math.max(1, Math.ceil(incoming * .15)) : 0;
  const rawDamage = Math.round(incoming * Math.max(shield, ultimate?.pierce || 0));
  const protection = (guardSkill.flatGuard || 0)
    + (battle.hp[defender] - rawDamage <= maxHP[defender] * .80 ? guardSkill.lowGuard || 0 : 0)
    + (guarded > 0 ? guardSkill.timedGuard || 0 : 0);
  const damage = Math.max(minimum, rawDamage - protection);
  const skillActivated = battle.fighters.map((fighter, side) =>
    grades[side] > 0 && passiveFocus(fighter, side === attacker, strike) > 0);
  skillActivated[attacker] ||= skillPower > 0 && rawDamage > 0;
  skillActivated[defender] ||= damage < rawDamage;
  const healing = [0, 0];
  if (damage) {
    healing[attacker] = Math.min(maxHP[attacker] - battle.hp[attacker], (ultimate?.heal || 0) + (skillAim ? attackSkill.hitHeal || 0 : 0));
    skillActivated[attacker] ||= skillAim && !!attackSkill.hitHeal && healing[attacker] > (ultimate?.heal || 0);
  }
  battle.hp[defender] = Math.max(0, battle.hp[defender] - damage);
  if (guarded > 0 && battle.hp[defender] > 0) {
    healing[defender] = Math.min(maxHP[defender] - battle.hp[defender], guardSkill.guardHeal || 0);
    skillActivated[defender] ||= healing[defender] > 0;
  }
  battle.hp = battle.hp.map((hp, side) => hp + healing[side]);
  for (const [side, fighter] of battle.fighters.entries()) {
    const skill = SKILLS[fighter.skill];
    const build = CHARGE[ULTIMATES[fighter.ultimate].charge];
    const backgroundCharge = build.base + fighter.chargeBonus;
    const nativeGain = side === attacker
      ? build.hit * accuracy[side] / 100 + (aimed ? build.precision || 0 : 0)
      : build.guard * accuracy[side] / 100 + (damage ? build.wounded || 0 : 0);
    const success = grades[side] > 0;
    const firstGain = success && number <= 6 && !battle.firstChargeUsed[side] ? skill.firstActionCharge || 0 : 0;
    const skillGain = (success ? skill.turnCharge || 0 : 0) + (side === attacker
      ? (success ? skill.hitCharge || 0 : 0)
      : (success ? skill.guardCharge || 0 : 0) + (damage ? skill.woundedCharge || 0 : 0));
    if (side === attacker && ultimate) {
      battle.charge[side] = (ultimate.refund || 0) + (skill.refund || 0) + firstGain;
      skillActivated[side] ||= !!skill.refund || firstGain > 0;
      battle.firstChargeUsed[side] ||= firstGain > 0;
    } else {
      const baseline = Math.min(100, battle.charge[side] + Math.round(backgroundCharge + nativeGain));
      battle.charge[side] = Math.min(100, baseline + skillGain + firstGain);
      skillActivated[side] ||= battle.charge[side] > baseline;
      battle.firstChargeUsed[side] ||= firstGain > 0 && battle.charge[side] > baseline;
    }
  }
  battle.result = { attacker, strike, damage, healing, grades, accuracy, offsets, skillActivated, at: now };
  battle.nextAt = now + RESULT_MS + (ultimate ? 850 : 0);
  battle.phase = "result";
}

export function advanceBattle(battle, now) {
  if (battle.phase === "turn" && now >= battle.turn.endAt) {
    scoreTurn(battle, now);
    return true;
  }
  if (battle.phase !== "result" || now < battle.nextAt) return false;
  if (!battle.lesson && (battle.hp.includes(0) || battle.turn.number >= MAX_TURNS)) {
    finishBattle(battle, bestHealth(battle), battle.hp.includes(0) ? "ko" : "health");
  } else {
    if (battle.lesson) {
      battle.hp = battle.fighters.map(fighter => STYLES[fighter.style].hp);
      battle.charge[0] = 100;
    }
    openTurn(battle, battle.turn.number + 1, now + 160);
  }
  return true;
}

export function survivalDifficulty(wins) {
  return 2.17 + 1.61 * wins / (wins + 5);
}

export function cpuTurn(battle, now, level, random = Math.random) {
  if (battle.phase !== "turn" || now < battle.turn.readyAt) return;
  const turn = battle.turn;
  if (turn.cpuAt === undefined) {
    if (turn.attacker === 1 && !battle.lesson && battle.charge[1] >= 100) {
      chooseStrike(battle, 1, turn.number, "ultimate", now);
    }
    const spread = Math.max(44, 480 - level * 115);
    const drift = (random() * 2 - 1) * spread;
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
    phase: battle.phase, hp: [...battle.hp], charge: [...battle.charge],
    turn: { number, attacker, readyAt, startAt, endAt, target, strike },
    result: battle.result, nextAt: battle.nextAt, winner: battle.winner, reason: battle.finishReason
  };
}

export function ratingDelta(first, second, winner) {
  const expected = 1 / (1 + 10 ** ((second - first) / 400));
  const score = winner === null ? .5 : winner === 0 ? 1 : 0;
  const change = Math.round(32 * (score - expected));
  return Math.max(100 - first, Math.min(second - 100, change)) || 0;
}
