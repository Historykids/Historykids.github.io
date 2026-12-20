import * as T from "../vendor/three.module.js";
import {Model, finish, seeded, tau} from "./model-kit.mjs?v=1";
import {surfaceScan} from "./woodland.mjs?v=1";
const {sin,cos,PI,floor}=Math;

// Project the scans at a constant world scale for both the hilly terrain and
// the classic course's single ground box. Keep the existing relief and colors
// until an image loads, including in offline or blocked-image browsers.
export function terrainFinish(mesh,track,preset) {
  const snow=["firn","snow"].includes(track.theme);
  const urban=["night","meridian","harbor"].includes(track.theme);
  const gravel=["desert","volcano","puna"].includes(track.theme);
  const name=snow?"snow_03":urban?"concrete_pavement_02":gravel?"gravel_floor_04":"leafy_grass";
  const scale=urban?3.6:gravel?4.5:3.2;
  const {geometry,material}=mesh, p=geometry.attributes.position;
  const uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    uv[2*i]=p.getX(i)/scale;
    uv[2*i+1]=p.getZ(i)/scale;
  }
  geometry.setAttribute("uv",new T.BufferAttribute(uv,2));
  mesh.receiveShadow=true;
  const tint=new T.Color(track.colors[2]);
  const mean=snow?[.34,.33,.31]:urban?[.24,.20,.16]:gravel?[.27,.18,.12]:[.31,.23,.1];
  // Retain the course palette while moving snow lines toward a cool white.
  if(snow)tint.lerp(new T.Color(0xe3effa),.57);
  const rgb=tint.toArray().map((x,i)=>x/mean[i]);
  const bump=(preset==="ultramax"?.042:.026)*(urban?.45:snow?1.5:1);
  surfaceScan(material,name,rgb,bump,()=>mesh.parent?.userData.invalidate?.());
}

// Long-range grass stays in the existing single instanced draw. Taper each
// blade through a curved midrib so it also holds up at first-person height.
export function fieldTufts(preset){
  const m=new Model(), rng=seeded(775);
  for(let i=0;i<(preset==="ultramax"?8:5);i++){
    const a=i*2.4, x=cos(a), z=sin(a);
    const h=.42+.48*rng(), r=.17*rng(), bend=.09+.25*rng(), w=.015+.016*rng();
    const k=m.positions.length/3;
    for(const [t,side] of [[0,-1],[0,1],[.58,-1],[.58,1],[1,0]]){
      const along=r+t*t*bend, width=w*side*(1-.58*t);
      m.point([along*x-z*width,h*t-.052,along*z+x*width],i%2?0xfff0b0:0xeafaec,.29+t*1.28);
    }
    m.indices.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
  }
  return m.geometry();
}

function tuft(colors,seed,stalks=0){
  const rng=seeded(seed), m=new Model();
  for(let i=0;i<22;i++){
    const a=i*2.4, x=cos(a), z=sin(a), r=.27*rng();
    const width=.011+.016*rng(), length=.17+rng()*.31, bow=.05+.26*rng();
    m.surface(1,3,(u,v)=>{
      const t=r+v*v*bow, blade=(2*u-1)*width*(1.015-v);
      return [x*t-z*blade,v*length-.111*bow*v**3-.032,z*t+x*blade];
    },colors[i%colors.length],(_,v)=>.26+.96*v);
  }
  for(let i=0;i<stalks;i++){
    const x=rng()*.39-.19,z=rng()*.39-.19,h=.41+rng()*.25;
    m.rod([x,0,z],[x+.08,h,z],.005,colors[0],.003,3);
    m.rod([x+.072,h-.065,z],[x+.1,h+.076,z],.009,0xd8be72,.001,4);
    for(let j=0;j<5;j++){
      const a=j*2.4,base=h-.065+.019*j;
      m.rod([x+.072+j*.004,base,z],[x+.083+j*.004+.015*cos(a),base+.04,z+.015*sin(a)],.006,0xdfc68b,.001,3);
    }
  }
  return m;
}
function flowering(petal){
  const m=new Model();
  for(let i=0;i<4;i++){
    const x=.24*sin(4*i),z=.19*cos(4*i),h=.22+.036*i;
    m.rod([x*.55,0,z*.55],[x,h,z],.007,0x536935,.004,4);
    for(let k=0;k<6;k++){
      const a=tau*k/6,dx=cos(a),dz=sin(a);
      m.surface(1,2,(u,v)=>{
        const width=(u-.5)*.036*sin(v*2.9);
        return [x+.052*dx*v-width*dz,h+.017*v*v+.012*sin(k)*v,z+.052*dz*v+width*dx];
      },petal);
    }
    m.lathe(x,h,z,[[.019,0],[.013,.017],[0,.02]],0xedac37,6);
  }
  return m;
}
function fern(){
  const m=new Model();
  for(let i=0;i<6;i++){
    const a=i*2.4,x=cos(a),z=sin(a),r=.32+i*.036;
    const p=(t,w=0)=>[r*t*x-z*w, .44*sin(2.8*t)+.07*t,r*t*z+x*w];
    for(let j=0;j<8;j++){
      const f=j/8;
      m.rod(p(f),p(f+.125),.006,0x708339,.004,3);
      for(const side of [-1,1]){
        const w=side*(1-f)*.108;
        m.quad(p(f),p(f+.027,w*.7),p(f+.15,w),p(f+.085),j%2?0x508144:0x789849);
      }
    }
  }
  return m;
}
function litter(petal){
  const m=new Model(), rng=seeded(471);
  for(let i=0;i<12;i++){
    const x=rng()-.5,z=rng()-.5,a=rng()*tau;
    const color=petal?(i%2?0xffc4ce:0xffeedf):[0xb48046,0x634427,0xbaad63][i%3];
    m.surface(2,3,(u,v)=>{
      const w=.042*(2*u-1)*sin(v*PI),l=v*(petal?.079:.157);
      return [x+w*cos(a)+l*sin(a),.008+.013*sin(PI*v)+.009*absEdge(u),z+l*cos(a)-w*sin(a)];
    },color);
  }
  return m;
}
function absEdge(u){return Math.abs(2*u-1)}
function stones(snow) {
  const m=new Model(), rng=seeded(25);
  for(let i=0;i<7;i++){
    const x=rng()-.5,z=rng()-.5,r=.019+rng()*.077;
    m.surface(6,3,(u,v)=>[x+r*cos(u*tau)*sin(2.3*v),r*.58*cos(v*2.3),z+r*.71*sin(u*tau)*sin(v*2.3)],
      snow?0xc5d2d9:[0x806b53,0x4f4a45,0xac9981][i%3]);
  }
  return m;
}

// Retain compact placements in world cells. Only copy nearby cells into a
// bounded set of GPU buffers, and only after the camera travels several metres.
export function groundCover(parent,theme,lowMotion) {
  const cells=new Map(), batches=new Map(), wind=parent.userData.foliageWind ?? {value:0};
  const fine=parent.userData.preset==="ultramax", detailed=fine || parent.userData.preset==="max";
  const dry=["desert","volcano","puna"].includes(theme);
  const snow=theme==="snow"||theme==="firn";
  const plants=[
    ()=>tuft(dry||snow?[0x9b793c,0xc1a762,0x876738]:[0x708437,0x4a6b30,0x94a944],54),
    ()=>tuft([0x948341,0xbfab60,0x6b762d],72,4),
    ()=>flowering(theme==="sakura"?0xffacc8:0xfff1ce),
    ()=>flowering(0xf2b532), fern, ()=>litter(theme==="sakura"), ()=>stones(snow)
  ];
  const key=(x,z)=>x*4096+z;
  function put(type,x,y,z,scale,angle,stretch=1){
    const id=key(floor(x/12),floor(z/12));
    let cell=cells.get(id);
    if(!cell)cells.set(id,cell=[]);
    cell.push(type,x,y,z,scale*cos(angle),scale*sin(angle),scale*stretch);
    if(batches.has(type))return;
    const mat=finish({roughness:.98});
    const radius=type===0?32:type===1?39:26;
    if(detailed)mat.customProgramCacheKey=()=>"ground-cover-tones";
    mat.onBeforeCompile=shader=>{
      shader.uniforms.breeze=wind;
      shader.uniforms.rangeLimit={value:radius};
      shader.vertexShader="uniform float breeze; uniform float rangeLimit;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec2 rootXZ=instanceMatrix[3].xz;
        float fade=1.-smoothstep(rangeLimit*.64,rangeLimit,length(rootXZ-cameraPosition.xz));
        float wave=breeze+dot(rootXZ,vec2(.32,.51));
        transformed.x += .19*position.y*position.y*(sin(wave)+.43*sin(2.17*wave));
        transformed *= fade;
      `);
      if(detailed)shader.vertexShader=shader.vertexShader.replace("#include <color_vertex>",`
        #include <color_vertex>
        vec2 soilXZ=instanceMatrix[3].xz;
        float warmth=sin(soilXZ.x*.37+sin(soilXZ.y*.59))*.5+cos(soilXZ.y*.8)*.35;
        vColor.rgb *= vec3(.91+.26*warmth,.91+.096*warmth,.84-.14*warmth);
      `);
    };
    const capacity=[3100,860,420,420,370,900,1650][type];
    const mesh=new T.InstancedMesh(plants[type]().geometry(),mat,capacity);
    mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.receiveShadow=true;
    parent.add(mesh);
    batches.set(type,{mesh,maxDist:(radius+6)**2,capacity});
  }
  let lastX=Infinity,lastZ=Infinity;
  const matrix=new T.Matrix4();
  function update(eye,elapsed) {
    wind.value=lowMotion?0:elapsed*1.61;
    if((eye.x-lastX)**2+(eye.z-lastZ)**2<25)return;
    lastX=eye.x;lastZ=eye.z;
    for(const {mesh} of batches.values())mesh.count=0;
    const cx=floor(eye.x/12),cz=floor(eye.z/12);
    // Nearest cells get priority in a dense patch.
    for(let ring=0;ring<=4;ring++)for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
      if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue;
      const cell=cells.get(key(cx+i,cz+j));
      if(!cell)continue;
      for(let n=0;n<cell.length;n+=7){
        const {mesh,maxDist,capacity}=batches.get(cell[n]);
        const x=cell[n+1],z=cell[n+3];
        if(mesh.count===capacity || (eye.x-x)**2+(eye.z-z)**2>maxDist)continue;
        const c=cell[n+4],s=cell[n+5];
        matrix.set(c,0,s,x, 0,cell[n+6],0,cell[n+2], -s,0,c,z, 0,0,0,1);
        mesh.setMatrixAt(mesh.count++,matrix);
      }
    }
    for(const {mesh} of batches.values()){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  return {put,update};
}

export function fieldFloor(region,stage,ground,river,path,lowMotion){
  const cover=groundCover(region,stage.id,lowMotion),rand=seeded(stage.seed);
  const add=(type,x,z,size,s=1)=>cover.put(type,x,ground(x,z,false,stage),z,size,rand()*tau,s);
  for(let i=0;i<stage.size*stage.size*.34;i++){
    const x=(rand()-.5)*stage.size,z=(rand()-.5)*stage.size;
    const edge=Math.abs(x-river(z,stage)), trail=path(x,z,stage);
    if(edge<10.2) continue;
    if(trail<3.3) {
      if(rand()<.36)add(rand()<.83?6:5,x,z,.4+rand()*.54);
      continue;
    }
    const sun=sin(x*.28+cos(z*.25))+sin(z*.36+x*.11);
    add(sun>1.2?1:0,x,z,.49+rand()*.67);
    if(rand()<.18)add(rand()<.5?2:3,x+.15,z,.66+rand()*.73);
    if(sun>0)add(0,x+rand()*.73,z-rand()*.63,.77+rand()*.58);
  }
  for(const {x,z} of stage.trees){
    for(let k=0;k<12;k++){
      const a=k*2.4,r=.47+rand()*2.4;
      add(k%3===0?4:5,x+cos(a)*r,z+sin(a)*r,.54+rand()*.99);
    }
  }
  for(let i=0;i<stage.size*6;i++){
    const z=(rand()-.5)*stage.size;
    if(stage.bridges.some(at=>Math.abs(at-z)<4.2))continue;
    const x=river(z,stage)+(i%2?1:-1)*(8+rand()*5);
    const y=ground(x,z,false,stage);
    if(y>-.52 && y<.63)cover.put(i%3?1:6,x,y,z,.93+rand()*.55,rand()*tau,i%3?1.5:1);
  }
  return cover;
}

export function verge(scene,track,lowMotion,online=false){
  const cover=groundCover(scene,track.theme,lowMotion),rand=seeded(842);
  const fine=!online && scene.userData.preset==="ultramax";
  const dense=fine || (!online && scene.userData.preset==="max");
  const dry=["desert","volcano","snow","firn","puna"].includes(track.theme);
  const urban=["night","meridian","harbor"].includes(track.theme);
  for(let d=0;d<track.length;d+=fine?.38:dense?.5:.65){
    const p=track.sample(d);
    for(const side of [-1,1])for(let j=0;j<5;j++){
      const lane=side*(track.halfWidth+1.45+rand()*(j===0?.86:3.8*j));
      const x=p.x+p.rx*lane,z=p.z+p.rz*lane;
      if(track.terrain?.roadAt?.(x,z)?.error<(track.halfWidth+1.32)**2)continue;
      const y=track.manualDrive ? track.heightAt(x,z)-.116 : 0;
      const f=rand();
      const type=j===0||f<(dry?.7:urban?.54:.14)?6:f<.25?5:f<.34?2:f<.41?3:f<.77?0:1;
      cover.put(type,x,y,z,.63+rand()*1.1,tau*rand(),online?.16:dry?.54:1);
      if(track.theme==="sakura" && j===1)cover.put(5,x,y,z,1.36,rand()*tau);
    }
  }
  return cover;
}
