import {
  ENEMY, GROUND, RUSH_FIGHTERS, UPGRADES,
  advanceTraining, advanceWarrior, createTraining, orbitPoints, requiredXP, rushFightersAt, selectUpgrade, warriorRank
} from "./sengoku-rush-rules.mjs?v=3";

const progressKey = "historykids.sengokuRush.sharedXP.v1";
let temporaryXP = 0;
const safeXP = data => {
  const xp = Number(data);
  return Number.isSafeInteger(xp) && xp > 0 ? xp : 0;
};

function savedXP() {
  try {
    const data = localStorage.getItem(progressKey);
    if (data !== null) return Math.max(safeXP(data), temporaryXP);
    const legacyIDs = [...RUSH_FIGHTERS.map(fighter => fighter.id), "custom"];
    const migrated = legacyIDs.reduce((total, id) => total + safeXP(
      localStorage.getItem("historykids.sengokuRush.xp." + id) ??
      localStorage.getItem("historykids.bushoTraining.xp." + id)), 0);
    saveXP(Math.max(migrated, temporaryXP));
  } catch {}
  return temporaryXP;
}

function saveXP(xp) {
  temporaryXP = Math.min(Number.MAX_SAFE_INTEGER, xp);
  try { localStorage.setItem(progressKey, String(temporaryXP)); } catch {}
}

const keyMap = new Map([
  ["ArrowLeft", "left"], ["KeyA", "left"], ["ArrowRight", "right"], ["KeyD", "right"],
  ["ArrowUp", "up"], ["KeyW", "up"], ["ArrowDown", "down"], ["KeyS", "down"]
]);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function drawTraining(ctx, run, view, pixelRatio, orientation) {
  const { width, height } = view, p = run.player;
  const x = clamp(p.x - width / 2, 0, Math.max(0, GROUND.width - width));
  const y = clamp(p.y - height / 2, 0, Math.max(0, GROUND.height - height));
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.fillStyle = "#152a2b";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(-x, -y);
  ctx.strokeStyle = "#2c4240";
  ctx.lineWidth = 1;
  for (let col = Math.floor(x / 64) * 64; col < x + width; col += 64) {
    ctx.beginPath(); ctx.moveTo(col, y); ctx.lineTo(col, y + height); ctx.stroke();
  }
  for (let row = Math.floor(y / 64) * 64; row < y + height; row += 64) {
    ctx.beginPath(); ctx.moveTo(x, row); ctx.lineTo(x + width, row); ctx.stroke();
  }
  ctx.strokeStyle = "#987954";
  ctx.lineWidth = 5;
  ctx.strokeRect(11, 11, GROUND.width - 22, GROUND.height - 22);
  ctx.strokeStyle = "#a68b5550";
  ctx.lineWidth = 2;
  for (const radius of [150, 178]) {
    circle(ctx, GROUND.width / 2, GROUND.height / 2, radius);
    ctx.stroke();
  }
  for (let i = 0; i < 21; i++) {
    const cx = (i * 353 + 120) % GROUND.width, cy = (i * 251 + 140) % GROUND.height;
    if (cx < x - 30 || cx > x + width + 30 || cy < y - 30 || cy > y + height + 30) continue;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 48);
    glow.addColorStop(0, "#ffb45756");
    glow.addColorStop(1, "#ffb45700");
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 48, cy - 48, 96, 96);
    ctx.fillStyle = "#bf955b";
    ctx.fillRect(cx - 5, cy - 5, 10, 10);
    ctx.fillStyle = "#402e29";
    ctx.fillRect(cx - 6, cy - 8, 12, 4);
  }

  for (const orb of run.orbs) {
    ctx.fillStyle = orb.xp > 5 ? "#ffe98e" : "#92e2cb";
    ctx.beginPath();
    ctx.moveTo(orb.x, orb.y - 6); ctx.lineTo(orb.x + 4, orb.y); ctx.lineTo(orb.x, orb.y + 6); ctx.lineTo(orb.x - 4, orb.y);
    ctx.fill();
  }
  for (const enemy of run.enemies) {
    const style = ENEMY[enemy.kind];
    drawSoldier(ctx, enemy, style.radius, style.color, Math.atan2(p.y - enemy.y, p.x - enemy.x), style.radius >= 21);
    if (enemy.kind === "banner") {
      ctx.fillStyle = "#3d2526";
      ctx.fillRect(enemy.x - 26, enemy.y - 41, 52, 4);
      ctx.fillStyle = "#f3a296";
      ctx.fillRect(enemy.x - 26, enemy.y - 41, 52 * Math.min(1, enemy.hp / enemy.maxHP), 4);
    }
  }
  for (const bolt of run.bolts) {
    ctx.strokeStyle = "#ffce89";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(bolt.x - Math.cos(bolt.angle) * 22, bolt.y - Math.sin(bolt.angle) * 22);
    ctx.lineTo(bolt.x, bolt.y); ctx.stroke();
  }
  drawSoldier(ctx, p, 16, run.fighter.color, p.angle, true, true);
  if (run.active.sparks) {
    for (const point of orbitPoints(run)) {
      ctx.fillStyle = "#ff9a4e";
      circle(ctx, point.x, point.y, 8); ctx.fill();
      ctx.fillStyle = "#ffe9ae";
      circle(ctx, point.x, point.y, 4); ctx.fill();
    }
  }
  for (const fx of run.effects) {
    const fade = fx.left / fx.life;
    ctx.globalAlpha = fade;
    if (fx.type === "slash") {
      const wave = ctx.createRadialGradient(fx.x, fx.y, fx.range * .45, fx.x, fx.y, fx.range);
      wave.addColorStop(0, "#f1c17b00");
      wave.addColorStop(.82, "#ffda8a88");
      wave.addColorStop(1, "#fff0c9");
      ctx.fillStyle = wave;
      ctx.beginPath(); ctx.moveTo(fx.x, fx.y);
      ctx.arc(fx.x, fx.y, fx.range, fx.angle - fx.arc, fx.angle + fx.arc); ctx.fill();
    } else if (fx.type === "thunder") {
      ctx.strokeStyle = "#c7b2ff";
      ctx.lineWidth = 4;
      circle(ctx, fx.x, fx.y, fx.range * (1.12 - fade * .22)); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const theta = i * Math.PI / 4 + fade;
        const dx = Math.cos(theta) * fx.range, dy = Math.sin(theta) * fx.range;
        ctx.beginPath(); ctx.moveTo(fx.x + dx * .52, fx.y + dy * .52);
        ctx.lineTo(fx.x + dx * .82 + dy * .05, fx.y + dy * .82 - dx * .05);
        ctx.lineTo(fx.x + dx, fx.y + dy); ctx.stroke();
      }
    } else {
      ctx.fillStyle = fx.color;
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3, radius = (1 - fade) * 36;
        circle(ctx, fx.x + Math.cos(angle) * radius, fx.y + Math.sin(angle) * radius, 2.5); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (orientation) {
    ctx.strokeStyle = "#ffddb07a";
    ctx.fillStyle = "#19161c62";
    ctx.lineWidth = 2;
    circle(ctx, orientation.x, orientation.y, 38); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffe5bda0";
    circle(ctx, orientation.x + orientation.dx * 26, orientation.y + orientation.dy * 26, 15); ctx.fill();
  }
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function drawSoldier(ctx, actor, size, color, angle, banner, player = false) {
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#0c1517a0";
  ctx.beginPath();
  ctx.ellipse(-4, 4, size * 1.17, size * .82, -.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player ? "#edd19a" : "#0d161a";
  circle(ctx, 0, 0, size); ctx.fill();
  ctx.fillStyle = actor.hurt ? "#fff0d4" : color;
  ctx.fillRect(-size * .62, -size * .73, size * 1.14, size * 1.46);
  ctx.fillStyle = "#20222a";
  ctx.fillRect(-size * .42, -size * .52, size * .65, size * 1.04);
  ctx.fillStyle = "#efba78";
  ctx.fillRect(size * .46, -size * .20, size * .37, size * .40);
  ctx.fillStyle = "#c9d5d6";
  ctx.fillRect(-size * .1, size * .63, size * 1.58, 3);
  if (banner) {
    ctx.strokeStyle = "#ffce84";
    ctx.lineWidth = player ? 2 : 3;
    ctx.beginPath(); ctx.moveTo(size * .25, -size * .59);
    ctx.quadraticCurveTo(size * .95, 0, size * .25, size * .59); ctx.stroke();
  }
  ctx.restore();
}

export function openRush(panel) {
  const el = id => panel.querySelector("#" + id);
  const canvas = el("training-canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const overlay = el("training-overlay");
  const choiceList = el("training-choices");
  const begin = el("training-begin");
  const pause = el("training-pause");
  const keys = new Set();
  const listeners = new AbortController();
  let view, ratio, drag, animation, last = performance.now(), paintedStatus = "";
  let run = null, paused = false, storedXP = 0, savedThisRun = 0;
  let rank = warriorRank(0), preview;
  const announcement = el("training-unlock-announcement");

  function refreshRank() {
    rank = warriorRank(storedXP);
    const { fighter, next } = rushFightersAt(rank.level);
    el("training-rank").textContent = "武将Lv." + rank.level;
    el("training-rank-xp").textContent = rank.current.toLocaleString() + " / " + rank.needed.toLocaleString() + " XP";
    el("training-xp").max = rank.needed;
    el("training-xp").value = rank.current;
    el("training-unlock-next").textContent = next ? "Lv." + next.unlockLevel + " で " + next.name + " 解放" : "全武将解放";
    if (run) {
      const prior = run.fighter;
      advanceWarrior(run, rank.level, fighter);
      if (run.fighter !== prior) {
        announcement.textContent = fighter.name + " 解放！";
        announcement.hidden = false;
      }
    }
    return fighter;
  }

  function save() {
    if (!run || run.earned <= savedThisRun) return;
    const increase = run.earned - savedThisRun;
    saveXP(savedXP() + increase);
    storedXP = temporaryXP;
    savedThisRun += increase;
    refreshRank();
  }
  function paintHud() {
    el("training-wave").textContent = "第" + (run?.wave || 1) + "波";
    el("training-kills").textContent = (run?.kills || 0) + " 撃破";
    el("training-hp").max = run?.player.maxHP || preview.player.maxHP;
    el("training-hp").value = run?.player.hp ?? preview.player.hp;
    el("training-run-lv").textContent = "戦闘中 Lv." + (run?.lv || 1);
    el("training-run-xp").max = requiredXP(run?.lv || 1);
    el("training-run-xp").value = run?.xp || 0;
  }

  function showOverlay(title, copy, action) {
    overlay.hidden = false;
    el("training-overlay-title").textContent = title;
    el("training-overlay-copy").textContent = copy;
    begin.hidden = !action;
    if (action) begin.textContent = action;
    choiceList.replaceChildren();
  }
  function present() {
    const status = paused ? "paused" : run?.status || "ready";
    if (status === paintedStatus) return;
    paintedStatus = status;
    pause.disabled = status !== "active" && status !== "paused";
    if (status === "active") {
      overlay.hidden = true;
      return;
    }
    keys.clear();
    drag = null;
    if (status === "ready") {
      showOverlay("戦国ラッシュ 2D", "敵を倒して経験値を稼ごう。武将Lv.50・100と、以降50ごとに新しい武将が出陣するよ。", storedXP ? "続きから出陣" : "出陣");
    } else if (status === "paused") {
      showOverlay("一時停止", "", "再開");
    } else if (status === "upgrade") {
      showOverlay("戦闘中 Lv." + run.lv, "次に強化する技を選ぼう", "");
      for (const key of run.offers) {
        const button = document.createElement("button");
        const name = document.createElement("strong"), copy = document.createElement("small");
        button.type = "button";
        name.textContent = UPGRADES[key].name + " Lv." + (run.active[key] + 1);
        copy.textContent = UPGRADES[key].text;
        button.append(name, copy);
        button.onclick = () => selectUpgrade(run, key);
        choiceList.append(button);
      }
      choiceList.firstElementChild?.focus({ preventScroll: true });
    } else {
      save();
      showOverlay("戦闘終了",
        run.kills + "体撃破 · 武将経験値 +" + run.earned, "続きから出陣");
    }
  }
  function setPause(value) {
    if (run?.status === "active") paused = value;
  }
  begin.onclick = () => {
    if (paused) { paused = false; return; }
    run = null;
    storedXP = savedXP();
    savedThisRun = 0;
    const fighter = refreshRank();
    run = createTraining(fighter, rank.level);
    canvas.focus({ preventScroll: true });
  };
  pause.onclick = () => setPause(!paused);

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    ratio = Math.min(1.6, devicePixelRatio || 1);
    view = { width, height };
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const observer = new ResizeObserver(resize);
  function pointer(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const rect = canvas.getBoundingClientRect();
    const dx = (event.clientX - rect.x - drag.x) / 38;
    const dy = (event.clientY - rect.y - drag.y) / 38;
    const distance = Math.max(1, Math.hypot(dx, dy));
    drag.dx = dx / distance;
    drag.dy = dy / distance;
  }
  const on = (target, type, fn) => target.addEventListener(type, fn, { signal: listeners.signal });
  on(canvas, "pointerdown", event => {
    if (run?.status !== "active" || paused || drag) return;
    const rect = canvas.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX - rect.x, y: event.clientY - rect.y, dx: 0, dy: 0 };
    canvas.setPointerCapture(event.pointerId);
  });
  on(canvas, "pointermove", pointer);
  for (const type of ["lostpointercapture", "pointerup", "pointercancel"]) {
    on(canvas, type, event => { if (drag?.id === event.pointerId) drag = null; });
  }
  on(window, "keydown", event => {
    const direction = keyMap.get(event.code);
    if (direction && run?.status === "active" && !paused && !event.target.closest?.("input,select,textarea")) {
      event.preventDefault();
      keys.add(direction);
    }
    if (event.code === "Escape" && run?.status === "active") setPause(!paused);
  });
  on(window, "keyup", event => keys.delete(keyMap.get(event.code)));
  on(window, "blur", () => { keys.clear(); drag = null; setPause(true); });
  on(window, "pagehide", save);

  function frame(timestamp) {
    const dt = Math.min(.033, (timestamp - last) / 1000);
    last = timestamp;
    if (view && run?.status === "active" && !paused) {
      const x = drag?.dx ?? Number(keys.has("right")) - Number(keys.has("left"));
      const y = drag?.dy ?? Number(keys.has("down")) - Number(keys.has("up"));
      advanceTraining(run, dt, { x, y }, view);
      save();
    }
    present();
    paintHud();
    if (view) drawTraining(ctx, run || preview, view, ratio, drag);
    animation = requestAnimationFrame(frame);
  }
  storedXP = savedXP();
  announcement.hidden = true;
  preview = createTraining(refreshRank(), rank.level);
  resize();
  observer.observe(canvas);
  animation = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(animation);
    observer.disconnect();
    listeners.abort();
    save();
  };
}
