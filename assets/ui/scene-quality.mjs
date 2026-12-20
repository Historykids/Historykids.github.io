import * as THREE from "../vendor/three.module.js";

export const isMax = preset => preset === "max" || preset === "ultramax";
export const isUltraOrHigher = preset => preset === "ultra" || isMax(preset);

// Use real frame intervals, independent of the simulation clock and its dt clamp.
export function qualityControl(renderer, preset = "auto") {
  let width = 1, height = 1, cap = 1, level = 0;
  let previous, total = 0, frames = 0, fast = 0, shadowAt = 0;
  const pixels = navigator.hardwareConcurrency <= 4 ? 1450000 : 2600000;
  const modes = {
    low:      { scale: .85, pixels: 950000, shadow: 768, interval: 100 },
    high:     { scale: 1.75, pixels: 4200000, shadow: 2048, interval: 32 },
    ultra:    { scale: 2.5, pixels: 8294400, shadow: 4096, interval: 0 },
    // Keep shadow memory bounded. Concentrate the same texels near the player.
    max:      { scale: 2.75, pixels: 9437184, shadow: 4096, interval: 0 },
    ultramax: { scale: 3, pixels: 11059200, shadow: 4096, interval: 0 }
  };
  let mode = modes[preset];
  const limit = Math.min(renderer.capabilities?.maxTextureSize || 8192, renderer.capabilities?.maxCubemapSize || 8192);
  renderer.shadowMap.autoUpdate = false;
  function apply() {
    if (mode) {
      const scale = Math.min(mode.scale, Math.sqrt(mode.pixels / (width * height)), limit / Math.max(width, height));
      renderer.setDrawingBufferSize(width, height, scale);
      return;
    }
    const ratio = Math.min(devicePixelRatio || 1, cap, Math.sqrt(pixels / (width * height)));
    renderer.setPixelRatio(ratio * [1, .9, .8, .72][level]);
  }
  return {
    shadowSize() { return Math.min(limit, mode?.shadow || 1536); },
    select(next) {
      mode = modes[next];
      level = total = frames = fast = shadowAt = 0;
      previous = undefined;
    },
    size(w, h, limit) {
      width = w;
      height = h;
      cap = limit;
      apply();
      if (!mode) renderer.setSize(w, h, false);
    },
    frame(reset, crowded = false) {
      const now = performance.now();
      if (mode) {
        if (reset || now >= shadowAt) {
          renderer.shadowMap.needsUpdate = true;
          shadowAt = now + mode.interval;
        }
        return;
      }
      const dt = now - previous;
      previous = now;
      if (reset || !(dt > 0 && dt < 250)) {
        total = frames = fast = shadowAt = 0;
      } else {
        total += dt;
        frames++;
        if (total >= 1200) {
          const average = total / frames;
          fast = average < 18.5 ? fast + 1 : 0;
          const next = average > 23 ? Math.min(3, level + 1) : fast >= 4 ? Math.max(0, level - 1) : level;
          if (next !== level) {
            level = next;
            apply();
            fast = 0;
          }
          total = frames = 0;
        }
      }
      if (now >= shadowAt) {
        renderer.shadowMap.needsUpdate = true;
        shadowAt = now + Math.max(crowded ? 90 : 0, [0, 32, 49, 65][level]);
      }
    }
  };
}

// Seamless layered noise baked once per dome. No extra render passes.
export function cloudMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(256, 256);
  let seed = 715;
  const values = new Float32Array(65536);
  for (let n = 8; n <= 128; n *= 2) {
    const grid = Float32Array.from({length: n*n}, () =>
      ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296));
    const at = (x,y) => grid[(y % n)*n + x % n];
    const smooth = t => t*t*(3-2*t);
    const weight = .45 * Math.pow(.6, Math.log2(n/8));
    for (let i = 0; i < values.length; i++) {
      const u = (i % 256)*n/256, v = (i >> 8)*n/256;
      const x = Math.floor(u), y = Math.floor(v);
      const a = smooth(u-x), b = smooth(v-y);
      values[i] += weight * ((1-b)*((1-a)*at(x,y)+a*at(x+1,y)) + b*((1-a)*at(x,y+1)+a*at(x+1,y+1)));
    }
  }
  for (let i = 0; i < values.length; i++) {
    image.data[4*i] = values[i] * 255;
    image.data[4*i+3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

// A material, including its height/roughness map, can serve many instances.
// Release the whole batch once when replacing a stage or a racing preview.
export function disposeMeshes(root) {
  const resources = new Set();
  root.traverse(object => {
    if (object.isInstancedMesh) resources.add(object);
    if (object.geometry) resources.add(object.geometry);
    const material = object.material;
    if (material && !resources.has(material)) {
      resources.add(material);
      for (const map of Object.values(material)) if (map?.isTexture) resources.add(map);
    }
  });
  for (const resource of resources) resource.dispose();
}
