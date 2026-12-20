import * as T from "../vendor/three.module.js";
import { seeded, tau } from "./model-kit.mjs?v=1";

// One seamless relief map for the entire stage. R is layered soil noise, GB
// encode the two slope components, A is the rounded gravel embedded in it.
function earthMap(size) {
  const rand = seeded(48742);
  const count = size * size, mask = size - 1;
  const noise = new Float32Array(count), stones = new Float32Array(count);
  const at = (x, y) => (x & mask) + (y & mask) * size;
  const smooth = t => t*t*(3-2*t);
  for (let lattice = 4, gain = .41; lattice <= size; lattice *= 2, gain *= .80) {
    const cells = new Float32Array(lattice * lattice);
    for (let i = 0; i < cells.length; i++) cells[i] = rand() - .5;
    const scale = lattice / size;
    for (let y = 0; y < size; y++) {
      const j = Math.floor(y * scale), v = smooth(y * scale - j);
      const a = j * lattice, b = ((j+1) % lattice) * lattice;
      for (let x = 0; x < size; x++) {
        const i = Math.floor(x * scale), k = (i+1) % lattice, u = smooth(x * scale - i);
        noise[y*size+x] += gain * ((1-v) * ((1-u)*cells[a+i] + u*cells[a+k])
          + v * ((1-u)*cells[b+i] + u*cells[b+k]));
      }
    }
  }
  for (let i = 0; i < count / 51; i++) {
    const cx = Math.floor(rand()*size), cy = Math.floor(rand()*size);
    const r = 1.3 + rand()**3 * 5.6, squash = 1 + rand() * 2.6, angle = rand()*tau;
    const c = Math.cos(angle), s = Math.sin(angle);
    const radius = Math.ceil(r);
    for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
      const d = ((c*x+s*y)**2 + (s*x-c*y)**2 * squash) / (r*r);
      if (d < 1) {
        const p = at(cx+x, cy+y);
        stones[p] = Math.max(stones[p], Math.sqrt(1-d));
      }
    }
  }
  const bytes = new Uint8ClampedArray(count*4);
  const height = i => noise[i] + .17*stones[i];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y*size+x;
    bytes[i*4] = 128 + 244*noise[i];
    bytes[i*4+1] = 128 + 435*(height(at(x-1,y))-height(at(x+1,y)));
    bytes[i*4+2] = 128 + 435*(height(at(x,y-1))-height(at(x,y+1)));
    bytes[i*4+3] = 255*stones[i];
  }
  const map = new T.DataTexture(new Uint8Array(bytes.buffer), size, size);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

function worldSurface(shader, treatment) {
  shader.vertexShader = "varying vec3 fieldPoint;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
    #include <begin_vertex>
    fieldPoint = (modelMatrix * vec4(position, 1.)).xyz;
  `);
  shader.fragmentShader = "varying vec3 fieldPoint;\n" + shader.fragmentShader
    .replace("#include <map_fragment>", "")
    .replace("#include <normal_fragment_maps>", treatment);
}

export function terrainMaterial(stage, preset) {
  const map = earthMap(preset === "ultramax" ? 1024 : 512);
  const material = new T.MeshStandardMaterial({ vertexColors: true, map, roughness: .93 });
  // The painted terrain stays visible while the two local ground scans load.
  // Store both on the material so they share its lifetime during stage changes.
  const ready = new T.Vector2();
  let active = true;
  material.addEventListener("dispose", () => { active = false; });
  function scan(file, axis) {
    if (typeof document === "undefined") return null;
    const url = new URL("../textures/groves/" + file + ".webp", import.meta.url);
    const texture = new T.TextureLoader().load(url.href, () => {
      if (!active) return;
      ready[axis] = 1;
    });
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }
  material.grassTexture = scan("leafy_grass", "x");
  material.gravelTexture = scan("gravel_floor_04", "y");
  material.onBeforeCompile = shader => {
    shader.uniforms.trails = { value: stage.paths };
    shader.uniforms.grassScan = { value: material.grassTexture };
    shader.uniforms.gravelScan = { value: material.gravelTexture };
    shader.uniforms.scansReady = { value: ready };
    shader.fragmentShader = `uniform vec2 trails, scansReady;
      uniform sampler2D grassScan, gravelScan;
    ` + shader.fragmentShader;
    worldSurface(shader, `
      vec2 p = fieldPoint.xz;
      float patchiness = texture2D(map, p * .022).r - .5;
      vec4 ground = texture2D(map, p * .174 + patchiness * .03);
      vec4 grit = texture2D(map, mat2(.64, .36, -.36, .64)*p);
      // Match the two navigable trails, then break up their edges with soil noise.
      vec2 paths = abs(vec2(p.y - trails.x - (p.x+40.)*.08, p.x - trails.y + 9.*sin(p.y*.04)));
      float trail = min(paths.x, paths.y) + patchiness*.65;
      float wear = 1.-smoothstep(1.7, 3.65, trail + (ground.r-.5)*2.1 + (grit.r-.5)*.68);
      float rut = 1.-smoothstep(.025, .24, abs(trail - .88 + (ground.r-.5)*.12));
      float cobble = smoothstep(.27,.65,ground.a);
      float damp = 1.-smoothstep(-.34,.05,fieldPoint.y + patchiness*.16);
      float flecks = (grit.r-.5)*.67 + (ground.r-.5)*.96 + (grit.a-.16)*.21;
      vec3 meadow = mix(vec3(.70,.86,.72), vec3(1.19,.95,.72), smoothstep(-.12,.34,patchiness+flecks*.56));
      vec3 earth = vec3(1.33,1.11,.96)*(1.-rut*.27);
      vec3 grassPhoto = texture2D(grassScan,p*.50+patchiness*.043).rgb;
      vec3 gravelPhoto = texture2D(gravelScan,p*.406+patchiness*.033).rgb;
      meadow *= mix(vec3(1.),grassPhoto*vec3(2.58,4.32,6.36),.89*scansReady.x);
      earth *= mix(vec3(1.),gravelPhoto*vec3(3.32,5.1,7.3),.92*scansReady.y);
      diffuseColor.rgb *= mix(meadow,earth,wear) * clamp(.82 + flecks + patchiness*.49, .18, 1.66);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17,.151,.123)*(.7+flecks), cobble*(.25+.41*wear));
      diffuseColor.rgb *= 1.-.43*damp;
      roughnessFactor = clamp(.93-.55*damp-.17*rut-.09*ground.a,.18,1.);
      vec2 slope = (ground.gb-.502)*.92 + (grit.gb-.502)*.55;
      normal = normalize(normal + mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
    `);
  };
  return material;
}

// World-scale grain keeps the planks, masonry and rock faces consistent
// regardless of the source model's UVs or the length of each merged wall.
export function timberFinish(material, map) {
  material.map = map;
  material.onBeforeCompile = shader => worldSurface(shader, `
    vec3 axis = abs(inverseTransformDirection(normal, viewMatrix));
    vec2 surface = axis.y > max(axis.x,axis.z) ? fieldPoint.xz :
      vec2(axis.x > axis.z ? fieldPoint.z : fieldPoint.x, fieldPoint.y);
    vec4 patina = texture2D(map, surface*.18);
    vec4 pores = texture2D(map, surface*.79);
    float wood = smoothstep(.008,.052,diffuseColor.r-diffuseColor.g) *
      (1.-smoothstep(.39,.63,diffuseColor.g));
    vec2 cuts = surface * vec2(1.44,.106);
    cuts.x += .032*(pores.r-.5)+.23*(patina.r-.5);
    vec4 fibres = texture2D(map,cuts);
    float timber = (fibres.r-.5)*1.42 + (pores.r-.5)*.29;
    float grain = (pores.r-.5)*1.21 + (pores.a-.18)*.24;
    float age = patina.r-.5;
    float lichen = (1.-wood)*smoothstep(.12,.35,age + (pores.r-.5)*.63);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.58,.76,.43), lichen);
    diffuseColor.rgb *= clamp(.89 + mix(grain,timber,wood) + age*.69, .28, 1.54);
    roughnessFactor = clamp(roughnessFactor - .18*wood + .44*age, .34, 1.);
    vec2 slope = mix(pores.gb-.502, (fibres.gb-.502)*vec2(.62,.23),wood);
    normal = normalize(normal + mat3(viewMatrix)*vec3(slope.x,slope.y,slope.x)*.59);
  `);
}

// The riverbed is sampled on the CPU at the same positions as the water mesh.
// Only refraction and foam move, leaving the actual waterline unchanged.
export function riverMaterial(map) {
  const material = new T.MeshStandardMaterial({
    map: map.clone(), roughness: .145, metalness: .11, side: T.DoubleSide
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = "attribute float waterDepth; varying float depthAt;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n depthAt = waterDepth;");
    shader.fragmentShader = "varying float depthAt;\n" + shader.fragmentShader;
    worldSurface(shader, `
      vec4 current = texture2D(map, vMapUv * vec2(.46,1.));
      vec4 crossWave = texture2D(map, vec2(vMapUv.x*.83 + fieldPoint.z*.04, -vMapUv.y + fieldPoint.z*.071));
      vec4 ripple = texture2D(map, vMapUv * vec2(1.45,3.) + .061*current.r);
      vec2 swell = (current.gb-.502)*.18 + (crossWave.gb-.502)*.14 + (ripple.gb-.502)*.08;
      swell += vec2(current.r-.5,crossWave.r-.5)*.19;
      normal = normalize(normal + mat3(viewMatrix)*vec3(swell.x,0.,swell.y*1.25));
      float depth = clamp(depthAt+(current.r-.5)*.11,0.,1.);
      vec4 bed = texture2D(map, fieldPoint.xz*.108 + swell*.036*depth);
      vec3 gravel = vec3(.25,.205,.145)*(.25+bed.r+.52*bed.a);
      vec3 transmission = exp(-vec3(4.,2.4,2.9)*depth);
      vec3 water = vec3(.016,.094,.082) * (.65+current.r*.58);
      float foam = (1.-smoothstep(.0,.095,depth))*smoothstep(.22,.67,ripple.r+current.a*.26);
      diffuseColor.rgb = mix(mix(water, gravel, transmission), vec3(.75,.85,.81), foam*.76);
      roughnessFactor += .39*foam;
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec3 eye = normalize(vViewPosition);
      vec3 reflectedRay = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float fresnel = pow(1.-clamp(dot(eye,normal),0.,1.),4.);
      float glint = pow(max(0.,dot(reflectedRay, normalize(vec3(-53.,37.,-48.)))),360.);
      vec3 horizon = mix(vec3(.07,.14,.105),vec3(.59,.72,.78),smoothstep(.025,.22,reflectedRay.y));
      outgoingLight = mix(outgoingLight, horizon, .07+.39*fresnel) + vec3(1.,.78,.47)*glint;
      #include <opaque_fragment>
    `);
  };
  return material;
}

// Several rows per ridge reveal folded slopes and valleys from either spawn.
export function mountainRanges(world, stage, map) {
  const fine = world.userData.preset === "ultramax";
  const sides = fine ? 640 : 368, rows = fine ? 16 : 10;
  const geometry = new T.BufferGeometry(), vertices = [], colors = [], indices = [];
  const granite = new T.Color(0x8d8c82), snow = new T.Color(0xe6e4d5);
  const forest = new T.Color(stage.id === "bamboo" ? 0x344738 : 0x394638);
  for (let layer = 0; layer < 3; layer++) {
    const offset = vertices.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) {
      const a = tau*i/sides, u = j/rows, t = a+layer*2.86;
      const peak = 30 + 18*Math.sin(5*t) + 16*Math.cos(12*t) + 9*Math.sin(23*t) + 4*Math.cos(51*t);
      const fold = Math.sin(38*t+u*2.6)+.6*Math.cos(91*t+u*5)+.31*Math.sin(163*t+u*7.1);
      const altitude = Math.max(18,peak+fold*5) + layer*47;
      const c = Math.cos(a), s = Math.sin(a);
      const radius = (stage.size*.5+12)/Math.max(Math.abs(c),Math.abs(s)) + layer*63 + (91+fold*9)*u;
      const y = -8 + (altitude+8)*u**1.43 + fold*2.3*u;
      vertices.push(c*radius,y,s*radius);
      const tint = forest.clone().lerp(granite,T.MathUtils.smoothstep(y+fold*21,45,117));
      tint.lerp(snow,T.MathUtils.smoothstep(y+fold*9,127,159));
      colors.push(...tint.multiplyScalar(.91 + fold*.13).toArray());
      const k = offset + j*(sides+1) + i;
      if (i < sides && j < rows) indices.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);
    }
  }
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new T.MeshStandardMaterial({vertexColors:true, map, roughness:1, side:T.DoubleSide});
  material.onBeforeCompile = shader => worldSurface(shader, `
    vec2 p = fieldPoint.xz + fieldPoint.y * vec2(.27,-.18);
    float foliage = texture2D(map,p*.021).r;
    diffuseColor.rgb *= .49 + foliage;
  `);
  world.add(new T.Mesh(geometry, material));
}
