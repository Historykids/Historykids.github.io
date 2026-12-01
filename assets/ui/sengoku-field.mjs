import { arcadeSocket } from "./arcade-chat.mjs?v=4";
import { playerName } from "./arcade-chat-rules.mjs?v=3";
import { raceName, readRaceStorage } from "./touge-racing-profile.mjs?v=6";
import {
  FIELD_PROTOCOL, FIELD_SIZE, LANDMARKS, MAX_FIGHTERS, STEP, WEAPONS,
  advanceField, cleanInput, createField, fieldSnapshot, moveFighter, nearestLoot, riverX, safeZone
} from "./sengoku-field-rules.mjs?v=1";

const el = id => document.getElementById(id);
const canvas = el("battlefield");
const touchDevice = matchMedia("(pointer: coarse)").matches;
const map = el("minimap").getContext("2d");
const keys = new Set();
const oneShot = { jump: false, loot: false, reload: false, trigger: false, slot: null };
const look = { yaw: 0, pitch: 0 };
const stick = { x: 0, z: 0 };
const empty = cleanInput();
let scene, snapshot, local, predicted, myId, socket, connecting;
let view = "lobby", overlayType = "", serial = 0, elapsed = 0, nextSend = 0, accumulator = 0;
let connected = false, heldFire = false, heldAim = false, touchAim = false, touchCrouch = false;
let lockedAt = 0;
let hitUntil = 0, damageUntil = 0, nextFootstep = 0, audible = true, audio, noise;
let notices = [], lootMark = "", lastHud = -1, onlineDeadline = 0;

const own = () => snapshot?.fighters.find(peer => peer.id === myId);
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
    loot: [.12, 3700, .12, "bandpass"], step: [.09, 380, .13, "lowpass"]
  };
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

function event(entry) {
  scene.onEvent(entry, myId, elapsed);
  if (entry.type === "down") {
    const getName = id => snapshot.fighters.find(fighter => fighter.id === id)?.name ?? "";
    const victim = getName(entry.to);
    const message = entry.from ? getName(entry.from) + " が " + victim + " を撃破" : victim + " が戦域外で脱落";
    notices.push({ message, expires: elapsed + 6.7 });
    if (notices.length > 3) notices.shift();
    return;
  }
  if (entry.type === "hit") {
    if (entry.from === myId) {
      hitUntil = elapsed + .20;
      sound("hit", .52);
    }
    if (entry.to === myId) {
      damageUntil = elapsed + .43;
      sound("hit");
    }
  } else if (entry.from === myId) {
    sound(entry.type);
  } else if (entry.type === "fire") {
    const me = own();
    if (!me) return;
    const dx = entry.x - me.x, dz = entry.z - me.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 110) {
      const pan = Math.sin(Math.atan2(dx, -dz) - look.yaw);
      sound("fire", Math.max(.06, 1 - distance / 112) * .78, pan);
    }
  }
}

function receive(state, starting = false) {
  const old = own();
  snapshot = state;
  const me = own();
  if (!me) return;
  if (starting || !predicted || Math.hypot(me.x - predicted.x, me.z - predicted.z) > 5) {
    predicted = { ...me };
  } else if (me.alive) {
    const blend = local ? 1 : .42;
    predicted.x += (me.x - predicted.x) * blend;
    predicted.z += (me.z - predicted.z) * blend;
    predicted.y += (me.y - predicted.y) * blend;
    predicted.vy += (me.vy - predicted.vy) * blend;
    predicted.stamina = me.stamina;
  }
  if (starting) {
    look.yaw = me.yaw;
    look.pitch = me.pitch;
  }
  if (old?.alive && !me.alive) {
    resetControls();
    if (document.pointerLockElement) document.exitPointerLock?.();
  }
  const lootState = state.loot.map(item => item.id + "-" + item.type).join(",");
  if (lootState !== lootMark) {
    scene.setProp(state.loot);
    lootMark = lootState;
  }
  for (const detail of state.events) {
    if (detail.n <= serial) continue;
    event(detail);
    serial = detail.n;
  }
  if (state.ended && overlayType !== "result") {
    const winner = state.fighters.find(fighter => fighter.id === state.winner);
    const title = me.id === state.winner ? "勝ち残り" : "決着";
    resetControls();
    showOverlay("result", title, (winner ? winner.name + " が最後まで生き残った。" : "全員が脱落した。") + " あなたの撃破 " + me.kills,
      local ? "もう一戦" : "再マッチング");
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
  el("queue").disabled = Boolean(state) || !scene;
  el("practice").disabled = Boolean(state) || !scene;
}

function disconnect() {
  const connection = socket;
  socket = null;
  connecting = false;
  connected = false;
  if (connection?.readyState === WebSocket.OPEN) connection.send('{"type":"leave"}');
  connection?.close();
}

function resetControls() {
  keys.clear();
  heldFire = heldAim = touchAim = touchCrouch = false;
  stick.x = stick.z = 0;
  el("joystick").firstElementChild.style.transform = "";
  el("touch-aim").setAttribute("aria-pressed", "false");
  el("touch-crouch").setAttribute("aria-pressed", "false");
  clearActions();
}

function setView(name) {
  view = name;
  el("field").dataset.view = name;
  el("lobby").hidden = name !== "lobby";
  el("hud").hidden = name !== "battle";
}

function showOverlay(type, title, copy, action) {
  overlayType = type;
  el("overlay").hidden = !type;
  el("overlay-title").textContent = title ?? "";
  el("overlay-text").textContent = copy ?? "";
  el("continue").textContent = action ?? "";
  el("continue").hidden = !action;
}

function returnToLobby(message = "") {
  disconnect();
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
  notices = [];
  lastHud = -1;
  damageUntil = hitUntil = 0;
  accumulator = 0;
  nextSend = 0;
  resetControls();
  setView("battle");
  showOverlay("");
  setQueue("");
  showMessage();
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
  local = createField([{ id: "self", name: alias(), bot: false }]);
  enterBattle("self", fieldSnapshot(local));
  lock();
}

function join() {
  enableAudio();
  disconnect();
  setQueue("戦場に接続中…");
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
      connection.send(JSON.stringify({ type: "join", protocol: FIELD_PROTOCOL, name: alias() }));
    } else if (message.type === "queue") {
      connecting = false;
      setQueue("対戦相手を探しています", message.count + " / 4人　残り " + message.seconds + "秒");
    } else if (message.type === "start") {
      connected = true;
      connecting = false;
      enterBattle(message.id, message.state);
      if (!touchDevice) showOverlay("start", "出陣", "クリックで視点操作を開始。待機中も試合は進むよ。", "戦場に入る");
    } else if (message.type === "state" && connected) {
      receive(message.state);
    }
  });
  connection.addEventListener("close", () => {
    if (connection === socket && overlayType !== "result") returnToLobby("オンラインとの接続が切れたよ。もう一度出陣できる。");
  });
}

function controls() {
  const kb = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  if (overlayType || document.hidden || !own()?.alive) return cleanInput({ yaw: look.yaw, pitch: look.pitch });
  return {
    ...look, x: Math.max(-1, Math.min(1, kb("KeyD", "KeyA") + kb("ArrowRight", "ArrowLeft") + stick.x)),
    z: Math.max(-1, Math.min(1, kb("KeyW", "KeyS") + kb("ArrowUp", "ArrowDown") + stick.z)),
    fire: heldFire || keys.has("KeyF"), aim: heldAim || touchAim, crouch: keys.has("KeyC") || touchCrouch,
    sprint: keys.has("ShiftLeft") || keys.has("ShiftRight") || stick.z > .87,
    ...oneShot
  };
}

function clearActions() {
  oneShot.jump = oneShot.loot = oneShot.reload = oneShot.trigger = false;
  oneShot.slot = null;
}

function updateLook(dx, dy) {
  const speed = heldAim || touchAim ? .00165 : .0027;
  look.yaw = Math.atan2(Math.sin(look.yaw + dx * speed), Math.cos(look.yaw + dx * speed));
  look.pitch = Math.max(-1.21, Math.min(1.21, look.pitch - dy * speed));
}

const actionKeys = {
  Space: "jump", KeyE: "loot", KeyR: "reload"
};
const gameKeys = new Set([...Object.keys(actionKeys), "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown",
  "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "KeyC", "KeyF", "Digit1", "Digit2"]);
document.addEventListener("keydown", event => {
  if (view !== "battle" || overlayType || !gameKeys.has(event.code)) return;
  event.preventDefault();
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === "KeyF") oneShot.trigger = true;
  if (actionKeys[event.code]) oneShot[actionKeys[event.code]] = true;
  if (event.code === "Digit1" || event.code === "Digit2") oneShot.slot = Number(event.code.at(-1)) - 1;
});
document.addEventListener("keyup", event => keys.delete(event.code));
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === canvas) { lockedAt = performance.now(); return; }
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
  if (!document.pointerLockElement && event.button === 0) lock();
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
for (const action of ["jump", "reload", "loot"]) el("touch-" + action).onclick = () => { oneShot[action] = true; };
el("touch-aim").onclick = () => {
  touchAim = !touchAim;
  el("touch-aim").setAttribute("aria-pressed", String(touchAim));
};
el("touch-crouch").onclick = () => {
  touchCrouch = !touchCrouch;
  el("touch-crouch").setAttribute("aria-pressed", String(touchCrouch));
};
el("gun-slot").onclick = () => { oneShot.slot = 0; };
el("blade-slot").onclick = () => { oneShot.slot = 1; };
el("continue").onclick = () => {
  if (overlayType === "result") {
    if (local) practice();
    else { returnToLobby(); join(); }
  } else lock();
};
el("leave").onclick = () => returnToLobby();
el("practice").onclick = practice;
el("queue").onclick = join;
el("cancel-queue").onclick = () => returnToLobby();
el("open-guide").onclick = () => el("guide").showModal();
el("close-guide").onclick = () => el("guide").close();
el("mute").onclick = () => {
  audible = !audible;
  el("mute").textContent = audible ? "音量オン" : "消音中";
  el("mute").setAttribute("aria-pressed", String(!audible));
  if (audible) enableAudio();
};

function mapDraw(zone, fighter) {
  if (!map) return;
  const s = 240 / FIELD_SIZE;
  const pt = value => value * s + 120;
  map.clearRect(0, 0, 240, 240);
  map.strokeStyle = "#658880";
  map.lineWidth = 6;
  map.beginPath();
  for (let i = 0; i <= 80; i++) {
    const z = (i / 80 - .5) * FIELD_SIZE;
    const x = pt(riverX(z));
    if (!i) map.moveTo(x, pt(z)); else map.lineTo(x, pt(z));
  }
  map.stroke();
  map.beginPath();
  map.arc(pt(zone.x), pt(zone.z), zone.radius * s, 0, Math.PI * 2);
  map.lineWidth = 1.6;
  map.strokeStyle = "#efb26d";
  map.fillStyle = "#e7ad591b";
  map.fill();
  map.stroke();
  for (const { x, z, name } of LANDMARKS) {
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
  map.beginPath();
  map.moveTo(0, -8); map.lineTo(5, 5); map.lineTo(0, 2); map.lineTo(-5, 5);
  map.fill();
  map.restore();
}

function display(me, fighter, zone, input) {
  const spectating = !me.alive && !snapshot.ended;
  const seconds = Math.ceil(-snapshot.time);
  el("seat").hidden = !spectating && seconds < 1;
  el("seat").textContent = spectating ? "観戦中　" + fighter.name : seconds + " 秒後に開戦";
  el("remaining").textContent = snapshot.fighters.filter(peer => peer.alive).length;
  el("kills").textContent = "撃破 " + me.kills;
  el("fighter-name").textContent = fighter.name;
  el("health").value = fighter.hp;
  el("health-number").textContent = Math.ceil(fighter.hp);
  el("armor").value = fighter.armor;
  el("stamina").value = fighter.stamina;
  el("reticle").classList.toggle("tight", input.aim);
  const headings = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
  el("direction").textContent = headings[((Math.round(fighter.yaw / (Math.PI / 4)) % 8) + 8) % 8];
  const closest = LANDMARKS.reduce((best, next) => Math.hypot(fighter.x - next.x, fighter.z - next.z) < Math.hypot(fighter.x - best.x, fighter.z - best.z) ? next : best);
  el("place").textContent = closest.name;
  const outside = Math.hypot(fighter.x - zone.x, fighter.z - zone.z) > zone.radius;
  el("zone-status").textContent = outside ? "戦域外 · 体力減少" : zone.wait > 0 ? "縮小まで " + Math.ceil(zone.wait) + " 秒" : "戦域が縮小中";
  el("damage").classList.toggle("active", !spectating && (damageUntil > elapsed || outside));
  el("hitmark").classList.toggle("active", hitUntil > elapsed);
  for (const [index, id] of ["gun-slot", "blade-slot"].entries()) {
    el(id).querySelector("strong").textContent = WEAPONS[fighter.weapons[index]].name;
    el(id).setAttribute("aria-pressed", String(fighter.slot === index));
    el(id).disabled = !me.alive;
  }
  el("ammo").textContent = fighter.slot === 1 ? "刀の間合い" : fighter.reloadAt > snapshot.time ? "装填中…" : fighter.ammo + " ／ " + WEAPONS[fighter.weapons[0]].capacity;
  const loot = me.alive ? nearestLoot(snapshot, fighter) : null;
  el("world-prompt").hidden = !loot || !!overlayType;
  el("world-prompt").textContent = loot ? (touchDevice ? "拾う" : "E　拾う") + "　" + (WEAPONS[loot.type]?.name ?? "回復・甲冑補給") : "";
  el("touch").hidden = !touchDevice || !!overlayType || !me.alive;
  mapDraw(zone, fighter);
  notices = notices.filter(line => line.expires > elapsed);
  const feedText = notices.map(line => line.message).join("\n");
  if (el("kill-feed").dataset.feed !== feedText) {
    el("kill-feed").dataset.feed = feedText;
    el("kill-feed").replaceChildren(...notices.map(line => node("li", line.message)));
  }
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
  if (local && !overlayType) {
    accumulator += dt;
    while (accumulator >= STEP) {
      local.fighters[0].input = input;
      advanceField(local);
      receive(fieldSnapshot(local));
      clearActions();
      accumulator -= STEP;
    }
  } else if (connected && socket?.readyState === WebSocket.OPEN && elapsed >= nextSend && !snapshot.ended) {
    nextSend = elapsed + STEP;
    socket.send(JSON.stringify({ type: "input", actions: input }));
    clearActions();
  }
  const me = own();
  if (!me) return;
  if (me.alive && !local && !overlayType && snapshot.time >= 0 && !snapshot.ended) moveFighter(predicted, { ...input, jump: keys.has("Space") || input.jump }, dt);
  let fighter = { ...me, x: predicted.x, z: predicted.z, y: predicted.y, ...look };
  const spectator = snapshot.fighters.find(peer => peer.alive);
  if (!me.alive && spectator) fighter = spectator;
  const zone = safeZone(snapshot.time);
  if (me.alive && !overlayType && snapshot.time > 0 && elapsed >= nextFootstep && Math.hypot(input.x, input.z) > .2 && predicted.y < .13) {
    nextFootstep = elapsed + (input.sprint ? .26 : input.crouch ? .54 : .38);
    sound("step", input.crouch ? .31 : .64);
  }
  const tick = Math.floor(elapsed * 13);
  if (tick !== lastHud) {
    display(me, fighter, zone, input);
    lastHud = tick;
  }
  scene.draw({ snapshot, me: fighter, look: me.alive ? look : null, zone, dt, elapsed, input });
}

buildArsenal();
try {
  const module = await import("./sengoku-field-scene.mjs?v=2");
  scene = module.createFieldScene(canvas);
  scene.draw({ elapsed: 0, dt: 0, input: empty });
  showMessage();
  setQueue("");
  requestAnimationFrame(frame);
} catch {
  showMessage("3D戦場を表示できない。ブラウザーのWebGL設定を確認してね。");
}
