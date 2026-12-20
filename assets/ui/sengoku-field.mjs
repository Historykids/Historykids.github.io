import { mountGraphics } from "./graphics-picker.mjs?v=2";
import { arcadeSocket } from "./arcade-chat.mjs?v=4";
import { playerName } from "./arcade-chat-rules.mjs?v=3";
import { raceName, readRaceStorage, saveRaceStorage } from "./touge-racing-profile.mjs?v=6";
import {
  ARMOR, FIELD_PROTOCOL, INVENTORY_SIZE, MAX_FIGHTERS, MAX_HEALTH, MAX_PRACTICE_BOTS, ROOM_LIMIT, MODES, STEP, SUPPLIES, WEAPONS,
  activeWeapon, advanceField, cleanInput, createField, fieldSnapshot, interpolateView, moveFighter, nearestLoot, reserveAmmo, safeZone
} from "./sengoku-field-rules.mjs?v=16";
import { DEFAULT_STAGE, STAGES, riverX } from "./sengoku-field-stages.mjs?v=3";

const el = id => document.getElementById(id);
const canvas = el("battlefield");
const hitmark = el("hitmark");
const hitDamage = el("hit-damage");
const touchDevice = matchMedia("(pointer: coarse)").matches;
const map = el("minimap").getContext("2d");
const keys = new Set();
const oneShot = { jump: false, lootId: null, reload: false, trigger: false, use: false, drop: false, slot: null };
const look = { yaw: 0, pitch: 0 };
const stick = { x: 0, z: 0 };
const correction = { x: 0, z: 0, y: 0 };
const axes = ["x", "z", "y"];
const pendingMoves = [];
const empty = cleanInput();
const survivalPlaces = new Map();
let scene, snapshot, local, predicted, myId, socket, connecting, linkMode, heartbeat;
let room, roomYou, roomList = [], roomPanel = "directory", roomReady = false;
let view = "lobby", overlayType = "", serial = 0, elapsed = 0, accumulator = 0, inputSeq = 0, renderTime;
let connected = false, heldFire = false, heldAim = false, aimToggle = false, touchCrouch = false, aimCursor = false;
let lockedAt = 0;
let hitUntil = 0, damageUntil = 0, nextFootstep = 0, audible = true, audio, noise;
let notices = [], lootMark = "", lastHud = -1, onlineDeadline = 0;
let exchangeTarget = null;
let spectatorId, viewOwner, viewTime, history = [], bannerUntil = 0;
let fieldRatingToken;
let ratingRequest = 0;

const own = () => snapshot?.fighters.find(peer => peer.id === myId);
const currentStage = () => STAGES[snapshot?.stage ?? DEFAULT_STAGE];
const alias = () => playerName(readRaceStorage("historykids.bushoPvp.name")) || raceName() || "名もなき武将";
const node = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

function buildArsenal() {
  for (const [index, name] of ["鉄砲系", "刀系"].entries()) {
    const panel = node("section", ""), items = node("ul", "");
    panel.append(node("h3", name), items);
    for (const weapon of Object.values(WEAPONS).filter(item => item.kind === index)) {
      const li = node("li", "");
      li.append(node("strong", weapon.name + "　" + weapon.use), node("span", weapon.detail));
      items.append(li);
    }
    el("arsenal").append(panel);
  }
  const panel = node("section", ""), items = node("ul", "");
  panel.className = "arsenal-supplies";
  panel.append(node("h3", "弾・回復・投てき・移動"), items);
  for (const supply of Object.values(SUPPLIES)) {
    const li = node("li", "");
    li.append(node("strong", supply.name), node("span", supply.detail));
    items.append(li);
  }
  el("arsenal").append(panel);
  const armorPanel = node("section", ""), armorList = node("ul", "");
  armorPanel.className = "arsenal-supplies";
  armorPanel.append(node("h3", "防具一式"), armorList);
  for (const armor of Object.values(ARMOR)) {
    const li = node("li", "");
    li.append(node("strong", armor.name + "　ランク" + armor.rank),
      node("span", "被ダメージ " + armor.reduction + "％軽減"));
    armorList.append(li);
  }
  el("arsenal").append(armorPanel);
}

function enableAudio() {
  if (!audible) return;
  try {
    if (!audio) {
      audio = new AudioContext();
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const channel = noise.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
    }
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch {}
}

function sound(kind, level = 1, pan = 0) {
  if (!audio || audio.state !== "running" || !audible) return;
  const qualities = {
    fire: [.27, 410, .47, "lowpass"], slash: [.18, 2200, .18, "highpass"],
    reload: [.12, 1140, .14, "bandpass"], hit: [.14, 290, .31, "lowpass"],
    loot: [.12, 3700, .12, "bandpass"], swap: [.09, 2200, .14, "bandpass"], step: [.09, 380, .13, "lowpass"],
    throw: [.19, 700, .15, "bandpass"], blast: [.51, 310, .44, "lowpass"], recovered: [.25, 1250, .17, "bandpass"]
  };
  if (!qualities[kind]) return;
  const [duration, frequency, volume, type] = qualities[kind];
  const t = audio.currentTime;
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  const stereo = audio.createStereoPanner();
  source.buffer = noise;
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, t);
  filter.frequency.exponentialRampToValueAtTime(frequency * .48, t + duration);
  gain.gain.setValueAtTime(volume * level, t);
  gain.gain.exponentialRampToValueAtTime(.001, t + duration);
  stereo.pan.value = pan;
  source.connect(filter).connect(gain).connect(stereo).connect(audio.destination);
  source.start(t, .1, duration + .005);
}

function cue(kind) {
  if (!audio || audio.state !== "running" || !audible) return;
  const melody = { impact: [830, 1110], kill: [392, 587], down: [174, 116], win: [262, 392, 523, 659], loss: [294, 233, 147], draw: [247, 294] }[kind];
  const impact = kind === "impact";
  for (const [index, note] of melody.entries()) {
    const tone = audio.createOscillator(), volume = audio.createGain();
    const begin = audio.currentTime + index * (impact ? .043 : .13);
    const duration = impact ? .095 : index === melody.length - 1 ? .49 : .25;
    tone.type = "triangle";
    tone.frequency.value = note;
    volume.gain.setValueAtTime(.001, begin);
    volume.gain.exponentialRampToValueAtTime(impact ? .077 : .105, begin + (impact ? .012 : .035));
    volume.gain.exponentialRampToValueAtTime(.001, begin + duration);
    tone.connect(volume).connect(audio.destination);
    tone.start(begin);
    tone.stop(begin + duration);
  }
}

function banner(kind, title, info) {
  const panel = el("combat-banner");
  panel.dataset.kind = kind;
  panel.querySelector("strong").textContent = title;
  panel.querySelector("span").textContent = info;
  panel.hidden = false;
  panel.classList.remove("active");
  void panel.offsetWidth;
  panel.classList.add("active");
  bannerUntil = elapsed + 2.15;
}

function event(entry) {
  scene.onEvent(entry, myId, elapsed);
  if (entry.type === "equip" && entry.from === myId) {
    const armor = ARMOR[entry.item];
    banner("equip", entry.previous ? "防具を着替えた" : "防具を装備", armor.name + " ／ " + armor.reduction + "％軽減");
    sound("swap");
    return;
  }
  if (entry.type === "mobility" && entry.from === myId) {
    const supply = SUPPLIES[entry.item];
    banner("equip", supply.name, supply.mobility.seconds + "秒間有効");
    sound("recovered");
    return;
  }
  if (entry.type === "down") {
    if (snapshot.mode === "survival") survivalPlaces.set(entry.to, entry.place);
    const getName = id => snapshot.fighters.find(fighter => fighter.id === id)?.name ?? "";
    const victim = getName(entry.to);
    const left = snapshot.fighters.find(fighter => fighter.id === entry.to)?.left;
    const message = entry.from && entry.from !== entry.to ? getName(entry.from) + " が " + victim + " を撃破"
      : victim + (left ? " が退出" : entry.from === entry.to ? " が爆発で脱落" : " が戦域外で脱落");
    notices.push({ message, expires: elapsed + 6.7 });
    if (notices.length > 3) notices.shift();
    if (entry.from === myId && entry.to !== myId) {
      const detail = entry.dropped ? "所持品が " + entry.dropped + " 個落ちた" : "合計 " + own().kills + " 撃破";
      banner("kill", "撃破", victim + "を倒した · " + detail);
      if (!snapshot.ended) cue("kill");
    }
    if (entry.to === myId) {
      spectatorId = entry.from;
      banner("down", snapshot.mode === "survival" ? "脱落" : "ダウン", entry.from && entry.from !== myId
        ? getName(entry.from) + " に倒された" : "戦闘不能");
      if (!snapshot.ended) cue("down");
    }
    return;
  }
  if (entry.type === "hit") {
    if (entry.from === myId && entry.to !== myId) {
      hitUntil = elapsed + .60;
      hitDamage.textContent = entry.damage;
      hitmark.hidden = false;
      cue("impact");
    }
    if (entry.to === myId) {
      damageUntil = elapsed + .43;
      sound("hit");
    }
  } else if (entry.from === myId && entry.type !== "blast") {
    sound(entry.type);
  } else if (entry.type === "fire" || entry.type === "blast") {
    const me = own();
    if (!me) return;
    const dx = entry.x - me.x, dz = entry.z - me.z;
    const distance = Math.hypot(dx, dz);
    const reach = entry.type === "blast" ? 128 : 110;
    if (distance < reach) {
      const pan = Math.sin(Math.atan2(dx, -dz) - look.yaw);
      sound(entry.type, Math.max(.06, 1 - distance / reach) * .78, pan);
    }
  }
}

function receive(state, starting = false, rating, ack = 0) {
  const old = own();
  snapshot = { ...state, loot: state.loot ?? snapshot?.loot ?? [] };
  history.push({ time: state.time, fighters: state.fighters });
  while (history.length > 16 || (history.length > 2 && history[1].time < state.time - .75)) history.shift();
  const me = own();
  if (!me) return;
  const respawned = old && !old.alive && me.alive;
  if (local || starting || respawned || !predicted || !me.alive || state.time < 0) {
    predicted = { ...me };
    correction.x = correction.z = correction.y = 0;
    pendingMoves.length = 0;
  } else {
    while (pendingMoves.length && pendingMoves[0].seq <= ack) pendingMoves.shift();
    const corrected = { ...me };
    const stage = currentStage();
    for (const move of pendingMoves) moveFighter(corrected, move.input, STEP, stage);
    const snap = Math.hypot(corrected.x - predicted.x, corrected.z - predicted.z) > 5;
    for (const axis of axes) correction[axis] = snap ? 0 : predicted[axis] + correction[axis] - corrected[axis];
    predicted = corrected;
  }
  if (starting || respawned) {
    look.yaw = me.yaw;
    look.pitch = me.pitch;
    scene.resetCamera();
    spectatorId = null;
  }
  if (old?.alive && !me.alive) {
    resetControls();
    if (state.mode === "survival" && document.pointerLockElement) document.exitPointerLock?.();
  }
  const lootState = snapshot.loot.map(item => item.id + "-" + item.type).join(",");
  if (lootState !== lootMark) {
    scene.setProp(snapshot.loot);
    lootMark = lootState;
  }
  for (const detail of state.events) {
    if (detail.n <= serial) continue;
    event(detail);
    serial = detail.n;
  }
  if (state.ended && overlayType !== "result") {
    const winner = state.fighters.find(fighter => fighter.id === state.winner);
    const resultKind = !winner ? "draw" : winner.id === myId ? "win" : "loss";
    const title = { win: "勝利", loss: "敗北", draw: "引き分け" }[resultKind];
    const result = state.mode === "skirmish" ? (winner ? winner.name + " が " + winner.kills + " 撃破で勝利。" : "試合終了。")
      : winner ? winner.name + " が最後まで生き残った。" : "全員が脱落した。";
    resetControls();
    const standings = matchStandings(state);
    showOverlay("result", title, result, local ? "もう一戦" : room ? "ルームに戻る" : "再マッチング",
      { kind: resultKind, place: standings.find(peer => peer.id === myId)?.place, kills: me.kills, standings, rating });
    cue(resultKind);
    if (document.pointerLockElement) document.exitPointerLock?.();
  }
}

function showMessage(message = "") {
  el("field-message").textContent = message;
}

function setQueue(state, count = "") {
  el("queue-panel").hidden = !state;
  el("queue-state").textContent = state;
  el("queue-count").textContent = count;
  for (const id of ["queue", "practice", "open-create", "open-rooms"]) el(id).disabled = Boolean(state) || !scene;
}

function disconnect() {
  const connection = socket;
  socket = null;
  connecting = false;
  connected = false;
  linkMode = null;
  clearInterval(heartbeat);
  if (connection?.readyState === WebSocket.OPEN) connection.send('{"type":"leave"}');
  connection?.close();
}

function resetControls() {
  keys.clear();
  heldFire = heldAim = aimToggle = touchCrouch = aimCursor = false;
  stick.x = stick.z = 0;
  el("joystick").firstElementChild.style.transform = "";
  showAim(false);
  el("touch-crouch").setAttribute("aria-pressed", "false");
  clearActions();
}

function setView(name) {
  view = name;
  el("field").dataset.view = name;
  el("lobby").hidden = name !== "lobby";
  el("hud").hidden = name !== "battle";
}

function matchStandings(state) {
  const places = new Map(state.standings?.map((id, index) => [id, index + 1]));
  if (!state.standings) {
    if (state.mode === "survival") {
      for (const [id, place] of survivalPlaces) places.set(id, place);
      if (state.winner) places.set(state.winner, 1);
    } else {
      const ranked = state.fighters.filter(peer => !peer.left).sort((a, b) => b.kills - a.kills || b.hp - a.hp);
      ranked.forEach((peer, index) => places.set(peer.id, index + 1));
    }
  }
  return state.fighters.map(peer => ({ ...peer, place: places.get(peer.id) }))
    .sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity));
}

function renderStandings(standings) {
  const rows = standings.map(peer => {
    const row = document.createElement("tr");
    const name = node("td", peer.name);
    const label = peer.id === myId ? "自分" : peer.bot ? "CPU" : peer.left ? "退出" : "";
    if (label) {
      const marker = node("small", label);
      marker.className = "result-player-label";
      name.append(" ", marker);
    }
    if (peer.id === myId) row.className = "result-self";
    row.append(node("td", peer.place ? peer.place + "位" : "—"), name, node("td", peer.kills));
    return row;
  });
  el("result-rows").replaceChildren(...rows);
  el("result-scroll").scrollTop = 0;
}

function showOverlay(type, title, copy, action, result) {
  overlayType = type;
  const panel = el("overlay");
  panel.hidden = !type;
  if (result) panel.dataset.result = result.kind;
  else delete panel.dataset.result;
  panel.querySelector(".result-mark").hidden = !result;
  el("result-stats").hidden = !result;
  el("result-ranking").hidden = !result;
  const rating = result?.rating;
  el("result-rating").hidden = rating === undefined;
  const signed = amount => (amount > 0 ? "+" : "") + amount;
  const breakdown = Number.isFinite(rating?.activityChange)
    ? " ／ 順位 " + signed(rating.placementChange) + "・戦闘 " + signed(rating.activityChange) : "";
  el("result-rating").textContent = rating === undefined ? "" : rating
    ? "レート " + rating.previous + " → " + rating.rating + "（" + signed(rating.change) + "）" + breakdown
    : "レート変動なし";
  if (result) {
    el("result-place").textContent = result.place ? result.place + "位" : "—";
    el("result-kills").textContent = result.kills;
    renderStandings(result.standings);
    el("combat-banner").hidden = true;
    bannerUntil = 0;
  }
  el("overlay-title").textContent = title ?? "";
  el("overlay-text").textContent = copy ?? "";
  el("continue").textContent = action ?? "";
  el("continue").hidden = !action;
}

function returnToLobby(message = "") {
  disconnect();
  room = null;
  if (el("rooms").open) el("rooms").close();
  local = snapshot = predicted = null;
  myId = null;
  overlayType = "";
  resetControls();
  showOverlay("");
  setView("lobby");
  el("touch").hidden = true;
  scene.setProp([]);
  if (document.pointerLockElement) document.exitPointerLock?.();
  setQueue("");
  showMessage(message);
}

function enterBattle(id, state) {
  myId = id;
  serial = 0;
  lootMark = "";
  exchangeTarget = null;
  notices = [];
  spectatorId = viewOwner = viewTime = null;
  survivalPlaces.clear();
  history = [];
  bannerUntil = 0;
  el("combat-banner").hidden = true;
  lastHud = -1;
  damageUntil = hitUntil = 0;
  hitmark.hidden = true;
  accumulator = 0;
  inputSeq = 0;
  renderTime = undefined;
  pendingMoves.length = 0;
  resetControls();
  setView("battle");
  if (el("rooms").open) el("rooms").close();
  showOverlay("");
  setQueue("");
  showMessage();
  scene.setMatchDisplay(!local, state.fighters.length, STAGES[state.stage]);
  receive(state, true);
}

function lock() {
  enableAudio();
  showOverlay("");
  if (touchDevice || document.pointerLockElement === canvas) return;
  try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {}
}

function practice() {
  disconnect();
  local = createField([{ id: "self", name: alias(), bot: false }], Math.random, { botCount: Number(el("practice-count").value) });
  enterBattle("self", fieldSnapshot(local));
  lock();
}

function ratingToken() {
  const key = "historykids.sengokuField.ratingToken";
  const stored = readRaceStorage(key);
  if (/^[0-9a-f]{32}$/.test(stored ?? "")) return stored;
  fieldRatingToken ??= crypto.randomUUID().replaceAll("-", "");
  saveRaceStorage(key, fieldRatingToken);
  return fieldRatingToken;
}

async function openRatingBoard() {
  const request = ++ratingRequest;
  const board = el("field-ratings");
  const list = el("field-rating-entries");
  const caption = el("field-rating-status");
  const personal = el("field-rating-personal");
  list.replaceChildren();
  personal.hidden = true;
  caption.textContent = "ランキングを読み込み中…";
  board.showModal();
  try {
    const url = new URL("/play/field/ratings", window.HKRankingConfig.endpoint);
    const response = await fetch(url, { headers: { Authorization: "Bearer " + ratingToken() }, cache: "no-store",
      signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error("rating leaderboard");
    const { entries, me } = await response.json();
    if (request !== ratingRequest || !board.open) return;
    list.replaceChildren(...entries.map((entry, index) => {
      const row = node("li"), details = node("div");
      details.append(node("span", entry.name), node("small", entry.games + "戦 " + entry.wins + "勝"));
      row.append(node("b", (index + 1) + "位"), details, node("strong", "R " + entry.rating));
      return row;
    }));
    personal.textContent = "自分のレート " + me.rating + " ／ " + (me.place ? me.place + "位" : "まだ対戦記録なし");
    personal.hidden = false;
    caption.textContent = entries.length ? "レート上位50名" : "まだ対戦記録がありません。";
  } catch {
    if (request === ratingRequest) caption.textContent = "ランキングを読み込めませんでした。";
  }
}

function join(mode = "queue") {
  enableAudio();
  disconnect();
  linkMode = mode;
  if (mode === "queue") setQueue("戦場に接続中…");
  showMessage();
  local = null;
  try { socket = arcadeSocket("field/match"); }
  catch { returnToLobby("オンラインに接続できなかった。CPU練習から出陣できるよ。"); return; }
  const connection = socket;
  connecting = true;
  onlineDeadline = elapsed + 9;
  connection.addEventListener("message", ({ data }) => {
    if (connection !== socket) return;
    const message = JSON.parse(data);
    if (message.type === "hello") {
      if (message.protocol !== FIELD_PROTOCOL) return returnToLobby("ページを読み直してから出陣してね。");
      send({ type: "join", protocol: FIELD_PROTOCOL, name: alias(), mode, ...(mode === "queue" ? { token: ratingToken() } : {}) });
      heartbeat = setInterval(() => send({ type: "ping" }), 12000);
    } else if (message.type === "queue") {
      connecting = false;
      const wait = message.seconds === null ? "あと1人で対戦可能" : "残り " + message.seconds + "秒";
      setQueue("対戦相手を探しています", message.count + " / 4人　" + wait + " ／ R " + message.rating);
    } else if (message.type === "start") {
      connected = true;
      connecting = false;
      enterBattle(message.id, message.state);
      if (!touchDevice) showOverlay("start", "出陣", "クリックで視点操作を開始。待機中も試合は進むよ。", "戦場に入る");
    } else if (message.type === "state" && connected) {
      receive(message.state, false, message.rating, message.ack);
    } else if (message.type === "error" && message.code === "ranked-player") {
      returnToLobby("このブラウザーのレート対戦が進行中です。終了後にもう一度試してね。");
    } else if (mode === "rooms") {
      receiveRoom(message);
    }
  });
  connection.addEventListener("close", () => {
    if (connection === socket && (mode === "rooms" || overlayType !== "result")) returnToLobby("オンラインとの接続が切れたよ。もう一度出陣できる。");
  });
}

function send(message) {
  if (socket?.readyState !== WebSocket.OPEN) return false;
  socket.send(JSON.stringify(message));
  return true;
}

function renderRooms(message = "") {
  el("rooms-title").textContent = room?.name ?? (roomPanel === "create" ? "ルームを作成" : "ルームに入る");
  el("rooms-status").textContent = message || (!roomReady ? "接続中…" : "");
  el("create-form").hidden = !!room || roomPanel !== "create";
  el("room-directory").hidden = !!room || roomPanel !== "directory";
  el("current-room").hidden = !room;
  el("create-room").disabled = !roomReady;
  if (room) {
    const host = room.host === roomYou;
    el("current-settings").textContent = STAGES[room.stage].name + " ／ " + MODES[room.mode].name + " ／ " + room.count + " / " + room.limit + "人";
    el("room-players").replaceChildren(...room.players.map(player => node("li", player.name +
      (player.id === room.host ? "（部屋主）" : "") + (player.id === roomYou ? "（自分）" : ""))));
    el("start-room").hidden = !host;
    el("start-room").disabled = room.count < 2 || room.active;
    if (!message) el("rooms-status").textContent = room.active ? "対戦中" : room.count < 2 ? "参加者が2人以上になると始められるよ。"
      : host ? "準備ができたら対戦を始めよう。" : "部屋主の開始を待っています。";
    return;
  }
  const rows = roomList.map(entry => {
    const row = node("li", ""), info = node("div", ""), button = node("button", "入る");
    info.append(node("strong", entry.name), node("small", STAGES[entry.stage].name + " ／ " + MODES[entry.mode].name +
      " ／ " + entry.count + " / " + entry.limit + "人" + (entry.active ? " ／ 対戦中" : entry.count === entry.limit ? " ／ 満員" : "")));
    button.type = "button";
    button.setAttribute("aria-label", entry.name + "に入る");
    button.disabled = entry.active || entry.count >= entry.limit;
    button.onclick = () => send({ type: "join-room", roomId: entry.id });
    row.append(info, button);
    return row;
  });
  el("room-list").replaceChildren(...rows);
  if (!message && roomReady && roomPanel === "directory" && !rows.length) el("rooms-status").textContent = "公開ルームはまだありません。";
}

function receiveRoom(message) {
  if (message.type === "room-list") {
    connecting = false;
    roomReady = true;
    roomList = message.rooms;
  } else if (message.type === "room") {
    room = message.room;
    roomYou = message.you;
  } else if (message.type === "room-left") {
    room = null;
    roomPanel = "directory";
  } else if (message.type === "room-error") {
    return renderRooms({
      "cannot-start": "部屋主は2人以上そろったときに対戦を始められるよ。",
      "room-unavailable": "このルームは入れなくなったよ。別のルームを選んでね。",
      "directory-full": "公開できるルームが上限に達したよ。",
      settings: "ステージ・ルール・人数を選び直してね。"
    }[message.reason]);
  } else return;
  if (view === "lobby") renderRooms();
}

function openRooms(panel) {
  room = null;
  roomList = [];
  roomReady = false;
  roomPanel = panel;
  renderRooms();
  el("rooms").showModal();
  join("rooms");
}

function returnToRoom() {
  local = snapshot = predicted = null;
  myId = null;
  connected = false;
  resetControls();
  showOverlay("");
  setView("lobby");
  el("touch").hidden = true;
  scene.setProp([]);
  renderRooms();
  el("rooms").showModal();
}

function controls() {
  const kb = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  const me = own();
  if (overlayType || document.hidden || !me?.alive) return cleanInput({ yaw: look.yaw, pitch: look.pitch });
  return {
    ...look, x: Math.max(-1, Math.min(1, kb("KeyD", "KeyA") + kb("ArrowRight", "ArrowLeft") + stick.x)),
    z: Math.max(-1, Math.min(1, kb("KeyW", "KeyS") + kb("ArrowUp", "ArrowDown") + stick.z)),
    fire: heldFire || keys.has("KeyF"), aim: (heldAim || aimToggle) && !!activeWeapon(me), crouch: keys.has("KeyC") || touchCrouch,
    sprint: keys.has("ShiftLeft") || keys.has("ShiftRight") || stick.z > .87,
    loot: oneShot.lootId !== null, ...oneShot
  };
}

function clearActions() {
  oneShot.jump = oneShot.reload = oneShot.trigger = oneShot.use = oneShot.drop = false;
  oneShot.lootId = oneShot.slot = null;
}

function updateLook(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
  const speed = heldAim || aimToggle ? .00165 : .0027;
  look.yaw = Math.atan2(Math.sin(look.yaw + dx * speed), Math.cos(look.yaw + dx * speed));
  look.pitch = Math.max(-1.21, Math.min(1.21, look.pitch - dy * speed));
}

const actionKeys = {
  Space: "jump", KeyR: "reload", KeyG: "drop", KeyH: "use"
};
const slotKeys = Array.from({ length: INVENTORY_SIZE }, (_, i) => "Digit" + (i + 1));
const gameKeys = new Set([...Object.keys(actionKeys), "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown",
  "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "KeyC", "KeyE", "KeyF", "KeyQ", ...slotKeys]);
document.addEventListener("keydown", event => {
  if (event.code === "Tab" && document.pointerLockElement === canvas && !overlayType && own()?.alive) {
    event.preventDefault();
    aimCursor = true;
    document.exitPointerLock?.();
    return;
  }
  if (view !== "battle" || overlayType || !gameKeys.has(event.code)) return;
  event.preventDefault();
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === "KeyQ") toggleAim();
  if (event.code === "KeyE") oneShot.lootId = exchangeTarget;
  if (event.code === "KeyF") oneShot.trigger = true;
  if (actionKeys[event.code]) oneShot[actionKeys[event.code]] = true;
  if (slotKeys.includes(event.code)) oneShot.slot = slotKeys.indexOf(event.code);
});
document.addEventListener("keyup", event => keys.delete(event.code));
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === canvas) { aimCursor = false; lockedAt = performance.now(); return; }
  if (aimCursor) {
    heldFire = heldAim = false;
    mouseDrag = null;
    keys.clear();
    el("aim-toggle").focus();
    return;
  }
  if (view !== "battle" || !own()?.alive || overlayType || touchDevice) return;
  resetControls();
  showOverlay("pause", local ? "一時停止" : "操作を再開", local ? "戦場は一時停止中。" : "オンライン対戦は続いているよ。", "戦場に戻る");
});
window.addEventListener("blur", resetControls);
document.addEventListener("visibilitychange", resetControls);
window.addEventListener("pagehide", disconnect);
window.addEventListener("pageshow", event => {
  if (event.persisted && scene && !local) returnToLobby();
});
canvas.addEventListener("contextmenu", event => event.preventDefault());

let mouseDrag = null;
canvas.addEventListener("mousedown", event => {
  if (view !== "battle" || overlayType || touchDevice || !own()?.alive) return;
  if (!document.pointerLockElement && event.button === 0) {
    const returningFromControls = aimCursor;
    lock();
    if (returningFromControls) return;
  }
  if (event.button === 0) { heldFire = true; oneShot.trigger = true; }
  if (event.button === 2) { heldAim = true; mouseDrag = { x: event.clientX, y: event.clientY }; }
});
document.addEventListener("mouseup", event => {
  if (event.button === 0) heldFire = false;
  if (event.button === 2) { heldAim = false; mouseDrag = null; }
});
document.addEventListener("mousemove", event => {
  if (document.pointerLockElement === canvas) {
    if (performance.now() - lockedAt > 110) {
      updateLook(Math.max(-150, Math.min(150, event.movementX)), Math.max(-150, Math.min(150, event.movementY)));
    }
  }
  else if (mouseDrag && !overlayType && view === "battle") {
    updateLook(event.clientX - mouseDrag.x, event.clientY - mouseDrag.y);
    mouseDrag = { x: event.clientX, y: event.clientY };
  }
});

function dragArea(element, onMove, onEnd) {
  let pointer = null;
  element.addEventListener("pointerdown", event => {
    if (pointer) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    onMove(event, pointer);
  });
  element.addEventListener("pointermove", event => {
    if (pointer?.id === event.pointerId) onMove(event, pointer);
  });
  for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) {
    element.addEventListener(end, event => {
      if (event.pointerId !== pointer?.id) return;
      pointer = null;
      onEnd?.();
    });
  }
}

const joystick = el("joystick");
dragArea(joystick, event => {
  const rect = joystick.getBoundingClientRect(), reach = rect.width * .37;
  const x = (event.clientX - rect.x - rect.width / 2) / reach;
  const z = (rect.y + rect.height / 2 - event.clientY) / reach;
  const magnitude = Math.max(1, Math.hypot(x, z));
  stick.x = x / magnitude;
  stick.z = z / magnitude;
  joystick.firstElementChild.style.transform = `translate(${stick.x * reach}px,${-stick.z * reach}px)`;
}, () => {
  stick.x = stick.z = 0;
  joystick.firstElementChild.style.transform = "";
});
dragArea(el("look-pad"), (event, pointer) => {
  updateLook((event.clientX - pointer.x) * 1.44, (event.clientY - pointer.y) * 1.44);
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});
dragArea(el("touch-fire"), () => {
  if (!heldFire) oneShot.trigger = true;
  heldFire = true;
}, () => { heldFire = false; });
el("touch-fire").addEventListener("click", enableAudio);
for (const action of ["jump", "reload"]) el("touch-" + action).onclick = () => { oneShot[action] = true; };
el("touch-loot").onclick = () => { oneShot.lootId = exchangeTarget; };
function showAim(active) {
  for (const id of ["aim-toggle", "touch-aim"]) el(id).setAttribute("aria-pressed", String(active));
}
function toggleAim() {
  const me = own();
  if (overlayType || !me?.alive || !activeWeapon(me)) return;
  aimToggle = !aimToggle;
  showAim(heldAim || aimToggle);
}
el("aim-toggle").onclick = toggleAim;
el("touch-aim").onclick = toggleAim;
el("touch-crouch").onclick = () => {
  touchCrouch = !touchCrouch;
  el("touch-crouch").setAttribute("aria-pressed", String(touchCrouch));
};
const inventoryButtons = slotKeys.map((_, i) => {
  const button = node("button", "");
  button.type = "button";
  button.id = "inventory-" + (i + 1);
  button.append(node("small", String(i + 1)), node("strong", "空き"));
  button.onclick = () => { oneShot.slot = i; };
  el("loadout").append(button);
  return button;
});
el("use-med").onclick = () => { oneShot.use = true; };
el("drop-item").onclick = () => { oneShot.drop = true; };
el("continue").onclick = () => {
  if (overlayType === "result") {
    if (local) practice();
    else if (room) returnToRoom();
    else { returnToLobby(); join(); }
  } else lock();
};
el("leave").onclick = () => returnToLobby();
const practiceCount = el("practice-count");
for (let n = 1; n <= MAX_PRACTICE_BOTS; n++) practiceCount.add(new Option(n + "人", String(n)));
practiceCount.value = String(MAX_FIGHTERS - 1);
practiceCount.onchange = () => { el("practice-total").textContent = "自分を含めて合計 " + (Number(practiceCount.value) + 1) + " 人"; };
practiceCount.onchange();
el("practice").onclick = () => el("practice-settings").showModal();
el("close-practice").onclick = () => el("practice-settings").close();
el("practice-form").onsubmit = event => {
  event.preventDefault();
  el("practice-settings").close();
  practice();
};
el("queue").onclick = () => join();
el("cancel-queue").onclick = () => returnToLobby();
el("show-field-ratings").onclick = openRatingBoard;
el("close-field-ratings").onclick = () => el("field-ratings").close();
el("open-guide").onclick = () => el("guide").showModal();
el("close-guide").onclick = () => el("guide").close();
el("open-create").onclick = () => openRooms("create");
el("open-rooms").onclick = () => openRooms("directory");
el("close-rooms").onclick = () => el("rooms").close();
el("rooms").addEventListener("close", () => { if (view === "lobby" && linkMode === "rooms") returnToLobby(); });
el("start-room").onclick = () => send({ type: "start-room" });
el("exit-room").onclick = () => send({ type: "leave-room" });
for (const [id, options] of [["room-stage", STAGES], ["room-mode", MODES]]) {
  for (const [key, entry] of Object.entries(options)) {
    el(id).add(new Option(entry.name + (entry.size ? "（" + entry.size + "m四方）" : ""), key));
  }
}
for (let n = 2; n <= ROOM_LIMIT; n++) el("room-limit").add(new Option(n + "人", String(n), n === ROOM_LIMIT, n === ROOM_LIMIT));
el("room-mode").onchange = () => { el("room-mode-info").textContent = MODES[el("room-mode").value].summary; };
el("room-mode").onchange();
el("create-form").onsubmit = event => {
  event.preventDefault();
  send({ type: "create-room", stage: el("room-stage").value, mode: el("room-mode").value, limit: Number(el("room-limit").value) });
};
el("mute").onclick = () => {
  audible = !audible;
  el("mute").textContent = audible ? "音量オン" : "消音中";
  el("mute").setAttribute("aria-pressed", String(!audible));
  if (audible) enableAudio();
};

function mapDraw(zone, fighter, stage) {
  if (!map) return;
  const s = 240 / stage.size;
  const pt = value => value * s + 120;
  map.clearRect(0, 0, 240, 240);
  map.strokeStyle = "#658880";
  map.lineWidth = 6;
  map.beginPath();
  for (let i = 0; i <= 80; i++) {
    const z = (i / 80 - .5) * stage.size;
    const x = pt(riverX(z, stage));
    if (!i) map.moveTo(x, pt(z)); else map.lineTo(x, pt(z));
  }
  map.stroke();
  if (zone) {
    const x = pt(zone.x), z = pt(zone.z), radius = zone.radius * s;
    map.beginPath();
    map.rect(0, 0, 240, 240);
    map.moveTo(x + radius, z);
    map.arc(x, z, radius, 0, Math.PI * 2);
    map.fillStyle = "#501e80ad";
    map.fill("evenodd");
    map.beginPath();
    map.arc(x, z, radius, 0, Math.PI * 2);
    map.lineWidth = 3;
    map.strokeStyle = "#a3f6ff";
    map.stroke();
    if (zone.next) {
      map.beginPath();
      map.arc(pt(zone.next.x), pt(zone.next.z), zone.next.radius * s, 0, Math.PI * 2);
      map.setLineDash([5, 4]);
      map.lineWidth = 2;
      map.strokeStyle = "#ffe19d";
      map.stroke();
      map.setLineDash([]);
    }
  }
  for (const { x, z, name } of stage.landmarks) {
    map.beginPath();
    map.arc(pt(x), pt(z), 2.3, 0, Math.PI * 2);
    map.fillStyle = "#ecdbb6";
    map.fill();
    map.font = "800 12px sans-serif";
    map.fillText(name.length > 4 ? name.slice(0, 3) : name, pt(x) - 10, pt(z) - 7);
  }
  map.save();
  map.translate(pt(fighter.x), pt(fighter.z));
  map.rotate(fighter.yaw);
  map.fillStyle = "#fff3cc";
  map.strokeStyle = "#1a1823";
  map.lineWidth = 2.5;
  map.beginPath();
  map.moveTo(0, -9); map.lineTo(6, 5); map.lineTo(0, 2); map.lineTo(-6, 5);
  map.closePath();
  map.stroke();
  map.fill();
  map.restore();
}

function showStorm(zone, fighter, spectating) {
  const distance = zone ? Math.hypot(zone.x - fighter.x, zone.z - fighter.z) - zone.radius : 0;
  const outside = distance > 0;
  const warning = outside && !spectating && fighter.alive && snapshot.time >= 0 && !snapshot.ended;
  const status = el("zone-status");
  status.dataset.zone = zone ? outside ? "outside" : "safe" : "";
  status.textContent = zone ? outside ? "ストーム内" : "安全地帯内" : "撃破数バトル";
  el("zone-detail").textContent = zone
    ? zone.next ? "次の境界まで " + Math.ceil(zone.next.seconds) + "秒" : "最終エリア"
    : "決着まで " + Math.max(0, Math.ceil(MODES.skirmish.seconds - Math.max(0, snapshot.time))) + "秒";
  el("zone-legend").hidden = !zone;
  el("next-zone-key").hidden = !zone?.next;
  el("storm-veil").classList.toggle("active", warning);
  el("storm-alert").hidden = !warning;
  if (warning) {
    const angle = Math.atan2(zone.x - fighter.x, fighter.z - zone.z) - fighter.yaw;
    el("storm-arrow").style.rotate = angle + "rad";
    const message = "矢印の方向へ　安全地帯まで " + Math.ceil(distance) + "m";
    if (el("storm-distance").textContent !== message) el("storm-distance").textContent = message;
  }
}

function display(me, fighter, zone, input, stage) {
  const spectating = !me.alive && !snapshot.ended;
  const scoring = snapshot.mode === "skirmish";
  const seconds = Math.ceil(-snapshot.time);
  el("seat").hidden = !spectating && seconds < 1;
  el("seat").textContent = spectating ? (scoring ? Math.max(0, Math.ceil(me.respawnAt - snapshot.time)) + " 秒で復帰" : "観戦中　" + fighter.name)
    : seconds + " 秒後に開戦";
  el("remaining").textContent = snapshot.fighters.filter(peer => scoring ? !peer.left : peer.alive).length;
  el("remaining-label").textContent = scoring ? "参加" : "生存";
  el("kills").textContent = "撃破 " + me.kills;
  el("fighter-name").textContent = fighter.name;
  el("health").value = fighter.hp;
  el("health-number").textContent = Math.ceil(fighter.hp);
  el("stamina").value = fighter.stamina;
  el("stamina-number").textContent = Math.ceil(fighter.stamina);
  el("stamina-hint").hidden = spectating || !fighter.sprintExhausted;
  const armorStatus = el("equipped-armor");
  const equipped = ARMOR[fighter.armor];
  const armorKey = fighter.armor ?? "";
  if (armorStatus.dataset.armor !== armorKey) {
    armorStatus.dataset.armor = armorKey;
    armorStatus.textContent = equipped ? "ランク" + equipped.rank + " " + equipped.name + " ／ " + equipped.reduction + "％軽減" : "防具なし";
    armorStatus.style.setProperty("--armor-color", equipped?.color ?? "");
  }
  el("reticle").classList.toggle("tight", input.aim);
  showAim(input.aim);
  const aimDisabled = !me.alive || !activeWeapon(me) || Boolean(overlayType);
  el("aim-toggle").disabled = el("touch-aim").disabled = aimDisabled;
  el("aim-toggle").hidden = touchDevice;
  const headings = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
  el("direction").textContent = headings[((Math.round(fighter.yaw / (Math.PI / 4)) % 8) + 8) % 8];
  const closest = stage.landmarks.reduce((best, next) => Math.hypot(fighter.x - next.x, fighter.z - next.z) < Math.hypot(fighter.x - best.x, fighter.z - best.z) ? next : best);
  el("place").textContent = closest.name;
  showStorm(zone, fighter, spectating);
  el("damage").classList.toggle("active", !spectating && damageUntil > elapsed);
  for (const [index, button] of inventoryButtons.entries()) {
    const item = me.inventory[index];
    button.querySelector("strong").textContent = item ? (WEAPONS[item.type] ?? SUPPLIES[item.type]).name : "空き";
    button.querySelector("small").textContent = (index + 1) + (item?.count ? "　×" + item.count : "");
    button.setAttribute("aria-pressed", String(me.slot === index));
    button.disabled = !me.alive;
  }
  const held = fighter.inventory[fighter.slot], weapon = activeWeapon(fighter), reserve = reserveAmmo(fighter);
  const loading = fighter.reloadAt > snapshot.time;
  el("ammo").textContent = weapon?.kind === 0 ? (loading ? "装填中…" : held.ammo + " / " + weapon.capacity + "　予備 " + reserve)
    : held ? (WEAPONS[held.type] ?? SUPPLIES[held.type]).name : "手ぶら";
  el("reload-tip").textContent = !spectating && !me.inventory.some(item => WEAPONS[item?.type]) ? "武器に近づくと自動で拾う"
    : weapon?.kind === 0 && !loading && held.ammo < weapon.capacity ? (reserve ? "R で装填" : "弾に近づいて補給") : "";
  el("touch-reload").disabled = weapon?.kind !== 0 || loading || held.ammo >= weapon.capacity || !reserve;
  const selectedMobility = SUPPLIES[me.inventory[me.slot]?.type]?.mobility;
  const use = el("use-med");
  use.textContent = selectedMobility ? "使う" : "回復";
  use.disabled = !me.alive || Boolean(me.healing) || (selectedMobility
    ? me.mobilityLeft > 0 : me.hp >= MAX_HEALTH || !me.inventory.some(item => SUPPLIES[item?.type]?.heal));
  el("drop-item").disabled = !me.alive || !me.inventory[me.slot];
  const loot = me.alive && !overlayType && snapshot.time >= 0 ? nearestLoot(snapshot, fighter, "exchange") : null;
  exchangeTarget = loot?.id ?? null;
  const healMessage = me.healing && SUPPLIES[me.healing].name + "で回復中　" + Math.max(0, me.healAt - snapshot.time).toFixed(1) + " 秒";
  const mobilityMessage = me.alive && me.mobility && me.mobilityLeft > 0
    ? SUPPLIES[me.mobility].name + "　あと " + me.mobilityLeft.toFixed(1) + " 秒" : "";
  el("world-prompt").hidden = (!loot && !healMessage && !mobilityMessage) || !!overlayType;
  const itemName = item => (WEAPONS[item.type] ?? SUPPLIES[item.type]).name;
  const foundArmor = ARMOR[loot?.type];
  const action = foundArmor ? "着替え" : "交換";
  const description = foundArmor ? foundArmor.name + " ／ ランク" + foundArmor.rank + " · " + foundArmor.reduction + "％軽減"
    : loot ? itemName(loot) + (loot.count ? " ×" + loot.count : "") : "";
  const replaced = loot && !foundArmor ? itemName(me.inventory[me.slot]) + " →　" : "";
  el("world-prompt").textContent = loot ? (touchDevice ? "" : "E　") + action + "　" + replaced + description : healMessage || mobilityMessage;
  el("touch-loot").textContent = action;
  el("touch-loot").disabled = !loot;
  el("touch").hidden = !touchDevice || !!overlayType || !me.alive;
  mapDraw(zone, fighter, stage);
  notices = notices.filter(line => line.expires > elapsed);
  const feedText = notices.map(line => line.message).join("\n");
  if (el("kill-feed").dataset.feed !== feedText) {
    el("kill-feed").dataset.feed = feedText;
    el("kill-feed").replaceChildren(...notices.map(line => node("li", line.message)));
  }
}

function spectate(dt) {
  const active = snapshot.fighters.find(peer => peer.alive && peer.id === spectatorId) ?? snapshot.fighters.find(peer => peer.alive);
  if (!active) return null;
  spectatorId = active.id;
  const target = Math.max(history[0].time, snapshot.time - (local ? .12 : .24));
  if (viewOwner !== active.id || viewTime == null || target - viewTime > .55) {
    viewTime = target;
    viewOwner = active.id;
  } else {
    const speed = Math.max(.25, Math.min(1.5, 1 + (target - viewTime) * 6));
    viewTime = Math.min(snapshot.time, viewTime + dt * speed);
  }
  const after = history.findIndex(sample => sample.time >= viewTime);
  if (after <= 0) return (after === 0 ? history[0] : history.at(-1))?.fighters.find(peer => peer.id === active.id && peer.alive) ?? active;
  const lower = history[after - 1], higher = history[after];
  const from = lower.fighters.find(peer => peer.id === active.id && peer.alive);
  const to = higher.fighters.find(peer => peer.id === active.id && peer.alive);
  if (!from || !to || higher.time <= lower.time) return to ?? from ?? active;
  return interpolateView(from, to, (viewTime - lower.time) / (higher.time - lower.time));
}

function interpolateFighters(dt) {
  const target = Math.max(history[0].time, snapshot.time - .115);
  if (renderTime === undefined || target - renderTime > .4) renderTime = target;
  else renderTime = Math.min(snapshot.time, renderTime + dt * Math.max(.45, Math.min(1.4, 1 + (target - renderTime) * 6)));
  const after = history.findIndex(sample => sample.time >= renderTime);
  if (after <= 0) return snapshot.fighters;
  const { time: first, fighters: from } = history[after - 1];
  const { time: last, fighters: to } = history[after];
  if (last <= first) return snapshot.fighters;
  const fraction = (renderTime - first) / (last - first);
  return snapshot.fighters.map((fighter, index) => {
    const start = from[index], end = to[index];
    if (fighter.id === myId || !fighter.alive || !start?.alive || !end?.alive ||
        Math.hypot(end.x - start.x, end.z - start.z) > 8) return fighter;
    return interpolateView(start, end, fraction);
  });
}

let previous = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.075, Math.max(0, (now - previous) / 1000));
  previous = now;
  elapsed += dt;
  if (view === "lobby") {
    if (connecting && elapsed > onlineDeadline) returnToLobby("接続できなかった。CPU練習から出陣できるよ。");
    return;
  }
  const input = controls();
  const online = connected && !local && socket?.readyState === WebSocket.OPEN;
  const stage = currentStage();
  const predicting = online && own()?.alive && !overlayType && snapshot.time >= 0 && !snapshot.ended;
  if (local && !overlayType) {
    accumulator += dt;
    while (accumulator >= STEP) {
      local.fighters[0].input = controls();
      advanceField(local);
      receive(fieldSnapshot(local));
      clearActions();
      accumulator -= STEP;
    }
  } else if (online && own()?.alive && !snapshot.ended) {
    accumulator = Math.min(accumulator + dt, STEP * 2);
    if (accumulator >= STEP && socket.bufferedAmount < 4096) {
      accumulator %= STEP;
      const seq = ++inputSeq;
      socket.send(JSON.stringify({ type: "input", seq, actions: input }));
      if (predicting) {
        moveFighter(predicted, input, STEP, stage);
        pendingMoves.push({ seq, input });
        if (pendingMoves.length > 12) pendingMoves.shift();
      }
      clearActions();
    }
  }
  const me = own();
  if (!me) return;
  const pose = { ...predicted };
  if (predicting) {
    if (accumulator > 0) moveFighter(pose, input, Math.min(STEP, accumulator), stage);
    const blend = Math.exp(-dt * 14);
    for (const axis of axes) {
      correction[axis] *= blend;
      pose[axis] += correction[axis];
    }
    pose.y = Math.max(0, pose.y);
  }
  const spectator = me.alive ? null : spectate(dt);
  const fighter = spectator ?? { ...me, x: pose.x, z: pose.z, y: pose.y, stamina: pose.stamina, sprintExhausted: pose.sprintExhausted, ...look };
  const zone = snapshot.mode === "survival" ? safeZone(snapshot.time, stage) : null;
  if (hitUntil && elapsed >= hitUntil) {
    hitmark.hidden = true;
    hitUntil = 0;
  }
  if (bannerUntil && elapsed >= bannerUntil) {
    el("combat-banner").hidden = true;
    bannerUntil = 0;
  }
  if (me.alive && !overlayType && snapshot.time > 0 && elapsed >= nextFootstep && Math.hypot(input.x, input.z) > .2 && predicted.y < .13) {
    const sprinting = input.sprint && input.z > 0 && !input.aim && !input.crouch && !pose.sprintExhausted;
    nextFootstep = elapsed + (sprinting ? .26 : input.crouch ? .54 : .38);
    sound("step", input.crouch ? .31 : .64);
  }
  const tick = Math.floor(elapsed * 13);
  if (tick !== lastHud) {
    display(me, fighter, zone, input, stage);
    lastHud = tick;
  }
  const others = online ? interpolateFighters(dt) : undefined;
  scene.draw({ snapshot, others, me: fighter, look: me.alive ? look : null, zone, dt, elapsed, input, spectating: !!spectator });
}

buildArsenal();
const intro = document.querySelector(".field-intro");
const graphics = mountGraphics(intro, "field", preset => scene?.setQuality(preset));
intro.querySelector(".room-actions").after(intro.querySelector(".graphics-picker"));
try {
  const module = await import("./sengoku-field-scene.mjs?v=24");
  scene = module.createFieldScene(canvas, el("player-tags"), graphics());
  scene.draw({ elapsed: 0, dt: 0, input: empty });
  showMessage();
  setQueue("");
  requestAnimationFrame(frame);
} catch {
  showMessage("3D戦場を表示できない。ブラウザーのWebGL設定を確認してね。");
}
