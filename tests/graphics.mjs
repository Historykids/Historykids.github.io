import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { mountGraphics } from "../assets/ui/graphics-picker.mjs";
import * as THREE from "../assets/vendor/three.module.js";
import { fieldTufts } from "../assets/ui/ground-cover.mjs";
import { fieldCraft } from "../assets/ui/field-craft.mjs";
import { grandTourer } from "../assets/ui/touge-gt.mjs";
import { disposeMeshes, isMax, isUltraOrHigher, qualityControl } from "../assets/ui/scene-quality.mjs";

const modes = ["auto", "low", "high", "ultra", "max", "ultramax"];

test("Only MAX and ULTRAMAX opt in to the extra scene detail", () => {
  assert.deepEqual(modes.filter(isMax), ["max", "ultramax"]);
  assert.deepEqual(modes.filter(isUltraOrHigher), ["ultra", "max", "ultramax"]);
});

test("Touge pages share settings across navigation, independent of the field", t => {
  const origin = new JSDOM("", { url: "https://historykids.github.io/" });
  t.after(() => origin.window.close());
  // Separate documents, sharing one origin's storage.
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: origin.window.localStorage });
  function open(game) {
    const { window } = new JSDOM("", { url: origin.window.location.href });
    t.after(() => window.close());
    globalThis.window = window;
    globalThis.document = window.document;
    const changes = [];
    const read = mountGraphics(document.body, game, choice => changes.push(choice));
    const radios = [...document.querySelectorAll('[role="radiogroup"] input[type="radio"]')];
    assert.deepEqual(radios.map(input => input.value), modes);
    assert.deepEqual(radios.slice(-2).map(input => input.labels[0].textContent.trim()), ["MAX", "ULTRAMAX"]);
    return {
      changes,
      select(value) { radios.find(input => input.value === value).click(); },
      check(value) {
        assert.equal(read(), value);
        assert.deepEqual(radios.filter(input => input.checked).map(input => input.value), [value]);
      },
      restore() { window.dispatchEvent(new window.PageTransitionEvent("pageshow", { persisted: true })); }
    };
  }
  const home = open("touge");
  home.check("auto");
  home.select("max");
  home.check("max");
  localStorage.setItem("historykids.graphics.field", "low");
  const field = open("field");
  field.check("low");
  const race = open("touge");
  race.check("max");
  race.select("ultramax");
  home.restore();
  home.check("ultramax");
  home.restore();
  assert.deepEqual(home.changes, ["max", "ultramax"]);
  field.restore();
  field.check("low");
  field.select("max");
  open("field").check("max");
  open("touge").check("ultramax");
  localStorage.setItem("historykids.graphics.field", "invalid");
  open("field").check("auto");
  t.mock.method(origin.window.Storage.prototype, "setItem", () => { throw new Error("storage disabled"); });
  const temporary = open("field");
  temporary.select("ultramax");
  temporary.check("ultramax");
  open("field").check("auto");
});

function renderer(capabilities = {}) {
  globalThis.devicePixelRatio = 2;
  return {
    capabilities,
    shadowMap: {},
    setDrawingBufferSize(width, height, ratio) { this.ratio = ratio; },
    setPixelRatio(ratio) { this.ratio = ratio; },
    setSize() {}
  };
}

test("Manual modes preserve old render budgets and add two higher resolutions", () => {
  const target = renderer();
  const quality = qualityControl(target);
  let previous = 0, previousScale = 0;
  for (const [mode, scale, pixels, shadow] of [
    ["low", .85, 950000, 768], ["high", 1.75, 4200000, 2048], ["ultra", 2.5, 8294400, 4096],
    ["max"], ["ultramax"]
  ]) {
    quality.select(mode);
    quality.size(640, 360, 1.5);
    assert(target.ratio > previousScale, mode);
    previousScale = target.ratio;
    if (scale) {
      assert.equal(target.ratio, scale);
      assert.equal(quality.shadowSize(), shadow);
    }
    quality.size(3840, 2160, 1.5);
    const budget = Math.round(3840 * 2160 * target.ratio ** 2);
    if (pixels) assert.equal(budget, pixels);
    assert(budget > previous, mode);
    previous = budget;
  }
});

test("Both new modes honor the GPU limits even on portrait displays", () => {
  for (const mode of ["max", "ultramax"]) {
    const target = renderer({ maxTextureSize: 2048, maxCubemapSize: 4096 });
    const quality = qualityControl(target, mode);
    assert.equal(quality.shadowSize(), 2048);
    for (const [w, h] of [[1920, 1080], [1080, 1920]]) {
      quality.size(w, h, 1.5);
      assert(target.ratio > 0 && Math.max(w, h) * target.ratio <= 2048);
    }
  }
});

test("Returning to auto resets adaptive resolution and low keeps its shadow interval", t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const target = renderer();
  const quality = qualityControl(target);
  quality.size(640, 360, 1.5);
  assert.equal(target.ratio, 1.5);
  for (; now <= 1200; now += 40) quality.frame(false);
  assert(target.ratio < 1.5);
  quality.select("low");
  quality.frame(true);
  target.shadowMap.needsUpdate = false;
  now += 99;
  quality.frame(false);
  assert.equal(target.shadowMap.needsUpdate, false);
  now++;
  quality.frame(false);
  assert.equal(target.shadowMap.needsUpdate, true);
  quality.select("auto");
  quality.size(640, 360, 1.5);
  assert.equal(target.ratio, 1.5);
  assert.equal(quality.shadowSize(), 1536);
});

test("Field grass and material detail scale up without allocating scans for older settings", () => {
  for (const preset of ["auto", "low", "high", "ultra"]) assert.equal(fieldCraft(preset), null);
  let blades = 0, resolution = 0;
  for (const preset of ["max", "ultramax"]) {
    const grass = fieldTufts(preset);
    const { position, color, normal } = grass.attributes;
    assert.equal(position.count, color.count);
    assert.equal(position.count, normal.count);
    assert(normal.array.every(Number.isFinite));
    assert(grass.index.array.every(index => index < position.count));
    assert(position.count > blades);
    blades = position.count;
    const craft = fieldCraft(preset);
    const { map, bumpMap } = craft.surface;
    assert(map.image.width > resolution);
    assert.equal(bumpMap.image.width, map.image.width);
    resolution = map.image.width;
    grass.dispose();
    craft.dispose();
  }
});

test("GTs share geometry, keep independent paint and brake lights and release buffers once", () => {
  for (const preset of ["max", "ultramax"]) {
    const scene = new THREE.Scene();
    function build() {
      const car = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial();
      grandTourer(car, paint, preset, scene);
      scene.add(car);
      assert.equal(car.children.filter(part => part.userData.wheel).length, 4);
      assert.equal(car.children.filter(part => part.userData.front).length, 2);
      return {
        body: car.children.find(part => part.material === paint),
        lights: car.children.find(part => part.userData.lightBars)
      };
    }
    const first = build(), second = build();
    assert.equal(first.body.geometry, second.body.geometry);
    assert.notEqual(first.body.material, second.body.material);
    assert.notEqual(first.lights.material, second.lights.material);
    let disposed = 0;
    first.body.geometry.addEventListener("dispose", () => disposed++);
    disposeMeshes(scene);
    assert.equal(disposed, 1);
  }
});
