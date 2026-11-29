import * as THREE from "../vendor/three.module.js";
import { ARENA_RADIUS, COLORS } from "./busho-pvp-rules.mjs?v=1";

function material(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.79, ...extra });
}

const armorBlack = material(0x252531);
const armorTrim = material(0xc7954d, { metalness: 0.55, roughness: 0.4 });
const blade = material(0xd8e8f6, { metalness: 0.4, roughness: 0.26 });
const skin = material(0xc88f69);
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
  const armor = material(COLORS[fighter.color]);
  const sideColor = side ? 0xff8d83 : 0x70dbff;

  box(model, armorBlack, 0, 1.6, 0, 0.82, 0.79, 0.51);
  for (let row = 0; row < 4; row++) {
    box(model, armor, 0, 1.34 + row * 0.13, 0.27, 0.78, 0.11, 0.15);
    box(model, armor, 0, 1.34 + row * 0.13, -0.27, 0.78, 0.11, 0.12);
  }
  box(model, armorTrim, 0, 1.22, 0.26, 0.83, 0.09, 0.17);
  mesh(model, new THREE.SphereGeometry(0.32, 14, 10), skin, 0, 2.06, 0.04).scale.set(1, 0.98, 0.91);
  cylinder(model, armorBlack, 0, 2.3, 0, 0.32, 0.45, 0.24);
  cylinder(model, armor, 0, 2.13, -0.02, 0.41, 0.46, 0.11);
  box(model, armorBlack, 0, 1.98, 0.3, 0.43, 0.16, 0.1);
  if (fighter.id === "masamune") box(model, armorBlack, -0.13, 2.11, 0.32, 0.17, 0.13, 0.044);
  crest(model, fighter.helmet);

  const arms = [], legs = [];
  for (const sign of [-1, 1]) {
    const skirt = box(model, armor, sign * 0.33, 1.05, 0.19, 0.31, 0.43, 0.36);
    skirt.rotation.z = sign * 0.13;
    const arm = new THREE.Group();
    arm.position.set(sign * 0.54, 1.86, 0);
    model.add(arm);
    box(arm, cloth, 0, -0.3, 0, 0.22, 0.59, 0.28);
    for (let row = 0; row < 3; row++) box(arm, armor, sign * 0.04, -0.05 - row * 0.115, 0, 0.31, 0.097, 0.42);
    box(arm, skin, 0, -0.62, 0.02, 0.18, 0.18, 0.2);
    arms.push(arm);

    const leg = new THREE.Group();
    leg.position.set(sign * 0.23, 1.12, 0);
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
  const edge = box(weapon, blade, 0.015, polearm ? 1.37 : 0.93, 0, 0.11, polearm ? 0.67 : 1.26, 0.057);
  edge.rotation.z = -0.035;

  const ring = mesh(root, new THREE.RingGeometry(0.72, 0.81, 40), new THREE.MeshBasicMaterial({
    color: sideColor, side: THREE.DoubleSide, transparent: true, opacity: 0.86
  }), 0, 0.04, 0, false);
  ring.rotation.x = -Math.PI / 2;
  const shield = mesh(root, new THREE.SphereGeometry(1.18, 20, 14), new THREE.MeshBasicMaterial({
    color: 0x91e0ff, transparent: true, opacity: 0.24, wireframe: true, depthWrite: false
  }), 0, 1.21, 0, false);
  shield.scale.y = 1.26;
  const swing = mesh(root, new THREE.RingGeometry(0.86, 2.3, 35, 1, -0.35, Math.PI + 0.7), new THREE.MeshBasicMaterial({
    color: sideColor, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false
  }), 0, 1.12, 0, false);
  swing.rotation.x = Math.PI / 2;
  return { root, model, arms, legs, armor, shield, ring, swing, sideColor, phase: 0, oldSwing: null };
}

function environment(scene) {
  const ground = material(0x282630);
  const tiles = [0x676157, 0x716c61, 0x5d5b56, 0x6b6661, 0x625b54].map(color => material(color));
  const rim = material(0x9b7759);
  const mountains = [0x151c2c, 0x1c2436, 0x252d3e].map(color => material(color));
  const tree = material(0x202b30);
  cylinder(scene, ground, 0, -0.54, 0, 78, 78, 0.7, 48);
  cylinder(scene, rim, 0, -0.19, 0, ARENA_RADIUS + 0.62, ARENA_RADIUS + 0.78, 0.34, 48);
  cylinder(scene, tiles[0], 0, -0.12, 0, ARENA_RADIUS + 0.35, ARENA_RADIUS + 0.37, 0.22, 48);
  const bevel = mesh(scene, new THREE.RingGeometry(10.55, 10.85, 56), material(0xb5a179, { side: THREE.DoubleSide }), 0, 0.013, 0, false);
  bevel.rotation.x = -Math.PI / 2;

  const stone = new THREE.BoxGeometry(1.77, 0.037, 1.77);
  for (let z = -5; z <= 5; z++) {
    for (let x = -5; x <= 5; x++) {
      if (Math.hypot(x, z) > 5.42) continue;
      const shade = Math.abs(x * 29 + z * 11 + x * z * 3) % tiles.length;
      mesh(scene, stone, tiles[shade], x * 1.8, 0.006, z * 1.8, false);
    }
  }
  const center = mesh(scene, new THREE.RingGeometry(2.97, 3.08, 44), material(0xab9670, { side: THREE.DoubleSide }), 0, 0.028, 0, false);
  center.rotation.x = -Math.PI / 2;
  const crestMat = material(0xab9670);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    const mark = box(scene, crestMat, Math.cos(angle) * 0.59, 0.028, Math.sin(angle) * 0.59, 0.9, 0.008, 0.64, false);
    mark.rotation.y = -angle + Math.PI / 4;
  }

  for (let i = 0; i < 14; i++) {
    const angle = (i + 0.5) * Math.PI / 7;
    const x = Math.sin(angle) * 12.2, z = Math.cos(angle) * 12.2;
    cylinder(scene, wood, x, 0.63, z, 0.12, 0.18, 1.56, 6);
    box(scene, paper, x, 1.52, z, 0.45, 0.52, 0.45);
    cylinder(scene, roof, x, 1.91, z, 0.05, 0.42, 0.29, 4).rotation.y = Math.PI / 4;
    if (i % 2 === 1 && z < 5) {
      const banner = new THREE.Group();
      banner.position.set(x * 1.15, 0, z * 1.15);
      banner.rotation.y = angle;
      scene.add(banner);
      cylinder(banner, wood, 0, 1.75, 0, 0.064, 0.08, 3.65, 6);
      box(banner, wood, 0, 3.34, 0, 1.27, 0.07, 0.07);
      box(banner, material(i % 4 === 1 ? 0x994844 : 0x415b79), 0, 2.28, 0, 1.05, 2.07, 0.035);
      box(banner, armorTrim, 0, 2.5, 0.03, 0.43, 0.43, 0.02).rotation.z = Math.PI / 4;
    }
  }

  const gate = new THREE.Group();
  gate.position.set(0, 0, -19);
  scene.add(gate);
  const lacquer = material(0x8d3e33);
  for (const x of [-2.35, 2.35]) {
    cylinder(gate, lacquer, x, 2.4, 0, 0.25, 0.29, 5, 10);
    cylinder(gate, armorBlack, x, 0.33, 0, 0.35, 0.38, 0.65, 10);
  }
  box(gate, lacquer, 0, 3.54, 0, 6.05, 0.35, 0.36);
  box(gate, lacquer, 0, 4.95, 0, 6.8, 0.42, 0.56);
  box(gate, roof, 0, 5.26, 0, 7.3, 0.26, 0.76);
  box(gate, armorTrim, 0, 4.33, 0.01, 0.55, 1.05, 0.42);

  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI * 2 / 24;
    const distance = 25 + i % 4 * 7;
    const x = Math.sin(angle) * distance, z = Math.cos(angle) * distance;
    const peak = mesh(scene, new THREE.ConeGeometry(5 + i % 6, 6 + i % 7 * 2, 5), mountains[i % 3], x, 2.0, z, false);
    peak.rotation.y = i;
    if (i % 2) {
      for (let layer = 0; layer < 3; layer++) {
        cylinder(scene, tree, x * 0.77, 1.55 + layer, z * 0.77, 0.18, 1.8 - layer * 0.36, 2.4, 7);
      }
    }
  }

}

export function createBushoScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x171d30);
  scene.fog = new THREE.FogExp2(0x21283a, 0.024);
  scene.add(new THREE.HemisphereLight(0xe1edff, 0x655660, 2.05));
  const key = new THREE.DirectionalLight(0xffd0a0, 2.7);
  key.position.set(-7, 14, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.5, far: 42 });
  key.shadow.normalBias = 0.03;
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(41, 1, 0.1, 125);
  environment(scene);
  let models = [];
  let scale = 1;

  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    scale = Math.max(0.82, 1.28 / camera.aspect);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function setFighters(fighters) {
    for (const { root } of models) {
      scene.remove(root);
      root.traverse(object => {
        if (object.isMesh) object.geometry.dispose();
      });
    }
    for (const model of models) {
      model.armor.dispose();
      for (const item of [model.ring, model.shield, model.swing]) item.material.dispose();
    }
    models = fighters.map((fighter, index) => fighterModel(scene, fighter, index));
  }

  function draw(state, dt, instant = false) {
    if (!state || models.length !== 2) return;
    const factor = instant ? 1 : 1 - Math.exp(-dt * 20);
    state.players.forEach((player, side) => {
      const { root, model, arms, legs, armor, shield, swing } = models[side];
      const pose = models[side];
      pose.phase += dt * (player.moving ? 14 : 4);
      root.position.x += (player.x - root.position.x) * factor;
      root.position.z += (player.z - root.position.z) * factor;
      const turn = player.yaw - root.rotation.y;
      root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * factor;
      model.position.y = player.moving ? Math.abs(Math.sin(pose.phase)) * 0.075 : 0;
      model.rotation.x = player.dash ? 0.30 : player.guard ? -0.13 : 0;
      model.rotation.z = player.hp <= 0 ? -0.88 : 0;
      const stride = player.moving ? Math.sin(pose.phase) * (player.dash ? 0.65 : 0.44) : 0;
      legs[0].rotation.x = stride;
      legs[1].rotation.x = -stride;
      arms[0].rotation.x = player.guard ? -1.07 : -stride * 0.6;
      arms[1].rotation.x = player.guard ? -1.18 : -0.40 + stride * 0.45;
      arms[1].rotation.z = player.guard ? -0.55 : 0.15;
      const visibleSwing = player.swing?.hit ? player.swing.kind : null;
      if (player.swing) {
        arms[1].rotation.x = visibleSwing ? -1.85 : -0.36;
        arms[1].rotation.z = visibleSwing ? -1.06 : 1.17;
      }
      if (visibleSwing && pose.oldSwing !== visibleSwing) {
        const skill = visibleSwing === "skill";
        swing.material.color.setHex(skill ? 0xffcf78 : pose.sideColor);
        swing.material.opacity = skill ? 0.73 : 0.53;
        swing.scale.setScalar(skill ? 1.65 : 1);
      }
      if (!player.swing) swing.material.opacity = 0;
      else swing.material.opacity = Math.max(0, swing.material.opacity - dt * 2.5);
      pose.oldSwing = visibleSwing;
      shield.visible = player.guard;
      armor.emissive.setHex(player.flash ? 0xff4b39 : player.dash ? 0x2259a0 : 0x000000);
      armor.emissiveIntensity = player.flash ? 0.64 : 0.38;
    });

    const [a, b] = models.map(model => model.root.position);
    const distance = Math.hypot(a.x - b.x, a.z - b.z);
    const view = (0.83 + Math.min(1, distance / 20) * 0.31) * scale;
    const centerX = (a.x + b.x) * 0.5, centerZ = (a.z + b.z) * 0.5;
    camera.position.set(centerX, 19.7 * view, centerZ + 20.5 * view);
    camera.lookAt(centerX, 0.7, centerZ);
    renderer.render(scene, camera);
  }
  return { draw, setFighters };
}
