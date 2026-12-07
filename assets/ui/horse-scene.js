import * as T from '../vendor/three.module.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const tau = Math.PI * 2;
const R = window.HKHorseRules;

const sphere = new T.SphereGeometry(1, 20, 14);
const lowSphere = new T.SphereGeometry(1, 9, 6);
const box = new T.BoxGeometry(1, 1, 1);
const cylinder = new T.CylinderGeometry(1, 1, 1, 12);
const cone = new T.ConeGeometry(1, 1, 11);
const v = (x, y, z) => new T.Vector3(x, y, z);
const up = v(0, 1, 0);
const matte = color => new T.MeshStandardMaterial({ color, roughness: .86 });
const white = matte('#f0eddb'), rail = matte('#eee5cc'), iron = matte('#264b41');
const roof = matte('#455a52'), concrete = matte('#bfc1ad'), dark = matte('#232825');
const sock = matte('#dfcdb6'), leather = matte('#332527'), gravel = matte('#bfa87f');
const colorPart = (color, factor) => new T.Color(color).multiplyScalar(factor);
const smooth = n => n * n * (3 - 2 * n);

const fromPoint = ({ x, y, z }) => v(x, y, z);
const clamp = n => Math.max(0, Math.min(1, n));
const horsePaint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .86 });

function mesh(parent, geometry, material, position, size, casts = true) {
  const part = new T.Mesh(geometry, material);
  part.position.set(...position);
  part.scale.set(...size);
  part.castShadow = casts;
  part.receiveShadow = true;
  parent.add(part);
  return part;
}
function link(parent, geometry, material, a, b, width, depth = width) {
  const axis = b.clone().sub(a);
  const item = mesh(parent, geometry, material, a.clone().lerp(b, .5).toArray(), [width, axis.length() / (geometry === sphere ? 1.61 : 1), depth]);
  item.quaternion.setFromUnitVectors(up, axis.normalize());
  return item;
}
function label(text, bg, fg = '#fff9e9', wide = false) {
  const canvas = document.createElement('canvas');
  canvas.width = wide ? 640 : 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, canvas.width - 12, 116);
  ctx.font = (wide ? 'bold 73px' : '900 89px') + ' system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.fillText(text, canvas.width / 2, 66, canvas.width - 26);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
const plane = new T.PlaneGeometry(1, 1);
function sign(parent, text, position, width, height, background = '#183e31') {
  const mat = new T.MeshBasicMaterial({ map: label(text, background, '#fff3d2', true), side: T.DoubleSide });
  return mesh(parent, plane, mat, position, [width, height, 1], false);
}

function surface(grass) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = grass ? '#84945a' : '#c8ab80';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 537;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 22000; i++) {
    const x = rand() * 256, y = rand() * 256, strength = rand();
    ctx.fillStyle = grass
      ? (i % 2 ? 'rgba(45,65,27,' : 'rgba(221,229,133,') + strength * .45 + ')'
      : (i % 2 ? 'rgba(93,58,37,' : 'rgba(242,224,185,') + strength * .55 + ')';
    ctx.fillRect(x, y, .3 + rand() * 1.2, .8 + rand() * (grass ? 3.1 : 1.2));
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map, roughness: .96 });
}
function ground(parent, material, width, depth, y) {
  const geo = new T.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width / 4, uv.getY(i) * depth / 4);
  return mesh(parent, geo, material, [0, y, 0], [1, 1, 1], false);
}
function strip(parent, curve, inside, outside, material, height, intervals = 160) {
  const pos = [], uv = [], index = [];
  for (let i = 0; i <= intervals; i++) {
    for (const r of [inside, outside]) {
      const p = curve(i / intervals, r);
      pos.push(p.x, p.y + height, p.z);
      uv.push(p.x / 4, p.z / 4);
    }
    if (i) {
      const k = i * 2 - 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  material.side = T.DoubleSide;
  return mesh(parent, geo, material, [0, 0, 0], [1, 1, 1], false);
}
function instances(parent, geometry, material, poses) {
  const batch = new T.InstancedMesh(geometry, material, poses.length);
  const transform = new T.Object3D();
  poses.forEach(({ p, s, a = 0, q, c }, i) => {
    transform.position.copy(p);
    transform.scale.set(...s);
    if (q) transform.quaternion.copy(q);
    else transform.rotation.set(0, a, 0);
    transform.updateMatrix();
    batch.setMatrixAt(i, transform.matrix);
    if (c) batch.setColorAt(i, c);
  });
  batch.receiveShadow = true;
  parent.add(batch);
  return batch;
}
function fence(parent, curve, r, material = rail, count = 78, openBetween) {
  const posts = [], beams = [];
  for (let i = 0; i < count; i++) {
    if (openBetween && openBetween(i / count)) continue;
    const a = curve(i / count, r), b = curve((i + 1) / count, r);
    posts.push({ p: a.clone().add(v(0, .52, 0)), s: [.10, 1.07, .10] });
    const direction = b.clone().sub(a), mid = a.clone().lerp(b, .5);
    const q = new T.Quaternion().setFromUnitVectors(v(1, 0, 0), direction.clone().normalize());
    for (const y of [.62, 1.02]) beams.push({ p: mid.clone().add(v(0, y, 0)), s: [direction.length() + .05, .09, .08], q });
  }
  instances(parent, box, material, posts.concat(beams));
}
function landscape(parent, route) {
  const stadium = !!route;
  const treeTrunks = [], treeCrowns = [], distant = [];
  const colors = ['#577342', '#597946', '#77914e', '#45683f', '#9ba15d'].map(c => new T.Color(c));
  for (let i = 0; i < (stadium ? 210 : 112); i++) {
    const angle = i * 2.39996, r = 67 + i % 14 * 2.3, h = 3.5 + i % 9 * .33;
    const location = stadium ? R.point(i / 210 * route.lap, 20 + i % 17 * 2.6, route) :
      v(Math.cos(angle) * r, 0, Math.sin(angle) * r);
    const { x, z } = location;
    treeTrunks.push({ p: v(x, h * .27, z), s: [.18, h * .54, .18] });
    for (let j = 0; j < 4; j++) {
      const branch = angle + j * 2.4, offset = j * .4;
      treeCrowns.push({ p: v(x + Math.cos(branch) * offset, h * (.68 + j * .055), z + Math.sin(branch) * offset), s: [h * .25, h * .32, h * .24], c: colors[(i + j) % colors.length] });
    }
  }
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * tau;
    distant.push({ p: v((stadium ? 560 : 170) * Math.cos(a), -.8, (stadium ? 420 : 170) * Math.sin(a)),
      s: [stadium ? 100 : 38, 10 + (stadium ? 38 : 15) * Math.sin(i * 2.8) ** 2, stadium ? 110 : 35], c: colors[i % 5] });
  }
  instances(parent, cylinder, matte('#655741'), treeTrunks);
  instances(parent, lowSphere, matte('#ffffff'), treeCrowns);
  instances(parent, sphere, matte('#9eaaa0'), distant);
}
function grandstand(parent, x, route) {
  const stand = new T.Group();
  stand.position.set(x, 0, route.radius + 21);
  parent.add(stand);
  mesh(stand, box, concrete, [0, .55, 2], [66, 1.1, 11]);
  const seats = [], people = [];
  const clothes = ['#b45242', '#e6c179', '#557488', '#aec0a1', '#f4e4bd', '#435d4c', '#84818e'].map(c => new T.Color(c));
  for (let row = 0; row < 7; row++) {
    const y = .65 + row * .45, z = -2 + row * 1.16;
    mesh(stand, box, concrete, [0, y / 2, z], [65, y, 1.25], false);
    for (let i = 0; i < 87; i++) {
      const x = -31 + i * .72;
      seats.push({ p: v(x, y + .28, z), s: [.53, .29, .49], c: clothes[(i + (row > 3 ? 2 : 0)) % 3] });
      if ((i * 19 + row * 31) % 13 < 9) {
        people.push({ p: v(x, y + .63, z), s: [.20, .31, .19], c: clothes[(i * 3 + row) % clothes.length] });
        people.push({ p: v(x, y + .98, z - .07), s: [.115, .12, .12], c: new T.Color((i + row) % 5 ? '#b98e6b' : '#805a43') });
      }
    }
  }
  instances(stand, box, matte('#bbc0b6'), seats);
  instances(stand, lowSphere, matte('#ffffff'), people);
  const overhang = mesh(stand, box, matte(route.color), [0, 7.2, 1.1], [69, .35, 13]);
  overhang.rotation.x = -.08;
  for (const x of [-32, -16, 0, 16, 32]) mesh(stand, box, iron, [x, 3.7, 6.4], [.26, 7.4, .25]);
  for (const x of [-25, 24]) {
    const title = sign(stand, route.venue, [x, 6.9, -5.6], 10.5, 1.6, route.color);
    title.rotation.y = Math.PI;
  }
}
function paddock(parent, lawn, gravelTexture, route, scale) {
  const curve = (f, r) => v(Math.cos(f * tau) * r * scale, 0, Math.sin(f * tau) * r * scale);
  ground(parent, lawn, 370, 370, -.045);
  for (const [a, b, material] of [[10.1, 14.0, gravelTexture], [14.0, 16.8, gravel]]) strip(parent, curve, a, b, material, .006);
  fence(parent, curve, 9.8, rail, Math.round(56 * scale));
  fence(parent, curve, 14.1, iron, Math.round(64 * scale));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * tau, x = Math.cos(a) * 18.5 * scale, z = Math.sin(a) * 18.5 * scale;
    mesh(parent, cylinder, concrete, [x, .23, z], [.78, .46, .78]);
    for (let j = 0; j < 4; j++) {
      const c = v(x + Math.cos(j * 1.57) * .35, .69 + j % 2 * .18, z + Math.sin(j * 1.57) * .35);
      mesh(parent, sphere, matte(j % 2 ? '#6d8644' : '#475e33'), c.toArray(), [.49, .45, .49]);
    }
  }
  const clipped = matte('#486e48');
  for (const z of [-2.0, 2.0]) {
    for (let i = -4; i <= 4; i++) {
      mesh(parent, sphere, clipped, [i * .90, .35, z], [.62, .42, .62]);
    }
  }
  mesh(parent, cylinder, concrete, [0, .15, 0], [1.4, .30, 1.4]);
  mesh(parent, cylinder, matte('#649d9c'), [0, .311, 0], [1.17, .028, 1.17], false);
  mesh(parent, cylinder, concrete, [0, .49, 0], [.29, .39, .29]);
  mesh(parent, sphere, concrete, [0, .73, 0], [.45, .115, .45]);
  const signZ = -16.5 * scale;
  for (const x of [-5.7, 5.7]) mesh(parent, box, iron, [x, 2.45, signZ], [.24, 4.9, .30]);
  mesh(parent, box, iron, [0, 4.7, signZ - .05], [12, 1.78, .4]);
  sign(parent, route.venue + '  パドック', [0, 4.7, signZ + .17], 11.7, 1.54, route.color);
  for (const x of [-28, 30]) {
    mesh(parent, box, concrete, [x, 1.5, -29], [16, 3, 7]);
    mesh(parent, box, roof, [x, 3.1, -29], [17, .36, 8]);
    for (let j = -3; j <= 3; j++) mesh(parent, box, iron, [x + j * 2, 1.7, -25.43], [1.4, 1.6, .13], false);
  }
  landscape(parent);
  return curve;
}

function stadium(parent, lawn, grit, route, field) {
  const { radius, lap, goal, metres, direction, branch } = route;
  const half = Math.max(7.5, Math.ceil(field * laneWidth / 2 + .7) + .5);
  ground(parent, lawn, 1600, 1040, -.04);
  const curve = (f, r) => fromPoint(R.point(f * lap, r - radius, route));
  const embankment = (f, r) => {
    const p = curve(f, r);
    p.y *= 1 - clamp((Math.abs(r - radius) - half - 1.5) / 12);
    return p;
  };
  strip(parent, embankment, radius - 23, radius - half, lawn, -.012, 390);
  strip(parent, embankment, radius + half, radius + 23, lawn, -.012, 390);
  strip(parent, embankment, radius - half - 1.6, radius - half, grit, .001, 390);
  strip(parent, embankment, radius + half, radius + half + 3.5, grit, .005, 390);
  strip(parent, curve, radius - half, radius + half, matte('#789b51'), .004, 390);
  const bands = ['#89a761', '#7b9852'].map(color => {
    const band = lawn.clone();
    band.color.set(color).multiplyScalar(1.28);
    return band;
  });
  for (let i = -Math.floor(half); i <= Math.floor(half); i++) {
    strip(parent, curve, radius + i - .5, radius + i + .5, bands[Math.abs(i % 2)], .008, 390);
  }
  fence(parent, curve, radius - half + .25, rail, 310);
  const junction = branch === 'outer' ? f => {
    const fromStart = (f * lap - route.start + lap) % lap;
    return field > 8 ? fromStart > lap - 12 || fromStart < 190 : fromStart > 62 && fromStart < 190;
  } : null;
  fence(parent, curve, radius + half + .12, rail, 310, junction);

  if (branch) {
    const length = branch === 'chute' ? 2 * route.straight + Math.PI * radius - route.start : 183;
    const leadIn = (f, r) => fromPoint(R.racePoint(route, -12 + f * (length + 12), r));
    strip(parent, leadIn, -half, half, bands[0], .011);
    fence(parent, (f, r) => leadIn(f * (branch === 'outer' ? .38 : .91), r), -half + .05, rail, 35);
    fence(parent, (f, r) => leadIn(f * .98, r), half + .10, rail, 36);
  }
  landscape(parent, route);
  const end = fromPoint(R.point(goal, 0, route));
  const standOffsets = route.landmarks === 'city' ? [-108, -39, 30, 99] : [-65, 4, 73];
  for (const offset of standOffsets) grandstand(parent, end.x + offset, route);
  if (route.landmarks === 'city') {
    const towers = [];
    for (let i = 0; i < 35; i++) {
      const h = 11 + (i * 127 % 40);
      towers.push({ p: v(-345 + i * 21, h / 2, radius + 170 + i % 4 * 19),
        s: [11 + i % 6 * 3, h, 12 + i % 7 * 2], c: new T.Color(i % 3 ? '#8a9fa7' : '#adac9e') });
    }
    instances(parent, box, matte('#ffffff'), towers);
  } else if (route.landmarks === 'pond') {
    mesh(parent, cylinder, matte('#819276'), [47, .017, -11], [67, .06, 35], false);
    mesh(parent, cylinder, matte('#628e92'), [47, .051, -11], [63, .028, 31], false);
  }

  for (let remaining = 200; remaining < metres; remaining += 200) {
    if (remaining > lap) continue;
    const d = metres - remaining;
    const p = fromPoint(R.racePoint(route, d, -half - 1.2));
    mesh(parent, box, white, p.clone().add(v(0, 1.62, 0)).toArray(), [.20, 3.24, .20]);
    const mark = sign(parent, String(remaining) + ' m', p.clone().add(v(0, 2.86, 0)).toArray(), 2.3, .77, route.color);
    const tangent = fromPoint(R.racePoint(route, d + 1, -half - 1.2)).sub(p).normalize();
    mark.rotation.y = Math.atan2(tangent.x, tangent.z) + .35;
  }

  const tiles = [], columns = Math.floor(half * 2 / .49);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < columns; col++) {
      tiles.push({ p: end.clone().add(v((row - 1) * .22, .026, (col - (columns - 1) / 2) * .49)),
        s: [.22, .033, .49], c: new T.Color((row + col) % 2 ? '#eceddf' : '#39463e') });
    }
  }
  instances(parent, box, matte('#ffffff'), tiles);
  for (const z of [-half - .6, half + .6]) mesh(parent, box, white, end.clone().add(v(0, 2.72, z)).toArray(), [.30, 5.44, .28]);
  mesh(parent, box, iron, end.clone().add(v(0, 5.4, 0)).toArray(), [.39, .39, half * 2 + 1.5]);
  const finishSign = sign(parent, route.venue + ' / GOAL', end.clone().add(v(direction * .24, 5.42, 0)).toArray(), 8.8, 1.23, route.color);
  finishSign.rotation.y = direction * Math.PI / 2;

  const gate = new T.Group();
  gate.position.copy(fromPoint(R.racePoint(route, -1.48)));
  const heading = fromPoint(R.racePoint(route, 1)).sub(gate.position);
  const yaw = Math.atan2(heading.x, heading.z);
  gate.rotation.y = yaw + Math.PI / 2;
  // The stall axes follow the route, including the left-handed and chute starts.
  const offset = fromPoint(R.racePoint(route, -1.48, 1)).sub(gate.position);
  const axis = v(0, 0, 1).applyAxisAngle(up, gate.rotation.y);
  gate.scale.z = Math.sign(axis.dot(offset)) || 1;
  parent.add(gate);
  mesh(gate, box, iron, [0, 3.10, 0], [1.4, .27, field * laneWidth + .8]);
  const doors = [];
  for (let i = 0; i <= field; i++) {
    const z = lane(i, field) - laneWidth / 2;
    mesh(gate, box, iron, [0, 1.55, z], [.16, 3.1, .10]);
    if (i === field) break;
    const hinge = new T.Group();
    hinge.position.set(-.7, 0, z);
    gate.add(hinge);
    for (const y of [.48, .94, 1.4, 1.86]) mesh(hinge, box, white, [0, y, .59], [.09, .07, 1.2]);
    doors.push(hinge);
  }
  return { gate, doors };
}

function batchParts(group) {
  const parts = group.children.filter(child => child.isMesh && !child.material.map);
  if (parts.length < 2) return;
  const geometries = parts.map(part => {
    part.updateMatrix();
    const geo = part.geometry.clone().applyMatrix4(part.matrix);
    const color = new Float32Array(geo.attributes.position.count * 3);
    const tint = part.material.color;
    for (let i = 0; i < color.length; i += 3) tint.toArray(color, i);
    geo.setAttribute('color', new T.BufferAttribute(color, 3));
    return geo;
  });
  const merged = mergeGeometries(geometries);
  geometries.forEach(geo => geo.dispose());
  if (!merged) return;
  group.remove(...parts);
  mesh(group, merged, horsePaint, [0, 0, 0], [1, 1, 1]);
}

function horse(parent, entry) {
  const root = new T.Group(), body = new T.Group();
  root.add(body);
  parent.add(root);
  const coat = matte(entry.coat), light = matte(colorPart(entry.coat, 1.13)), shade = matte(colorPart(entry.coat, .70));
  const maneMat = matte(colorPart(entry.coat, .32)), silk = matte(entry.color), trim = matte(entry.trim);
  const cream = matte('#dcc7a5'), helmet = matte(entry.color), skin = matte('#b78059');
  mesh(body, sphere, coat, [0, 1.65, -.13], [.44, .48, .92]);
  mesh(body, sphere, light, [0, 1.81, .42], [.42, .45, .51]);
  mesh(body, sphere, shade, [0, 1.59, -.68], [.43, .44, .49]);
  mesh(body, sphere, light, [0, 1.58, .55], [.34, .44, .4]);
  const neck = new T.Group();
  neck.position.set(0, 1.76, .56);
  body.add(neck);
  const crest = v(0, .87, .42);
  link(neck, sphere, coat, v(0, -.18, -.14), crest, .286, .37);
  link(neck, sphere, light, v(0, .01, .13), v(0, .75, .59), .22, .23);
  for (let i = 0; i < 7; i++) {
    mesh(neck, sphere, maneMat, [0, .87 - i * .105, .27 - i * .061], [.14 + i * .008, .18, .07]);
  }
  mesh(neck, sphere, coat, [0, .86, .57], [.217, .29, .33]);
  link(neck, sphere, light, v(0, .87, .65), v(0, .61, 1.01), .159, .19);
  mesh(neck, sphere, shade, [0, .59, 1.01], [.16, .12, .17]);
  for (const side of [-1, 1]) {
    const x = side * .13;
    const ear = mesh(neck, cone, coat, [x, 1.16, .46], [.08, .25, .092]);
    ear.rotation.z = -side * .19;
    mesh(neck, sphere, dark, [side * .187, .91, .65], [.035, .05, .059]);
    mesh(neck, sphere, cream, [side * .214, .923, .667], [.009, .012, .014]);
    mesh(neck, sphere, dark, [side * .101, .62, 1.118], [.034, .025, .018]);
  }
  if ([0, 3, 6].includes(entry.number % 8)) {
    link(neck, sphere, sock, v(0, 1.02, .72), v(0, .70, 1.02), .055, .058);
  }
  const bridle = mesh(neck, box, leather, [0, .71, .91], [.337, .08, .15]);
  bridle.rotation.x = .32;
  const tail = new T.Group();
  tail.position.set(0, 1.84, -.97);
  body.add(tail);
  link(tail, sphere, maneMat, v(0, 0, 0), v(0, -.30, -.4), .103);
  link(tail, sphere, maneMat, v(0, -.25, -.34), v(.02, -.58, -.53), .12);
  const saddle = mesh(body, sphere, leather, [0, 2.11, -.19], [.36, .16, .40]);
  saddle.rotation.x = .06;
  const silks = label(String(entry.number), entry.color, entry.ink || '#20241a');
  const number = new T.MeshBasicMaterial({ map: silks, side: T.DoubleSide });
  const rider = new T.Group();
  rider.position.set(0, 2.19, -.11);
  body.add(rider);
  const legs = [];
  for (const side of [-1, 1]) {
    const cloth = mesh(body, plane, number, [side * .448, 1.82, -.19], [.45, .42, 1]);
    cloth.rotation.y = side * Math.PI / 2;
    link(rider, sphere, white, v(side * .15, .08, -.14), v(side * .37, -.21, .29), .105);
    link(rider, cylinder, leather, v(side * .37, -.21, .29), v(side * .37, -.46, .06), .067);
    const boot = mesh(rider, sphere, dark, [side * .37, -.46, .16], [.085, .08, .15]);
    boot.rotation.y = .13 * side;
    link(rider, sphere, trim, v(side * .20, .50, .22), v(side * .265, .26, .43), .085);
    link(rider, sphere, silk, v(side * .265, .26, .43), v(side * .22, .19, .65), .064);
    mesh(rider, sphere, leather, [side * .22, .19, .65], [.06, .06, .081]);
    for (const fore of [true, false]) {
      const leg = new T.Group(), joint = new T.Group();
      leg.position.set(side * .275, 1.48, fore ? .55 : -.70);
      const z = fore ? .06 : -.20;
      body.add(leg);
      link(leg, sphere, coat, v(0, .22, .03), v(0, -.47, z), fore ? .144 : .195, fore ? .15 : .205);
      joint.position.set(0, -.58, z);
      leg.add(joint);
      mesh(joint, sphere, shade, [0, .08, 0], [.105, .16, .105]);
      const whiteSock = (entry.number + (side > 0 ? 1 : 0) + (fore ? 2 : 0)) % 4 === 0;
      link(joint, sphere, whiteSock ? sock : shade, v(0, .04, 0), v(0, -.61, .05), .068);
      mesh(joint, cylinder, dark, [0, -.66, .078], [.10, .16, .124]);
      legs.push({ leg, joint, side, fore });
    }
  }
  link(rider, sphere, silk, v(0, .02, -.15), v(0, .52, .24), .23, .21);
  mesh(rider, sphere, trim, [0, .46, .19], [.234, .11, .21]);
  mesh(rider, sphere, skin, [0, .63, .33], [.126, .144, .138]);
  mesh(rider, sphere, helmet, [0, .72, .29], [.15, .122, .159]);
  mesh(rider, box, trim, [0, .701, .419], [.246, .036, .15]);
  for (const group of [body, neck, tail, rider, ...legs.flatMap(({ leg, joint }) => [leg, joint])]) batchParts(group);
  return { root, body, legs, neck, tail, rider };
}

function pose(actor, phase, movement, gallop, pitch) {
  const breath = phase * .7;
  const bob = (1 - gallop) * Math.sin(phase * 2 - .65) + gallop * Math.sin(phase - .65);
  actor.body.position.y = -.15 + (.045 + .105 * gallop) * movement * (1 + bob);
  actor.body.rotation.set(pitch + (.025 + .082 * gallop) * movement * Math.sin(phase), 0,
    .027 * movement * (1 - gallop) * Math.sin(phase));
  actor.neck.rotation.x = movement * (.04 + .13 * gallop) * Math.sin(phase + .44);
  actor.tail.rotation.set(.13 + movement * (.11 + .2 * gallop) * Math.sin(phase + 1.4), .13 * movement * Math.sin(breath), 0);
  actor.rider.rotation.x = -.17 + .56 * gallop + movement * (.035 + .076 * gallop) * Math.cos(phase + .24);
  for (const { leg, joint, side, fore } of actor.legs) {
    const diagonal = side > 0 ? Math.PI : 0;
    const lead = diagonal * (1 - gallop) + (side > 0 ? .64 : 0) * gallop;
    const stride = phase + lead + (fore ? 0 : Math.PI * (.52 + .32 * gallop));
    const flex = smooth((1 + Math.cos(stride - .36)) * .5);
    leg.rotation.x = (fore ? -.04 : .12) + Math.sin(stride) * (.31 + .58 * gallop) * movement;
    joint.rotation.x = (fore ? -1 : 1) * (.07 + (.36 + .79 * gallop) * movement * flex);
  }
}

function sky(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 90, 0, 340);
  gradient.addColorStop(0, '#538cbd');
  gradient.addColorStop(.55, '#9bc5d9');
  gradient.addColorStop(1, '#f3e6c3');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 19; i++) {
    const x = (i * 419) % 1024, y = 159 + (i * 29) % 79;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, .24 + (i % 3) * .06);
    const haze = ctx.createRadialGradient(0, 0, 4, 0, 0, 38 + i % 6 * 8);
    haze.addColorStop(0, 'rgba(255,250,230,.75)');
    haze.addColorStop(1, 'rgba(255,250,230,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(-100, -100, 200, 200);
    ctx.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.SRGBColorSpace;
  scene.background = map;
  scene.fog = new T.FogExp2('#c1cdba', .0062);
}

const laneWidth = 1.35;
function lane(i, field) { return (i - (field - 1) / 2) * laneWidth; }

const sharedGeometry = new Set([sphere, lowSphere, box, cylinder, cone, plane]);
const sharedMaterial = new Set([white, rail, iron, roof, concrete, dark, sock, leather, gravel, horsePaint]);

function disposeGroup(group, keepMaterials) {
  const geometries = new Set(), materials = new Set();
  group.traverse(part => {
    if (!part.isMesh) return;
    if (!sharedGeometry.has(part.geometry)) geometries.add(part.geometry);
    if (!sharedMaterial.has(part.material) && !keepMaterials.includes(part.material)) materials.add(part.material);
    if (part.isInstancedMesh) part.dispose();
  });
  for (const geo of geometries) geo.dispose();
  for (const material of materials) {
    if (material.map && !keepMaterials.some(keep => keep.map === material.map)) material.map.dispose();
    material.dispose();
  }
  group.clear();
}

function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const oval = ctx.createRadialGradient(32, 32, 5, 32, 32, 31);
  oval.addColorStop(0, 'rgba(20,32,18,0.36)');
  oval.addColorStop(1, 'rgba(20,32,18,0)');
  ctx.fillStyle = oval;
  ctx.fillRect(0, 0, 64, 64);
  return new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}

export function createScene(canvas, roster, initialRoute) {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const renderer = new T.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.12 : 1.35));
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.17;

  const scene = new T.Scene();
  sky(scene);
  scene.add(new T.HemisphereLight('#e6efff', '#929a6e', 1.75));
  const sun = new T.DirectionalLight('#fff2cd', 2.7);
  sun.castShadow = !mobile;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 120 });
  sun.shadow.normalBias = .035;
  sun.shadow.bias = -.00018;
  scene.add(sun, sun.target);
  const lawn = surface(true), grit = surface(false), shadow = contactShadow();
  const walking = new T.Group(), track = new T.Group(), actors = new T.Group();
  scene.add(walking, track, actors);
  const camera = new T.PerspectiveCamera(43, 1, .15, 1000);
  const cameraLook = v(0, 0, 0), previousAnchor = v(0, 0, 0);
  let route, walk, startingGate, horses, lastFrame = 0, previousStage = '', previousFollow = '';
  let manualPaddockAngle, paddockScale, field;

  function setCard(entries, nextRoute) {
    const keep = [lawn, grit, shadow];
    if (route?.venue !== nextRoute.venue || field !== entries.length) {
      disposeGroup(walking, keep);
      paddockScale = Math.sqrt(entries.length / 8);
      walk = paddock(walking, lawn, grit, nextRoute, paddockScale);
    }
    if (route?.id !== nextRoute.id || field !== entries.length) {
      disposeGroup(track, keep);
      startingGate = stadium(track, lawn, grit, nextRoute, entries.length);
    }
    disposeGroup(actors, keep);
    horses = entries.map(entry => {
      const actor = horse(actors, entry);
      const contact = mesh(actors, plane, shadow, [0, .021, 0], [1.75, 3.7, 1], false);
      contact.rotation.x = -Math.PI / 2;
      return { ...actor, contact };
    });
    route = nextRoute;
    field = entries.length;
    manualPaddockAngle = undefined;
    lastFrame = 0;
  }
  setCard(roster, initialRoute);

  function draw(frame) {
    const { mode, time, progress, times, selected, follow, reduced, orbit } = frame;
    const paddockMode = mode === 'paddock', racing = mode === 'race';
    scene.fog.density = paddockMode ? .0062 : .0027;
    walking.visible = paddockMode;
    track.visible = !paddockMode;
    startingGate.gate.visible = racing && time < 4;
    for (const door of startingGate.doors) door.rotation.y = 1.51 * smooth(clamp(time * 4.8));
    const center = v(0, 0, 0), averageHeading = v(0, 0, 0), heading = [];
    let lead = 0;
    for (const [i, actor] of horses.entries()) {
      const covered = progress[i] * route.metres;
      const step = paddockMode ? i / horses.length + time / 54 : covered - 1.65;
      const laneOffset = lane(i, field) * (1 - .18 * smooth(clamp(progress[i] * 10)));
      const jitter = .18 * Math.sin((covered + i * 8) / 55) * smooth(clamp(covered / 50));
      const p = paddockMode ? walk(step, 12.22) : fromPoint(R.racePoint(route, step, laneOffset + jitter));
      const before = paddockMode ? walk(step - .004, 12.22) : fromPoint(R.racePoint(route, step - 1.7, laneOffset + jitter));
      const after = paddockMode ? walk(step + .004, 12.22) : fromPoint(R.racePoint(route, step + 1.7, laneOffset + jitter));
      const tangent = after.sub(before).normalize();
      actor.root.position.copy(p);
      const yaw = Math.atan2(tangent.x, tangent.z);
      actor.root.rotation.y = yaw;
      actor.contact.position.copy(p).y += .025;
      actor.contact.rotation.set(-Math.PI / 2, 0, -yaw);
      const rollOff = paddockMode ? 1 : 1 - smooth(clamp((time - times[i]) / 2.6));
      const gallop = paddockMode ? 0 : smooth(clamp(time / 1.6)) * rollOff;
      const movement = reduced ? 0 : paddockMode ? 1 : smooth(clamp(time / .9)) * (.45 + .55 * rollOff);
      const phase = paddockMode ? time * 5.4 + i * 1.17 : covered * tau / (6.65 + i % 3 * .27) + i * 1.17;
      pose(actor, phase, movement, gallop, -Math.asin(tangent.y));
      tangent.y = 0;
      tangent.normalize();
      heading.push(tangent);
      center.addScaledVector(p, 1 / horses.length);
      averageHeading.add(tangent);
      lead = Math.max(lead, progress[i]);
    }
    averageHeading.normalize();
    const target = follow && selected !== null ? horses[selected].root.position : center;
    let eye, look, fov = 43;
    if (paddockMode && !(follow && selected !== null)) {
      const autoAngle = (reduced ? 0 : time * .042) + .61;
      if (orbit.manual) manualPaddockAngle ??= autoAngle;
      else manualPaddockAngle = undefined;
      const angle = manualPaddockAngle ?? autoAngle;
      eye = v(Math.sin(angle) * 25, 10.5, Math.cos(angle) * 24).multiplyScalar(paddockScale);
      look = v(0, .8, 0);
    } else {
      const dir = follow && selected !== null ? heading[selected] : averageHeading;
      const side = v(-dir.z, 0, dir.x);
      if (follow && selected !== null) {
        eye = target.clone().addScaledVector(side, paddockMode ? 5.5 : 7.2).addScaledVector(dir, paddockMode ? 5 : 2.4);
        eye.y += paddockMode ? 2.95 : 4.25;
        look = target.clone().addScaledVector(dir, 1.2);
        look.y += 1.45;
        fov = paddockMode ? 40 : 47;
      } else {
        const late = smooth(clamp((lead - .89) / .10));
        const spread = Math.max(...horses.map(actor => actor.root.position.distanceTo(center)));
        const zoomOut = Math.max(0, spread - 7);
        eye = center.clone().addScaledVector(side, 18 + late * 4 + zoomOut * 1.4).addScaledVector(dir, 7 + late * 8);
        eye.y += 8 + late * 3 + zoomOut * .32;
        look = center.clone().addScaledVector(dir, 2);
        look.y += 1.05;
        fov = 46 + late * 5;
      }
    }
    if (!orbit.manual) manualPaddockAngle = undefined;
    if (orbit.manual) {
      const delta = eye.clone().sub(look);
      const azimuth = Math.atan2(delta.x, delta.z) + orbit.yaw;
      const elevation = T.MathUtils.clamp(Math.atan2(delta.y, Math.hypot(delta.x, delta.z)) + orbit.pitch, .08, 1.43);
      const distance = delta.length() / orbit.scale;
      const horizontal = distance * Math.cos(elevation);
      eye.copy(look).add(v(Math.sin(azimuth) * horizontal, Math.sin(elevation) * distance, Math.cos(azimuth) * horizontal));
    }
    const now = performance.now(), elapsed = now - lastFrame;
    const stage = paddockMode ? 'paddock' : 'race', view = follow + '/' + selected;
    const reset = !lastFrame || previousStage !== stage || elapsed > 420 || reduced;
    if (!reset && view === previousFollow && (!paddockMode || follow)) {
      const travel = target.clone().sub(previousAnchor);
      camera.position.add(travel);
      cameraLook.add(travel);
    }
    const blend = reset ? 1 : 1 - Math.exp(-elapsed * (view === previousFollow ? (orbit.manual ? .024 : .012) : .007));
    camera.position.lerp(eye, blend);
    cameraLook.lerp(look, blend);
    camera.lookAt(cameraLook);
    previousAnchor.copy(target);
    previousFollow = view;
    previousStage = stage;
    lastFrame = now;
    const width = Math.max(canvas.clientWidth, 1), height = Math.max(canvas.clientHeight, 1);
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
      renderer.setSize(width, height, false);
    }
    camera.aspect = width / height;
    const targetFov = fov + (camera.aspect < 1.5 ? 6 : 0);
    camera.fov += (targetFov - camera.fov) * blend;
    camera.updateProjectionMatrix();
    sun.target.position.copy(target);
    sun.position.copy(target).add(v(18, 31, -24));
    renderer.render(scene, camera);
    return camera.position.distanceToSquared(eye) > .0025 || cameraLook.distanceToSquared(look) > .0025 ||
      Math.abs(targetFov - camera.fov) > .03;
  }
  return { draw, setCard };
}
