const greetings = ["こんにちは！", "こんばんは！", "はじめまして！", "よろしく！", "おかえり！", "また遊ぼう！", "ありがとう！", "ごめんね！"];
const reactions = ["ナイス！", "すごい！", "さすが！", "惜しい！", "ドンマイ！", "おめでとう！", "いい勝負！", "もう一回！"];
const lobby = ["対戦しよう！", "参加するよ！", "準備できた！", "ちょっと待って！", "練習してるよ！", "がんばろう！", "楽しみ！", "おつかれさま！"];
const emojis = [..."😀😄😂😎🤔😮😅😭😤🥳🤩😴👋👍👏🙌🙏💪🤝✌✨🔥💯🎉🏆🎮⭐💫💨🚗🏁🏎⚔🛡🏯🐉🌸🍵🍙🐳"];
export const CHAT_GROUPS = {
  touge: [
    ["あいさつ", greetings], ["リアクション", reactions],
    ["レース", [...lobby, "どのコースにする？", "ナイスドリフト！", "ナイスジャンプ！", "ゴール！"]],
    ["絵文字", emojis]
  ],
  busho: [
    ["あいさつ", greetings], ["リアクション", reactions],
    ["対戦", [...lobby, "いざ勝負！", "お見事！", "ナイス回避！", "決勝で会おう！"]],
    ["絵文字", emojis]
  ]
};
export const CHAT_LIMIT = 30;
export const CHAT_COOLDOWN = 1500;
export const CHAT_HISTORY_MS = 30 * 60 * 1000;

export function arcadeChatText(game, value) {
  return typeof value === "string" && CHAT_GROUPS[game]?.some(([, items]) => items.includes(value)) ? value : "";
}

export function playerName(value) {
  return typeof value === "string"
    ? [...value.normalize("NFKC").replace(/[\p{C}<>]/gu, "").trim()].slice(0, 14).join("")
    : "";
}
