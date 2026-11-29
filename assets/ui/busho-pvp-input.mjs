import { ACTION, cleanInput } from "./busho-pvp-rules.mjs?v=1";

const directions = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0]
};
const actions = { KeyJ: ACTION.attack, KeyK: ACTION.skill, ShiftLeft: ACTION.dodge, ShiftRight: ACTION.dodge };

export function battleControls(stick, buttons, active) {
  const keys = new Set();
  const thumb = stick.firstElementChild;
  let tap = 0, pointer = null, touchX = 0, touchZ = 0, guarding = false;
  for (const type of ["keydown", "keyup"]) {
    window.addEventListener(type, event => {
      const { code, target } = event;
      if (!active() || target.closest?.("input,select,textarea,dialog") ||
          (!directions[code] && !actions[code] && code !== "KeyL")) return;
      event.preventDefault();
      if (type === "keyup") keys.delete(code);
      else {
        keys.add(code);
        if (!event.repeat && actions[code]) tap |= actions[code];
      }
    });
  }

  function move(event) {
    if (event.pointerId !== pointer) return;
    const rect = stick.getBoundingClientRect();
    touchX = (event.clientX - rect.x - rect.width / 2) / 29;
    touchZ = (event.clientY - rect.y - rect.height / 2) / 29;
    const length = Math.max(Math.hypot(touchX, touchZ), 1);
    touchX /= length;
    touchZ /= length;
    thumb.style.transform = `translate(${touchX * 26}px, ${touchZ * 26}px)`;
  }

  function resetStick() {
    pointer = null;
    touchX = touchZ = 0;
    thumb.style.transform = "";
  }

  stick.addEventListener("pointerdown", event => {
    if (!active() || pointer !== null) return;
    pointer = event.pointerId;
    stick.setPointerCapture(pointer);
    move(event);
  });
  stick.addEventListener("pointermove", move);
  stick.addEventListener("lostpointercapture", resetStick);
  for (const button of buttons) {
    const action = button.dataset.action;
    button.addEventListener("pointerdown", event => {
      if (!active()) return;
      button.setPointerCapture(event.pointerId);
      if (action === "guard") guarding = true;
      else tap |= ACTION[action];
    });
    button.addEventListener("lostpointercapture", () => {
      if (action === "guard") guarding = false;
    });
  }

  function clear() {
    keys.clear();
    tap = 0;
    guarding = false;
    resetStick();
  }
  window.addEventListener("blur", clear);
  return {
    clear,
    read() {
      const inputs = [...keys].map(code => directions[code]).filter(Boolean);
      const x = inputs.reduce((total, [x]) => total + x, touchX);
      const z = inputs.reduce((total, [, z]) => total + z, touchZ);
      const input = cleanInput({ x, z, guard: guarding || keys.has("KeyL"), actions: tap });
      tap = 0;
      return input;
    }
  };
}
