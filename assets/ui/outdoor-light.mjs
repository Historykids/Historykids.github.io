import * as THREE from "../vendor/three.module.js";
import { seeded } from "./model-kit.mjs?v=1";

// The road extends past the far clipping plane. Bake distant terrain into one
// narrow cylindrical band so it never cuts across the circuit or its signs.
function distantView(theme, ultra, night, sunset) {
  const canvas = document.createElement("canvas");
  canvas.width = ultra ? 4096 : 2048;
  canvas.height = canvas.width / 16;
  const g = canvas.getContext("2d");
  if (!ultra) g.scale(.5, .5);
  const random = seeded(780 + theme.length);
  const urban = night || theme === "meridian";
  const highland = ["snow","firn","highland"].includes(theme);
  const desert = ["desert","volcano"].includes(theme);
  const colors = night ? ["#414969","#303959","#212f48"] :
    desert ? ["#ccb2a5","#b98669","#92604b"] :
    sunset ? ["#cda8a5","#978697","#66667a"] : ["#a5b9c8","#738da0","#4b6975"];
  for (let layer=0; layer<3; layer++) {
    const phase = random()*6.28;
    const height = urban ? 14 : (highland ? 131 : desert ? 47 : 69) * (1-.31*layer);
    for (let x=0; x<4096; x++) {
      const a=x*Math.PI/2048, t=a+phase;
      const ridge = .74+.23*Math.sin(9*t)+.15*Math.cos(25*t)+.072*Math.sin(68*t)
        +.035*Math.sin(151*t)+.025*Math.cos(379*t);
      const ravine = 3*Math.cos(t*85)+1.8*Math.sin(t*285)+random()*2;
      const edge = 224-height*ridge-ravine;
      g.fillStyle = colors[layer];
      g.fillRect(x,edge,1,256-edge);
      if (highland && edge<108) {
        g.fillStyle = "#e0e6eb";
        g.fillRect(x,edge,1,Math.max(0,(108-edge)*.47+ravine*1.5));
      }
    }
    if (urban) {
      for (let x=0; x<4096;) {
        const w=7+Math.floor(random()*19);
        const roof=218-Math.floor((14+random()**3*68)*(1-layer*.24));
        g.fillStyle=colors[layer];
        g.fillRect(x,roof,w,256-roof);
        g.fillRect(x+w*.26,roof-3,w*.48,4);
        g.fillStyle=night ? (random()>.5 ? "#ffdfa9" : "#c8d8ef") : "#e6c3a5";
        for(let y=roof+3; y<224; y+=4) for(let u=x+2; u<x+w-2; u+=4)
          if(random()>.64) g.fillRect(u,y,2,1.5);
        x+=w;
      }
    }
    if (theme === "sakura" && layer === 0) {
      // Serrated snow line and radial gullies on the cone above the lake.
      const step = ultra ? 1 : 2;
      const cone = g.getImageData(1786/step, 0, 728/step, 256/step);
      for (let i=0; i<cone.width; i++) {
        const x=i*step-364, t=Math.abs(x)/364;
        const edge=42+181*Math.max(0,t-.052)**.8+1.3*random()+2*t*Math.sin(x*.18);
        for (let j=Math.ceil(edge/step); j<cone.height; j++) {
          const y=j*step, k=(j*cone.width+i)*4;
          const a=x/(y+6)+.009*Math.sin(y*.16)+.006*random();
          const fold=Math.sin(a*27)+.64*Math.sin(a*49)+.48*Math.cos(a*128);
          const shade=THREE.MathUtils.clamp(.4+.47*a+fold*.18,0,1);
          const snow=THREE.MathUtils.smoothstep(88+fold*17+random()*7-y,-5,10);
          const haze=THREE.MathUtils.smoothstep(y,100,219);
          cone.data[k]=101+53*shade+snow*88+51*haze;
          cone.data[k+1]=99+36*shade+snow*88+43*haze;
          cone.data[k+2]=128+19*shade+snow*80+33*haze;
          cone.data[k+3]=255;
        }
      }
      g.putImageData(cone,1786/step,0);
    }
  }
  const band = new THREE.CanvasTexture(canvas);
  band.colorSpace = THREE.SRGBColorSpace;
  band.wrapS = THREE.RepeatWrapping;
  return band;
}

// The photographed sun sits at 60% of the panorama's width. Align it with
// the shadow light and use the same longitude in the reflection probe.
const skies = {
  day:    ["kloofendal_38d_partly_cloudy_puresky", 38],
  sunset: ["qwantani_sunset_puresky", 6],
  night:  ["qwantani_night_puresky", 0]
};

function reflectionMap(photo, size, shift, night, urban, snow) {
  // The upper sky is also reflected by the paint, lacquer and polished steel.
  // Replace the mirrored underside of the sky with a terrain/skyline horizon.
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size / 2;
  const ctx = canvas.getContext("2d");
  const offset = Math.round(size * (shift - Math.floor(shift)));
  for (const x of [-offset, size-offset]) ctx.drawImage(photo, x, 0, size, size/2);
  ctx.scale(size/1024, size/1024);
  if (night) {
    ctx.fillStyle = "#071638b5";
    ctx.fillRect(0, 0, 1024, 512);
  }
  const ground = ctx.createLinearGradient(0, 256, 0, 512);
  ground.addColorStop(0, night ? "#171823" : snow ? "#a6b4c2" : "#575756");
  ground.addColorStop(.6, night ? "#090916" : "#27252b");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 256, 1024, 256);
  const random = seeded(821);
  for (let x = 0; x < 1024;) {
    const ridge = 13+9*Math.sin(x*.043)+8*Math.cos(x*.085);
    const width = urban ? 7+Math.floor(24*random()) : 1;
    const h = urban ? 17+Math.floor(58*random()) : ridge + 11*random();
    ctx.fillStyle = night ? "#10172b" : random() < .5 ? "#354449" : "#313d3d";
    ctx.fillRect(x, 256-h, width, h);
    if (urban) {
      ctx.fillStyle = night ? "#ffe7a8" : "#8c99aa";
      for (let row=4; row<h; row+=5) {
        if (random() > .53) ctx.fillRect(x+1, 256-row, width-3, 1);
      }
    }
    x += width;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.mapping = THREE.EquirectangularReflectionMapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Only allocated for MAX and ULTRAMAX. Keep the existing dome as an
// immediate fallback during loading, offline play and quality changes.
export function outdoorLight(scene, renderer, dome, sun, direction, preset, theme, neon = false) {
  const field = theme === "field";
  const night = theme === "night" || neon;
  const sunset = !night && ["sakura", "coast", "meridian", "volcano", "puna"].includes(theme);
  const snow = ["firn", "snow"].includes(theme);
  const [file, elevation] = skies[night ? "night" : sunset ? "sunset" : "day"];
  const shift = .1 - Math.atan2(direction.z, direction.x) / (2 * Math.PI);
  const ultra = preset === "ultramax";
  const ambient = scene.children.find(item => item.isHemisphereLight);
  const previous = {
    sky: dome.material, environment: scene.environment, fog: scene.fog,
    direct: sun.intensity, color: sun.color.clone(), fill: ambient.intensity,
    exposure: renderer.toneMappingExposure, extent: sun.shadow.camera.right,
    bias: sun.shadow.bias, normalBias: sun.shadow.normalBias
  };
  const haze = neon ? 0x764587 : night ? 0x434968 : sunset ? 0xe8c0a4 : snow ? 0xc7d8e8 : 0xbbcbd2;
  scene.fog = new THREE.FogExp2(haze, field ? .0035 : night ? .0031 : .00255);
  renderer.toneMappingExposure = night ? 1.26 : 1.04;
  sun.color.set(night ? 0xa0baff : sunset ? 0xffc48e : 0xffe7c5);
  sun.intensity = night ? 1.12 : sunset ? 3.55 : 3.18;
  ambient.intensity = night ? .93 : 1.16;
  const radius = (field ? 45 : 58) * (ultra ? .8 : 1);
  const shadow = sun.shadow;
  Object.assign(shadow.camera, { left:-radius, right:radius, bottom:-radius, top:radius });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -.000085;
  shadow.normalBias = ultra ? .021 : .03;

  let disposed = false, sky, environment, horizon;
  const url = new URL(`../skies/${file}.webp`, import.meta.url);
  const panorama = new THREE.TextureLoader().load(url.href, texture => {
    if (disposed) return;
    texture.wrapS = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    const urban = night || ["meridian", "harbor"].includes(theme);
    const width = Math.min(ultra ? 2048 : 1024, renderer.capabilities.maxTextureSize);
    environment = reflectionMap(texture.image, width, shift, night, urban, snow);
    scene.environment = environment;
    if (!field) horizon = distantView(theme, ultra, night, sunset);
    sky = new THREE.ShaderMaterial({
      defines: field ? {} : { HORIZON: 1 },
      depthWrite: false, side: THREE.BackSide,
      uniforms: {
        hills: {value: horizon}, panorama: {value: texture}, shift: {value: shift},
        offset: {value: night ? 0 : THREE.MathUtils.degToRad(elevation)-Math.asin(direction.y)},
        sun: {value: direction}, haze: {value: new THREE.Color(haze)},
        tint: {value: new THREE.Vector3(...(neon ? [.44,.21,.85] : night ? [.13,.21,.43] :
          sunset ? [1.18,.86,.81] : [.97,1.03,1.1]))}
      },
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D panorama, hills;
        uniform vec3 sun, haze, tint;
        uniform float shift, offset;
        varying vec3 vDirection;
        void main() {
          vec3 dir = normalize(vDirection);
          float angle = asin(clamp(dir.y, -1., 1.));
          float latitude = angle + offset * smoothstep(0., asin(sun.y), angle) * (1.-smoothstep(.85,1.57,angle));
          vec2 uv = vec2(atan(dir.z,dir.x)*.15915494+.5+shift, .5+latitude*.31830989);
          vec3 sky = texture2D(panorama,uv).rgb * tint;
          float toward = max(dot(dir, sun), 0.);
          sky += tint * (.18*pow(toward,24.) + .65*pow(toward,670.));
          sky = mix(haze, sky, smoothstep(-.04,.135,dir.y));
          #ifdef HORIZON
            vec4 farView = texture2D(hills, vec2(uv.x-shift, .125+angle*2.54648));
            sky = mix(sky, farView.rgb, farView.a*(.95-.29*pow(toward,12.)));
          #endif
          gl_FragColor = vec4(sky,1.);
          #include <colorspace_fragment>
        }`
    });
    dome.material = sky;
    scene.userData.invalidate?.();
  });

  return () => {
    disposed = true;
    dome.material = previous.sky;
    scene.environment = previous.environment;
    scene.fog = previous.fog;
    sun.intensity = previous.direct;
    sun.color.copy(previous.color);
    ambient.intensity = previous.fill;
    renderer.toneMappingExposure = previous.exposure;
    const r = previous.extent;
    Object.assign(shadow.camera, { left:-r, right:r, bottom:-r, top:r });
    shadow.camera.updateProjectionMatrix();
    shadow.bias = previous.bias;
    shadow.normalBias = previous.normalBias;
    environment?.dispose();
    horizon?.dispose();
    sky?.dispose();
    panorama.dispose();
  };
}
