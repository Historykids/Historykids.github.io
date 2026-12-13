import { mountGraphics } from "./graphics-picker.mjs?v=1";
import { connectHomeChat } from "./arcade-chat.mjs?v=4";
import { getTrack } from "./touge-racing-tracks.mjs?v=29";
import { createRacer, ROOM_CODE } from "./touge-racing-rules.mjs?v=29";
import { raceName, safeRacePage, saveRaceName, suggestedName } from "./touge-racing-profile.mjs?v=6";

const dialog = document.getElementById("name-dialog");
const field = document.getElementById("racer-name");
const change = document.getElementById("change-name");
const params = new URL(location.href).searchParams;
const code = params.get("room");
const next = safeRacePage(params.get("next")) || (ROOM_CODE.test(code ?? "") ? "./touge-racing-rooms.html?room=" + code : "");

function showName() {
  field.value = raceName() || suggestedName();
  document.getElementById("name-error").textContent = "";
  dialog.showModal();
  field.focus();
}

function showProfile(name) {
  change.hidden = false;
  change.textContent = name + " · 名前を変更";
}

dialog.addEventListener("cancel", event => {
  if (!raceName()) event.preventDefault();
});
change.addEventListener("click", showName);
document.getElementById("name-form").addEventListener("submit", event => {
  event.preventDefault();
  const name = saveRaceName(field.value);
  if (!name) {
    document.getElementById("name-error").textContent = "表示できる文字で名前を入力してね。";
    return;
  }
  if (!raceName()) {
    document.getElementById("name-error").textContent = "名前を保存できなかったよ。ブラウザの保存を有効にしてね。";
    return;
  }
  dialog.close();
  showProfile(name);
  refreshChatName();
  if (next) location.replace(next);
});

const refreshChatName = connectHomeChat(document.getElementById("racing-home-chat"), "touge", raceName);
const existing = raceName();
if (!existing || params.get("edit") === "1") showName();
else if (next) location.replace(next);
if (existing) showProfile(existing);

let canvas = document.getElementById("portal-course");
let preview, buildPreview;
const portal = document.querySelector(".race-portal");
const graphics = mountGraphics(portal, "touge", () => buildPreview?.());
portal.querySelector(".portal-hero").after(portal.querySelector(".graphics-picker"));
try {
  const { createScene } = await import("./touge-racing-scene.js?v=34");
  const track = getTrack("fuji");
  const observer = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight || !preview) return;
    preview.resize(canvas.clientWidth, canvas.clientHeight);
    preview.render("ready", 0, true);
  });
  buildPreview = () => {
    if (preview) {
      observer.disconnect();
      preview.dispose();
      const fresh = canvas.cloneNode(false);
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
    preview = createScene(canvas, [createRacer(0), createRacer(1)], track, { preset: graphics() });
    observer.observe(canvas);
  };
  buildPreview();
} catch {
  canvas.hidden = true;
}
