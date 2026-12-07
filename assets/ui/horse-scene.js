import * as T from '../vendor/three.module.js';

const tau = Math.PI * 2;
const R = window.HKHorseRules;
const { straight, radius, lap, metres, start, goal } = R.course;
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

function point(distance, r = radius) {
  const p = R.point(distance, r - radius);
  return v(p.x, 0, p.z);
}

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
      pos.push(p.x, height, p.z);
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
function fence(parent, curve, r, material = rail, count = 78) {
  const posts = [], beams = [];
  for (let i = 0; i < count; i++) {
    const a = curve(i / count, r), b = curve((i + 1) / count, r);
    posts.push({ p: a.clone().setY(.52), s: [.10, 1.07, .10] });
    const mid = a.clone().lerp(b, .5), angle = -Math.atan2(b.z - a.z, b.x - a.x);
    for (const y of [.62, 1.02]) beams.push({ p: mid.clone().setY(y), s: [a.distanceTo(b) + .05, .09, .08], a: angle });
  }
  instances(parent, box, material, posts.concat(beams));
}
function landscape(parent, stadium = false) {
  const treeTrunks = [], treeCrowns = [], distant = [];
  const colors = ['#577342', '#597946', '#77914e', '#45683f', '#9ba15d'].map(c => new T.Color(c));
  for (let i = 0; i < (stadium ? 210 : 112); i++) {
    const angle = i * 2.39996, r = 67 + i % 14 * 2.3, h = 3.5 + i % 9 * .33;
    const location = stadium ? point(i / 210 * lap, radius + 20 + i % 17 * 2.6) :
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
function grandstand(parent, x) {
  const stand = new T.Group();
  stand.position.set(x, 0, radius + 21);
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
  const overhang = mesh(stand, box, roof, [0, 7.2, 1.1], [69, .35, 13]);
  overhang.rotation.x = -.08;
  for (const x of [-32, -16, 0, 16, 32]) mesh(stand, box, iron, [x, 3.7, 6.4], [.26, 7.4, .25]);
  for (const x of [-25, 24]) {
    const title = sign(stand, '青 葉 競 馬 場', [x, 6.9, -5.6], 10.5, 1.6);
    title.rotation.y = Math.PI;
  }
}
function paddock(parent, lawn, gravelTexture) {
  const curve = (f, r) => v(Math.cos(f * tau) * r, 0, Math.sin(f * tau) * r);
  ground(parent, lawn, 370, 370, -.045);
  for (const [a, b, material] of [[10.1, 14.0, gravelTexture], [14.0, 16.8, gravel]]) strip(parent, curve, a, b, material, .006);
  fence(parent, curve, 9.8, rail, 56);
  fence(parent, curve, 14.1, iron, 64);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * tau, x = Math.cos(a) * 18.5, z = Math.sin(a) * 18.5;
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
  for (const x of [-5.7, 5.7]) mesh(parent, box, iron, [x, 2.45, -16.5], [.24, 4.9, .30]);
  mesh(parent, box, iron, [0, 4.7, -16.55], [12, 1.78, .4]);
  sign(parent, '青葉競馬場  パドック', [0, 4.7, -16.33], 11.7, 1.54);
  for (const x of [-28, 30]) {
    mesh(parent, box, concrete, [x, 1.5, -29], [16, 3, 7]);
    mesh(parent, box, roof, [x, 3.1, -29], [17, .36, 8]);
    for (let j = -3; j <= 3; j++) mesh(parent, box, iron, [x + j * 2, 1.7, -25.43], [1.4, 1.6, .13], false);
  }
  landscape(parent);
  return curve;
}

function stadium(parent, lawn, grit) {
  ground(parent, lawn, 1330, 1040, -.04);
  const curve = (f, r) => point(f * lap, r);
  strip(parent, curve, radius - 9, radius - 7.5, grit, .001, 310);
  strip(parent, curve, radius - 7.5, radius + 7.5, matte('#789b51'), .004, 310);
  const bands = ['#89a761', '#7b9852'].map(color => {
    const band = lawn.clone();
    band.color.set(color).multiplyScalar(1.28);
    return band;
  });
  for (let i = -7; i <= 7; i++) {
    strip(parent, curve, radius + i - .5, radius + i + .5, bands[Math.abs(i % 2)], .008, 310);
  }
  strip(parent, curve, radius + 7.5, radius + 11, grit, .005, 310);
  fence(parent, curve, radius - 7.25, rail, 305);
  fence(parent, curve, radius + 7.62, rail, 305);
  landscape(parent, true);
  const end = point(goal);
  for (const offset of [-58, 11, 80]) grandstand(parent, end.x + offset);
  for (let remaining = 200; remaining < metres; remaining += 200) {
    const d = start + metres - remaining, p = point(d, radius - 8.45);
    const post = mesh(parent, box, white, [p.x, 1.62, p.z], [.20, 3.24, .20]);
    const mark = sign(parent, String(remaining) + ' m', post.position.clone().setY(2.86).toArray(), 2.3, .77, '#263c59');
    const direction = point(d + 1).sub(point(d)).normalize();
    mark.rotation.y = Math.atan2(direction.x, direction.z) + .35;
  }
  const tiles = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 30; col++) {
      tiles.push({
        p: v(end.x + (row - 1) * .22, .026, radius + (col - 14.5) * .49),
        s: [.22, .033, .49], c: new T.Color((row + col) % 2 ? '#eceddf' : '#39463e')
      });
    }
  }
  instances(parent, box, matte('#ffffff'), tiles);
  const finish = end.x - .11;
  for (const z of [radius - 8.1, radius + 8.1]) mesh(parent, box, white, [finish, 2.72, z], [.30, 5.44, .28]);
  mesh(parent, box, iron, [finish, 5.4, radius], [.39, .39, 16.5]);
  const finishSign = sign(parent, '青 葉 競 馬 場  /  GOAL', [finish + .24, 5.42, radius], 8.2, 1.23);
  finishSign.rotation.y = Math.PI / 2;
  const gate = new T.Group();
  gate.position.set(point(start).x + 1.48, 0, radius);
  parent.add(gate);
  mesh(gate, box, iron, [0, 3.10, 0], [1.4, .27, 11.6]);
  const doors = [];
  for (let i = 0; i < 8; i++) {
    const z = lane(i) + .65;
    mesh(gate, box, iron, [0, 1.55, z], [.16, 3.1, .10]);
    const hinge = new T.Group();
    hinge.position.set(-.7, 0, z);
    gate.add(hinge);
    for (const y of [.48, .94, 1.4, 1.86]) mesh(hinge, box, white, [0, y, -.59], [.09, .07, 1.2]);
    doors.push(hinge);
  }
  return { gate, doors };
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
  const silks = label(String(entry.number), entry.color, '#20241a');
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
  return { root, body, legs, neck, tail, rider };
}

function pose(actor, time, running, speed, offset) {
  const stride = time * (running ? 15.8 : 4.8) + offset;
  const swing = running ? .80 * speed : .38;
  actor.body.position.y = running ? .035 + .13 * Math.cos(stride * 2 - .4) : -.14 + .027 * Math.cos(stride * 2 - .4);
  actor.body.rotation.x = (running ? .092 : .018) * Math.sin(stride);
  actor.neck.rotation.x = (running ? .14 : .06) * Math.sin(stride + .2);
  actor.tail.rotation.set(.19 + Math.sin(stride + 1.4) * .17, Math.sin(stride * .51) * .16, 0);
  actor.rider.rotation.x = running ? .37 + .11 * Math.cos(stride) : -.21;
  for (const { leg, joint, side, fore } of actor.legs) {
    const phase = stride + (fore ? 0 : 2.62) + (side > 0 ? (running ? .66 : Math.PI) : 0);
    leg.rotation.x = Math.sin(phase) * swing + (fore ? -.06 : .17);
    joint.rotation.x = (fore ? -1 : 1) * Math.max(0, Math.cos(phase)) * (running ? 1.08 : .35);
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

function lane(i) { return (i - 3.5) * 1.35; }

export function createScene(canvas, roster) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.17;

  const scene = new T.Scene();
  sky(scene);
  scene.add(new T.HemisphereLight('#e6efff', '#929a6e', 1.75));
  const sun = new T.DirectionalLight('#fff2cd', 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 120 });
  sun.shadow.normalBias = .035;
  sun.shadow.bias = -.00018;
  scene.add(sun, sun.target);
  const lawn = surface(true), grit = surface(false);
  const walking = new T.Group(), track = new T.Group(), actors = new T.Group();
  const walk = paddock(walking, lawn, grit), startingGate = stadium(track, lawn, grit);
  scene.add(walking, track, actors);

  const horses = roster.map(entry => horse(actors, entry));
  const camera = new T.PerspectiveCamera(43, 1, .15, 1000);
  const cameraLook = v(0, 0, 0);
  let lastMode = '', lastFrame = 0;
  function draw(frame) {
    const { mode, time, progress, selected, follow, reduced } = frame;
    const isPaddock = mode === 'paddock';
    const running = mode === 'race' && time > 0;
    const finished = mode === 'result';
    scene.fog.density = isPaddock ? .0062 : .0027;
    walking.visible = isPaddock;
    track.visible = !isPaddock;
    startingGate.gate.visible = mode === 'race' && time < 3;
    for (const door of startingGate.doors) door.rotation.y = Math.min(1.53, Math.max(0, time) * 7);
    const center = v(0, 0, 0);
    const heading = [];
    horses.forEach((actor, i) => {
      const step = isPaddock ? i / horses.length + time / 54 : start + progress[i] * metres - 1.65;
      const gather = isPaddock ? 1 : 1 - .18 * Math.min(1, progress[i] * 12);
      const laneRadius = radius + lane(i) * gather;
      const p = isPaddock ? walk(step, 12.22) : point(step, laneRadius);
      const next = isPaddock ? walk(step + .002, 12.22) : point(step + .5, laneRadius);
      const direction = next.sub(p).normalize();
      actor.root.position.copy(p);
      actor.root.rotation.y = Math.atan2(direction.x, direction.z);
      heading.push(direction);
      const gallop = running && progress[i] < 1.007;
      pose(actor, finished || reduced ? 0 : time, gallop && !reduced, 1 + i % 3 * .034, i * 1.03);
      center.addScaledVector(p, 1 / horses.length);
    });
    let eye, look, fov = 43;
    if (isPaddock && !(follow && selected !== null)) {
      const a = (reduced ? 0 : time * .042) + .61;
      eye = v(Math.sin(a) * 25, 10.5, Math.cos(a) * 24);
      look = v(0, .8, 0);
    } else if (follow && selected !== null) {
      const p = horses[selected].root.position, dir = heading[selected], side = v(-dir.z, 0, dir.x);
      eye = p.clone().addScaledVector(side, isPaddock ? 5.5 : 7.2).addScaledVector(dir, isPaddock ? 5.0 : 2.4);
      eye.y = isPaddock ? 2.95 : 4.25;
      look = p.clone().addScaledVector(dir, 1.2).setY(1.45);
      fov = isPaddock ? 40 : 47;
    } else if (finished || time < .6) {
      eye = center.clone().add(v(-12, 6.1, 18));
      look = center.clone().setY(1.15);
    } else {
      const order = progress.map((distance, i) => ({ distance, i })).sort((a, b) => b.distance - a.distance);
      const dir = heading[order[0].i], side = v(-dir.z, 0, dir.x);
      const late = smooth(Math.max(0, Math.min(1, (order[0].distance - .89) / .10)));
      const spread = Math.max(...horses.map(actor => actor.root.position.distanceTo(center)));
      const zoomOut = Math.max(0, spread - 7);
      eye = center.clone().addScaledVector(side, 18 + late * 4 + zoomOut * 1.4).addScaledVector(dir, 7 + late * 8);
      eye.y = 8 + late * 3 + zoomOut * .32;
      look = center.clone().addScaledVector(dir, 2).setY(1);
      fov = 46 + late * 5;
    }
    const cameraMode = mode + '/' + follow + '/' + selected;
    const now = performance.now();
    const blend = lastMode === cameraMode && !reduced ? 1 - Math.exp(-(now - lastFrame) * .013) : 1;
    lastFrame = now;
    camera.position.lerp(eye, blend);
    cameraLook.lerp(look, blend);
    camera.lookAt(cameraLook);
    const width = Math.max(canvas.clientWidth, 1), height = Math.max(canvas.clientHeight, 1);
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
      renderer.setSize(width, height, false);
    }
    camera.aspect = width / height;
    camera.fov = fov + (camera.aspect < 1.5 ? 6 : 0);
    camera.updateProjectionMatrix();
    const lit = isPaddock && follow && selected !== null ? horses[selected].root.position : center;
    sun.target.position.copy(lit);
    sun.position.copy(lit).add(v(18, 31, -24));
    lastMode = cameraMode;
    renderer.render(scene, camera);
  }
  return { draw };
}
