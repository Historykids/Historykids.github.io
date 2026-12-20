import { isMax } from "./scene-quality.mjs?v=3";
import * as T from "../vendor/three.module.js";
import { Model, finish, repeat, seeded, sides, tau, weathering } from "./model-kit.mjs?v=1";

// Tile the aggregate in road coordinates. Rubber polishes the wheel paths,
// while dust, slush or grit collects on the porous outer shoulder.
export function roadFinishes(track, scene) {
  const size = scene.userData.preset === "ultramax" ? 1024 : 512;
  const random = seeded(5211);
  const wet = track.theme === "night";
  const ice = track.theme === "snow" || track.theme === "firn";
  const sand = ["desert", "volcano", "meridian"].includes(track.theme);
  const asphalt = new Uint8Array(size * size * 4);
  const relief = new Uint8Array(asphalt.length);
  const patch = new Float32Array(size * size);

  // Periodic, multi-scale variations in binder coverage. All the noise is
  // baked on scene construction, independent of frame rate and race state.
  for (let n = 4; n <= size / 2; n *= 2) {
    const grid = Float32Array.from({ length: n*n }, () => random() - .5);
    for (let y = 0; y < size; y++) {
      const v = y*n/size, row = Math.floor(v), t = v-row;
      const a = row*n, b = (row+1)%n*n;
      for (let x = 0; x < size; x++) {
        const u = x*n/size, left = Math.floor(u), right = (left+1)%n, s = u-left;
        patch[y*size+x] += (1-t)*(grid[a+left]*(1-s) + grid[a+right]*s)
                         + t*(grid[b+left]*(1-s) + grid[b+right]*s);
      }
    }
  }
  const byte = x => Math.min(255, Math.max(0, x));
  const tint = ice ? [147,161,170] : sand ? [98,68,32] : [46,35,20];
  const gloss = wet ? 100 : ice ? 138 : track.id === "meridian" ? 149 : 192;
  const value = track.id === "meridian" ? 96 : ice ? 85 : 72;
  const streaks = Float32Array.from({ length:size }, () => random()-.5);
  for (let y = 0; y < size; y++) {
    const wave = Math.sin(y*tau/size)*.13 + Math.sin(y*3*tau/size)*.046;
    for (let x = 0; x < size; x++) {
      const i = y*size+x, k = 4*i;
      const lane = (2*x/size-1)*track.halfWidth;
      const drift = Math.abs(lane+wave) - track.halfWidth*.46;
      const worn = Math.max(0, 1-Math.abs(Math.abs(drift)-.98)/.66);
      const stain = patch[i];
      const dust = Math.max(0, 1-(track.halfWidth-Math.abs(lane))/(ice ? 2.9 : 1.65) + stain*.19);
      const grit = random()-.5;
      const stone = grit>.43 ? 32 : grit<-.38 ? -21 : 0;
      const tar = Math.abs(lane+.05*stain) < .03 ? 19 : 0;
      const shade = value + stain*14 + grit*45 + stone - tar - worn*(19+streaks[x]*14);
      asphalt[k]   = byte(shade + dust*tint[0]);
      asphalt[k+1] = byte(shade + dust*tint[1] + 2);
      asphalt[k+2] = byte(shade + dust*tint[2] + 5);
      asphalt[k+3] = 255;
      // Red is height and green is perceptual roughness in MeshStandardMaterial.
      relief[k] = byte(131 + grit*113 + stone - tar + stain*16);
      relief[k+1] = byte(gloss - worn*43 + dust*26 + stain*27 + grit*45);
      relief[k+3] = 255;
    }
  }
  function tile(pixels) {
    const map = new T.DataTexture(pixels, size, size);
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.anisotropy = size === 1024 ? 16 : 8;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.needsUpdate = true;
    return map;
  }
  const map = tile(asphalt), bumpMap = tile(relief);
  map.colorSpace = T.SRGBColorSpace;
  const road = new T.MeshStandardMaterial({
    map, bumpMap, bumpScale: .012, roughnessMap: bumpMap, roughness: 1
  });
  // Blend in the scanned surface once decoded. The generated material also
  // works before it arrives and when local image loading is unavailable.
  if (typeof Image !== "undefined") {
    const scan = new Image();
    scan.crossOrigin = "anonymous";
    scan.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(scan, 0, 0, size, size);
      const pixels = ctx.getImageData(0, 0, size, size).data;
      for (let i = 0; i < pixels.length; i+=4) {
        const tone = pixels[i+1] - 101;
        for (let j=0; j<3; j++) asphalt[i+j] = byte(asphalt[i+j]+(pixels[i+j]-101)*.87);
        relief[i] = byte(relief[i]+tone*1.8);
        relief[i+1] = byte(relief[i+1]+tone*.83);
      }
      map.needsUpdate = bumpMap.needsUpdate = true;
      scene.userData.invalidate?.();
    };
    road.addEventListener("dispose", () => { scan.onload = null; });
    scan.src = new URL("../textures/aerial_asphalt_01.webp", import.meta.url).href;
  }
  const concrete = weathering(1.88);
  concrete.repeat.setScalar(2.8);
  const paint = (color, roughness = .53) => new T.MeshStandardMaterial({
    color, roughness, map: concrete, bumpMap: concrete, bumpScale: .015
  });
  return {
    road, paint,
    shoulder: paint(ice ? 0xb1bfca : sand ? 0x988061 : 0x675f57, .94),
    red: paint(track.signature ? track.colors[5] : 0xb23328),
    kerb: paint(0xf2e7d6), white: paint(0xf9f8e9, .41), lanes: paint(0xe2bc66)
  };
}

export function roadDetails(scene,track) {
  const sculpted = isMax(scene.userData.preset);
  const random=seeded(574), rails=[], drains=[], flags=[];
  const curb=new Model(), post=new Model(), grate=new Model(), scraps=new Model();
  const edge=track.halfWidth;
  const pAt=(s,offset,h)=>{
    const p=track.sample(s);
    const x = p.x+p.rx*offset, z = p.z+p.rz*offset;
    const height = sculpted ? track.heightAt?.(x,z) : track.heightAt?.(p.x,p.z);
    return [x,(height??0)+h,z,Math.atan2(p.fx,p.fz)];
  };
  // Corrugated drain covers sit just outside the kerbs.
  grate.box(0,0,0,.45,.02,1.28,0x141d20);
  for(const side of sides)grate.box(side*.208,.012,0,.038,.018,1.28,0x867f73);
  for(let j=-7;j<=7;j++)grate.box(0,.013,j*.085,.4,.017,.041,0x736e66);
  post.box(0,.31,0,.155,1.28,.137,0xece7d8);
  post.box(0,.793,0,.161,.245,.147,0x2e3034);
  post.box(0,.807,-.079,.124,.114,.023,0xff7b27);
  for(let i=0;i<11;i++){
    const x=(random()-.5)*.36,z=random()*1.44-.72,h=.014+random()*.019;
    scraps.lathe(x,0,z,[[.052,0],[.035,h],[0,h+.006]],i%2?0x625d57:0x786e63,5);
  }
  for(const sign of sides){
    for(let d=11;d<track.length-8;d+=12){
      const [x,y,z,yaw]=pAt(d,sign*(edge+1.12),.123);
      if(track.shortcut?.outline.some(p=>Math.hypot(x-p.x,z-p.z)<track.shortcut.halfWidth+5))continue;
      const [gx,gy,gz]=pAt(d,sign*(edge+.938),.111);
      if(d%48===11)drains.push([gx,gy,gz,1,1,1,yaw]);
      else rails.push([gx,gy,gz,1,1,1,yaw]);
      if(d%36===11)flags.push([x,y,z,1,1,1,yaw]);
    }
    if (sculpted) {
      const count = Math.round(track.length/3.6);
      for (let i=0; i<count; i++) {
        const s = i*track.length/count;
        const at = (u, v) => pAt(s+.036*u, sign*(edge+.65*v), .159).slice(0,3);
        curb.quad(at(0,0),at(1,0),at(1,1),at(0,1),0x665d53);
      }
    }
    // A beveled kerb edge closes the gap between the paint and the shoulder.
    const steps=Math.ceil(track.length/1.1);
    curb.surface(steps,1,(u,v)=>pAt(u*track.length,sign*(edge+.65+.052*v),.157-.063*v).slice(0,3),
      0x766c62,(_,v)=>1-.48*v);
  }
  curb.mesh(scene,finish(),false);
  repeat(scene,grate,drains,finish({roughness:.48,metalness:.56}),false);
  repeat(scene,post,flags);
  repeat(scene,scraps,rails,finish(),false);

  // Paired curved brake marks are generated once from the actual bends.
  const rubber=new Model();
  for(let s=26;s<track.length-28;s+=24+random()*33){
    const p=track.sample(s),q=track.sample(s+21), turn=p.fx*q.fz-p.fz*q.fx;
    if(Math.abs(turn)<.123)continue;
    const bias=(random()-.5)*edge*.58;
    for(const side of sides){
      const steps=23;
      rubber.surface(steps,2,(u,v)=>{
        const offset=bias+side*.95+turn*edge*.68*Math.sin(Math.PI*u)+(v-.5)*.21;
        return pAt(s-9+u*27,offset,.152).slice(0,3);
      },0x15171f);
    }
  }
  if(rubber.indices.length) {
    const mat=finish({transparent:true,depthWrite:false,opacity:.45,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const mesh=rubber.mesh(scene,mat,false);
    const color=mesh.geometry.attributes.color, alpha=[];
    for(let i=0;i<color.count;i++) {
      const u=(i%24)/23, v=Math.floor(i/24)%3;
      alpha.push(color.getX(i),color.getY(i),color.getZ(i),Math.sin(Math.PI*u)*(v===1?1:.28));
    }
    mesh.geometry.setAttribute("color",new T.Float32BufferAttribute(alpha,4));
  }
}

export function fallingLeaves(scene,theme) {
  const snow=["snow","firn"].includes(theme);
  if(!snow && theme!=="sakura")return;
  const m=new Model(),rng=seeded(579);
  m.surface(4,3,(u,v)=>[(u-.5)*.086*Math.sin(v*Math.PI),.013*Math.sin(u*Math.PI),.122*(v-.5)],snow?0xf0f6ff:0xffc7dc);
  const count=snow?400:186;
  const particles=Array.from({length:count},()=>[rng()*48,rng()*12,rng()*48,rng()*tau]);
  const mesh=new T.InstancedMesh(m.geometry(),finish(),count), dummy=new T.Object3D();
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  const wrap=(v,span)=>v-span*Math.floor(v/span);
  return (eye,time)=>{
    for(let i=0;i<count;i++){
      const [x,y,z,a]=particles[i],t=time+a;
      const px=wrap(x+time*1.03+Math.sin(t)-eye.x,48)-24;
      const pz=wrap(z+.48*Math.cos(t*1.3)-eye.z,48)-24;
      dummy.position.set(eye.x+px,eye.y+wrap(y-time*(snow?1.63:.86)-eye.y,12)-5,eye.z+pz);
      dummy.rotation.set(t*2.2,t*1.3,a);
      const dist=Math.hypot(px,pz);
      dummy.scale.setScalar((snow?.52:1)*T.MathUtils.smoothstep(dist,2,6)*(1-T.MathUtils.smoothstep(dist,19,24)));
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}
