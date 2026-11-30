import { openRush } from "./sengoku-rush.mjs?v=6";
import { arcadeSocket, connectHomeChat, createArcadeChat } from "./arcade-chat.mjs?v=4";
import { playerName } from "./arcade-chat-rules.mjs?v=2";
import {
  BATTLE_PROTOCOL, FRIEND_CODE, GRADES, MAX_TURNS, RUN_TOKEN, STRIKES, WINDOW_MS,
  advanceBattle, battleSnapshot, chooseStrike, cpuTurn, createBattle, hitWindows, submitTap
} from "./busho-pvp-rules.mjs?v=8";
import { CHARGE, COLORS, ROSTER, SKILLS, STYLES, ULTIMATES, validFighter } from "./busho-pvp-fighters.mjs?v=6";
import { createBuilder } from "./busho-pvp-builder.mjs?v=6";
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
let socket, heartbeat, online, local, state, scene, hero, playerSide = 0, onOverlayAction;
let fighters = [], pressedAt = null, lastTurn = 0, lastPhase = "";
const renderModule = () => import("./busho-pvp-scene.mjs?v=7");
let sequence = 0;
let inviteUrl = "";
let stopRush;
const MODE_NAMES = { match: "オンライン対戦", friend: "友達と対戦", survival: "連勝チャレンジ" };
const MODE_ERRORS = {
  "room-not-found": "部屋が見つかりません。部屋コードと、友達が部屋にいるか確認してね。",
  "room-full": "この部屋は満員です。",
  "invalid-player": "プレイヤー情報を確認できませんでした。ページを読み直してね。",
  "queue-timeout": "待ち時間が過ぎました。もう一度マッチングしてね。",
  "already-playing": "別の画面ですでにこの対戦を始めています。",
  "inactive": "接続がタイムアウトしました。入り直してね。"
};


const refreshHomeChat = connectHomeChat($("home-chat"), "busho", () => $("home-view").hidden ? "" : name);
const roomChat = createArcadeChat($("room-chat"), { game: "busho", title: "対戦部屋チャット",
  send: text => send({ type: "chat", text })
});
function node(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}

function updateRoster() {
  hero?.setPreview(chosen);
  $("fighter-current").textContent = chosen.name;
  $("fighter-style").textContent = STYLES[chosen.style].label;
  $("fighter-skill").textContent = "自動スキル · " + chosen.skillName;
  $("fighter-skill-effect").textContent = chosen.skillName + " · " + SKILLS[chosen.skill].text;
  $("fighter-ultimate").textContent = "必殺技 · " + chosen.ultimateName;
  const move = ULTIMATES[chosen.ultimate];
  $("fighter-ultimate-effect").textContent = chosen.ultimateName + " · " + move.text + " " + CHARGE[move.charge].label + "。";
  $("fighter-panel").style.setProperty("--armor", COLORS[chosen.color]);
  $("fighter-roster").replaceChildren(...[...ROSTER, ...(custom ? [custom] : [])].map(fighter => {
    const button = node("button");
    button.type = "button";
    button.style.setProperty("--armor", COLORS[fighter.color]);
    button.setAttribute("aria-pressed", String(chosen.id === fighter.id));
    button.append(node("strong", fighter.name),
      node("small", "技 · " + fighter.skillName), node("small", "必殺 · " + fighter.ultimateName));
    button.addEventListener("click", () => {
      chosen = fighter;
      saveRaceStorage(storage + "fighter", chosen.id);
      updateRoster();
      $("roster-dialog").close();
    });
    return button;
  }));
}

$("choose-fighter").onclick = () => {
  $("roster-dialog").showModal();
  $("fighter-roster").querySelector('[aria-pressed="true"]')?.focus();
};

const openBuilder = createBuilder(fighter => {
  chosen = custom = fighter;
  saveRaceStorage(storage + "custom", JSON.stringify(custom));
  saveRaceStorage(storage + "fighter", "custom");
  updateRoster();
}, renderModule);
$("edit-custom").onclick = () => openBuilder(custom ?? undefined);

function updateName() { $("profile-name").textContent = name; }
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
  stopRush?.();
  stopRush = null;
  ++sequence;
  online = local = state = null;
  $("home-view").hidden = $("games-link").hidden = $("rename").hidden = false;
  for (const id of ["play-view", "home-link", "lobby-panel", "battle", "room-chat", "lesson-panel", "training-panel"]) $(id).hidden = true;
  refreshHomeChat();
  report(message);
  window.scrollTo(0, 0);
}

$("rush-mode").onclick = () => {
  showPlay();
  const panel = $("training-panel");
  panel.hidden = false;
  try {
    stopRush = openRush(panel);
  } catch {
    goHome("戦国ラッシュ 2Dを開始できませんでした。");
  }
};

function showOptions(target, scroll = true) {
  for (const mode of ["cpu", "friend"]) {
    const options = $(mode + "-options");
    options.hidden = options.id !== target;
    $(mode + "-mode").setAttribute("aria-expanded", String(!options.hidden));
  }
  if (scroll && target) $(target).scrollIntoView({ block: "nearest" });
}

$("home-link").onclick = $("stop-online").onclick = () => goHome();
$("cpu-mode").onclick = () => showOptions($("cpu-options").hidden ? "cpu-options" : null);
$("friend-mode").onclick = () => showOptions($("friend-options").hidden ? "friend-options" : null);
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
  $("overlay-action").disabled = false;
  onOverlayAction = callback;
}
$("overlay-action").onclick = () => onOverlayAction?.();

function setupBattle(players, snapshot, side) {
  const request = ++sequence;
  playerSide = side;
  fighters = players.map(player => player.fighter);
  lastTurn = 0;
  lastPhase = "";
  pressedAt = null;
  $("battle").hidden = false;
  for (const [index, player] of players.entries()) {
    $("name-" + index).textContent = player.name + (index === side ? "（自分）" : "") + (Number.isInteger(player.rating) ? " · R" + player.rating : "");
    $("fighter-" + index).textContent = player.fighter.name;
    $("hp-" + index).max = STYLES[player.fighter.style].hp;
  }
  $("battle-stage").classList.remove("is-rendered");
  overlay();
  acceptState(snapshot);
  $("battle").scrollIntoView({ block: "start" });
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  renderModule().then(module => {
    if (request !== sequence) return;
    scene ??= module.createBushoScene($("battle-canvas"));
    scene.setFighters(fighters);
    $("battle-stage").classList.add("is-rendered");
  }).catch(() => {
    if (request === sequence) scene = null;
  });
}

function startLocal(kind, opponent = cpuFighter([chosen.id])) {
  if ($("play-view").hidden) showPlay();
  const lesson = kind === "tutorial";
  const battle = createBattle([chosen, opponent], Date.now() + 850, { lesson });
  local = { battle, kind, opponent, level: kind === "practice" || lesson ? 0 : Number($("difficulty").value), learned: [false, false] };
  $("lesson-panel").hidden = !lesson;
  if (lesson) $("lesson-progress").textContent = "まずは攻撃を成功させよう。";
  setupBattle([{ name, fighter: chosen }, { name: lesson ? "練習相手" : "CPU", fighter: opponent }], battleSnapshot(battle), 0);
}

function timeNow() {
  return Date.now() + (local ? 0 : online?.offset || 0);
}

function inputTime() {
  return timeNow() + (local ? 0 : online?.lead || 0);
}

function showSkillActivations(active = []) {
  const callouts = $("skill-callouts");
  callouts.replaceChildren();
  callouts.hidden = true;
  for (const [side, fighter] of fighters.entries()) {
    if (!active[side]) continue;
    const card = node("div");
    card.className = "skill-callout";
    card.dataset.side = side;
    card.style.setProperty("--skill-color", COLORS[fighter.color]);
    const label = node("span", "スキル発動！");
    label.className = "skill-label";
    const trails = node("div");
    trails.className = "skill-trails";
    trails.setAttribute("aria-hidden", "true");
    card.append(trails, label, node("strong", fighter.skillName), node("span", fighter.name));
    callouts.append(card);
  }
}

function acceptState(next) {
  state = next;
  const turn = state.turn;
  if (turn.number !== lastTurn) {
    lastTurn = turn.number;
    pressedAt = null;
    $("timing-result").textContent = "";
    delete $("timing-result").dataset.grade;
    showSkillActivations();
    if (online && !local) $("lobby-status").textContent = "対戦中";
  }
  const phaseChanged = state.phase !== lastPhase;
  lastPhase = state.phase;
  const run = online?.run;
  $("streak-count").hidden = !run;
  if (run) $("streak-count").textContent = run.wins + "人撃破";
  for (const [side, hp] of state.hp.entries()) {
    $("hp-" + side).value = hp;
    $("hp-value-" + side).textContent = hp + " / " + STYLES[fighters[side].style].hp;
    const meter = $("charge-" + side);
    meter.value = state.charge[side];
    meter.dataset.full = String(meter.value === 100);
    $("charge-value-" + side).textContent = "必殺 " + meter.value + "%";
  }
  $("turn-count").textContent = local?.kind === "tutorial" ? "練習 " + turn.number : "ターン " + turn.number + " / " + MAX_TURNS;
  $("turn-label").textContent = turn.attacker === playerSide ? "攻撃" : "防御";
  $("battle").dataset.role = turn.attacker === playerSide ? "attack" : "defend";
  const ultimate = $("ultimate-action");
  const armed = turn.attacker === playerSide && turn.strike === "ultimate" && state.phase === "turn";
  ultimate.title = fighters[playerSide].ultimateName + " · " + ULTIMATES[fighters[playerSide].ultimate].text;
  ultimate.setAttribute("aria-pressed", String(armed));
  ultimate.dataset.ready = String(state.charge[playerSide] === 100);
  $("ultimate-button-info").textContent = armed ? fighters[playerSide].ultimateName + " 準備中"
    : state.charge[playerSide] === 100 ? (turn.attacker === playerSide ? fighters[playerSide].ultimateName : "次の攻撃で使える")
    : "ゲージ " + state.charge[playerSide] + "%";
  const windows = hitWindows(fighters[playerSide], turn.attacker === playerSide, turn.strike, local?.kind === "tutorial");
  const track = $("timing-track").style;
  track.setProperty("--aim", turn.target * 100 + "%");
  track.setProperty("--good", windows.good * 200 / WINDOW_MS + "%");
  track.setProperty("--perfect", windows.perfect * 200 / WINDOW_MS + "%");
  if (state.phase === "result" && phaseChanged) showImpact();
  if (state.phase === "finished" && phaseChanged) showResult();
}

function showImpact() {
  const { attacker, strike, damage, grades, accuracy, offsets, healing, skillActivated } = state.result;
  const grade = grades[playerSide];
  $("timing-result").dataset.grade = grade;
  $("timing-result").textContent = offsets[playerSide] === null ? "MISS · 入力なし"
    : GRADES[grade] + " · " + accuracy[playerSide] + "% · " + Math.abs(offsets[playerSide]) + "ms";
  const defender = 1 - attacker;
  $("impact-word").textContent = grades[attacker] === 0 ? "空振り" : grades[defender] === 2 && strike !== "ultimate" ? "完全防御"
    : strike === "ultimate" ? fighters[attacker].ultimateName : STRIKES[strike].label;
  const recovery = healing[playerSide] ? " · 自分の体力 +" + healing[playerSide] : "";
  $("impact-damage").textContent = (damage ? "−" + damage + " HP" : "ダメージなし") + recovery;
  $("impact").dataset.hit = String(damage > 0 && (grades[defender] !== 2 || strike === "ultimate"));
  showSkillActivations(skillActivated);
  if (strike === "ultimate" && offsets[attacker] !== null) {
    const move = ULTIMATES[fighters[attacker].ultimate];
    $("ultimate-caster").textContent = fighters[attacker].name;
    $("ultimate-title").textContent = fighters[attacker].ultimateName;
    $("ultimate-cut-in").style.setProperty("--ultimate-hue", "#" + move.color.toString(16).padStart(6, "0"));
  }
  if (local?.kind !== "tutorial") return;
  if (grade > 0) local.learned[attacker === 0 ? 0 : 1] = true;
  $("lesson-progress").textContent = local.learned.every(Boolean)
    ? "攻撃と防御、両方クリア！ そのまま練習できるよ。"
    : !local.learned[0] ? "次の攻撃ターンで、白い印を金色の帯に合わせよう。"
    : "次は防御。白い印が金色に重なるところを狙おう。";
}

function showResult() {
  if (online && !local) online.ended = true;
  $("impact").hidden = true;
  showSkillActivations();
  if (online && !local) $("lobby-status").textContent = "対戦終了";
  const title = state.winner === null ? "引き分け" : state.winner === playerSide ? "勝利" : "敗北";
  let detail = { ko: "決着", health: "残り体力で判定", left: "対戦相手が退出しました。" }[state.reason] || "";
  if (online?.mode === "match" && !local) {
    const rating = online.ratingResult;
    const explanation = rating ? "レート " + rating.previous + " → " + rating.rating + "（" +
      (rating.change > 0 ? "+" : "") + rating.change + "）" : "対戦開始前の退出なのでレート変動なし";
    detail += (detail ? " · " : "") + explanation;
    if (rating) $("lobby-rating-value").textContent = rating.rating;
    $("lobby-rating-detail").textContent = explanation;
  }
  if (online?.run) {
    const { wins, canContinue } = online.run;
    if (canContinue) {
      overlay(wins + "人撃破", "体力を最大値の25％回復し、必殺ゲージを持ち越すよ。", "次の相手", () => {
        if (send({ type: "continue", id: online.id })) $("overlay-action").disabled = true;
      });
    } else overlay("記録 " + wins + "人", detail, "ホームへ戻る", goHome);
  } else if (local) {
    const { kind, opponent } = local;
    overlay(title, detail, "もう一戦", () => startLocal(kind, opponent));
  } else overlay(title, detail, "ホームへ戻る", goHome);
}

function setStrike(strike) {
  if (!state || $("battle").hidden || state.phase !== "turn" || state.turn.attacker !== playerSide) return;
  const now = inputTime();
  const { number, readyAt, startAt } = state.turn;
  if (now < readyAt || now >= startAt || (strike === "ultimate" && state.charge[playerSide] < 100)) return;
  if (local) {
    if (chooseStrike(local.battle, playerSide, number, strike, now)) acceptState(battleSnapshot(local.battle));
  } else send({ type: "strike", id: online.id, turn: number, strike });
}

function tap() {
  if (!state || $("battle").hidden || state.phase !== "turn" || pressedAt !== null) return;
  const now = inputTime();
  const turn = state.turn;
  if (now < turn.startAt || now >= turn.endAt) return;
  const accepted = local
    ? submitTap(local.battle, playerSide, turn.number, now)
    : send({ type: "tap", id: online.id, turn: turn.number });
  if (accepted) {
    pressedAt = now;
    $("timing-result").textContent = "入力済み";
  }
}

function toggleUltimate() {
  setStrike(state?.turn.strike === "ultimate" ? "slash" : "ultimate");
}
$("ultimate-action").onclick = toggleUltimate;
$("timing-action").onclick = tap;
$("timing-action").addEventListener("pointerdown", event => {
  if (event.button === 0) tap();
});
window.addEventListener("keydown", event => {
  if ($("battle").hidden || event.repeat || event.target.closest?.("input,select,textarea,dialog")) return;
  if (event.code === "Space" && !event.target.closest?.("#battle-overlay button,a") && state?.phase !== "finished") {
    event.preventDefault();
    tap();
  }
  if (event.code === "Digit3") toggleUltimate();
});
$("start-cpu").onclick = () => startLocal("cpu");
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
  online = { mode, create, clocks: new Map(), offset: 0, lead: 0, roundTrip: Infinity, probe: 0 };
  $("lobby-panel").hidden = false;
  $("lobby-title").textContent = MODE_NAMES[mode];
  $("lobby-status").textContent = "接続中…";
  $("lobby-rating").hidden = mode !== "match";
  $("lobby-spinner").hidden = mode !== "match";
  $("lobby-rating-value").textContent = "—";
  $("lobby-rating-detail").textContent = "対戦開始後の退出は敗戦になるよ。";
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
    heartbeat = setInterval(syncClock, 8000);
  });
  connection.addEventListener("message", event => {
    if (connection === socket) onlineMessage(JSON.parse(event.data));
  });
  connection.addEventListener("close", () => {
    if (connection !== socket) return;
    if (!online.ended) goHome("オンライン対戦との接続が切れました。もう一度入り直してね。");
    else {
      clearInterval(heartbeat);
      roomChat.setStatus("対戦部屋を閉じました。");
    }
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

function syncClock() {
  if (!online || socket?.readyState !== WebSocket.OPEN) return;
  if (online.clocks.size >= 4) online.clocks.delete(online.clocks.keys().next().value);
  const probe = ++online.probe;
  online.clocks.set(probe, Date.now());
  send({ type: "ping", probe });
}

function receiveClock(probe, serverTime) {
  const began = online.clocks.get(probe);
  online.clocks.delete(probe);
  if (began === undefined) return;
  const elapsed = Date.now() - began;
  if (elapsed < 0 || elapsed > 1800 || elapsed > online.roundTrip + 125) return;
  online.roundTrip = elapsed;
  online.offset = serverTime - (began + elapsed / 2);
  online.lead = Math.min(140, elapsed / 2);
}

function startOnlineMatch(message) {
  online.ended = false;
  $("lobby-spinner").hidden = true;
  online.id = message.id;
  online.run = message.run;
  $("invite").hidden = $("practice").hidden = true;
  $("lesson-panel").hidden = true;
  local = null;
  syncClock();
  setupBattle(message.players, message.state, message.side);
  $("lobby-status").textContent = message.run ? (message.run.wins + 1) + "人目に挑戦" : "対戦相手が決まりました。";
  if (online.mode === "match") {
    const [you, opponent] = [message.players[message.side], message.players[1 - message.side]];
    $("lobby-rating-value").textContent = you.rating;
    $("lobby-rating-detail").textContent = "相手のレート " + opponent.rating + " · 開始後の退出は敗戦";
  }
  clearTimeout(online.timeout);
}

function onlineMessage(message) {
  if (message.type === "hello") {
    if (message.protocol !== BATTLE_PROTOCOL) return goHome("ページを読み直してから対戦に入り直してね。");
    online.offset = message.time - Date.now();
    const join = { type: "join", protocol: BATTLE_PROTOCOL, name, fighter: chosen };
    if (online.mode === "survival" || online.mode === "match") {
      join.token = browserToken(online.mode === "survival" ? "survivalToken" : "ratingToken");
    }
    send(join);
    syncClock();
  } else if (message.type === "pong") {
    receiveClock(message.probe, message.time);
  } else if (message.type === "queue") {
    clearTimeout(online.timeout);
    $("lobby-spinner").hidden = false;
    $("lobby-status").textContent = "対戦相手を探しています · " + message.count + " / " + message.needed + " 人";
    $("lobby-rating-value").textContent = message.rating;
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
    if (message.run) online.run = message.run;
    if (Object.hasOwn(message, "rating")) online.ratingResult = message.rating;
    acceptState(message.state);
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
      if (online.run?.canContinue) {
        online.run.canContinue = false;
        showResult();
      }
      roomChat.setStatus("対戦部屋を閉じました。");
    } else goHome(MODE_ERRORS[message.code] || "接続を続けられませんでした。ホームからもう一度試してね。");
  }
}

$("match-mode").onclick = () => openOnline("match");
$("survival-mode").onclick = () => openOnline("survival");
const tokens = new Map();
function browserToken(key) {
  const saved = readRaceStorage(storage + key);
  if (RUN_TOKEN.test(saved ?? "")) return saved;
  if (!tokens.has(key)) tokens.set(key, crypto.randomUUID().replaceAll("-", ""));
  const token = tokens.get(key);
  saveRaceStorage(storage + key, token);
  return token;
}

let leaderboardRequest = 0;
async function showLeaderboard(rated) {
  const id = ++leaderboardRequest;
  const board = $("leaderboard-dialog");
  const list = $("leaderboard-entries");
  const status = $("leaderboard-status");
  const personal = $("leaderboard-personal");
  const title = rated ? "オンライン対戦レート順位表" : "連勝ランキング";
  $("leaderboard-title").textContent = title;
  list.setAttribute("aria-label", title);
  list.replaceChildren();
  personal.hidden = true;
  status.textContent = "ランキングを読み込み中…";
  board.showModal();
  try {
    const path = rated ? "ratings" : "leaderboard";
    const url = new URL("/play/busho/" + path, window.HKRankingConfig.endpoint);
    const headers = rated ? { Authorization: "Bearer " + browserToken("ratingToken") } : {};
    const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error("rank");
    const { entries, me } = await response.json();
    if (id !== leaderboardRequest) return;
    entries.forEach((entry, index) => {
      const row = node("li");
      const note = rated ? entry.wins + "勝 " + entry.losses + "敗 " + entry.draws + "分" : entry.fighter;
      row.append(node("b", (index + 1) + "位"), node("span", entry.name), node("small", note),
        node("strong", rated ? "R" + entry.rating : entry.wins + "人"));
      list.append(row);
    });
    if (me) {
      personal.textContent = "自分のレート " + me.rating + " · " + (me.place === null ? "まだ対戦記録なし" : me.place + "位");
      personal.hidden = false;
    }
    status.textContent = entries.length ? (rated ? "レート上位50名" : "連続で倒した人数の上位30名") : "まだ記録がありません。";
  } catch {
    if (id === leaderboardRequest) status.textContent = "ランキングを読み込めませんでした。時間をおいて試してね。";
  }
}
$("show-leaderboard").onclick = () => showLeaderboard(false);
$("show-ratings").onclick = () => showLeaderboard(true);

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

function paintTiming(now) {
  const { turn, phase } = state;
  const attacking = turn.attacker === playerSide;
  const prep = phase === "turn" && now < turn.startAt;
  const able = phase === "turn" && !prep && now < turn.endAt && pressedAt === null;
  const action = $("timing-action");
  const label = attacking ? "攻撃" : "防御";
  if ($("timing-action-label").textContent !== label) $("timing-action-label").textContent = label;
  action.disabled = !able;
  $("ultimate-action").disabled = !attacking || !prep || now < turn.readyAt || state.charge[playerSide] < 100;
  const progress = Math.max(0, Math.min(1, ((pressedAt ?? now) - turn.startAt) / WINDOW_MS));
  $("timing-track").style.setProperty("--position", progress * 100 + "%");
  $("timing-track").dataset.running = String(!prep && phase === "turn" && now < turn.endAt);
  $("timing-deck").dataset.phase = phase;
  const cutIn = phase === "result" && state.result.strike === "ultimate" &&
    state.result.offsets[state.result.attacker] !== null && timeNow() - state.result.at < 790;
  $("ultimate-cut-in").hidden = !cutIn;
  const callouts = $("skill-callouts");
  callouts.hidden = phase !== "result" || cutIn || !callouts.childElementCount;
  $("impact").hidden = phase !== "result" || cutIn;
  const instruction = phase === "finished" ? "対戦終了"
    : phase === "result" ? (attacking ? "攻撃の結果" : "防御の結果")
    : now < turn.readyAt ? "構え"
    : prep ? attacking ? (turn.strike === "ultimate" ? "必殺技を構えた。次はタイミング入力"
      : state.charge[playerSide] === 100 ? "必殺技を選べるよ" : "斬撃の準備") : "防御の準備"
    : pressedAt !== null ? "判定を待っています"
    : now >= turn.endAt ? "入力終了"
    : "白い印が金色の中心に重なったら " + label + "！";
  if ($("turn-instruction").textContent !== instruction) $("turn-instruction").textContent = instruction;
}

function frame() {
  requestAnimationFrame(frame);
  if (!state || $("battle").hidden) return;
  const time = timeNow();
  if (local) {
    cpuTurn(local.battle, time, local.level);
    if (advanceBattle(local.battle, time) || local.battle.turn.strike !== state.turn.strike) acceptState(battleSnapshot(local.battle));
  }
  paintTiming(inputTime());
  scene?.draw(state, time);
}
requestAnimationFrame(frame);
const showHero = () => renderModule().then(module => {
  hero = module.createBushoScene($("hero-canvas"), { hero: true });
  hero.setPreview(chosen);
  $("fighter-panel").classList.add("has-portrait");
}).catch(() => {});
if (window.requestIdleCallback) window.requestIdleCallback(showHero);
else setTimeout(showHero, 200);
