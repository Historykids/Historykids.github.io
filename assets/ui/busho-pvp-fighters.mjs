import { playerName } from "./arcade-chat-rules.mjs";

export const STYLES = {
  balanced: { label: "万能", hp: 110, power: 0, focus: 0, guard: 0 },
  speed: { label: "俊敏", hp: 104, power: -1, focus: 20, guard: 0 },
  power: { label: "豪腕", hp: 116, power: 4, focus: -12, guard: 0 },
  reach: { label: "堅守", hp: 108, power: 0, focus: 0, guard: 20 }
};
export const COLORS = ["#c64d42", "#496fc2", "#4a9277", "#9a6ab1", "#c88d3c", "#4c879b", "#626c81", "#b95e80"];
export const HELMETS = { horns: "鍬形", moon: "三日月", antlers: "鹿角", crest: "前立て", none: "兜なし" };
export const SKIN_COLORS = ["#edbc96", "#d9a27d", "#bd815d", "#a36a50", "#84533d", "#684031"];
export const HAIR_STYLES = ["短髪", "総髪", "ちょんまげ", "剃髪"];
export const HAIR_COLORS = ["#22202a", "#462c29", "#6b4c37", "#c5b9b0"];
export const PARTS = {
  height: ["身長", 80, 120, 100],
  shoulders: ["肩幅", 75, 130, 100],
  torso: ["胴の長さ", 82, 118, 100],
  arms: ["腕の長さ", 75, 125, 100],
  legs: ["脚の長さ", 80, 120, 100],
  face: ["顔の幅", 75, 125, 100],
  eyes: ["目の大きさ", 60, 140, 100],
  nose: ["鼻の高さ", 60, 145, 100],
  skin: ["肌の色", 0, SKIN_COLORS.length - 1, 1],
  hair: ["髪型", 0, HAIR_STYLES.length - 1, 0],
  hairColor: ["髪の色", 0, HAIR_COLORS.length - 1, 0]
};
export const DEFAULT_PARTS = Object.fromEntries(Object.entries(PARTS).map(([id, [, , , value]]) => [id, value]));

export const SKILLS = {
  fire: { name: "火力集中", text: "命中率74%以上の攻撃でダメージ＋7。", accuracyDamage: 7 },
  gold: { name: "勢いに乗る", text: "命中した攻撃で必殺ゲージ＋6。", hitCharge: 6 },
  stone: { name: "鉄壁の備え", text: "防御に失敗しても、受けるダメージを4軽減。", flatGuard: 4 },
  tempest: { name: "風の踏み込み", text: "斬撃のタイミング判定が12ms、必殺技の判定が30ms広がる。", slashFocus: 12, ultimateFocus: 30 },
  clarity: { name: "心眼", text: "防御のタイミング判定が25ms広がる。", guardFocus: 25 },
  pursuit: { name: "追撃の構え", text: "相手の体力が80％以下か、防御がPERFECT未満なら命中ダメージ＋5。", pursuit: 5 },
  grit: { name: "背水の陣", text: "直前に被弾するか、自分の体力が80％以下になると命中ダメージ＋7。", lowDamage: 7 },
  poise: { name: "集中の呼吸", text: "GOOD以上の防御で体力が4回復。", guardHeal: 4 },
  steadfast: { name: "不動の守り", text: "GOOD以上の防御で必殺ゲージ＋9。", guardCharge: 9 },
  triple: { name: "勢いの継承", text: "攻撃か防御がGOOD以上なら必殺ゲージ＋3。", turnCharge: 3 },
  dawn: { name: "先陣", text: "最初の6ターンの成功入力で、1回だけ必殺ゲージ＋24。", firstActionCharge: 24 },
  moon: { name: "静かな太刀", text: "斬撃のタイミング判定が24ms広がる。", slashFocus: 24 },
  courage: { name: "堅忍", text: "体力が80％以下になる被弾のダメージを6軽減。", lowGuard: 6 },
  resolve: { name: "手当て", text: "命中率74%以上の攻撃で体力が3回復。", hitHeal: 3 },
  opening: { name: "序盤の猛攻", text: "最初の4ターンの命中ダメージ＋5。", earlyDamage: 5 },
  patient: { name: "終盤の一手", text: "5ターン目以降の命中ダメージ＋6。", lateDamage: 6 },
  echo: { name: "間合いの達人", text: "すべての攻撃のタイミング判定が12ms広がる。", aim: 12 },
  shield: { name: "受け流し", text: "防御入力をGOOD以上で成功させるとダメージを6軽減。", timedGuard: 6 },
  spirit: { name: "気力温存", text: "GOOD以上の防御で必殺ゲージ＋4。必殺技を使うとゲージが15残る。", guardCharge: 4, refund: 15 },
  rage: { name: "反撃の意志", text: "ダメージを受けたターンに必殺ゲージ＋7。", woundedCharge: 7 }
};

export const ULTIMATES = {
  blaze: { name: "焔の太刀", text: "強烈な一撃。相手の防御を一部貫通。", power: 56, focus: -15, pierce: .23, charge: "attack", color: 0xff783f },
  solar: { name: "日輪の連斬", text: "合わせやすい連斬。次の必殺ゲージが8残る。", power: 44, focus: 29, refund: 8, charge: "quick", color: 0xffd163 },
  bastion: { name: "葵の守り", text: "命中すると体力が16回復。", power: 45, focus: 5, heal: 16, charge: "guard", color: 0x85dca9 },
  gale: { name: "疾風の一閃", text: "判定が狭い高威力の一撃。", power: 69, focus: -34, charge: "slow", color: 0xff9c64 },
  divine: { name: "蒼天の太刀", text: "完全防御の上からもダメージが入る。", power: 49, focus: 0, pierce: .39, charge: "guard", color: 0xa7dfff },
  dragon: { name: "蒼竜の斬撃", text: "命中率90%以上でダメージ＋13。", power: 51, focus: -2, accuracyDamage: 13, charge: "accuracy", color: 0x72caff },
  crimson: { name: "紅蓮の突撃", text: "残り体力が半分以下ならダメージ＋16。", power: 50, focus: 0, lowDamage: 16, charge: "wounded", color: 0xff6269 },
  bell: { name: "桔梗の閃き", text: "成功範囲が広い。命中で体力が7回復。", power: 44, focus: 34, heal: 7, charge: "accuracy", color: 0xce9afa },
  spear: { name: "武神の突き", text: "高威力で、防御を少し貫通。", power: 62, focus: -20, pierce: .12, charge: "guard", color: 0xffe3a1 },
  arrows: { name: "三段の攻め", text: "次の必殺ゲージが20残る連撃。", power: 47, focus: 9, refund: 20, charge: "steady", color: 0x94dfc2 },
  shadow: { name: "影抜き", text: "防御を大きく貫通。狙える範囲は狭め。", power: 44, focus: -21, pierce: .53, charge: "slow", color: 0xc3a6ff },
  tide: { name: "潮返し", text: "命中すると体力が12回復する。", power: 46, focus: 17, heal: 12, charge: "guard", color: 0x91ebff },
  thunder: { name: "雷鳴", text: "命中率90%以上でダメージ＋19。", power: 46, focus: -13, accuracyDamage: 19, charge: "attack", color: 0xffeb82 },
  frost: { name: "霜の太刀", text: "合わせやすく、防御を少し貫通。", power: 42, focus: 27, pierce: .16, charge: "steady", color: 0xbbf6ff },
  ember: { name: "残り火", text: "残り体力が半分以下でダメージ＋21。", power: 43, focus: 4, lowDamage: 21, charge: "wounded", color: 0xff8d63 },
  swift: { name: "瞬歩", text: "威力控えめで、発動までが早い。", power: 40, focus: 25, charge: "quick", color: 0xf8edc3 },
  comet: { name: "彗星落とし", text: "狙える範囲がとても狭い、最大威力の一撃。", power: 76, focus: -41, charge: "slow", color: 0xff995d },
  spirit: { name: "魂返し", text: "命中で体力が20回復する。", power: 41, focus: -1, heal: 20, charge: "wounded", color: 0xabf4ae },
  mirage: { name: "陽炎斬り", text: "防御を一部貫通し、次の必殺ゲージが12残る。", power: 45, focus: -7, refund: 12, pierce: .21, charge: "steady", color: 0xffbc9d },
  dawn: { name: "暁の斬光", text: "威力と合わせやすさのバランス型。", power: 50, focus: 14, charge: "attack", color: 0xffd18f }
};

export const CHARGE = {
  attack: { label: "攻撃でたまりやすい", base: 5, hit: 21, guard: 7 },
  quick: { label: "毎ターン速め", base: 12, hit: 12, guard: 8 },
  guard: { label: "防御でたまりやすい", base: 6, hit: 9, guard: 23 },
  slow: { label: "じっくりためる", base: 5, hit: 13, guard: 8 },
  accuracy: { label: "精密な攻撃で加速", base: 6, hit: 15, guard: 10, precision: 8 },
  wounded: { label: "被弾で加速", base: 7, hit: 12, guard: 8, wounded: 10 },
  steady: { label: "攻防で均等にたまる", base: 8, hit: 14, guard: 14 }
};

const roster = [
  ["nobunaga", "織田信長", "balanced", 0, "horns", "fire", "火縄の采配", "blaze", "天下布武", 0],
  ["hideyoshi", "豊臣秀吉", "speed", 4, "crest", "gold", "機転", "solar", "日輪連斬", 3],
  ["ieyasu", "徳川家康", "power", 2, "crest", "stone", "三河の堅陣", "bastion", "三つ葉葵", 1],
  ["shingen", "武田信玄", "power", 0, "antlers", "tempest", "疾きこと風のごとく", "gale", "風林火山", 2],
  ["kenshin", "上杉謙信", "reach", 5, "crest", "clarity", "軍神の眼", "divine", "毘沙門の太刀", -1],
  ["masamune", "伊達政宗", "balanced", 1, "moon", "pursuit", "奥州の追撃", "dragon", "独眼竜", 1],
  ["yukimura", "真田幸村", "reach", 7, "antlers", "grit", "赤備えの気迫", "crimson", "六文銭の一閃", 0],
  ["mitsuhide", "明智光秀", "speed", 3, "horns", "poise", "静心", "bell", "桔梗の舞", -1],
  ["tadakatsu", "本多忠勝", "reach", 6, "antlers", "steadfast", "無傷の猛将", "spear", "蜻蛉切", -2],
  ["motonari", "毛利元就", "balanced", 2, "moon", "triple", "三矢の結束", "arrows", "三矢の太刀", 0]
];

export const ROSTER = roster.map(([id, name, style, color, helmet, skill, skillName, ultimate, ultimateName, chargeBonus]) =>
  ({ id, name, style, color, helmet, skill, skillName, ultimate, ultimateName, chargeBonus, parts: DEFAULT_PARTS }));
export const DEFAULT_CUSTOM = {
  id: "custom", name: "自作武将", style: "balanced", color: 0, helmet: "horns",
  skill: "echo", skillName: SKILLS.echo.name, ultimate: "dawn", ultimateName: "秘伝の一撃", chargeBonus: 0, parts: DEFAULT_PARTS
};

function known(pool, id, fallback) {
  return typeof id === "string" && Object.hasOwn(pool, id) ? id : fallback;
}

export function validFighter(value) {
  const preset = ROSTER.find(fighter => fighter.id === value?.id);
  if (preset) return preset;
  if (value?.id !== "custom") return null;
  const name = playerName(value.name);
  const style = known(STYLES, value.style);
  const helmet = known(HELMETS, value.helmet);
  if (!name || !style || !helmet || !Number.isInteger(value.color) || !COLORS[value.color]) return null;
  const skill = known(SKILLS, value.skill, DEFAULT_CUSTOM.skill);
  const ultimate = known(ULTIMATES, value.ultimate, DEFAULT_CUSTOM.ultimate);
  const parts = Object.fromEntries(Object.entries(PARTS).map(([id, [, min, max, fallback]]) => {
    const part = value.parts?.[id];
    return [id, Number.isInteger(part) ? Math.max(min, Math.min(max, part)) : fallback];
  }));
  return {
    id: "custom", name, style, color: value.color, helmet, parts, skill, ultimate, chargeBonus: 0,
    skillName: playerName(value.skillName) || SKILLS[skill].name,
    ultimateName: playerName(value.ultimateName) || (value.skill === "秘伝の一撃" ? value.skill : ULTIMATES[ultimate].name)
  };
}
