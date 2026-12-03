const castleSpawns = [[-124, -94], [122, -84], [-118, 99], [116, 129]];
const castleLandmarks = [
  { name: "霧峰城", x: -73, z: -140 }, { name: "赤松峠", x: -157, z: 11 },
  { name: "川沿いの宿場", x: -40, z: 54 }, { name: "風見の竹林", x: 116, z: -41 },
  { name: "山門", x: 122, z: 100 }
];
const castleProps = [
  ["keep", -68, -147, 21, 17, 15], ["keep", -91, -161, 12, 12, 9], ["keep", -42, -143, 10, 10, 7],
  ["wall", -89, -117, 26, 3, 3], ["wall", -48, -117, 25, 3, 3], ["gate", -68, -117, 10, 4.5, 6],
  ["wall", -109, -142, 2.8, 49, 3], ["wall", -30, -141, 2.8, 47, 3], ["wall", -70, -172, 79, 2.8, 3],
  ["hut", -49, 55, 12, 9, 4], ["hut", -31, 45, 10, 8, 4], ["hut", -72, 52, 13, 8, 4.5],
  ["hut", -58, 75, 10, 9, 4], ["hut", -30, 74, 11, 8, 4], ["hut", -76, 27, 11, 8, 4], ["hut", -14, 88, 11, 8, 4],
  ["gate", 123, 102, 12, 4.2, 7], ["hut", 144, 115, 13, 10, 5], ["hut", 140, 89, 11, 8, 4],
  ["rock", -130, -73, 12, 9, 5], ["rock", -137, -66, 6, 6, 3], ["rock", -169, -32, 13, 17, 8],
  ["rock", -136, 6, 10, 9, 4], ["rock", -158, 27, 11, 22, 8], ["rock", -90, 92, 6, 9, 6],
  ["rock", 71, -46, 9, 14, 7], ["rock", 100, -73, 10, 8, 4], ["rock", 114, 4, 7, 15, 5],
  ["rock", 98, 143, 10, 9, 6], ["rock", 62, 35, 10, 15, 6], ["rock", 167, 36, 22, 12, 7],
  ["rock", -185, 120, 19, 12, 8], ["rock", 58, -125, 8, 12, 6],
  ["shelter", -151, -109, 10, 8, 3.7], ["shelter", -92, -66, 11, 8, 4.1],
  ["shelter", -127, 38, 10, 8, 3.5], ["shelter", -97, 130, 11, 8, 4],
  ["shelter", 67, -105, 10, 8, 3.8], ["shelter", 146, -49, 11, 9, 4],
  ["shelter", 100, 45, 10, 8, 3.8], ["shelter", 68, 119, 11, 8, 3.8],
  ["hut", -75, -32, 11, 8, 4], ["hut", 58, 80, 10, 9, 4.2],
  ["wall", -115, -1, 12, 2.5, 2.45], ["wall", -61, 115, 14, 2.5, 2.3],
  ["wall", 94, -23, 12, 3, 2.35], ["wall", 139, 62, 15, 3, 2.55]
];

export const DEFAULT_STAGE = "castle";
const bambooProps = [
  ["gate", -4, -46, 14, 5, 7], ["keep", 10, -63, 18, 12, 10], ["wall", -22, -46, 22, 3, 3],
  ["wall", 21, -46, 25, 3, 3], ["hut", -12, -79, 12, 8, 4], ["hut", 26, -80, 13, 9, 4],
  ["hut", -38, 42, 12, 9, 5], ["hut", -21, 51, 11, 8, 4], ["gate", -21, 23, 12, 4, 6],
  ["hut", 31, 83, 14, 10, 5], ["hut", 50, 89, 13, 9, 4], ["hut", 42, 105, 10, 8, 4],
  ["hut", -76, 94, 12, 9, 4], ["gate", -79, 72, 11, 4, 6], ["hut", -103, 88, 9, 9, 4],
  ["rock", -52, -41, 13, 11, 5], ["rock", -63, -51, 13, 15, 7], ["rock", -78, -9, 9, 15, 6],
  ["rock", -39, 1, 12, 9, 4], ["rock", 63, 0, 13, 17, 6], ["rock", 80, 11, 18, 9, 7],
  ["rock", 83, -41, 12, 12, 5], ["rock", 105, -18, 13, 19, 6], ["rock", 72, 65, 13, 10, 5],
  ["rock", 102, 77, 14, 11, 5], ["rock", -109, -65, 16, 11, 6], ["rock", -97, 41, 11, 15, 6],
  ["shelter", -70, -103, 11, 8, 3.8], ["shelter", -130, -21, 10, 8, 3.65],
  ["shelter", -64, 33, 11, 8, 3.9], ["shelter", -71, 117, 10, 8, 3.65],
  ["shelter", 65, -82, 11, 9, 3.9], ["shelter", 110, -77, 10, 8, 3.65],
  ["shelter", 41, 30, 11, 8, 3.9], ["shelter", 108, 108, 11, 9, 4.05],
  ["hut", -53, 68, 11, 8, 4], ["hut", 56, 109, 10, 8, 3.9],
  ["wall", -46, -89, 12, 2.5, 2.3], ["wall", -121, 47, 12, 2.5, 2.4],
  ["wall", 54, -41, 13, 2.5, 2.4], ["wall", 129, 55, 13, 2.5, 2.55]
];

const propList = entries => entries.map(([kind, x, z, width, depth, height]) => ({ kind, x, z, width, depth, height }));
const place = entries => entries.map(([name, x, z]) => ({ name, x, z }));
export const STAGES = {
  castle: {
    id: "castle", name: "霧峰城と宿場", size: 480, river: 19, bend: 1, zone: [0, 0], seed: 31702,
    props: propList(castleProps), landmarks: castleLandmarks, bridges: [-90, -2, 61, 122],
    spawns: [...castleSpawns, [-158,-130], [17,-165], [161,-123], [165,1], [161,112],
      [129,158], [35,164], [-48,150], [-135,144], [-168,67], [-174,-13], [-12,-163]],
    extraSpawn: [-110,-28],
    hills: [[-142,-22,2.8,4500], [146,27,3,5600], [-67,-144,1.4,1800]],
    groves: [[-153,-24,65,102,87,false], [120,-26,44,69,84,true], [-132,139,82,60,63,false],
      [161,160,76,62,68,false], [68,-174,104,44,76,false]],
    paths: [53, -64], palette: [0x56683f,0x786c45,0x8e7660,0x554f42,0x50552c],
    banners: [[-74,-104],[-64,-103],[-49,65],[-38,71],[113,105],[135,99],[-136,-12]]
  },
  bamboo: {
    id: "bamboo", name: "風見の竹林", size: 360, river: 3, bend: -1.38, zone: [8, -29], seed: 81581,
    props: propList(bambooProps), bridges: [-99,-34,31,78,126],
    landmarks: place([["風見山門",0,-53],["飛石の瀬",52,20],["西の庵",-83,78],["笹狭間",-79,-24],["木橋の集落",38,91]]),
    spawns: [[-90,-85],[88,-95],[-113,66],[107,83],[-133,-48],[-119,-104],[-39,-125],[-9,-133],
      [44,-126],[127,-49],[132,28],[83,128],[22,133],[-45,115],[-121,104],[-141,20]],
    extraSpawn: [82,-58],
    hills: [[-82,-14,4.0,2150], [78,20,3.2,2600], [11,-89,2.0,1400]],
    groves: [[-65,-4,46,64,97,true],[78,-4,60,69,125,true],[-99,-104,63,45,68,false],
      [91,91,59,50,77,true],[-76,98,58,66,89,true],[58,-109,76,48,55,false]],
    paths: [27, -23], palette: [0x405b48,0x5f7253,0x7b6f51,0x4e645c,0x4f6242],
    banners: [[-12,-29],[7,-30],[-86,72],[-70,71],[31,73],[57,78]]
  }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const riverX = (z, stage = STAGES[DEFAULT_STAGE]) => stage.river + stage.bend * (Math.sin(z * .024) * 12 + Math.sin(z * .053) * 5);
export const alongPath = (x, z, stage) => Math.min(Math.abs(z - (stage.paths[0] + (x + 40) * .08)),
  Math.abs(x - stage.paths[1] + Math.sin(z * .04) * 9));

export function groundHeight(x, z, withBridge = true, stage = STAGES[DEFAULT_STAGE]) {
  const river = Math.abs(x - riverX(z, stage));
  let hill = 1.28 * Math.sin(x * .023) * Math.cos(z * .019);
  for (const [cx, cz, height, spread] of stage.hills) hill += height * Math.exp(-((x-cx) ** 2 + (z-cz) ** 2) / spread);
  const bank = clamp((river - 5.3) / 11, 0, 1);
  const ground = hill * bank - 1.22 * (1 - bank);
  if (!withBridge || river >= 10.2) return ground;
  const bridge = stage.bridges.find(at => Math.abs(z - at) < 4.5);
  if (bridge === undefined) return ground;
  const edge = Math.min(clamp((4.5 - Math.abs(z - bridge)) / 1.5, 0, 1), clamp((10.2 - river) / 1.5, 0, 1));
  return ground + (Math.max(ground, .42) - ground) * edge;
}

function box(stage, p, width = p.width, depth = p.depth, x = p.x, z = p.z) {
  const y = groundHeight(x, z, true, stage);
  return { x, z, width, depth, y: y - 1, top: y + p.height };
}

function propCover(stage, p) {
  if (p.kind === "gate") {
    return [-1, 1].map(side => box(stage, p, 1.45, 1.8, p.x + side * (p.width / 2 - .8)));
  }
  if (p.kind === "shelter") {
    const thickness = .5;
    return [
      box(stage, p, p.width, thickness, p.x, p.z - (p.depth - thickness) / 2),
      ...[-1, 1].map(side => box(stage, p, thickness, p.depth, p.x + side * (p.width - thickness) / 2))
    ];
  }
  return [box(stage, p)];
}

function terrain(stage) {
  const trees = [];
  const spawns = [...stage.spawns, stage.extraSpawn];
  let seed = stage.seed;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (const [cx, cz, rx, rz, count, bamboo] of stage.groves) {
    for (let i = 0; i < count; i++) {
      const x = cx + (random() * 2 - 1) * rx, z = cz + (random() * 2 - 1) * rz;
      const h = (bamboo ? 6.2 : 5.8) + random() * (bamboo ? 6 : 8);
      if (Math.abs(x - riverX(z, stage)) < 14 || spawns.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 8)
          || stage.props.some(p => Math.abs(p.x - x) < p.width / 2 + 6 && Math.abs(p.z - z) < p.depth / 2 + 6)
          || trees.some(tree => Math.hypot(tree.x - x, tree.z - z) < (bamboo ? 1.8 : 4.4))
          || alongPath(x, z, stage) < 3.5) continue;
      trees.push({ x, z, h, bamboo, turn: random() * Math.PI * 2 });
    }
  }
  stage.trees = trees;
  stage.cover = stage.props.flatMap(p => propCover(stage, p)).concat(trees.filter(tree => !tree.bamboo).map(tree =>
      box(stage, { x: tree.x, z: tree.z, width: .54, depth: .54, height: tree.h * .7 })));
}
for (const stage of Object.values(STAGES)) terrain(stage);
