import {
  CHARGE, COLORS, DEFAULT_CUSTOM, HAIR_COLORS, HAIR_STYLES, HELMETS, PARTS, SKILLS,
  STYLES, ULTIMATES, validFighter
} from "./busho-pvp-fighters.mjs?v=5";

const COLOR_NAMES = ["朱", "藍", "緑", "紫", "金", "水色", "鉄紺", "桃"];
const skinNames = ["明るい肌", "淡い褐色", "小麦色", "褐色", "濃い褐色", "深い褐色"];
const hairNames = ["黒", "焦げ茶", "茶", "銀"];

export function createBuilder(onSave, renderModule) {
  const $ = id => document.getElementById(id);
  const form = $("custom-form");
  const dialog = $("custom-dialog");
  const parts = Object.create(null);
  let preview, pending = false, closeUp = false;
  for (const [id, style] of Object.entries(STYLES)) $("custom-style").add(new Option(style.label, id));
  for (const [id, label] of Object.entries(HELMETS)) $("custom-helmet").add(new Option(label, id));
  for (const [id, skill] of Object.entries(SKILLS)) $("custom-skill").add(new Option(skill.name, id));
  for (const [id, move] of Object.entries(ULTIMATES)) $("custom-ultimate").add(new Option(move.name, id));
  COLORS.forEach((color, index) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, { type: "radio", name: "armor-color", value: String(index) });
    input.setAttribute("aria-label", COLOR_NAMES[index]);
    const swatch = document.createElement("span");
    swatch.style.setProperty("--armor", color);
    label.append(input, swatch);
    $("custom-colors").append(label);
  });

  const partOptions = { skin: skinNames, hair: HAIR_STYLES, hairColor: hairNames };
  for (const [id, [caption, min, max]] of Object.entries(PARTS)) {
    const label = document.createElement("label");
    label.textContent = caption;
    let input;
    if (partOptions[id]) {
      input = document.createElement("select");
      partOptions[id].forEach((item, index) => input.add(new Option(item, index)));
    } else {
      input = document.createElement("input");
      Object.assign(input, { type: "range", min, max, step: 1 });
    }
    input.id = "part-" + id;
    label.append(input);
    $("edit-parts").append(label);
    parts[id] = input;
  }

  function selectTab(tab) {
    for (const button of form.querySelectorAll("[data-edit]")) {
      const selected = button.dataset.edit === tab;
      button.setAttribute("aria-pressed", selected);
      $("edit-" + button.dataset.edit).hidden = !selected;
    }
  }
  for (const button of form.querySelectorAll("[data-edit]")) button.onclick = () => selectTab(button.dataset.edit);

  function readDraft() {
    return {
      id: "custom", name: $("custom-name").value, style: $("custom-style").value,
      helmet: $("custom-helmet").value, color: Number(new FormData(form).get("armor-color")),
      skill: $("custom-skill").value, skillName: $("custom-skill-name").value,
      ultimate: $("custom-ultimate").value, ultimateName: $("custom-ultimate-name").value,
      parts: Object.fromEntries(Object.entries(parts).map(([key, input]) => [key, Number(input.value)]))
    };
  }

  function describe() {
    const skill = SKILLS[$("custom-skill").value], move = ULTIMATES[$("custom-ultimate").value];
    $("custom-skill-info").textContent = skill.text;
    $("custom-ultimate-info").textContent = move.text + " " + CHARGE[move.charge].label + "。";
  }
  function redraw() {
    if (pending || !preview) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (!dialog.open) return;
      const draft = readDraft();
      const fighter = validFighter({ ...draft, name: "プレビュー" });
      if (fighter) preview.setPreview(fighter, closeUp);
    });
  }

  form.addEventListener("input", event => {
    describe();
    const input = event.target;
    if (input === $("custom-skill")) $("custom-skill-name").value = SKILLS[input.value].name;
    if (input === $("custom-ultimate")) $("custom-ultimate-name").value = ULTIMATES[input.value].name;
    if (input.id.startsWith("part-") || input.name === "armor-color" || input.id === "custom-helmet" || input.id === "custom-style") redraw();
  });
  const viewButton = $("custom-preview-view");
  function setPreviewView(zoomed) {
    closeUp = zoomed;
    viewButton.setAttribute("aria-pressed", String(closeUp));
    viewButton.textContent = closeUp ? "全身を表示" : "顔を拡大";
    redraw();
  }
  viewButton.onclick = () => setPreviewView(!closeUp);
  $("close-custom").onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    const fighter = validFighter(readDraft());
    if (!fighter) {
      selectTab("equipment");
      $("custom-error").textContent = "表示できる文字で武将名を入力してね。";
      $("custom-name").focus();
      return;
    }
    onSave(fighter);
    dialog.close();
  };

  return (fighter = DEFAULT_CUSTOM) => {
    for (const [id, value] of Object.entries({
      name: fighter.name, style: fighter.style, helmet: fighter.helmet, skill: fighter.skill,
      "skill-name": fighter.skillName, ultimate: fighter.ultimate, "ultimate-name": fighter.ultimateName
    })) $("custom-" + id).value = value;
    for (const [id, input] of Object.entries(parts)) input.value = fighter.parts[id];
    $("custom-colors").querySelector('input[value="' + fighter.color + '"]').checked = true;
    $("custom-error").textContent = "";
    selectTab("equipment");
    setPreviewView(false);
    describe();
    dialog.showModal();
    renderModule().then(module => {
      if (!dialog.open) return;
      preview ??= module.createBushoScene($("custom-canvas"), { hero: true, builder: true });
      redraw();
    }).catch(() => {});
  };
}
