import * as T from "../vendor/three.module.js";
import { Model, finish, repeat, seeded, sides, tau } from "./model-kit.mjs?v=1";

export function roadDetails(scene,track) {
  const random=seeded(574), rails=[], drains=[], flags=[];
  const curb=new Model(), post=new Model(), grate=new Model(), scraps=new Model();
  const edge=track.halfWidth;
  const pAt=(s,offset,h)=>{
    const p=track.sample(s);
    return [p.x+p.rx*offset,(track.heightAt?.(p.x,p.z)??0)+h,p.z+p.rz*offset,Math.atan2(p.fx,p.fz)];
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
