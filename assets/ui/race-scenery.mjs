import { Model, finish, repeat, seeded, sides } from "./model-kit.mjs?v=1";
import { grove, crag } from "./groves.mjs?v=1";
import { nearShortcut } from "./touge-racing-tracks.mjs?v=29";

const steel=0xacb7bb, frame=0x303944, shadow=0x141c25, white=0xeff6ef;
function startBridge(scene,track){
  const m=new Model(), light=new Model(), w=track.halfWidth+2.3;
  for(const side of sides) {
    const x=side*w;
    m.box(x,.35,0,1.66,1.42,1.9,0x86868a);
    for (const sign of sides){
      for(const z of [-.55,.55]){
        m.rod([x+sign*.47,.7,z],[x+sign*.47,7.81,z],.094,steel);
        for(let i=0;i<6;i++)m.rod([x+sign*.47,1+i,z],[x-sign*.47,2+i,z],.044,steel);
      }
    }
    for(let n=0;n<6;n++)m.box(x,1.48+n*.84,0,1.06,.22,1.18,n%2?shadow:track.colors[6]);
    for(const y of [6.24,7.76])m.rod([-w-.65,y,side*.54],[w+.65,y,side*.54],.1,steel);
    for(let i=0;i<28;i++)m.rod([(i/14-1)*w,6.24+(i%2)*1.52,side*.54],[((i+1)/14-1)*w,7.76-(i%2)*1.52,side*.54],.053,steel);
    for(let i=0;i<5;i++)for(let j=0;j<3;j++)m.box(side*(3.65+i*.48),6.44+j*.48,0,.474,.474,1.32,(j+i)%2?shadow:white);
  }
  m.box(0,6.96,0,6.84,1.48,1.36,frame);
  for(let i=-2;i<=2;i++){
    m.box(i*1.18,6.95,-.712,.98,1.28,.172,shadow);
    for(let j=0;j<2;j++)light.surface(20,3,(u,v)=>[i*1.18+.252*v*Math.cos(u*6.283),6.64+.61*j+.252*v*Math.sin(u*6.283),-.91+.065*v*v],j?0x26ff8b:0x164437);
  }
  const p=track.sample(0);
  for (const mesh of [m.mesh(scene,finish({metalness:.43})),light.mesh(scene,finish({emissive:0x11984c}),false)]) {
    mesh.position.set(p.x,track.heightAt?.(p.x,p.z)??0,p.z);
    mesh.rotation.y=Math.atan2(p.fx,p.fz);
  }
}

function streetLamp(){
  const m=new Model();
  m.lathe(0,0,0,[[.23,-.45],[.22,.37],[.135,.6],[.079,5.64]],frame);
  let prev=[0,5.63,0];
  for(let i=1;i<=8;i++){
    const angle=i*Math.PI/16;
    const next=[1.12*(1-Math.cos(angle)),5.63+1.12*Math.sin(angle),0];
    m.rod(prev,next,.078,frame);
    prev=next;
  }
  m.box(1.45,6.76,0,1.34,.135,.48,frame);
  m.box(1.51,6.663,0,1.02,.08,.402,0xffe9ae);
  return m;
}

export function raceScenery(scene,track){
  startBridge(scene,track);
  const rnd=seeded(107), trees=[], rocks=[], poles=[], rail=new Model(), lamps=new Model();
  const urban=["meridian","night","harbor"].includes(track.theme);
  const dry=["volcano","desert"].includes(track.theme);
  const palm=["coast","puna","meridian","harbor","desert"].includes(track.theme);
  const kind=palm?"palm":track.theme==="sakura"?"sakura":["snow","firn"].includes(track.theme)?"snow":"pine";
  const ground=(x,z)=>track.heightAt?.(x,z)??0;
  const edge=(s,offset)=>{
    const p=track.sample(s),x=p.x+p.rx*offset,z=p.z+p.rz*offset;
    return [x,ground(x,z),z,Math.atan2(p.fx,p.fz)];
  };
  // Keep props out of bends, shortcut entrances and landing zones.
  const road=[];
  for(let i=0;i<track.length;i+=4) road.push(track.sample(i));
  const clear=(x,z,r)=>!scene.userData.occupied(x,z,r) && !nearShortcut(track,x,z) && !road.some(p=>(x-p.x)**2+(z-p.z)**2<(track.halfWidth+r)**2);
  const length=track.length;
  for(let i=0;i<length/8;i++) {
    const side=i%2?1:-1;
    const [x,y,z]=edge(i*8,side*(track.halfWidth+7+rnd()*32));
    if(!clear(x,z,5))continue;
    if(rnd()<(dry?.91:urban?.09:.22)){
      const size=2+rnd()*7;
      rocks.push([x,y-.18,z,size,size*(dry?.75:.42),size*.83,rnd()*6]);
    }else if(!urban || i%3===0){
      const h=5+rnd()*6;
      trees.push([x,y,z,h,h,h,rnd()*6]);
    }
  }
  const reflectors=new Model(), studs=[];
  reflectors.box(0,.025,0,.23,.05,.26,frame);
  reflectors.box(0,.062,0,.17,.027,.19,track.theme==="night"?0x81edff:0xffd985);
  for(let s=4;s<length;s+=9) {
    const p=track.sample(s);
    for(const side of sides) {
      const offset=side*(track.halfWidth-.65);
      studs.push([p.x+offset*p.rx,ground(p.x,p.z)+.154,p.z+offset*p.rz,1,1,1,Math.atan2(p.fx,p.fz)]);
    }
  }
  repeat(scene,reflectors,studs,finish({metalness:.28}),false);
  grove(scene,kind,trees);
  if (urban || track.id==="amalfi") avenue(scene,track,edge,clear,rnd);
  repeat(scene,crag(19,dry),rocks);

  for (const side of sides){
    for(let i=12;i<length-8;i+=urban?29:61){
      const [x,y,z,angle]=edge(i,side*(track.halfWidth+2.82));
      if(!clear(x,z,1.65))continue;
      poles.push([x,y,z,1,1,1,angle+(side<0?Math.PI:0)]);
      if(urban){
        const dir=side*1.51;
        const px=x+dir*Math.cos(angle), pz=z-dir*Math.sin(angle);
        lamps.box(px,y+6.59,pz,.42,.12,.42,0xffedb9);
      }
    }
    for(let s=9;s<length-9;s+=4){
      const a=track.sample(s),b=track.sample(s+10);
      const turn=a.fx*b.fz-a.fz*b.fx;
      if(!urban && (side*turn>-.031 || s%128>108))continue;
      const offset=side*(track.halfWidth+1.68);
      const [x,y,z]=edge(s,offset),[nx,ny,nz]=edge(s+4,offset);
      if(!clear(x,z,.72)||!clear(nx,nz,.72)) continue;
      rail.box(x,y+.42,z,.13,1.21,.14,frame);
      for(const h of [.54,.79]) rail.rod([x,y+h,z],[nx,ny+h,nz],.106,steel,.106,6);
      rail.box(x,y+.97,z,.17,.123,.173,side===1?0xff6434:white);
      if(Math.abs(turn)>.13 && (s-9)%16===0){
        const p=(u,v,bias=0)=>[x+a.rx*u-a.fx*bias,y+1.75+v,z+a.rz*u-a.fz*bias];
        rail.box(x,y+1.19,z,.086,1.08,.086,frame);
        rail.quad(p(-.78,-.55),p(.78,-.55),p(.78,.55),p(-.78,.55),0xffba17);
        for(const k of sides)rail.quad(p(.14*side,.49*k,.014),p(.59*side,.49*k,.014),p(.05*side,0,.014),p(-.4*side,0,.014),shadow);
      }
    }
  }
  repeat(scene,streetLamp(),poles,finish({metalness:.31}));
  if(rail.indices.length)rail.mesh(scene,finish({metalness:.46,roughness:.38}));
  if(lamps.indices.length)lamps.mesh(scene,finish({emissive:0xffbc68,emissiveIntensity:1.65}),false);
}

// One facade mesh per skyline style. Window lights have their own unlit batch.
function avenue(scene,track,edge,clear,random) {
  const masonry=track.id==="paris"||track.id==="amalfi";
  const night=track.theme==="night";
  const lots=[[],[],[]], occupied=[];
  for(let s=48;s<track.length;s+=31){
    const side=random()>.5?1:-1;
    const [x,y,z,yaw]=edge(s,side*(track.halfWidth+21+13*random()));
    if(!clear(x,z,15)||occupied.some(([a,b])=>(x-a)**2+(z-b)**2<23**2))continue;
    occupied.push([x,z]);
    const i=Math.floor(random()*3);
    lots[i].push([x,y-.8,z,1,.91+.21*random(),1,yaw+(side<0?Math.PI:0)]);
  }
  for(let i=0;i<3;i++){
    if(!lots[i].length)continue;
    const wall=new Model(), lights=new Model();
    const floors=masonry?4+i:6+5*i, h=floors*3.24+1;
    const tint=masonry?[0xcab59e,0xe7c89e,0xb39f8a][i]:[0x31415a,0x535d71,0x495668][i];
    wall.box(0,h/2,0,16,h,13,tint);
    wall.box(0,h+.27,0,16.6,.55,13.6,steel);
    if(masonry) {
      for(const sign of sides){
        wall.quad([-8.34,h,sign*6.8],[8.34,h,sign*6.8],[7.3,h+3.6,0],[-7.3,h+3.6,0],track.id==="paris"?0x384451:0xa35a3c);
        wall.quad([8*sign,h,-6.5],[8*sign,h,6.5],[7.3*sign,h+3.6,0],[7.3*sign,h+3.6,0],tint);
        wall.box(4.7*sign,h+2,1,1.37,4.4,1.23,tint);
      }
    }else{
      wall.box(1,h+1.25,1,7,2.65,6,frame);
      wall.rod([0,h,0],[0,h+6,0],.131,steel,.033);
    }
    for(let n=0;n<floors;n++){
      const y=2.47+n*3.24;
      wall.box(0,y-1.26,0,16.21,.21,13.26,masonry?0x9d8a74:steel);
      for(const sign of sides)for(const axis of [0,1]){
        const count=axis?5:6, extent=axis?13:16;
        for(let j=0;j<count;j++){
          const offset=((j+.5)/count-.5)*extent;
          const glass=night&&random()<.49?lights:wall;
          const color=glass===lights?(random()>.28?0xffc982:0xb4d7ee):0x24374d;
          const w=masonry?.72:1.19;
          const point=(u,v)=>axis?[sign*8.03,y+v,offset+u]:[offset+u,y+v,sign*6.53];
          glass.quad(point(-w,-1),point(w,-1),point(w,1),point(-w,1),color);
          if(masonry) wall.box(axis?sign*8.15:offset,y-.98,axis?offset:sign*6.65,axis?.36:1.8,.125,axis?1.8:.36,steel);
        }
      }
    }
    repeat(scene,wall,lots[i],finish({roughness:masonry?.84:.36,metalness:masonry?.04:.32}));
    if(lights.indices.length)repeat(scene,lights,lots[i],finish({emissive:0xffc383,emissiveIntensity:.76}),false);
  }
}
