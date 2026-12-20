import { fieldCraft } from "./field-craft.mjs?v=1";
import { ornateModel } from "./field-finishes.mjs?v=3";
import { samurai, copySamurai, animateSamurai } from "./field-samurai.mjs?v=3";
import { fieldFloor, fieldTufts } from "./ground-cover.mjs?v=3";
import { Model, finish, weathering, stoneAndWood } from "./model-kit.mjs?v=1";
import { terrainMaterial, mountainRanges, riverMaterial, timberFinish } from "./field-surfaces.mjs?v=1";
import { structure } from "./settlement.mjs?v=2";
import { grove, crag } from "./groves.mjs?v=2";
import { outdoorLight } from "./outdoor-light.mjs?v=1";
import { cloudMap, qualityControl, isMax, isUltraOrHigher, disposeMeshes } from "./scene-quality.mjs?v=3";
import * as THREE from "../vendor/three.module.js";
import { mergeGeometries } from "../vendor/BufferGeometryUtils.js";
import { ARMOR, SUPPLIES, WEAPONS, fieldViewClear } from "./sengoku-field-rules.mjs?v=16";
import { DEFAULT_STAGE, STAGES, alongPath, groundHeight, riverX } from "./sengoku-field-stages.mjs?v=3";

const lowMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const palettes = [0xd8915a, 0x599884, 0xa56e8e, 0x719eae];
const color = value => new THREE.Color(value);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, roughness = .82, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function rng(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

function speckle(palette, seed, stripes = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const random = rng(seed);
  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1450; i++) {
    ctx.fillStyle = palette[1 + Math.floor(random() * (palette.length - 1))];
    ctx.globalAlpha = .16 + random() * .4;
    ctx.fillRect(random() * 128, random() * 128, stripes ? 4 + random() * 32 : 1 + random() * 7, 1 + random() * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function box(parent, material, x, y, z, w, h, d, cast = true) {
  const object = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  if (material.userData.masonry) {
    // Preserve the block scale across long walls, towers and narrow pillars.
    const uv = object.geometry.attributes.uv;
    for (let i=0; i<uv.count; i++) {
      const face = Math.floor(i/8);
      uv.setXY(i,uv.getX(i)*(face === 0 ? d : w)/4,uv.getY(i)*(face === 1 ? d : h)/4);
    }
  }
  object.position.set(x, y, z);
  object.castShadow = cast;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function landscape(world, stage) {
  const { preset } = world.userData;
  const enhanced = isMax(preset);
  const segments = world.userData.ultra ? 352 : 190;
  const geometry = new THREE.PlaneGeometry(stage.size + 110, stage.size + 110, segments, segments).rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute("position");
  const [green, olive, dust, bank, field] = stage.palette.map(color);
  const rgb = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const dist = Math.abs(x - riverX(z, stage));
    const noise = .5 + .25 * Math.sin(x * .09 + z * .034) + .25 * Math.cos(z * .089 - x * .117);
    const path = alongPath(x, z, stage);
    const base = green.clone().lerp(olive, noise);
    if (dist < 10) base.lerp(bank, (10 - dist) / 10);
    if (path < 7) base.lerp(dust, .74 * (1 - path / 7));
    if (z > 109 && x > -90 && x < -4) base.lerp(field, .66);
    // Broad areas of shade and damp river banks, baked into the terrain.
    const patch = Math.sin(x*.038+Math.sin(z*.07))*Math.cos(z*.047-x*.016);
    const wet = Math.max(0, 1-Math.abs(dist-9)/3);
    base.multiplyScalar((.91 + noise*.26 + patch*.21)*(1-wet*.31));
    rgb.push(base.r, base.g, base.b);
    positions.setY(i, groundHeight(x, z, false, stage));
  }
  if (world.userData.polish) {
    // Bake contact shading around structures and tree bases into the terrain.
    const stride=segments+1, step=(stage.size+110)/segments;
    function shade(x,z,w,d,amount){
      const cx=(x/step+segments/2),cz=(z/step+segments/2);
      const dx=(w+3.3)/step,dz=(d+3.3)/step;
      for(let j=Math.max(0,Math.floor(cz-dz));j<=Math.min(segments,cz+dz);j++)
        for(let i=Math.max(0,Math.floor(cx-dx));i<=Math.min(segments,cx+dx);i++){
          const dist=Math.hypot(Math.max(0,Math.abs(i-cx)*step-w),Math.max(0,Math.abs(j-cz)*step-d));
          const shadow=1-amount*Math.max(0,1-dist/3.3)**2;
          const index=(j*stride+i)*3;
          for(let k=0;k<3;k++)rgb[index+k]*=shadow;
        }
    }
    for(const p of stage.props) {
      if(p.kind==="gate")for(const side of [-1,1])shade(p.x+side*(p.width/2-.8),p.z,.83,.86,.57);
      else shade(p.x,p.z,p.width*.5,p.depth*.5,.58);
    }
    for(const tree of stage.trees)shade(tree.x,tree.z,.19,.19,tree.bamboo?.29:.49);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  geometry.computeVertexNormals();
  if (enhanced) {
    const material = terrainMaterial(stage, preset);
    const ground = new THREE.Mesh(geometry, material);
    ground.receiveShadow = true;
    world.add(ground);
    world.userData.earth = material.map;
    mountainRanges(world, stage, material.map);
    return;
  }
  const groundMap = speckle(["#ada89b", "#746e5e", "#c7c5a4", "#676d55"], 83);
  groundMap.repeat.set(105, 105);
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, map: groundMap, roughness: 1 }));
  if (world.userData.polish) {
    groundMap.anisotropy = 16;
    ground.material.bumpMap = groundMap;
    ground.material.bumpScale = .09;
  }
  ground.receiveShadow = true;
  world.add(ground);

  for (let layer = 0; layer < 3; layer++) {
    const verts = [], faces = [], shades = [];
    const span = stage.size / 2 + [33, 110, 195][layer];
    for (let i = 0; i < 124; i++) {
      const a = i / 123 * Math.PI * 2;
      const peak = (Math.sin(a * 7 + layer * 3) ** 2 * 24 + Math.sin(a * 12 - layer * 3) ** 2 * 26 + 14) * (1 + layer * .28);
      const ridge = color([0x394a44, 0x5e7168, 0x768a85][layer]);
      const mist = color(0xb5bca6);
      shades.push(...ridge.clone().lerp(mist, .48).toArray(),
        ...ridge.multiplyScalar(.86+.19*Math.sin(a*13)+.16*Math.cos(a*21)).toArray());
      verts.push(Math.cos(a) * span, -20, Math.sin(a) * span, Math.cos(a) * (span + 25), peak, Math.sin(a) * (span + 25));
      if (i) faces.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1);
    }
    const geo = new THREE.BufferGeometry().setIndex(faces);
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    geo.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
    world.add(new THREE.Mesh(geo, std(0xffffff, 1, { vertexColors: true, side: THREE.DoubleSide })));
  }
}

function sky(world) {
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(645, 28, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { clouds: { value: cloudMap() }, sun: { value: V(-.62, .30, -.72).normalize() } },
    vertexShader: `varying vec3 vPosition; void main(){vPosition=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform sampler2D clouds;
      uniform vec3 sun; varying vec3 vPosition;
      void main(){
        vec3 direction=normalize(vPosition);
        float up=clamp(direction.y*1.55,0.,1.);
        float toward=max(dot(direction,sun),0.);
        vec3 haze=mix(vec3(.49,.59,.55),vec3(.15,.29,.37),pow(up,.62));
        haze=mix(haze,vec3(1.,.71,.43),pow(toward,6.)*.49);
        vec2 uv=direction.xz/(max(direction.y,0.)+.12)*.18;
        float vapor=texture2D(clouds,uv).r;
        float veil=smoothstep(.44,.67,vapor)*smoothstep(.01,.22,up);
        vec3 light=mix(vec3(.89,.94,1.),vec3(1.8,1.26,.72),pow(toward,5.));
        haze=mix(haze,light*(1.32-vapor),veil*.83);
        float spot=pow(toward,145.)*.48+pow(toward,1800.)*1.6;
        gl_FragColor=vec4(haze+vec3(1.,.72,.4)*spot,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  skyDome.renderOrder = -3;
  world.add(skyDome);
  return skyDome;
}

function roof(parent, x, y, z, w, d, rise, tile, trim) {
  const points = [
    -w / 2, 0, -d / 2, w / 2, 0, -d / 2, -w / 2, 0, d / 2, w / 2, 0, d / 2,
    -w * .30, rise, 0, w * .30, rise, 0
  ];
  const geometry = new THREE.BufferGeometry().setIndex([0, 4, 1, 1, 4, 5, 2, 3, 4, 3, 5, 4, 0, 2, 4, 1, 5, 3]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  const tiles = new THREE.Mesh(geometry, tile);
  tiles.position.set(x, y, z);
  parent.add(tiles);
  tiles.castShadow = true;
  tiles.receiveShadow = true;
  box(parent, trim, x, y + rise, z, w * .66, .19, .22);
  for (const side of [-1, 1]) {
    box(parent, trim, x, y, z + side * d / 2, w, .20, .16);
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      box(parent, trim, x, y + rise * t, z + side * d / 2 * (1 - t), w * (1 - t * .36), .06, .085, false);
    }
  }
}

function masonry() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d"), random = rng(146);
  ctx.fillStyle = "#433f37";
  ctx.fillRect(0,0,512,512);
  for (let row=0; row<8; row++) {
    for (let col=0; col<4; col++) {
      const x = col*128 - (row%2)*64, y = row*64;
      const value = Math.floor(134+random()*62);
      for (const left of [x,x+512]) {
        const shade = ctx.createLinearGradient(0,y,0,y+64);
        shade.addColorStop(0,"#e2ddd1");
        shade.addColorStop(.12,`rgb(${value},${value-3},${value-9})`);
        shade.addColorStop(1,"#777267");
        ctx.fillStyle = shade;
        ctx.fillRect(left+2,y+2,124,60);
      }
    }
  }
  for (let i=0; i<23000; i++) {
    ctx.fillStyle = i%2 ? "#fff9e628" : "#18181333";
    ctx.fillRect(random()*512,random()*512,random()*5,random()*3);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  const material = std(0xc5bfb4,.89,{map,bumpMap:map,bumpScale:.18});
  material.userData.masonry = true;
  return material;
}

function buildings(world, stage, ultra, earth, preset) {
  const plaster = std(0xcbc4aa, .94, { map: speckle(["#eee8dd", "#beb4a3", "#d2cfba"], 44) });
  const timber = std(0x694c33, .83, { map: speckle(["#a48159", "#523a27", "#927156"], 556, true) });
  const painted = std(0x844736, .83, { map: timber.map });
  const trim = std(0x26302e, .79);
  const tile = std(0x3c4d50, .78, { side: THREE.DoubleSide });
  const straw = std(0x706044, .98, { side: THREE.DoubleSide });
  const stone = std(0x726c64, .93, { map: speckle(["#abaaa6", "#666359", "#92968a"], 18) });
  const foundation = ultra && !earth ? masonry() : stone;
  const paper = std(0xe7ac6b, .74, { emissive: 0xc78643, emissiveIntensity: .68 });
  const rockShapes = [new THREE.IcosahedronGeometry(1, 1), new THREE.DodecahedronGeometry(1, 1)];
  const random = rng(93);
  const patina = ultra && !earth ? weathering() : null;
  if (earth) {
    for (const material of [timber, painted, trim, tile, straw, stone, plaster]) timberFinish(material, earth);
  }
  let seed = 0;
  for (const { x, z, width: w, depth: d, height: h, kind } of stage.props) {
    const g = new THREE.Group();
    g.position.set(x, groundHeight(x, z, true, stage) - .15, z);
    world.add(g);
    if (ultra && (["keep","gate","hut"].includes(kind) || (earth && ["wall","shelter"].includes(kind)))) {
      structure(g, kind, w, d, h, seed++, preset);
      if (earth) timberFinish(g.children[0].material, earth);
      else stoneAndWood(g.children[0],patina);
      continue;
    }
    if (ultra && kind === "rock") {
      const cliff=crag(Math.abs(x*127+z*19)).mesh(g);
      cliff.scale.set(w,h,d);
      if (earth) timberFinish(cliff.material, earth);
      else stoneAndWood(cliff,patina,.33);
      continue;
    }
    if (kind === "rock") {
      for (let i = 0; i < 5; i++) {
        const rock = new THREE.Mesh(rockShapes[i % 2], stone);
        const variation = .38 + random() * .65;
        rock.scale.set(w * .54 * variation, h * (.53 + random() * .27), d * .56 * variation);
        rock.position.set((random() - .5) * w * .56, h * .24, (random() - .5) * d * .44);
        rock.rotation.set(random() * .4, random() * 5, random() * .34);
        rock.castShadow = rock.receiveShadow = true;
        g.add(rock);
      }
    } else if (kind === "keep") {
      box(g, foundation, 0, 1.05, 0, w, 2.7, d);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          box(g, timber, w * (i / 5 - .5), 1.18, side * (d * .5 + .14), .22, 2.1, .17, false);
        }
      }
      const tiers = h > 11 ? 3 : 2, step = (h - 2.7) / tiers;
      for (let tier = 0; tier < tiers; tier++) {
        const size = 1 - tier * .23;
        const y = 2.4 + tier * step;
        box(g, plaster, 0, y + step * .43, 0, w * size, step * .88, d * size);
        box(g, timber, 0, y + .27, 0, w * size + .17, .5, d * size + .17);
        roof(g, 0, y + step * .85, 0, w * size + 2, d * size + 2.7, 1.15 + size * 1.37, tile, trim);
        for (const side of [-1, 1]) for (let i = 1; i <= 3; i++) {
          box(g, trim, (i / 4 - .5) * w * size, y + step * .48, side * (d * size / 2 + .02), w * size * .104, .79, .13, false);
        }
      }
    } else if (kind === "gate") {
      for (const side of [-1, 1]) {
        box(g, painted, side * (w / 2 - .8), h * .4, 0, 1.42, h * .8, 1.55);
        box(g, foundation, side * (w / 2 - .8), .45, 0, 1.75, 1.05, 1.87);
        box(g, paper, side * w * .31, h * .52, d * .24, .50, .78, .50, false);
      }
      box(g, timber, 0, h * .75, 0, w + 1, .55, d);
      roof(g, 0, h * .79, 0, w + 2.0, d + 1.25, 1.35, tile, trim);
    } else if (kind === "wall") {
      box(g, foundation, 0, .63, 0, w, 1.45, d);
      box(g, plaster, 0, h * .56, 0, w - .1, h * .72, d - .22);
      box(g, trim, 0, h, 0, w + .40, .24, d + .38);
    } else if (kind === "shelter") {
      const sideX = (w - .5) / 2, backZ = -(d - .5) / 2;
      box(g, timber, 0, h / 2, backZ, w, h, .5);
      for (const side of [-1, 1]) {
        const x = side * sideX;
        box(g, timber, x, h / 2, 0, .5, h, d);
        for (const z of [backZ, 0, -backZ]) box(g, trim, x, h / 2, z, .7, h, .45, false);
      }
      box(g, painted, 0, h - .35, d / 2 - .18, w, .4, .33);
      roof(g, 0, h, 0, w + 1.2, d + 1.4, h * .46, straw, timber);
    } else {
      box(g, foundation, 0, .25, 0, w, .65, d);
      box(g, timber, 0, h * .39, 0, w, h * .8, d);
      for (const side of [-1, 1]) {
        for (let i = 1; i < 5; i++) {
          const lx = (i / 5 - .5) * w;
          box(g, plaster, lx, h * .56, side * (d / 2 + .015), w * .162, h * .48, .055, false);
          box(g, trim, lx, h * .49, side * (d / 2 + .048), w * .156, .11, .08, false);
        }
      }
      box(g, timber, w * .45, h * .53, d / 2 + .28, .16, .16, .85, false);
      box(g, paper, w * .45, h * .42, d / 2 + .65, .45, .55, .45, false);
      roof(g, 0, h * .77, 0, w + 1.9, d + 1.7, h * .6, straw, timber);
    }
  }
  for (const z of stage.bridges) {
    const x = riverX(z, stage);
    if (earth && ultra) {
      const bridge = new THREE.Group();
      bridge.position.set(x, 0, z);
      world.add(bridge);
      structure(bridge, "bridge", 18.63, 6.05, 1.51, seed++, preset);
      timberFinish(bridge.children[0].material, earth);
      continue;
    }
    for (let i = 0; i < 23; i++) box(world, timber, x + (i - 11) * .81, .27, z, .79, .36, 6.05, false);
    for (const side of [-1, 1]) {
      if (ultra) {
        box(world, painted, x, .83, z+side*3.12,17.8,.11,.13,false);
        for (let n=-3; n<=3; n++) {
          box(world, trim, x+n*2.66,1.39,z+side*3.12,.36,.12,.36,false);
          box(world, paper, x+n*2.66,1.51,z+side*3.12,.18,.14,.18,false);
        }
      }
      box(world, timber, x, 1.19, z + side * 3.12, 17.8, .18, .17);
      for (let n = -3; n <= 3; n++) box(world, painted, x + n * 2.66, .70, z + side * 3.12, .27, 1.28, .27);
    }
  }
}

function batchBuildings(world, stage) {
  const structures = new THREE.Group();
  buildings(structures, stage, world.userData.ultra, world.userData.earth, world.userData.preset);
  structures.updateMatrixWorld(true);
  const tiles = new Map(), sources = new Set();
  const point = new THREE.Vector3();
  structures.traverse(object => {
    if (!object.isMesh) return;
    // Entire procedural structures are already batched by finish.
    if (object.geometry.attributes.color) {
      const mesh = new THREE.Mesh(object.geometry, object.material);
      mesh.applyMatrix4(object.matrixWorld);
      mesh.castShadow = object.castShadow;
      mesh.receiveShadow = true;
      world.add(mesh);
      return;
    }
    point.setFromMatrixPosition(object.matrixWorld);
    const key = [object.material.id, object.castShadow, Boolean(object.geometry.index), Object.keys(object.geometry.attributes).sort().join(","),
      Math.floor(point.x / 50), Math.floor(point.z / 50)].join(":");
    if (!tiles.has(key)) tiles.set(key, { material: object.material, cast: object.castShadow, geometry: [] });
    tiles.get(key).geometry.push(object.geometry.clone().applyMatrix4(object.matrixWorld));
    sources.add(object.geometry);
  });
  for (const { material, cast, geometry } of tiles.values()) {
    const object = new THREE.Mesh(mergeGeometries(geometry), material);
    object.castShadow = cast;
    object.receiveShadow = true;
    world.add(object);
    for (const piece of geometry) piece.dispose();
  }
  for (const source of sources) source.dispose();
}

function stream(world, stage) {
  const vertices = [], uv = [], triangles = [], depths = [];
  const { earth, preset } = world.userData;
  const steps = world.userData.ultra ? 300 : 100;
  const across = earth ? (preset === "ultramax" ? 24 : 12) : 1;
  for (let i = 0; i <= steps; i++) {
    const z = (i / steps - .5) * (stage.size + 108);
    const x = riverX(z, stage);
    for (let j = 0; j <= across; j++) {
      const px = x + (j/across - .5)*20;
      vertices.push(px, -.34, z);
      uv.push(3.7*j/across, i*25/steps);
      if (earth) depths.push(-.34 - groundHeight(px, z, false, stage));
      if (i && j < across) {
        const k = i*(across+1) + j;
        triangles.push(k-across-1,k,k-across, k,k+1,k-across);
      }
    }
  }
  const geo = new THREE.BufferGeometry().setIndex(triangles);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  if (earth) {
    geo.setAttribute("waterDepth", new THREE.Float32BufferAttribute(depths, 1));
    const material = riverMaterial(earth);
    const water = new THREE.Mesh(geo, material);
    water.receiveShadow = true;
    world.add(water);
    return material.map;
  }
  const map = speckle(["#639996", "#a7c9b7", "#497874", "#8bc0b3"], 7262, true);
  const mat = std(0x619898, .21, { map, bumpMap: map, bumpScale: .23, metalness: .29, side: THREE.DoubleSide });
  if (world.userData.polish) {
    // Smooth, periodic ripples give the animated normal map continuous highlights.
    const tile = map.image;
    tile.width = tile.height = 512;
    const ctx = tile.getContext("2d"), pixels = ctx.createImageData(512,512);
    for (let y=0; y<512; y++) for (let x=0; x<512; x++) {
      const u=x*Math.PI/256, v=y*Math.PI/256;
      const wave = 23*Math.sin(17*v+2*Math.sin(4*u+v)) + 14*Math.sin(37*v+6*u+Math.cos(u*9)) +
        9*Math.cos(64*v+5*Math.sin(5*u-3*v));
      const k=(y*512+x)*4;
      pixels.data[k]=104+wave;
      pixels.data[k+1]=162+wave;
      pixels.data[k+2]=162+wave;
      pixels.data[k+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    map.anisotropy = 16;
    mat.bumpScale = .32;
    mat.roughness = .14;
  }
  // Fresnel sky tint and sun glitter use the existing animated bump normals.
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec3 eyeDir = normalize(vViewPosition);
      vec3 reflected = reflect(-eyeDir, normal);
      vec3 skyRay = inverseTransformDirection(reflected, viewMatrix);
      float fresnel = pow(1.0-clamp(dot(eyeDir, normal),0.0,1.0), 3.0);
      vec3 skyTint = mix(vec3(.64,.72,.69),vec3(.18,.37,.48),clamp(skyRay.y,0.,1.));
      float glint = pow(max(dot(skyRay,normalize(vec3(-.62,.30,-.72))),0.), 145.);
      outgoingLight = mix(outgoingLight, skyTint, .08+.62*fresnel) + vec3(1.,.72,.36)*glint;
      #include <opaque_fragment>
    `);
  };
  const surface = new THREE.Mesh(geo, mat);
  surface.receiveShadow = true;
  world.add(surface);
  return map;
}

function instances(world, geometry, material, items, spec, shadows = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const helper = new THREE.Object3D();
  for (const [i, item] of items.entries()) {
    const { x, y, z, sx, sy, sz, turn, paint } = spec(item, i);
    helper.position.set(x, y, z);
    helper.rotation.set(0, turn, 0);
    helper.scale.set(sx, sy, sz);
    helper.updateMatrix();
    mesh.setMatrixAt(i, helper.matrix);
    if (paint) mesh.setColorAt(i, paint);
  }
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  world.add(mesh);
  return mesh;
}

function standardTrees(world, stage, random) {
  const trees = stage.trees.filter(entry => !entry.bamboo);
  const bamboo = stage.trees.filter(entry => entry.bamboo);

  instances(world, new THREE.CylinderGeometry(.27, .56, 1, 6), std(0x66523b), trees,
    ({ x, z, h, turn }) => ({ x, z, y: groundHeight(x, z, true, stage) + h * .32, sx: 1, sy: h * .68, sz: 1, turn }));
  const needles = speckle(["#a7b194", "#546248", "#777a58", "#c0bf99"], 118, true);
  const replacement = [];
  for (let layer = 0; layer < 3; layer++) {
    const bough = new THREE.ConeGeometry(1, 1, 19, 5);
    const boughPoints = bough.getAttribute("position");
    for (let i = 0; i < boughPoints.count; i++) {
      const x = boughPoints.getX(i), z = boughPoints.getZ(i), y = boughPoints.getY(i);
      const theta = Math.atan2(z, x);
      const r = Math.hypot(x, z);
      const spread = 1 + .23 * Math.sin(theta * 5 + y * 11 + layer) + .13 * Math.cos(theta * 8 - y * 17);
      boughPoints.setXYZ(i, x * spread, y + r * (.105 * Math.cos(theta * 4 + layer) + .057 * Math.sin(theta * 7)), z * spread);
    }
    bough.computeVertexNormals();
    replacement.push(instances(world, bough, std(0xffffff, 1, { map: needles }), trees,
      ({ x, z, h, turn }, i) => ({ x, z, y: groundHeight(x, z, true, stage) + h * (.53 + layer * .17),
        sx: h * (.32 - layer * .056), sy: h * .66, sz: h * (.29 - layer * .04), turn: turn + layer,
        paint: color((i % 7 === 1 ? [0x8f6544, 0xb27d47, 0xa66b3b] : [0x425745, 0x596c4e, 0x728054])[layer]).multiplyScalar(.83 + random() * .3) })));
  }
  if (!world.userData.online) new THREE.TextureLoader().load(new URL("../sengoku-field/kirimine-pine.webp", import.meta.url).href, map => {
    if (!world.parent) { map.dispose(); return; }
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const leaves = std(0xffffff, 1, { map, alphaTest: .34, side: THREE.DoubleSide });
    const plane = new THREE.PlaneGeometry(1, 1);
    for (let angle = 0; angle < 3; angle++) {
      instances(world, plane, leaves, trees, ({ x, z, h, turn }, i) => ({ x, z, y: groundHeight(x, z, true, stage) + h * .5,
        sx: h * (.83 + .10 * Math.sin(i * 1.13)), sy: h, sz: 1, turn: turn + angle * Math.PI / 3,
        paint: color(i % 11 === 4 ? 0xd1c899 : 0xffffff).multiplyScalar(.84 + .16 * Math.sin(i * 1.68)) }));
    }
    for (const fallback of replacement) {
      fallback.removeFromParent();
      fallback.material.dispose();
      fallback.geometry.dispose();
    }
    needles.dispose();
  }, undefined, () => {});
  instances(world, new THREE.CylinderGeometry(.15, .21, 1, 5), std(0x69854f), bamboo,
    ({ x, z, h, turn }) => ({ x, z, y: groundHeight(x, z, true, stage) + h * .5, sx: 1, sy: h, sz: 1, turn }));
  for (let layer = 0; layer < 2; layer++) {
    instances(world, new THREE.IcosahedronGeometry(1), std(0xffffff, 1), bamboo,
      ({ x, z, h, turn }) => ({ x: x + Math.sin(turn) * (layer ? 1.1 : -1.1), z, y: groundHeight(x, z, true, stage) + h * (.75 + .19 * layer),
        sx: 2.1, sy: .83, sz: 1.28, turn, paint: color(layer ? 0x81944b : 0x5d783e).multiplyScalar(.75 + random() * .4) }), false);
  }
}

function woodland(world, stage) {
  const random = rng(369);
  if (world.userData.ultra) {
    const pines=[], bamboo=[];
    for(const {x,z,h,bamboo:reed,turn} of stage.trees){
      const y=groundHeight(x,z,true,stage);
      (reed?bamboo:pines).push([x,y,z,h,h,h,turn]);

    }
    grove(world,"pine",pines);
    grove(world,"bamboo",bamboo);
    world.userData.cover=fieldFloor(world,stage,groundHeight,riverX,alongPath,lowMotion);
  } else standardTrees(world,stage,random);
  const grass = [];
  for (let i = 0; i < (world.userData.ultra ? 36000 : 16000); i++) {
    const x = (random() - .5) * stage.size, z = (random() - .5) * stage.size;
    const y = groundHeight(x, z, true, stage);
    if (Math.abs(x - riverX(z, stage)) < 10 || alongPath(x, z, stage) < 4 || random() < .18) continue;
    const height = .30 + random() * 1.05;
    grass.push({ x, y, z, size: i >= 16000 ? height*.42 : height, turn: random() * Math.PI });
  }
  if (world.userData.ultra) {
    const pebbles = [];
    for (let i=0; i<2000; i++) {
      const z = (random()-.5)*stage.size;
      const x = riverX(z,stage)+(i%2 ? -1 : 1)*(8+random()*7);
      const y = groundHeight(x,z,false,stage);
      if (y>-.49 && y<.65) pebbles.push({x,y,z,size:.06+random()*.28});
    }
    instances(world, new THREE.DodecahedronGeometry(1),std(0xffffff),pebbles,
      ({x,y,z,size},i)=>({x,y,z,sx:size,sy:size*.57,sz:size*.79,turn:i,
        paint:color([0x867765,0x74716b,0x555045][i%3])}),false);
  }
  let tufts;
  if (world.userData.ultra && isMax(world.userData.preset)) {
    tufts = fieldTufts(world.userData.preset);
  } else {
    tufts = new THREE.BufferGeometry();
    tufts.setAttribute("position", new THREE.Float32BufferAttribute([
      -.22, 0, .02, -.12, 1, .13, -.01, 0, .07,
      -.09, 0, -.04, .07, .84, -.1, .11, 0, -.16,
      .02, 0, .04, .28, .61, .1, .17, 0, .02
    ], 3));
    const bladeColors = [];
    for (let i=0; i<3; i++) bladeColors.push(.46,.50,.44, 1.42,1.34,1.06, .57,.60,.49);
    tufts.setAttribute("color", new THREE.Float32BufferAttribute(bladeColors, 3));
    tufts.computeVertexNormals();
  }
  const meadow = std(0xffffff, 1, { vertexColors: true, side: THREE.DoubleSide });
  if (world.userData.ultra && !lowMotion) {
    const wind = world.userData.wind = {value:0};
    meadow.onBeforeCompile = shader => {
      shader.uniforms.windTime = wind;
      shader.vertexShader = "uniform float windTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float phase = dot(instanceMatrix[3].xz,vec2(.54,.27)) + windTime;
        transformed.x += position.y * position.y * (.09*sin(phase)+.05*sin(2.4*phase));
      `);
    };
  }
  instances(world, tufts, meadow, grass,
    ({ x, y, z, size, turn }, i) => ({ x, y, z, sx: size, sy: size, sz: size, turn,
      paint: color([0x786c40, 0x8b8052, 0x4c6540, 0x516536][i % 4]) }), false);
}

const iron = std(0x3f4745, .30, { metalness: .77 });
const bright = std(0xc6d4d1, .25, { metalness: .65 });
const bands = std(0xa97843, .31, { metalness: .55 });
const cloth = std(0x312a27, .94);
const timber = std(0x84563a, .6);
const skin = std(0xb88f72, .84);

function rounded(parent, material, geometry, x, y, z, rx = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.rotation.x = rx;
  object.castShadow = object.receiveShadow = true;
  parent.add(object);
  return object;
}

function weaponModel(parent, type, hands) {
  const group = new THREE.Group();
  const weapon = WEAPONS[type];
  parent.add(group);
  if (!weapon.kind) {
    const barrel = .74 * weapon.size;
    const width = type === "thunder" ? .055 : .036;
    const cylinder = (material, top, bottom, length, y, z) => rounded(group, material,
      new THREE.CylinderGeometry(top, bottom, length, 14), 0, y, z, Math.PI / 2);
    cylinder(timber, .048, .058, .48, -.036, -.16);
    rounded(group, timber, new THREE.CapsuleGeometry(.059, .14, 4, 12), 0, -.05, .035, Math.PI / 2).scale.y = 1.14;
    cylinder(iron, width, width * .91, barrel, .019, -barrel * .51);
    box(group, iron, .05, -.003, -.19, .037, .054, .165);
    cylinder(bands, width + .005, width + .005, .032, .019, -barrel * .28);
    cylinder(bands, width + .004, width + .004, .025, .019, -barrel * .78);
    cylinder(iron, width + .009, width + .005, .048, .019, -barrel * .975);
    box(group, bright, 0, .062, -barrel + .018, .025, .037, .035);
    if (type === "long") box(group, bands, 0, .08, -.32, .061, .09, .16);
    if (type === "thunder") box(group, iron, 0, .016, -barrel * .75, .104, .095, .27);
    if (type === "volley") box(group, bands, .034, -.026, -.31, .08, .11, .24);
    if (hands) rounded(group, skin, new THREE.CapsuleGeometry(.044, .065, 4, 10), -.051, -.063, -.28, Math.PI / 2).scale.x = 1.26;
  } else {
    const length = .72 * weapon.size;
    const shape = new THREE.Shape();
    shape.moveTo(-.029, 0);
    shape.quadraticCurveTo(-.035, length * .6, .079, length);
    shape.quadraticCurveTo(.013, length * .65, .032, 0);
    shape.closePath();
    const cutting = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .012, bevelEnabled: true, bevelSegments: 1, bevelSize: .005, bevelThickness: .003, steps: 1 }), bright);
    cutting.rotation.x = -Math.PI / 2;
    group.add(cutting);
    box(group, bands, 0, 0, .017, .12, .046, .055);
    box(group, cloth, 0, 0, .12, .052, .05, .167);
    for (let i = 0; i < 6; i++) {
      box(group, timber, 0, .022, .064 + i * .024, .046, .013, .012).rotation.y = -.38;
    }
  }
  if (hands) {
    rounded(group, skin, new THREE.CapsuleGeometry(.048, .048, 4, 12), .019, -.043, .093, Math.PI / 2);
    rounded(group, cloth, new THREE.CapsuleGeometry(.072, .126, 4, 12), .064, -.141, .218, 1.14);
    rounded(group, bands, new THREE.CylinderGeometry(.058, .070, .044, 12), .039, -.095, .15, 1.14);
  }
  return group;
}

function soldier(world, index) {
  const group = new THREE.Group(), armor = std(palettes[index % palettes.length], .53, { metalness: .25 });
  const foot = [0, 1].map(i => {
    const leg = new THREE.Group();
    leg.position.set((i ? 1 : -1) * .16, .79, 0);
    box(leg, cloth, 0, -.30, 0, .25, .62, .27);
    box(leg, iron, 0, -.47, .01, .24, .25, .26);
    box(leg, timber, 0, -.69, -.07, .23, .15, .38);
    group.add(leg);
    return leg;
  });
  for (let i = 0; i < 6; i++) {
    box(group, i % 2 ? armor : cloth, 0, .78 + i * .113, 0, .57 + (i % 2) * .06, .13, .32);
    for (const side of [-1, 1]) {
      box(group, armor, side * .37, 1.06 + i * .047, .02, .23, .11, .34);
    }
  }
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(.21, 1), skin);
  head.position.set(0, 1.61, -.015);
  group.add(head);
  const helmet = new THREE.Mesh(new THREE.CylinderGeometry(.14, .264, .24, 10), iron);
  helmet.position.set(0, 1.77, 0);
  helmet.castShadow = true;
  group.add(helmet);
  box(group, armor, 0, 1.56, .16, .37, .23, .13);
  box(group, bands, 0, 1.82, -.22, .07, .21, .04);
  const hands = new THREE.Group();
  hands.position.set(.20, 1.24, -.27);
  group.add(hands);
  const equipped = new THREE.Group();
  const paint = std(0xffffff, .46, { metalness: .38 });
  box(equipped, paint, 0, 1.22, -.18, .46, .41, .075);
  box(equipped, paint, 0, 1.2, .18, .46, .45, .08);
  box(equipped, paint, 0, 1.88, 0, .25, .085, .27);
  for (const side of [-1, 1]) {
    box(equipped, paint, side * .365, 1.41, 0, .25, .1, .37);
    box(equipped, paint, side * .39, 1.31, 0, .24, .065, .36);
  }
  equipped.visible = false;
  group.add(equipped);
  world.add(group);
  return { group, foot, hands, equipped, paint, armor: null, type: null, weapon: null, last: null, pace: 0 };
}

function clearModel(model) {
  if (!model) return;
  model.removeFromParent();
  model.traverse(child => { if(!child.userData.shared)child.geometry?.dispose(); });
}

function chestGeometry(craft,online) {
  const m=craft?new craft.Craft("chest"):new Model();
  if(online){
    // Keep the same single box as every other online client.
    m.box(0,.19,0,.93,.36,.58,0x885c3b);
    return m.geometry();
  }
  for(let j=0;j<4;j++)m.box(0,.062+.081*j,0,.92,.078,.577,[0x89532c,0x8f5b37,0x965d30,0x774225][j]);
  m.box(0,.365,0,.95,.059,.59,0x633b25);
  for(const y of [.059,.312])m.box(0,y,0,.947,.025,.589,0x393338);
  for(const sign of [-1,1]){
    m.box(sign*.36,.209,0,.058,.406,.61,0x242729);
    for(const z of [-.31,.31]){
      for(const y of [.087,.286,.37])
        m.rod([sign*.36,y,z*.983],[sign*.36,y,z*1.035],.013,0xd5ac68,.008,6);
      m.box(0,.305,z,.115,.122,.036,0x594630);
      m.box(0,.306,z*1.06,.052,.069,.026,0xc9994e);
    }
  }
  if(craft){
    for(const sign of [-1,1]){
      const x=sign*.46;
      m.box(x,.227,0,.024,.094,.257,0x242729);
      m.rod([x*1.063,.179,-.098],[x*1.063,.179,.098],.012,0xd5ac68);
      for(const z of [-.098,.098])m.rod([x,.24,z],[x*1.063,.179,z],.012,0xd5ac68);
      m.box(0,.395,sign*.115,.94,.005,.006,0x393338);
      for(const z of [-.289,.289])m.box(x,.199,z,.019,.356,.024,0x393338);
      if(craft.fine)for(let j=0;j<9;j++)m.lathe(sign*.36,.412,(j-4)*.064,[[.01,0],[.008,.005],[0,.008]],0xd5ac68,8);
    }
  }
  return m.geometry();
}

function bannerMesh(preset) {
  const scale = preset === "ultramax" ? 4 : isMax(preset) ? 2 : 1;
  const canvas = document.createElement("canvas");
  canvas.width = 160 * scale;
  canvas.height = 265 * scale;
  const g = canvas.getContext("2d");
  g.scale(scale, scale);
  g.fillStyle = "#382922";
  g.fillRect(0, 0, 160, 265);
  g.fillStyle = "#b69855";
  g.fillRect(13, 14, 134, 237);
  g.fillStyle = "#57382d";
  g.fillRect(18, 19, 124, 227);
  g.strokeStyle = "#e6d19d";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(80, 108, 33, 0, Math.PI * 2);
  g.stroke();
  for (const angle of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
    g.beginPath();
    g.moveTo(80, 108);
    g.lineTo(80 + Math.cos(angle) * 29, 108 + Math.sin(angle) * 29);
    g.stroke();
  }
  if (scale > 1) {
    // Woven threads and embroidered borders follow the fluttering cloth.
    g.setLineDash([2,1]);
    g.lineWidth = 1;
    g.strokeStyle = "#ffffc8ad";
    g.strokeRect(10,11,140,243);
    g.strokeRect(21,22,118,221);
    g.fillStyle = "#d9b974";
    for (let i=0; i<8; i++) {
      g.beginPath();
      g.ellipse(80,190,6,25,i*Math.PI/4,0,Math.PI*2);
      g.fill();
    }
    const weave = rng(331);
    for (let i=0; i<160*scale; i++) {
      const shade = Math.sin(i/scale*.21) + .43*Math.cos(i/scale*.51);
      g.fillStyle = shade>0 ? "#ffefd0" : "#160f08";
      g.globalAlpha = .05*weave()+Math.abs(shade)*(shade>0?.075:.17);
      g.fillRect(i/scale,0,1/scale,265);
    }
    g.globalAlpha = .14;
    for(let i=0; i<265*scale; i+=2) {
      g.fillStyle = weave()>.78 ? "#dbc298" : "#190d04";
      g.fillRect(0,i/scale,160,1/scale);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (scale > 1) tex.anisotropy = 8;
  return std(0xffffff, .9, { map: tex, side: THREE.DoubleSide });
}

function bannerPoles(region, stage) {
  const poles = new Model();
  for (const [x,z] of stage.banners) {
    const y = groundHeight(x,z,true,stage);
    poles.rod([x,y-.08,z],[x,y+5.12,z],.067,0x583526,.055,12);
    for (const at of [.07,.32,2.91,3.49,4.14,4.92,5.1]) {
      poles.rod([x,y+at-.033,z],[x,y+at+.033,z],.071,0xc19652,.071,12);
    }
    poles.lathe(x,y+5.1,z,[[.074,0],[.092,.042],[.057,.115],[0,.206]],0xd5aa5a);
  }
  poles.mesh(region,finish({roughness:.54,metalness:.25}));
}

export function createFieldScene(canvas, tags, preset = "auto") {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const quality = qualityControl(renderer, preset);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  const world = new THREE.Scene();
  world.fog = new THREE.FogExp2(0x9bab9f, .0035);
  const camera = new THREE.PerspectiveCamera(69, 1, .045, 680);
  camera.rotation.order = "YXZ";
  world.add(camera, new THREE.HemisphereLight(0xe7ebe1, 0x6b5b55, 2.15));
  const sun = new THREE.DirectionalLight(0xffd6a2, 3.05);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality.shadowSize());
  Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 2, far: 201 });
  sun.shadow.normalBias = .065;
  sun.shadow.bias = -.0002;
  world.add(sun, sun.target);

  const dome = sky(world);
  const lightDirection = V(-53, 37, -48).normalize();
  let restoreLight;
  function updateLight() {
    restoreLight?.();
    restoreLight = isMax(preset) ? outdoorLight(world, renderer, dome, sun, lightDirection, preset, "field") : null;
  }
  let stage, region, flow, cameraOwner;
  updateLight();
  const eyePoint = new THREE.Vector3(), head = new THREE.Vector3(), projected = new THREE.Vector3();
  let online = false, lighterRendering = false;
  let viewWidth = 0, viewHeight = 0;

  function setMatchDisplay(isOnline, fighterCount, nextStage = stage) {
    const changed = isOnline !== online;
    online = isOnline;
    if (changed) {
      clearActors();
      clearModel(model);
      model = modelType = undefined;
    }
    setStage(nextStage, changed);
    tags.hidden = true;
    const lighter = online || fighterCount > 8;
    if (lighter === lighterRendering) return;
    lighterRendering = lighter;
    resize();
    renderer.shadowMap.needsUpdate = true;
  }

  function resetCamera() {
    cameraOwner = null;
    tags.hidden = true;
  }

  function setQuality(next) {
    if (next === preset) return;
    const rebuild = isUltraOrHigher(next) || isUltraOrHigher(preset);
    if (isMax(next) || isMax(preset) || detailed(preset) !== detailed(next)) {
      clearActors();
      clearModel(model);
      model = modelType = undefined;
    }
    preset = next;
    quality.select(next);
    updateLight();
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    sun.shadow.mapSize.setScalar(quality.shadowSize());
    renderer.shadowMap.needsUpdate = true;
    resize();
    if (rebuild) setStage(stage, true);
  }

  function setStage(next, rebuild = false) {
    if (stage === next && !rebuild) return;
    if (region) {
      region.removeFromParent();
      disposeMeshes(region);
    }
    stage = next;
    region = new THREE.Group();
    // Every online client builds the same cover, terrain, grass, trees and loot.
    // Local material quality never enters a match snapshot or the simulation.
    region.userData.online = online;
    region.userData.preset = preset;
    region.userData.polish = isUltraOrHigher(preset);
    region.userData.ultra = region.userData.polish && !online;
    world.add(region);
    landscape(region, stage);
    flow = stream(region, stage);
    batchBuildings(region, stage);
    woodland(region, stage);
    const banner = bannerMesh(preset), random = rng(388);
    if (isMax(preset)) bannerPoles(region, stage);
    if(region.userData.ultra && !lowMotion) {
      const flutter=region.userData.flutter={value:0};
      banner.onBeforeCompile=shader=>{
        shader.uniforms.flutter=flutter;
        shader.vertexShader="uniform float flutter;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          float edge=clamp((position.x+.63)/1.26,0.,1.);
          float phase=position.x*5.-flutter+position.y*.48+modelMatrix[3].x;
          if(abs(position.z)<.001){
            transformed.z+=edge*(.156*sin(phase)+.056*cos(phase*2.3));
            transformed.y+=edge*(.049*sin(phase*1.4)-.075);
          }
        `);
      };
    }
    for (const [x, z] of stage.banners) {
      const y = groundHeight(x, z, true, stage);
      if (!isMax(preset)) box(region, banner, x, y + 2.55, z, .13, 5.2, .13);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 2.12, region.userData.ultra?20:6, region.userData.ultra?8:2), banner);
      flag.position.set(x + .65, y + 3.92, z);
      flag.castShadow = isMax(preset);
      flag.rotation.y = random() * .17 - .08;
      region.add(flag);
    }
    if(cache.size){
      const items=Array.from(cache.values(),record=>record.item);
      setProp([]);
      setProp(items);
    }
    resetCamera();
    renderer.shadowMap.needsUpdate = true;
  }
  const cache = new Map(), beams = [];
  let craft;
  function getCraft() {
    if(craft===undefined)craft=fieldCraft(preset);
    return craft;
  }
  setStage(STAGES[DEFAULT_STAGE]);

  const tool = new THREE.Group();
  camera.add(tool);
  const lamp = new THREE.PointLight(0xffb06a, 0, 7, 2);
  lamp.position.set(0, .05, -.86);
  tool.add(lamp);
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(.17, 0), new THREE.MeshBasicMaterial({ color: 0xffd593, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }));
  flash.position.copy(lamp.position);
  tool.add(flash);
  const remote = [], patterns = new Map();
  function detailed(setting) {
    return setting === "high" || isUltraOrHigher(setting);
  }
  const templates = new Map();
  function displayModel(parent, type, hands) {
    const decorate = detailed(preset);
    const key = [type, hands, decorate, online].join("/");
    let template = templates.get(key);
    if (!template) {
      const holder = new THREE.Group();
      // Shared outlines in multiplayer. Only the close-up gets the full ornament count.
      template = decorate || online
        ? ornateModel(holder, type, WEAPONS[type], hands, decorate, getCraft())
        : weaponModel(holder, type, hands);
      template.traverse(part => { part.userData.shared = true; });
      templates.set(key, template);
    }
    const copy = template.clone();
    parent.add(copy);
    return copy;
  }
  function makeActor(index) {
    if (!online && !detailed(preset)) return soldier(world,index);
    const style=index%4;
    if(!patterns.has(style)) patterns.set(style,samurai(new THREE.Group(),style,!detailed(preset),getCraft()));
    return copySamurai(world,patterns.get(style),index);
  }
  function clearActors() {
    const resources=new Set();
    for (const actor of remote) {
      actor.nameplate?.remove();
      clearModel(actor.weapon);
      actor.group.traverse(part=>{
        if(part.geometry)resources.add(part.geometry);
        if(part.material)resources.add(part.material);
      });
      actor.group.removeFromParent();
    }
    for(const pattern of patterns.values()) resources.add(pattern.paint);
    for(const template of templates.values())template.traverse(part=>{
      if(part.geometry)resources.add(part.geometry);
      if(part.material)resources.add(part.material);
    });
    templates.clear();
    if(craft){
      resources.delete(craft.surface);
      craft.dispose();
    }
    craft=undefined;
    chest?.dispose();
    chest=undefined;
    for(const resource of resources) resource.dispose();
    remote.length=0;
    patterns.clear();
  }
  const caseMaterial = std(0x755539, .88);
  const wood = finish({roughness:.73,metalness:.15});
  let chest;
  const lootColor = [0xe5ba75, 0x8ededa, 0xf0da79, 0xa2d4a4, 0xfa8962];
  const projectileGeometry = new THREE.IcosahedronGeometry(.17, 1);
  const projectileMaterial = std(0x574739, .68, { metalness: .33, emissive: 0xf2a24c, emissiveIntensity: .45 });
  const projectiles = new Map(), bursts = [];
  const blastRing = new THREE.RingGeometry(.79, 1, 30).rotateX(-Math.PI / 2);
  const blastCore = new THREE.IcosahedronGeometry(1, 1);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 30, 192, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { clock: { value: 0 } },
    vertexShader: `varying vec2 ringUV; void main(){ringUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform float clock;
      varying vec2 ringUV;
      void main() {
        float streak = pow(max(0., sin(ringUV.x * 301.6 + ringUV.y * 11. - clock)), 12.);
        float lowerEdge = 1. - smoothstep(.015, .045, abs(ringUV.y - .36));
        float fade = 1. - smoothstep(.55, .99, ringUV.y);
        vec3 color = mix(vec3(.33, .28, .91), vec3(.67, .96, 1.), max(lowerEdge, streak * .76));
        gl_FragColor = vec4(color, fade * (.31 + streak * .3 + lowerEdge * .31));
      }`
  }));
  ring.visible = false;
  world.add(ring);
  let model, modelType, pulse = 0, swing = 0, load = 0;

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    viewWidth = w;
    viewHeight = h;
    quality.size(w, h, lighterRendering ? 1.25 : 1.6);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function drawNameplate(actor, fighter) {
    head.copy(actor.group.position);
    head.y += actor.headHeight ?? 1.92 * actor.group.scale.y;
    projected.copy(head).project(camera);
    const visible = !fighter.bot && Boolean(fighter.name) && head.distanceToSquared(camera.position) <= 80 ** 2
      && Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && Math.abs(projected.z) < 1
      && fieldViewClear(stage, camera.position, head);
    if (!visible) {
      if (actor.nameplate) actor.nameplate.hidden = true;
      return;
    }
    const plate = actor.nameplate ??= tags.appendChild(document.createElement("span"));
    if (plate.textContent !== fighter.name) plate.textContent = fighter.name;
    const x = (projected.x + 1) * viewWidth / 2, y = (1 - projected.y) * viewHeight / 2;
    plate.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%, calc(-100% - 5px))`;
    plate.hidden = false;
  }

  function setProp(items) {
    const detail=items.length && getCraft();
    const ids = new Set(items.map(item => item.id));
    for (const [id, record] of cache) {
      if (ids.has(id)) continue;
      clearModel(record.group);
      record.glow.dispose();
      cache.delete(id);
    }
    for (const item of items) {
      let record = cache.get(item.id);
      if (record?.type === item.type && record.group.position.x === item.x && record.group.position.z === item.z) continue;
      if (record) {
        clearModel(record.group);
        record.glow.dispose();
      }
      const k = WEAPONS[item.type]?.kind ?? (item.type === "ammo" ? 2 : item.type === "grenade" ? 4 : 3);
      const group = new THREE.Group();
      const armor = ARMOR[item.type];
      const glow = new THREE.MeshBasicMaterial({ color: armor?.color ?? SUPPLIES[item.type]?.mobility?.color ?? lootColor[k] });
      group.position.set(item.x, groundHeight(item.x, item.z, true, stage), item.z);
      if(region.userData.ultra || detail){
        const crate=new THREE.Mesh(chest ??= chestGeometry(detail,online),detail?.surface ?? wood);
        crate.castShadow=crate.receiveShadow=true;
        crate.userData.shared=true;
        group.add(crate);
      }else box(group, caseMaterial, 0, .19, 0, .93, .36, .58);
      box(group, glow, 0, region.userData.ultra?.21:.23, .298, .64, .047, .024, false);
      if (armor) {
        for (let i = 0; i < armor.rank; i++) box(group, glow, (i - (armor.rank - 1) / 2) * .15, region.userData.ultra?.412:.38, 0, .07, .035, .22, false);
      }
      const signal = new THREE.Mesh(new THREE.OctahedronGeometry(.18), glow);
      group.add(signal);
      world.add(group);
      cache.set(item.id, { group, item, type: item.type, glow, signal });
    }
  }

  function onEvent(detail, self, elapsed) {
    if (detail.type === "fire" && detail.trail) {
      if (detail.from === self) pulse = elapsed;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        V(detail.x, detail.y - .05, detail.z), V(...detail.trail)
      ]), new THREE.LineBasicMaterial({ color: 0xffd08a, transparent: true, opacity: .52, blending: THREE.AdditiveBlending }));
      world.add(line);
      beams.push({ line, until: elapsed + .12 });
    }
    if (detail.from === self && detail.type === "slash") swing = elapsed;
    if (detail.from === self && detail.type === "reload") load = elapsed;
    if (detail.type === "blast") {
      const group = new THREE.Group();
      const halo = new THREE.Mesh(blastRing, new THREE.MeshBasicMaterial({ color: 0xf9ad58, transparent: true,
        opacity: .65, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      const ember = new THREE.Mesh(blastCore, new THREE.MeshBasicMaterial({ color: 0xffcd77, transparent: true,
        opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.position.y = .13;
      ember.position.y = .72;
      const points = new THREE.BufferGeometry();
      const vertices = new Float32Array(45 * 3);
      const position = new THREE.BufferAttribute(vertices, 3);
      const directions = Array.from({ length: vertices.length / 3 }, () => {
        const angle = Math.random() * Math.PI * 2, velocity = 1.5 + Math.random() * 7;
        return [Math.cos(angle) * velocity, 2 + Math.random() * 5.7, Math.sin(angle) * velocity];
      });
      points.setAttribute("position", position);
      const sparks = new THREE.Points(points, new THREE.PointsMaterial({ color: 0xffb553, size: .22,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sparks.frustumCulled = false;
      group.position.set(detail.x, detail.y, detail.z);
      group.add(halo, ember, sparks);
      world.add(group);
      bursts.push({ group, halo, ember, sparks, position, directions, at: elapsed });
    }
  }

  let simulation = -3, lastSample;
  function draw({ snapshot, others, me, look, zone, dt, elapsed, input, spectating }) {
    if (region.userData.flutter) region.userData.flutter.value=elapsed*3.1;
    if (region.userData.wind) region.userData.wind.value = elapsed*1.85;
    flow.offset.y = -(elapsed * .09) % 1;
    const fighter = me ?? { x: -51, z: -87, y: 0, yaw: -.55, pitch: -.055, slot: 0, inventory: [{ type: "tanegashima" }] };
    const point = me ? groundHeight(fighter.x, fighter.z, true, stage) : 6.0;
    const crouched = look ? input.crouch : fighter.crouch;
    eyePoint.set(fighter.x, point + fighter.y + (fighter.eyeHeight ?? (crouched ? 1.23 : 1.77)), fighter.z);
    const owner = me?.id ?? "preview";
    const yaw = -(look?.yaw ?? fighter.yaw), pitch = look?.pitch ?? fighter.pitch;
    const switched = cameraOwner !== owner;
    const newCamera = switched || camera.position.distanceToSquared(eyePoint) > 120;
    if (newCamera || spectating) camera.position.copy(eyePoint);
    else {
      const horizontal = 1 - Math.exp(-dt * 25);
      const vertical = 1 - Math.exp(-dt * 13);
      camera.position.x += (eyePoint.x - camera.position.x) * horizontal;
      camera.position.y += (eyePoint.y - camera.position.y) * vertical;
      camera.position.z += (eyePoint.z - camera.position.z) * horizontal;
    }
    cameraOwner = owner;
    dome.position.copy(camera.position);
    region.userData.cover?.update(camera.position,elapsed);
    if (spectating && !switched) {
      const turn = 1 - Math.exp(-dt * 7);
      const change = Math.atan2(Math.sin(yaw - camera.rotation.y), Math.cos(yaw - camera.rotation.y));
      const tilt = THREE.MathUtils.clamp((pitch - camera.rotation.x) * turn, -dt * 3, dt * 3);
      const pan = THREE.MathUtils.clamp(change * turn, -dt * 4, dt * 4);
      camera.rotation.set(camera.rotation.x + tilt, camera.rotation.y + pan, 0, "YXZ");
    } else camera.rotation.set(pitch, yaw, 0, "YXZ");
    const type = fighter.inventory[fighter.slot]?.type, weapon = WEAPONS[type], kind = weapon?.kind;
    const aiming = Boolean(me?.alive && input.aim && kind === 0);
    const defending = Boolean(me?.alive && input.aim && kind === 1);
    const targetFov = aiming ? 49 : 69;
    if (Math.abs(camera.fov - targetFov) > .02) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 11);
      camera.updateProjectionMatrix();
    }
    sun.target.position.set(fighter.x, point, fighter.z);
    if (isMax(preset)) sun.position.copy(sun.target.position).addScaledVector(lightDirection, 98);
    else sun.position.set(fighter.x - 53, point + 66, fighter.z - 48);
    if (modelType !== type) {
      clearModel(model);
      model = weapon || (SUPPLIES[type] && getCraft()) ? displayModel(tool, type, true) : null;
      modelType = type;
      const at = -.74 * (weapon?.size ?? 1);
      flash.position.z = lamp.position.z = at;
    }
    tool.visible = Boolean(me?.alive && model && !spectating);
    const recoil = pulse && !lowMotion ? Math.max(0, 1 - (elapsed - pulse) * 7.6) : 0;
    const cut = swing && !lowMotion ? Math.max(0, 1 - (elapsed - swing) * 3.1) : 0;
    const reload = !spectating && kind === 0 && fighter.reloadAt > (snapshot?.time ?? 0) && load
      ? Math.sin(Math.min(1, (elapsed - load) / weapon.cycle) * Math.PI) : 0;
    const narrow = Math.min(1, camera.aspect * 1.11);
    const side = (defending ? .14 : kind ? .32 : aiming ? .018 : .29) * narrow;
    tool.position.set(tool.position.x + (side - tool.position.x) * Math.min(1, dt * 17) + cut * -.065,
      (defending ? -.155 : aiming ? -.19 : -.234 - .051 * narrow) - reload * .12, -.35 + recoil * .13);
    tool.rotation.set((kind ? .35 : .065) + recoil * .15 - reload * .63,
      kind ? -.12 - cut * 2.0 - (defending ? .42 : 0) : .014, kind ? -.63 + cut * 1.65 - (defending ? .30 : 0) : -.036);
    flash.visible = !spectating && pulse > 0 && elapsed - pulse < .07 && !lowMotion;
    lamp.intensity = flash.visible ? 9 : 0;
    if (zone) {
      ring.visible = true;
      ring.position.set(zone.x, 6, zone.z);
      ring.scale.set(zone.radius, 1, zone.radius);
      ring.material.uniforms.clock.value = lowMotion ? 0 : elapsed * 2;
    } else ring.visible = false;

    const showNames = online && Boolean(snapshot && !snapshot.ended);
    if (showNames) camera.updateMatrixWorld();
    tags.toggleAttribute("hidden", !showNames);
    for (const actor of remote) actor.group.visible = false;
    for (const [index, other] of (others ?? snapshot?.fighters ?? []).entries()) {
      const actor = remote[index] ??= makeActor(index);
      actor.group.visible = other.id !== me?.id && other.alive;
      if (!actor.group.visible) continue;
      if (!actor.last || actor.last !== other.id) {
        actor.group.position.set(other.x, 0, other.z);
        actor.last = other.id;
        actor.stance = Number(!!other.crouch);
        actor.pace = 0;
      }
      const delta = Math.hypot(other.x - actor.group.position.x, other.z - actor.group.position.z);
      const t = Math.min(1, dt * (delta > 6 ? 26 : 13));
      const ground = groundHeight(other.x, other.z, true, stage) + other.y;
      if (others) actor.group.position.set(other.x, ground, other.z);
      else actor.group.position.lerp(V(other.x, ground, other.z), t);
      actor.group.rotation.set(0, -other.yaw, 0);
      if (actor.limbs) {
        const speed=delta/Math.max(dt,.008);
        actor.pace+=(Math.min(speed/5.2,1)-actor.pace)*(1-Math.exp(-dt*10));
        animateSamurai(actor,other,dt,elapsed,lowMotion);
      } else {
        actor.group.scale.y = other.crouch ? .73 : 1;
        actor.pace += (Math.min(delta * .85, 1) - actor.pace) * t;
        for (const [leg, foot] of actor.foot.entries()) foot.rotation.x = (leg ? 1 : -1) * Math.sin(elapsed * 14) * actor.pace * .64;
      }
      if (showNames) drawNameplate(actor, other);
      if (actor.armor !== other.armor) {
        actor.armor = other.armor;
        const armor = ARMOR[other.armor];
        actor.equipped.visible = Boolean(armor);
        if (armor) actor.paint.color.set(armor.color);
      }
      const otherType = other.inventory[other.slot]?.type;
      if (otherType !== actor.type) {
        clearModel(actor.weapon);
        actor.weapon = WEAPONS[otherType] ? displayModel(actor.hands, otherType, false) : null;
        actor.type = otherType;
      }
      actor.hands.rotation.x = other.aim ? other.pitch : WEAPONS[otherType]?.kind ? .30 : -.18;
    }
    if (showNames) {
      for (const actor of remote) if (!actor.group.visible && actor.nameplate) actor.nameplate.hidden = true;
    }
    for (const entry of cache.values()) {
      entry.signal.position.y = 1.04 + Math.sin(elapsed * 2.4 + entry.group.position.x) * .17;
      entry.signal.rotation.y = elapsed * 1.15;
    }
    const sample = snapshot?.time ?? -3;
    simulation = lastSample === undefined || Math.abs(sample - simulation) > .35
      ? sample : Math.min(sample + .105, simulation + dt);
    lastSample = sample;
    const activeProjectiles = new Set();
    for (const grenade of snapshot?.grenades ?? []) {
      activeProjectiles.add(grenade.id);
      let model = projectiles.get(grenade.id);
      if (!model) {
        model = new THREE.Mesh(projectileGeometry, projectileMaterial);
        projectiles.set(grenade.id, model);
        world.add(model);
      }
      const flight = Math.max(0, Math.min(1, (simulation - grenade.at) / (grenade.until - grenade.at)));
      const mix = key => grenade.start[key] + (grenade.end[key] - grenade.start[key]) * flight;
      model.position.set(mix("x"), mix("y") + 13 * flight * (1 - flight), mix("z"));
      model.rotation.set(flight * 7, flight * 13, 0);
    }
    for (const [id, model] of projectiles) {
      if (activeProjectiles.has(id)) continue;
      model.removeFromParent();
      projectiles.delete(id);
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const { group, halo, ember, sparks, position, directions, at } = bursts[i];
      const age = elapsed - at;
      if (age > .79) {
        group.removeFromParent();
        halo.material.dispose();
        ember.material.dispose();
        sparks.material.dispose();
        sparks.geometry.dispose();
        bursts.splice(i, 1);
        continue;
      }
      halo.scale.setScalar(1.1 + age * 12);
      halo.material.opacity = Math.max(0, .68 - age);
      ember.scale.setScalar(1.4 + age * 3);
      ember.material.opacity = Math.max(0, .76 - age * 3.4);
      sparks.material.opacity = Math.max(0, 1 - age * 1.26);
      for (const [index, [x, y, z]] of directions.entries()) position.setXYZ(index, x * age, Math.max(.1, y * age - 5.5 * age ** 2), z * age);
      position.needsUpdate = true;
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      const { line, until } = beams[i];
      if (elapsed < until) continue;
      line.removeFromParent();
      line.geometry.dispose();
      line.material.dispose();
      beams.splice(i, 1);
    }
    quality.frame(newCamera, lighterRendering);
    renderer.render(world, camera);
  }
  return { draw, setQuality, onEvent, setProp, setStage, resetCamera, setMatchDisplay };
}
