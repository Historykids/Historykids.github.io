import * as THREE from "../vendor/three.module.js";
import { COLORS, HAIR_COLORS, SKIN_COLORS, ULTIMATES } from "./busho-pvp-fighters.mjs?v=6";

function material(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.79, ...extra });
}

const armorBlack = material(0x29242b, { metalness: 0.48, roughness: 0.37 });
const armorTrim = material(0xe4ad5a, { metalness: 0.55, roughness: 0.27 });
const blade = material(0xd8e8f6, { metalness: 0.4, roughness: 0.26 });
const cloth = material(0x24212c);
const wood = material(0x392827);
const roof = material(0x1d2735);
const paper = material(0xfcc983, { emissive: 0xff992b, emissiveIntensity: 0.85 });

function mesh(parent, geometry, surface, x, y, z, shadow = true) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(x, y, z);
  object.castShadow = shadow;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function box(parent, surface, x, y, z, width, height, depth, shadow = true) {
  return mesh(parent, new THREE.BoxGeometry(width, height, depth), surface, x, y, z, shadow);
}

function cylinder(parent, surface, x, y, z, top, bottom, height, sides = 12) {
  return mesh(parent, new THREE.CylinderGeometry(top, bottom, height, sides), surface, x, y, z);
}

function branch(parent, surface, from, to, radius, taper = radius) {
  const direction = new THREE.Vector3().subVectors(to, from);
  const center = from.clone().addScaledVector(direction, 0.5);
  const object = cylinder(parent, surface, center.x, center.y, center.z, taper, radius, direction.length(), 6);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return object;
}

function crest(model, type) {
  if (type === "moon") {
    const moon = new THREE.Shape();
    moon.moveTo(-0.63, 0.38);
    moon.quadraticCurveTo(-0.34, -0.19, 0.66, 0.27);
    moon.quadraticCurveTo(0.47, 0.07, 0.34, 0.08);
    moon.quadraticCurveTo(-0.44, -0.4, -0.63, 0.38);
    mesh(model, new THREE.ExtrudeGeometry(moon, { depth: 0.048, bevelEnabled: false }), armorTrim, 0.04, 2.32, 0.41);
  } else if (type === "crest") {
    const piece = box(model, armorTrim, 0, 2.48, 0.4, 0.32, 0.32, 0.055);
    piece.rotation.z = Math.PI / 4;
    box(model, armorTrim, 0, 2.25, 0.44, 0.09, 0.22, 0.045);
  } else {
    for (const side of [-1, 1]) {
      const tip = new THREE.Vector3(side * 0.61, type === "antlers" ? 2.96 : 2.72, 0.28);
      branch(model, armorTrim, new THREE.Vector3(side * 0.24, 2.29, 0.43), tip, 0.078, 0.012);
      if (type === "antlers") {
        branch(model, armorTrim, new THREE.Vector3(side * 0.43, 2.63, 0.37), new THREE.Vector3(side * 0.7, 2.72, 0.54), 0.05, 0.012);
        branch(model, armorTrim, new THREE.Vector3(side * 0.5, 2.75, 0.37), new THREE.Vector3(side * 0.44, 3.02, 0.24), 0.04, 0.009);
      }
    }
  }
}

function fighterModel(scene, fighter, side) {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);
  scene.add(root);
  const armor = material(COLORS[fighter.color], { metalness: 0.28, roughness: 0.34 });
  const sideColor = side ? 0xff8d83 : 0x70dbff;

  const { parts } = fighter;
  const skin = material(SKIN_COLORS[parts.skin]);
  const hair = material(HAIR_COLORS[parts.hairColor]);
  const shoulders = parts.shoulders / 100;
  const lengthScale = parts.torso / 100;
  const hip = 1.12 * parts.legs / 100;
  model.scale.setScalar(parts.height / 100);
  const torso = new THREE.Group();
  torso.position.y = hip - 1.12 * lengthScale;
  torso.scale.set(shoulders, lengthScale, 1);
  model.add(torso);
  box(torso, armorBlack, 0, 1.6, 0, 0.82, 0.79, 0.51);
  for (let row = 0; row < 5; row++) {
    const y = 1.32 + row * 0.116;
    box(torso, armor, 0, y, 0.27, 0.82 - row * 0.028, 0.105, 0.15);
    for (const stud of [-0.30, -0.14, 0.14, 0.30]) box(torso, armorTrim, stud, y, 0.353, 0.028, 0.033, 0.018);
    box(torso, armorBlack, 0, y - 0.041, 0.35, 0.72, 0.02, 0.016);
    box(torso, armor, 0, 1.34 + row * 0.13, -0.27, 0.78, 0.11, 0.12);
  }
  box(torso, armorTrim, 0, 1.22, 0.26, 0.83, 0.09, 0.17);
  const head = new THREE.Group();
  head.position.y = hip - 1.12 + (lengthScale - 1) * .87;
  head.scale.x = parts.face / 100;
  model.add(head);
  mesh(head, new THREE.SphereGeometry(.32, 16, 12), skin, 0, 2.06, .04).scale.set(1, 1.08, .91);
  cylinder(head, skin, 0, 1.88, 0, .125, .15, .22);
  for (const sign of [-1, 1]) {
    mesh(head, new THREE.SphereGeometry(.06, 8, 8), skin, sign * .29, 2.06, .104).scale.y = 1.28;
    const size = parts.eyes / 100;
    box(head, cloth, sign * .111, 2.12, .319, .082 * size, .036 * size, .026).rotation.z = sign * .09;
    box(head, hair, sign * .111, 2.174, .312, .088, .019, .023).rotation.z = sign * .13;
  }
  const nose = mesh(head, new THREE.SphereGeometry(.064, 12, 8), skin, 0, 2.057, .315 + .028 * parts.nose / 100);
  nose.scale.set(.66, 1.1, .79 * parts.nose / 100);
  box(head, hair, 0, 1.982, .31, .09, .012, .015);
  if (parts.hair !== 3) {
    const top = mesh(head, new THREE.SphereGeometry(.31, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 2.186, .028);
    top.scale.set(1, .73, .97);
    if (parts.hair === 1 || parts.hair === 2) {
      mesh(head, new THREE.SphereGeometry(.13, 12, 8), hair, 0, parts.hair === 2 ? 2.43 : 2.22, -.17).scale.y = parts.hair === 1 ? 1.64 : .70;
    }
  }
  if (fighter.helmet !== "none") {
    const crown = mesh(head, new THREE.SphereGeometry(.414, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), armorBlack, 0, 2.23, 0);
    crown.scale.set(1, .72, .97);
    for (const sign of [-1, 1]) {
      box(head, armorTrim, sign * .14, 2.24, .39, .13, .027, .039).rotation.z = sign * .1;
      box(head, armor, sign * .351, 2.06, .023, .12, .29, .56).rotation.z = sign * .22;
      box(head, armorTrim, sign * .37, 2.12, .29, .05, .10, .045);
    }
    cylinder(head, armor, 0, 2.13, -.02, .41, .46, .11);
    if (fighter.id !== "custom") box(head, armorBlack, 0, 1.98, .3, .43, .16, .1);
    crest(head, fighter.helmet);
  }
  if (fighter.id === "masamune") box(head, armorBlack, -.13, 2.11, .32, .17, .13, .044);

  const arms = [], legs = [];
  for (const sign of [-1, 1]) {
    const skirt = box(model, armor, sign * 0.33 * shoulders, hip - .07, 0.19, 0.31, 0.43, 0.36);
    skirt.rotation.z = sign * 0.13;
    const arm = new THREE.Group();
    arm.position.set(sign * .54 * shoulders, hip + .74 * lengthScale, 0);
    arm.scale.y = parts.arms / 100;
    model.add(arm);
    box(arm, cloth, 0, -0.3, 0, 0.22, 0.59, 0.28);
    for (let row = 0; row < 4; row++) {
      const plate = box(arm, armor, sign * (0.04 + row * 0.017), -0.06 - row * 0.107, 0.005, 0.34, 0.091, 0.46);
      plate.rotation.z = sign * 0.14;
      box(arm, armorTrim, sign * 0.13, -0.055 - row * 0.107, 0.246, 0.055, 0.034, 0.019);
    }
    box(arm, armorBlack, 0, -0.50, 0.06, 0.235, 0.20, 0.305);
    box(arm, skin, 0, -0.62, 0.02, 0.18, 0.18, 0.2);
    arms.push(arm);

    const leg = new THREE.Group();
    leg.position.set(sign * .23 * shoulders, hip, 0);
    leg.scale.y = parts.legs / 100;
    model.add(leg);
    box(leg, cloth, 0, -0.26, 0, 0.29, 0.53, 0.31);
    box(leg, armorBlack, 0, -0.74, 0.02, 0.26, 0.44, 0.28);
    box(leg, armor, 0, -0.75, 0.16, 0.18, 0.37, 0.06);
    box(leg, armorBlack, 0, -1, 0.1, 0.28, 0.17, 0.45);
    legs.push(leg);
  }
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.63, 0.12);
  weapon.rotation.x = Math.PI / 2;
  arms[1].add(weapon);
  const polearm = fighter.style === "reach";
  cylinder(weapon, cloth, 0, polearm ? 0.36 : 0.10, 0, 0.06, 0.06, polearm ? 1.24 : 0.35, 7);
  box(weapon, armorTrim, 0, polearm ? 1.01 : 0.28, 0, 0.25, 0.065, 0.22);
  const steel = new THREE.Shape();
  const length = polearm ? 0.67 : 1.24;
  steel.moveTo(-0.048, 0);
  steel.quadraticCurveTo(-0.056, length * 0.7, 0.016, length);
  steel.lineTo(0.074, length * 0.91);
  steel.quadraticCurveTo(0.042, length * 0.48, 0.052, 0);
  steel.closePath();
  mesh(weapon, new THREE.ExtrudeGeometry(steel, { depth: 0.027, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.009, bevelThickness: 0.009 }),
    blade, 0, polearm ? 1.03 : 0.29, 0);
  for (let i = 0; i < 4; i++) box(weapon, armorTrim, 0, 0.02 + i * 0.063, 0.048, 0.084, 0.021, 0.025).rotation.z = 0.5;

  const swing = mesh(root, new THREE.RingGeometry(0.86, 2.3, 35, 1, -0.35, Math.PI + 0.7), new THREE.MeshBasicMaterial({
    color: sideColor, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false
  }), 0, 1.12, 0, false);
  swing.rotation.x = Math.PI / 2;
  return { root, model, arms, legs, armor, skin, hair, swing, sideColor, weapon, move: ULTIMATES[fighter.ultimate] };
}

function skyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const horizon = ctx.createLinearGradient(0, 0, 0, 512);
  horizon.addColorStop(0, "#261c35");
  horizon.addColorStop(.48, "#945853");
  horizon.addColorStop(.76, "#dfa16a");
  horizon.addColorStop(1, "#f4cc83");
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 40; i++) {
    const mist = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.4);
    mist.addColorStop(0, i % 3 === 0 ? "#ffbb7944" : "#49294270");
    mist.addColorStop(1, "#a0505900");
    ctx.save();
    ctx.translate((i * 141.43) % 1100, 103 + (i * 71) % 318);
    ctx.scale(55 + (i * 83) % 210, 4 + i % 8);
    ctx.fillStyle = mist;
    ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
    ctx.restore();
  }
  const sun = ctx.createRadialGradient(610, 305, 44, 610, 305, 105);
  sun.addColorStop(0, "#fff1b0");
  sun.addColorStop(.25, "#ffe696b9");
  sun.addColorStop(1, "#ffba5600");
  ctx.fillStyle = sun;
  ctx.fillRect(480, 190, 280, 236);
  ctx.fillStyle = "#ffe3a0";
  ctx.beginPath();
  ctx.arc(610, 305, 51, 0, Math.PI * 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function tower(parent, x, z, size) {
  const group = new THREE.Group();
  group.position.set(x, -.38, z);
  group.scale.setScalar(size);
  parent.add(group);
  const plaster = material(0xcaa18b);
  const tile = material(0x272630, { metalness: .16, roughness: .61 });
  cylinder(group, material(0x63505a), 0, .77, 0, 2.6, 3.38, 1.5, 4).rotation.y = Math.PI / 4;
  for (let floor = 0; floor < 3; floor++) {
    const width = 3.7 - floor * .82;
    const y = 1.54 + floor * 1.36;
    box(group, plaster, 0, y + .57, 0, width, 1.14, width * .82);
    for (const column of [-1, 0, 1]) box(group, tile, column * width / 4.2, y + .59, width * .41 + .035, .31, .43, .09);
    const eaves = cylinder(group, tile, 0, y + 1.14, 0, width * .42, width * .94, .48, 4);
    eaves.rotation.y = Math.PI / 4;
    eaves.scale.z = .81;
    box(group, tile, 0, y + 1.44, 0, width * .73, .10, .15);
  }
}

function maple(parent, leaves, x, z, size, index) {
  const origin = new THREE.Vector3(x, -.2, z);
  const top = new THREE.Vector3(x + size * .16, size * .85, z);
  branch(parent, wood, origin, top, .21 * size, .08 * size);
  const leaf = new THREE.Object3D();
  for (let limb = 0; limb < 5; limb++) {
    const angle = limb * 2.4 + index;
    const tip = top.clone().add(new THREE.Vector3(Math.cos(angle) * size * .56, .12 * size * (limb - 1), Math.sin(angle) * size * .56));
    branch(parent, wood, top.clone().lerp(origin, .46), tip, size * .065, size * .011);
    for (let cluster = 0; cluster < 5; cluster++) {
      const at = (index * 5 + limb) * 5 + cluster;
      leaf.position.copy(tip).add(new THREE.Vector3(Math.sin(at * 2.3) * size * .42, Math.cos(at * .73) * size * .27, Math.cos(at * 1.3) * size * .4));
      leaf.rotation.set(at * .33, at * .47, at * .61);
      leaf.scale.set(size * (.48 + (at % 5) * .061), size * .29, size * .58);
      leaf.updateMatrix();
      leaves.setMatrixAt(at, leaf.matrix);
      leaves.setColorAt(at, new THREE.Color([0x9d2e30, 0xc3542b, 0xed8540, 0xcb4a36, 0xa83641][at % 5]));
    }
  }
}

function stoneTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#8d7b75";
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1300; i++) {
    ctx.fillStyle = i % 3 ? "#ded3bd29" : "#2c203a42";
    ctx.fillRect((i * 71.138) % 128, (i * 97.543) % 128, 1 + i % 6, 1 + i % 2);
  }
  ctx.strokeStyle = "#45363b7a";
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function environment(scene) {
  const sky = mesh(scene, new THREE.PlaneGeometry(141, 71), new THREE.MeshBasicMaterial({
    map: skyTexture(), fog: false, depthWrite: false, toneMapped: false
  }), 0, 12, -76, false);
  sky.renderOrder = -5;
  const hills = [0x473546, 0x5f4250, 0x784d54].map(color => material(color));
  for (let i = 0; i < 16; i++) {
    const ridge = mesh(scene, new THREE.ConeGeometry(9 + i % 4 * 1.8, 5 + i % 6 * 2.2, 5),
      hills[i % 3], (i - 7.5) * 7, .9, -43 - i % 3 * 7, false);
    ridge.rotation.y = i * .7;
    ridge.scale.z = .64;
  }
  cylinder(scene, material(0x423541), 0, -.57, 0, 45, 45, .9, 40);
  const stone = material(0xc9bec2, { map: stoneTexture(), roughness: .71 });
  const edge = material(0x513e46);
  box(scene, edge, 0, -.09, 0, 17.2, .24, 10.3);
  const floor = new THREE.InstancedMesh(new THREE.BoxGeometry(1.39, .09, 1.39), stone, 84);
  const tile = new THREE.Object3D();
  let index = 0;
  for (let z = -3; z <= 3; z++) for (let x = 0; x < 12; x++) {
    tile.position.set((x - 5.5) * 1.42, -.02, z * 1.42);
    tile.rotation.y = ((index * 13) % 4) * Math.PI / 2;
    tile.updateMatrix();
    floor.setMatrixAt(index, tile.matrix);
    floor.setColorAt(index, new THREE.Color().setScalar(.60 + (index * 7 % 13) / 33));
    index++;
  }
  floor.receiveShadow = true;
  scene.add(floor);
  tower(scene, 3.7, -19, 1.52);
  tower(scene, -9, -24, .83);
  const lacquer = material(0x914134, { roughness: .48 });
  const gate = new THREE.Group();
  gate.position.set(0, 0, -9.7);
  scene.add(gate);
  for (const x of [-3.3, 3.3]) {
    cylinder(gate, lacquer, x, 2.53, 0, .20, .27, 5.2);
    cylinder(gate, edge, x, .35, 0, .36, .40, .7);
    box(gate, roof, x, 4.67, 0, .48, .18, .50);
  }
  for (const [y, width] of [[3.78, 8.0], [4.94, 8.5]]) box(gate, lacquer, 0, y, 0, width, .28, .38);
  box(gate, roof, 0, 5.2, 0, 9.1, .24, .59);
  for (const sign of [-1, 1]) box(gate, roof, sign * 4.23, 5.25, 0, .95, .20, .59).rotation.z = sign * .15;
  box(gate, armorTrim, 0, 4.31, .23, .55, .78, .10);
  const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), material(0xffffff), 150);
  const trees = [[-7.5, -5.6, 2.85], [7.8, -6.2, 3.1], [-11, -12, 3.65], [9, -13, 3.4], [5.1, -16, 2.3], [-6.8, -17, 2.7]];
  trees.forEach(([x, z, size], i) => maple(scene, leaves, x, z, size, i));
  leaves.receiveShadow = true;
  scene.add(leaves);
  for (const x of [-7, -4.7, -2.6, 2.6, 4.7, 7]) {
    const z = Math.abs(x) < 4 ? -5.3 : -3.4;
    cylinder(scene, edge, x, .45, z, .12, .27, .89, 8);
    box(scene, wood, x, .98, z, .52, .095, .53);
    box(scene, paper, x, 1.23, z, .37, .42, .37);
    for (const s of [-1, 1]) box(scene, wood, x + s * .183, 1.24, z + .19, .044, .45, .044);
    cylinder(scene, roof, x, 1.52, z, .04, .37, .26, 4).rotation.y = Math.PI / 4;
  }
}

function particles(scene) {
  const seeds = Array.from({ length: 54 }, (_, index) => [Math.sin(index * 92.3), Math.cos(index * 83.15), (index * .618) % 1]);
  const geometry = new THREE.BufferGeometry();
  const motesPosition = new THREE.BufferAttribute(new Float32Array(seeds.length * 3), 3);
  geometry.setAttribute("position", motesPosition);
  const motes = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffbd6b, size: .054, transparent: true, opacity: .77, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false;
  scene.add(motes);
  const sparks = new THREE.Points(geometry.clone(), new THREE.PointsMaterial({ color: 0xffd689, size: .096, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  return (time, contact, defender, heavy, blocked, specialColor) => {
    const frame = (time % 60000) / 1000;
    const burst = sparks.geometry.attributes.position;
    seeds.forEach(([x, z, fly], i) => {
      motesPosition.setXYZ(i, x * 10 + Math.sin(frame * .43 + i) * .75, (fly * 5 - frame * .31 + 100) % 5, -2 + z * 8);
      if (contact > 0) {
        const reach = contact * (1.7 + fly * (heavy ? 5.5 : 3.4));
        burst.setXYZ(i, defender * .87 + x * reach, 1.36 + (.4 + fly) * reach - 2.3 * contact ** 2, z * reach * .62 + .3);
      }
    });
    motesPosition.needsUpdate = true;
    burst.needsUpdate = true;
    sparks.material.color.setHex(blocked ? 0xc6efff : specialColor ?? 0xffbd72);
    sparks.material.opacity = contact > 0 ? Math.max(0, 1 - contact * 1.47) : 0;
  };
}

const clamp = value => Math.max(0, Math.min(1, value));
function smooth(value) { const t = clamp(value); return t * t * (3 - 2 * t); }

export function createBushoScene(canvas, { hero = false, builder = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const stage = new THREE.Scene();
  stage.background = new THREE.Color(0x513547);
  stage.fog = new THREE.FogExp2(0x865661, .026);
  stage.add(new THREE.HemisphereLight(0xffe6cd, 0x514a79, 2.2));
  const key = new THREE.DirectionalLight(0xffbe83, 4.15);
  key.position.set(6, 8, -4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: .5, far: 33 });
  key.shadow.normalBias = .034;
  stage.add(key);
  const fill = new THREE.DirectionalLight(0xafb8fa, 1.9);
  fill.position.set(-5, 4, 8);
  stage.add(fill);
  const camera = new THREE.PerspectiveCamera(hero ? 38 : 39, 1, .1, 185);
  environment(stage);
  const effects = particles(stage);
  const shock = mesh(stage, new THREE.RingGeometry(.74, 1, 70), new THREE.MeshBasicMaterial({
    color: 0xffd389, opacity: 0, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending
  }), 0, .07, 0, false);
  shock.rotation.x = -Math.PI / 2;
  shock.visible = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const skillRings = hero || builder || reduced ? [] : [0, 1].map(() => {
    const geometry = new THREE.RingGeometry(.91, 1, 42);
    return [.08, .18].map(height => {
      const ring = mesh(stage, geometry, new THREE.MeshBasicMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      }), 0, height, 0, false);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      return ring;
    });
  });
  const skillGold = new THREE.Color(0xffdf96);
  let models = [], preview;

  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (hero && preview) draw(preview, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function setFighters(fighters) {
    for (const { root, armor, skin, hair, swing } of models) {
      stage.remove(root);
      root.traverse(object => { if (object.isMesh) object.geometry.dispose(); });
      armor.dispose();
      skin.dispose();
      hair.dispose();
      swing.material.dispose();
    }
    models = fighters.map((fighter, i) => fighterModel(stage, fighter, i));
    for (const [side, rings] of skillRings.entries()) {
      if (!models[side]) continue;
      for (const ring of rings) {
        ring.visible = false;
        ring.material.color.copy(models[side].armor.color).lerp(skillGold, .54);
      }
    }
  }

  function draw(state, time) {
    if (!state || !models.length) return;
    const turn = state.turn;
    const result = state.phase === "result" ? state.result : null;
    const special = result?.strike === "ultimate" && result.offsets[result.attacker] !== null ? models[result.attacker]?.move : null;
    const elapsed = result ? Math.max(0, (time - result.at) / 1000 - (special ? .64 : 0)) : state.phase === "finished" ? 1 : 0;
    const skillAge = result ? (time - result.at) / 1000 - (special ? .79 : 0) : -1;
    const blocked = result?.grades[1 - result.attacker] === 2 && !special?.pierce;
    const beat = result ? smooth(elapsed / .16) * (1 - smooth((elapsed - .48) / .48)) : 0;
    const cut = result ? smooth((elapsed - .09) / .10) * (1 - smooth((elapsed - .19) / .21)) : 0;
    const hit = result?.grades[result.attacker] > 0;
    const charge = state.phase === "turn" ? smooth((time - turn.readyAt) / 850) : 0;
    const focus = turn.attacker ? 1 : -1;
    const mobile = camera.aspect < 1.33;
    const wide = Math.max(1, 1.40 / camera.aspect);
    const kick = reduced ? 0 : Math.sin(elapsed * 71) * cut * (special ? .17 : result?.damage > 0 ? .08 : .019);
    shock.visible = !!special && elapsed > .16 && elapsed < .68 && !reduced;
    if (shock.visible) {
      const progress = smooth((elapsed - .16) / .52);
      shock.scale.setScalar(.65 + progress * 5);
      shock.material.color.setHex(special.color);
      shock.material.opacity = (1 - progress) * .64;
    }
    if (builder && state.face) {
      camera.position.set(.12, state.headAt + .15, 1.56 * wide);
      camera.lookAt(0, state.headAt + .12, 0);
    } else if (builder) {
      camera.position.set(.16, 2.26, 5.24 * wide);
      camera.lookAt(0, 1.56, 0);
    } else if (hero) {
      camera.position.set(-2.72, 2.33, 4.18 * wide);
      camera.lookAt(-2.25, 1.72, 0);
    } else {
      camera.position.set(focus * .46 * (1 - beat) + kick, (mobile ? 2.58 : 2.28) + beat * .13, (mobile ? 7.65 : 7.15) * wide - (reduced ? 0 : beat * (special ? 1.15 : .5)));
      camera.lookAt(0, 1.43 + beat * .08, -.05);
    }
    models.forEach(({ root, model, arms, legs, armor, swing, sideColor, weapon }, side) => {
      const sign = side ? 1 : -1;
      const attacking = side === turn.attacker;
      const breath = reduced ? 0 : Math.sin(time / 430 + side);
      const approach = attacking ? beat * (hit ? 1.09 : .78) : result ? cut * (blocked ? .04 : .37) : 0;
      root.position.set(builder ? 0 : hero ? -.62 : sign * (2.02 - (attacking ? approach : -approach)), 0, 0);
      root.rotation.y = hero && side === 0 ? (builder ? -.17 : -.44) : -sign * (Math.PI / 2 - .36);
      model.position.y = -beat * .072 + breath * .015;
      model.rotation.x = attacking ? -.08 * charge + beat * .32 : -.10 * charge - cut * .23;
      model.rotation.z = state.hp[side] === 0 ? sign * (.18 + .73 * smooth((elapsed - .27) / .42)) : 0;
      legs[0].rotation.x = .20 + beat * (attacking ? .37 : -.04);
      legs[1].rotation.x = -.18 - beat * (attacking ? .24 : -.04);
      arms[0].rotation.set(attacking ? -.26 : -.61 - charge * .38, 0, -.20);
      arms[1].rotation.set(attacking ? -.41 - charge * .42 - cut * 1.17 : -.72 - charge * .28 - (blocked ? .46 * cut : 0), 0,
        attacking ? .38 + charge * .80 - cut * 2.3 : -.67);
      weapon.rotation.x = attacking ? 1.08 + cut * .58 : Math.PI * .58;
      swing.visible = attacking && !!result && cut > .05;
      if (swing.visible) {
        swing.scale.setScalar(special ? 1.96 : 1.03);
        swing.rotation.set(1.02 + cut * .43, .12, -.85 + cut);
        swing.material.color.setHex(blocked ? 0xbbedff : special?.color ?? 0xf8e1bb);
        swing.material.opacity = cut * (blocked ? .51 : .63);
      }
      armor.emissive.setHex(attacking ? special?.color ?? sideColor : blocked ? 0x4a8dc3 : 0xff733f);
      armor.emissiveIntensity = attacking ? .018 + cut * (special ? .85 : .28) : cut * .32;
      const rings = skillRings[side];
      if (!rings) return;
      const activated = result?.skillActivated?.[side];
      for (const [index, ring] of rings.entries()) {
        const progress = (skillAge - index * .13) / .64;
        ring.visible = !!activated && progress >= 0 && progress < 1;
        if (!ring.visible) continue;
        ring.position.x = root.position.x;
        ring.scale.setScalar(.48 + smooth(progress) * 1.45);
        ring.material.opacity = (1 - progress) * .86;
      }
      if (activated && skillAge >= 0 && skillAge < .77) {
        armor.emissive.copy(rings[0].material.color);
        armor.emissiveIntensity += Math.sin(Math.PI * skillAge / .77) * .9;
      }
    });
    effects(time, hit ? elapsed : 0, -focus, !!special, blocked, special?.color);
    renderer.render(stage, camera);
  }

  function setPreview(fighter, face = false) {
    setFighters([fighter]);
    const { parts } = fighter;
    const headAt = (2.06 + 1.12 * (parts.legs / 100 - 1) + .87 * (parts.torso / 100 - 1)) * parts.height / 100;
    preview = { turn: { attacker: 0, readyAt: -500 }, phase: "turn", hp: [1, 1], face, headAt };
    draw(preview, 0);
  }

  return { draw, setFighters, setPreview };
}
