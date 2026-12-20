const choices = [
  ["auto", "自動", "動きに合わせて画質を調整します。初期設定です。"],
  ["low", "軽量", "解像度と影の負荷を抑え、動きの滑らかさを優先します。"],
  ["high", "高", "解像度を上げ、輪郭や影をくっきり描きます。"],
  ["ultra", "最高", "細部まで描き込みます。負荷が高いので、高性能端末向けです。"],
  ["max", "MAX", "空や光の反射、素材の質感までリアルに描きます。高性能端末向けです。"],
  ["ultramax", "ULTRAMAX", "影や映り込み、細かな造形まで最も精細に描きます。負荷は最大です。"],
];

export function mountGraphics(parent, game, onChange) {
  const key = "historykids.graphics." + game;
  let value = "auto";
  function read() {
    try {
      const saved = localStorage.getItem(key);
      if (choices.some(([id]) => id === saved)) value = saved;
    } catch { /* This page can still use the selection without storage. */ }
  }
  read();
  const panel = document.createElement("div");
  panel.className = "graphics-picker";
  panel.innerHTML = `<span id="graphics-title">画質</span>
    <div role="radiogroup" aria-labelledby="graphics-title" aria-describedby="graphics-hint">
    ${choices.map(([id, name]) => `<label><input type="radio" name="graphics" value="${id}"><span>${name}</span></label>`).join("")}
    </div><small id="graphics-hint" aria-live="polite"></small>`;
  parent.append(panel);
  function update() {
    panel.querySelector('input[value="' + value + '"]').checked = true;
    panel.querySelector("small").textContent = choices.find(([id]) => id === value)[2];
  }
  panel.addEventListener("change", event => {
    value = event.target.value;
    update();
    try { localStorage.setItem(key, value); }
    catch { panel.querySelector("small").textContent += " このページのみ有効です。"; }
    onChange?.(value);
  });
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    const old = value;
    read();
    update();
    if (old !== value) onChange?.(value);
  });
  update();
  return () => value;
}
