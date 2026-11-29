import { arcadeSocket, connectHomeChat, createArcadeChat } from "./arcade-chat.mjs?v=1";
import { playerName } from "./arcade-chat-rules.mjs?v=1";
import { battleControls } from "./busho-pvp-input.mjs?v=1";
import {
  BATTLE_PROTOCOL, COLORS, DEFAULT_CUSTOM, FRIEND_CODE, HELMETS, IDLE, ROSTER, ROUND_SECONDS, STEP,
  STYLES, cpuInput, createBattle, stepBattle, validFighter
} from "./busho-pvp-rules.mjs?v=1";
import { raceName, readRaceStorage, saveRaceStorage } from "./touge-racing-profile.mjs?v=6";

const $ = id => document.getElementById(id);
const storage = "historykids.bushoPvp.";
let name = playerName(readRaceStorage(storage + "name")) || raceName();
if (!name) name = "武将" + (1000 + crypto.getRandomValues(new Uint16Array(1))[0] % 9000);
saveRaceStorage(storage + "name", name);
let custom;
try { custom = validFighter(JSON.parse(readRaceStorage(storage + "custom"))); } catch {}
const savedId = readRaceStorage(storage + "fighter");
let chosen = [...ROSTER, custom].find(fighter => fighter?.id === savedId) || ROSTER[0];
let socket, heartbeat, online, local, state, cup, scene, scenePromise, playerSide = 0, onOverlayAction;
let sequence = 0;
let inviteUrl = "";
let frameAt = 0, carry = 0, lastSent = 0;
const MODE_NAMES = { match: "オンライン対戦", friend: "友達と対戦", tournament: "オンライン4人トーナメント" };
const MODE_ERRORS = {
  "room-not-found": "部屋が見つかりません。部屋コードと、友達が部屋にいるか確認してね。",
  "room-full": "この部屋は満員です。",
  "invalid-player": "プレイヤー情報を確認できませんでした。ページを読み直してね。",
  "queue-timeout": "待ち時間が過ぎました。もう一度マッチングしてね。",
  "inactive": "接続がタイムアウトしました。入り直してね。"
};
const COLOR_NAMES = ["朱", "藍", "緑", "紫", "金", "水色", "鉄紺", "桃"];
const LESSONS = [
  ["移動してみよう。WASD・矢印キー、スマホは左スティック。", player => player.moving],
  ["攻撃してみよう。J キー、スマホは「攻撃」。", player => player.swing?.kind === "attack"],
  ["ガードしてみよう。L キー、スマホは「ガード」を長押し。", player => player.guard],
  ["回避してみよう。Shift キー、スマホは「回避」。", player => player.dash > 0],
  ["気力が42以上になったら必殺技。K キー、スマホは「必殺技」。", player => player.swing?.kind === "skill"]
];

const refreshHomeChat = connectHomeChat($("home-chat"), "busho", () => $("home-view").hidden ? "" : name);
const roomChat = createArcadeChat($("room-chat"), { game: "busho", title: "対戦部屋チャット",
  send: text => send({ type: "chat", text })
});
const controls = battleControls($("joystick"), $("touch-controls").querySelectorAll("[data-action]"),
  () => Boolean(!$("battle").hidden && state && (local?.running || online?.playing)));

function node(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}

function updateRoster() {
  $("fighter-current").textContent = chosen.name + " · " + STYLES[chosen.style].label + " · " + chosen.skill;
  $("fighter-roster").replaceChildren(...[...ROSTER, ...(custom ? [custom] : [])].map(fighter => {
    const button = node("button");
    button.type = "button";
    button.style.setProperty("--armor", COLORS[fighter.color]);
    button.setAttribute("aria-pressed", String(chosen.id === fighter.id));
    button.append(node("strong", fighter.name), node("small", STYLES[fighter.style].label + " · " + fighter.skill));
    button.addEventListener("click", () => {
      chosen = fighter;
      saveRaceStorage(storage + "fighter", chosen.id);
      updateRoster();
      $("fighter-roster").querySelector('[aria-pressed="true"]').focus();
    });
    return button;
  }));
}

for (const [id, label] of Object.entries(STYLES)) $("custom-style").add(new Option(label.label, id));
for (const [id, label] of Object.entries(HELMETS)) $("custom-helmet").add(new Option(label, id));
COLORS.forEach((color, index) => {
  const label = node("label");
  const input = node("input");
  Object.assign(input, { type: "radio", name: "armor-color", value: String(index) });
  input.setAttribute("aria-label", COLOR_NAMES[index]);
  const swatch = node("span");
  swatch.style.setProperty("--armor", color);
  label.append(input, swatch);
  $("custom-colors").append(label);
});

$("edit-custom").onclick = () => {
  const draft = custom || DEFAULT_CUSTOM;
  $("custom-name").value = draft.name;
  $("custom-style").value = draft.style;
  $("custom-helmet").value = draft.helmet;
  $("custom-colors").querySelector('input[value="' + draft.color + '"]').checked = true;
  $("custom-error").textContent = "";
  $("custom-dialog").showModal();
};
$("close-custom").onclick = () => $("custom-dialog").close();
$("custom-form").onsubmit = event => {
  event.preventDefault();
  const color = Number(new FormData(event.currentTarget).get("armor-color"));
  const fighter = validFighter({ id: "custom", name: $("custom-name").value, style: $("custom-style").value, helmet: $("custom-helmet").value, color });
  if (!fighter) {
    $("custom-error").textContent = "表示できる文字で武将名を入力してね。";
    return;
  }
  chosen = custom = fighter;
  saveRaceStorage(storage + "custom", JSON.stringify(custom));
  saveRaceStorage(storage + "fighter", "custom");
  $("custom-dialog").close();
  updateRoster();
};

function updateName() { $("rename").textContent = name + " · 名前変更"; }
$("rename").onclick = () => {
  $("player-name").value = name;
  $("name-error").textContent = "";
  $("name-dialog").showModal();
};
$("close-name").onclick = () => $("name-dialog").close();
$("name-form").onsubmit = event => {
  event.preventDefault();
  const next = playerName($("player-name").value);
  if (!next) {
    $("name-error").textContent = "表示できる文字で名前を入力してね。";
    return;
  }
  name = next;
  saveRaceStorage(storage + "name", name);
  updateName();
  refreshHomeChat();
  $("name-dialog").close();
};
updateRoster();
updateName();

function report(message = "") {
  $("game-error").textContent = message;
  $("game-error").hidden = !message;
}

function showPlay() {
  $("home-view").hidden = $("games-link").hidden = $("rename").hidden = true;
  $("play-view").hidden = $("home-link").hidden = false;
  report();
  refreshHomeChat();
  window.scrollTo(0, 0);
}

function closeSocket() {
  clearInterval(heartbeat);
  clearTimeout(online?.timeout);
  const connection = socket;
  socket = null;
  if (connection?.readyState === WebSocket.OPEN) connection.send('{"type":"leave"}');
  connection?.close();
}

function goHome(message = "") {
  closeSocket();
  ++sequence;
  online = local = state = cup = null;
  $("home-view").hidden = $("games-link").hidden = $("rename").hidden = false;
  for (const id of ["play-view", "home-link", "lobby-panel", "battle", "room-chat", "bracket-panel", "lesson-panel"]) $(id).hidden = true;
  controls.clear();
  refreshHomeChat();
  report(message);
  window.scrollTo(0, 0);
}

function showOptions(target, scroll = true) {
  for (const id of ["cpu-options", "friend-options", "tournament-options"]) $(id).hidden = id !== target;
  if (scroll) $(target).scrollIntoView({ block: "nearest" });
}

$("home-link").onclick = $("stop-online").onclick = () => goHome();
$("cpu-mode").onclick = () => showOptions("cpu-options");
$("friend-mode").onclick = () => showOptions("friend-options");
$("tournament-mode").onclick = () => showOptions("tournament-options");
const inviteCode = new URL(location.href).searchParams.get("room");
if (FRIEND_CODE.test(inviteCode ?? "")) {
  $("join-code").value = inviteCode;
  showOptions("friend-options", false);
  requestAnimationFrame(() => $("friend-options").scrollIntoView({ block: "nearest" }));
}

function cpuFighter(exclude = []) {
  const pool = ROSTER.filter(fighter => !exclude.includes(fighter.id));
  return pool[Math.floor(Math.random() * pool.length)];
}

function overlay(title = "", message = "", action, callback) {
  $("battle-overlay").hidden = !title;
  $("overlay-title").textContent = title;
  $("overlay-copy").textContent = message;
  $("overlay-action").textContent = action || "";
  $("overlay-action").hidden = !action;
  onOverlayAction = callback;
}
$("overlay-action").onclick = () => onOverlayAction?.();

async function setupBattle(players, snapshot, side, title) {
  const request = ++sequence;
  controls.clear();
  playerSide = side;
  state = snapshot;
  $("battle").hidden = false;
  for (const [index, player] of players.entries()) {
    $("name-" + index).textContent = player.name + (index === side ? "（自分）" : "");
    $("fighter-" + index).textContent = player.fighter.name + " · " + player.fighter.skill;
    $("hp-" + index).max = STYLES[player.fighter.style].hp;
  }
  $("turn-label").textContent = title;
  paintHud();
  try {
    scenePromise ??= import("./busho-pvp-scene.mjs?v=1").then(module => module.createBushoScene($("battle-canvas")));
    scene = await scenePromise;
    if (request !== sequence) return false;
    scene.setFighters(players.map(player => player.fighter));
    scene.draw(state, 0, true);
    return true;
  } catch {
    scenePromise = null;
    if (request === sequence) goHome("3D画面を開けませんでした。ブラウザのWebGLを有効にしてから試してね。");
    return false;
  }
}

function paintHud() {
  if (!state) return;
  const infinite = ["tutorial", "practice"].includes(local?.kind) && local.running;
  $("timer").textContent = infinite ? "∞" : String(Math.ceil(state.remaining));
  for (const [side, player] of state.players.entries()) {
    $("hp-" + side).value = player.hp;
    $("energy-" + side).value = player.energy;
  }
}

async function startLocal(kind, opponent = cpuFighter([chosen.id]), level = Number($("difficulty").value)) {
  if ($("play-view").hidden) showPlay();
  const battle = createBattle([chosen, opponent]);
  local = { battle, running: true, kind, opponent, level, lesson: 0, moveTime: 0 };
  $("lesson-panel").hidden = $("lesson-task").hidden = kind !== "tutorial";
  carry = 0;
  if (kind === "tutorial") {
    battle.players[0].energy = 100;
    $("lesson-task").hidden = false;
    $("lesson-progress").textContent = "1 / " + LESSONS.length + "　" + LESSONS[0][0];
  }
  const labels = { cpu: "CPU対戦", practice: "CPU練習", tutorial: "操作練習", cup: cup?.stage ? "決勝" : "準決勝" };
  overlay();
  await setupBattle([{ name, fighter: chosen }, { name: kind === "tutorial" ? "練習相手" : "CPU", fighter: opponent }], battle, 0, labels[kind]);
}

function lessonStep(player, dt) {
  const lesson = LESSONS[local.lesson];
  if (!lesson) return;
  if (local.lesson === 0) local.moveTime += player.moving ? dt : 0;
  if (!lesson[1](player) || (local.lesson === 0 && local.moveTime < 0.25)) return;
  local.lesson++;
  $("lesson-progress").textContent = local.lesson === LESSONS.length
    ? "全操作クリア！ そのまま練習できるよ。"
    : (local.lesson + 1) + " / " + LESSONS.length + "　" + LESSONS[local.lesson][0];
}

function resultTitle(winner, side) {
  if (winner === null) return "引き分け";
  return winner === side ? "勝利！" : "敗北";
}

function endLocal() {
  const { kind, battle, opponent } = local;
  local.running = false;
  controls.clear();
  if (kind !== "cup") {
    overlay(resultTitle(battle.winner, 0), "", "もう一度", () => startLocal(kind, opponent));
    return;
  }
  const won = battle.winner === 0;
  const title = resultTitle(battle.winner, 0);
  if (battle.winner !== null) {
    cup.rounds[cup.stage ? 2 : 0].winner = won ? "self" : opponent.id;
    if (!cup.stage) cup.rounds[2].players = [won ? cup.self : { id: opponent.id, name: opponent.name }, cup.challenger];
    showBracket(cup.rounds);
  }
  if (won && cup.stage === 0) {
    overlay(title, "決勝進出！", "決勝へ進む", () => {
      cup.stage = 1;
      startLocal("cup", cup.finalFighter, 2);
    });
  } else if (battle.winner === null) {
    overlay(title, "", "この試合をやり直す", () => startLocal("cup", opponent, 2));
  } else {
    overlay(won ? "優勝！" : title, won ? "CPUトーナメントを制覇したよ。" : "", "もう一度挑戦", startCup);
  }
}

function showBracket(rounds) {
  $("bracket-panel").hidden = false;
  $("bracket").replaceChildren(...rounds.map(round => {
    const entry = node("li");
    entry.append(node("b", round.title));
    for (const player of round.players) {
      const label = node(round.winner === player.id ? "strong" : "span", player.name + (round.winner === player.id ? "（勝利）" : ""));
      entry.append(label);
    }
    if (!round.players.length) entry.append(node("span", "対戦相手が決まるまでお待ちください。"));
    return entry;
  }));
}

function startCup() {
  const first = cpuFighter([chosen.id]);
  const other = cpuFighter([chosen.id, first.id]);
  const finalist = cpuFighter([chosen.id, first.id, other.id]);
  const self = { id: "self", name };
  const challenger = { id: finalist.id, name: finalist.name };
  cup = { stage: 0, finalFighter: finalist, self, challenger, rounds: [
    { title: "準決勝 A", players: [self, { id: first.id, name: first.name }] },
    { title: "準決勝 B", players: [{ id: other.id, name: other.name }, challenger], winner: finalist.id },
    { title: "決勝", players: [] }
  ] };
  showBracket(cup.rounds);
  startLocal("cup", first, 2);
}

$("start-cpu").onclick = () => startLocal("cpu");
$("start-cup").onclick = startCup;
$("tutorial-mode").onclick = $("restart-lesson").onclick = () => startLocal("tutorial");
$("practice").onclick = () => {
  $("practice").hidden = true;
  startLocal("practice");
};

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...crypto.getRandomValues(new Uint8Array(6))].map(value => alphabet[value % alphabet.length]).join("");
}

function send(message) {
  if (socket?.readyState !== WebSocket.OPEN) return false;
  socket.send(JSON.stringify(message));
  return true;
}

function openOnline(mode, { code, create } = {}) {
  showPlay();
  online = { mode, code, create, playing: false };
  $("lobby-panel").hidden = false;
  $("lobby-title").textContent = MODE_NAMES[mode];
  $("lobby-status").textContent = "接続中…";
  $("invite").hidden = $("practice").hidden = true;
  $("invite-url").hidden = true;
  $("copy-status").textContent = "";
  roomChat.history([]);
  try {
    socket = arcadeSocket("busho/" + mode, code ? { code, create: create ? "1" : "0" } : {});
  } catch {
    goHome("オンライン対戦に接続できませんでした。");
    return;
  }
  const connection = socket;
  online.timeout = setTimeout(() => {
    if (connection === socket) goHome("サーバーへの接続がタイムアウトしました。");
  }, 10000);
  connection.addEventListener("open", () => {
    if (connection !== socket) return;
    heartbeat = setInterval(() => send({ type: "ping" }), 25000);
  });
  connection.addEventListener("message", event => {
    if (connection === socket) onlineMessage(JSON.parse(event.data));
  });
  connection.addEventListener("close", () => {
    if (connection !== socket) return;
    if (!online.ended) goHome("オンライン対戦との接続が切れました。もう一度入り直してね。");
    else roomChat.setStatus("対戦部屋を閉じました。");
  });
}

function showInvite(code) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("room", code);
  inviteUrl = url.href;
  $("invite-url").value = inviteUrl;
  $("room-code").textContent = code;
  $("invite").hidden = false;
}

function startOnlineMatch(message) {
  online.playing = false;
  online.ended = false;
  online.id = message.id;
  online.side = message.side;
  online.start = performance.now() + message.countdown;
  online.lastCount = -1;
  $("invite").hidden = $("practice").hidden = true;
  $("lesson-panel").hidden = true;
  local = null;
  $("lobby-status").textContent = message.suddenDeath ? "引き分けのため、体力1で再対戦！" : "対戦相手が決まりました。";
  overlay(String(Math.ceil(message.countdown / 1000)), "まもなく対戦開始！");
  setupBattle(message.players, message.state, message.side, message.suddenDeath ? "延長戦" : MODE_NAMES[online.mode]);
  $("battle").scrollIntoView({ block: "start" });
}

function onlineMessage(message) {
  if (message.type === "hello") {
    if (message.protocol !== BATTLE_PROTOCOL) return goHome("ページを読み直してから対戦に入り直してね。");
    send({ type: "join", protocol: BATTLE_PROTOCOL, name, fighter: chosen });
  } else if (message.type === "queue") {
    clearTimeout(online.timeout);
    $("lobby-status").textContent = "マッチング中　" + message.count + " / " + message.needed + " 人";
    $("practice").hidden = Boolean(local);
  } else if (message.type === "room") {
    clearTimeout(online.timeout);
    $("room-chat").hidden = false;
    roomChat.setStatus("この部屋の参加者と話せるよ。", true);
    if (online.mode === "friend") {
      showInvite(message.code);
      $("lobby-status").textContent = "友達が部屋に入ると対戦が始まるよ。";
      $("practice").hidden = Boolean(local);
    }
  } else if (message.type === "match") {
    startOnlineMatch(message);
  } else if (message.type === "state" && message.id === online.id) {
    state = message.state;
    if (!online.playing) {
      online.playing = true;
      $("lobby-status").textContent = "対戦中";
      overlay();
    }
  } else if (message.type === "result" && message.id === online.id) {
    online.playing = false;
    online.start = null;
    online.ended = !message.advancing;
    state = message.state;
    controls.clear();
    const advances = message.advancing && message.winner === online.side;
    const title = online.mode === "tournament" && !message.advancing && message.winner === online.side
      ? "優勝！" : resultTitle(message.winner, online.side);
    $("lobby-status").textContent = advances ? "決勝を待っています。" : message.advancing ? "対戦表で勝敗を確認できます。" : "対戦終了";
    overlay(title, advances ? "もう一方の準決勝が終わると、決勝が始まるよ。" : message.opponentLeft ? "相手が退出しました。" : "",
      advances ? null : "ホームへ戻る", goHome);
  } else if (message.type === "bracket") {
    showBracket(message.rounds);
    const final = message.rounds[2];
    if (final.winner !== null) online.ended = true;
  } else if (message.type === "champion") {
    online.ended = true;
    $("lobby-status").textContent = message.name ? "優勝　" + message.name : "トーナメントは終了しました。";
    overlay(message.won ? "優勝！" : "トーナメント終了", "", "ホームへ戻る", goHome);
  } else if (message.type === "history") {
    roomChat.history(message.entries);
  } else if (message.type === "chat") {
    roomChat.receive(message.entry);
  } else if (message.type === "error") {
    if (message.code === "code-in-use" && online.create) {
      closeSocket();
      openOnline("friend", { code: randomCode(), create: true });
    } else if (message.code === "finished") {
      online.ended = true;
      roomChat.setStatus("対戦部屋を閉じました。");
    } else goHome(MODE_ERRORS[message.code] || "接続を続けられませんでした。ホームからもう一度試してね。");
  }
}

$("match-mode").onclick = () => openOnline("match");
$("start-tournament").onclick = () => openOnline("tournament");
$("create-room").onclick = () => openOnline("friend", { code: randomCode(), create: true });
$("join-form").onsubmit = event => {
  event.preventDefault();
  const code = $("join-code").value.trim().toUpperCase();
  $("join-error").textContent = FRIEND_CODE.test(code) ? "" : "半角英数字6文字の部屋コードを入れてね。";
  if (FRIEND_CODE.test(code)) openOnline("friend", { code });
};
$("copy-invite").onclick = async () => {
  try {
    await navigator.clipboard.writeText(inviteUrl);
    $("copy-status").textContent = "コピーしたよ。";
  } catch {
    $("invite-url").hidden = false;
    $("invite-url").select();
    $("copy-status").textContent = "表示されたリンクをコピーしてね。";
  }
};
window.addEventListener("pagehide", closeSocket);
window.addEventListener("pageshow", event => { if (event.persisted && online && !socket) goHome(); });

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - (frameAt || now)) / 1000, 0.12);
  frameAt = now;
  if (online?.start && !online.playing) {
    const count = Math.max(0, Math.ceil((online.start - now) / 1000));
    if (count !== online.lastCount) {
      $("overlay-title").textContent = count || "開始！";
      online.lastCount = count;
    }
  }
  if ($("battle").hidden || !state) return;
  if (local?.running) {
    const training = ["tutorial", "practice"].includes(local.kind);
    carry += dt;
    while (carry >= STEP && local.running) {
      carry -= STEP;
      const battle = local.battle;
      stepBattle(battle, [controls.read(), local.kind === "tutorial" ? IDLE : cpuInput(battle, 1, local.level)], STEP, training);
      if (local.kind === "tutorial") lessonStep(battle.players[0], STEP);
      if (training) {
        if (battle.remaining < 1) battle.remaining = ROUND_SECONDS;
        for (const fighter of battle.players) if (!fighter.hp) fighter.hp = STYLES[fighter.fighter.style].hp;
      }
      if (battle.finished) endLocal();
    }
  } else if (online?.playing && now - lastSent >= 30) {
    lastSent = now;
    send({ type: "input", input: controls.read() });
  }
  paintHud();
  scene?.draw(state, dt);
}
requestAnimationFrame(frame);
