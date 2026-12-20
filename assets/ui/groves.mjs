import { Model, repeat, seeded, tau } from "./model-kit.mjs?v=1";
import { woodlandBatches } from "./woodland.mjs?v=1";
const {sin,cos,abs,pow,PI} = Math;

// Normalized, deterministic tree models. Model axes are never tied to the camera.
function pine(snow) {
  const m=new Model(), rand=seeded(71);
  m.rod([0,-.04,0],[0,1.01,0],.036,0x614637,.004,9);
  for(let i=0;i<39;i++){
    const f=i/39, a=i*2.4, x=cos(a), z=sin(a), y=.29+.69*f;
    const span=(.242-.22*f)*(.73+.46*rand());
    const tip=[x*span,y-.07*(1-f),z*span];
    if(i<14)m.rod([0,y,0],tip,.008,0x554238,.001,4);
    const tint=snow && i%3!==0 ? 0xe1e9ed : [0x234736,0x3c593f,0x54704a,0x325644][i%4];
    // Split fans into asymmetric sprays on either side of the bough.
    for(const side of [-1,1]) {
      m.surface(7,1,(u,v)=>{
        const w=side*span*v*(1-u)*(.27+.41*rand());
        const r=span*(u+.13*v);
        return [x*r+z*w,y+.069*(1-u)-.088*sin(2*u)*(1-f)-abs(w)*.71,z*r-x*w];
      },tint,(u,v)=>.54+.52*u+.12*v);
    }
  }
  return m;
}

function bamboo() {
  const m=new Model(), rand=seeded(931);
  for(let i=0;i<3;i++){
    const x=i===0?0:(i===1?.043:-.03),z=i*.022,h=1-.105*i;
    const joint=t=>[x*(1+t),h*t,z*(1+t*.5)];
    m.rod(joint(-.06),joint(1),.013,0x72834a,.005,7);
    for(let j=1;j<=11;j++)m.rod(joint(j/12),joint(j/12+.006),.014-.0006*j,0x474f2b,.014-.0006*j,6);
    for(let k=0;k<7;k++){
      const a=k*2.39+i, root=joint(.56+k*.069),dx=cos(a),dz=sin(a),r=.085+.107*rand();
      const twig=t=>[root[0]+dx*r*t,root[1]+.066*sin(2.75*t),root[2]+dz*r*t];
      m.rod(root,twig(.8),.003,0x627442,.001,4);
      for(let l=0;l<9;l++){
        const [px,py,pz]=twig(l/10), angle=a+(l%2?1:-1)*rand()*1.35;
        m.surface(2,2,(u,v)=>{
          const b=(u-.5)*.027*sin(v*PI);
          return [px+cos(angle)*v*.092+sin(angle)*b,py+.018*sin(v*PI)-.059*v*v-abs(b)*.7,pz+sin(angle)*v*.092-cos(angle)*b];
        },[0x64803e,0x99ac54,0x446631][l%3]);
      }
    }
  }
  return m;
}

function palm() {
  const m=new Model();
  const base=t=>[.145*t*t,t,0];
  for(let i=0;i<19;i++)m.rod(base(i/20-.05),base(i/20+.006),.027, i%2?0x785340:0x896346,.022,7);
  for(let i=0;i<14;i++){
    const a=i*2.4,x=cos(a),z=sin(a),r=.39-.009*i;
    for(const side of [-1,1])m.surface(28,1,(u,v)=>{
      const w=v*side*(.04+.016*(Math.round(u*28)%2))*sin(PI*u);
      return [.145+x*r*u+w*z,.9+.109*sin(u*PI)+(.027*i-.27)*u*u-abs(w),z*r*u-w*x];
    },i%3?0x4c723d:0x7a913f);
  }
  return m;
}

function blossom(){
  const m=new Model(),rand=seeded(445);
  m.rod([0,-.04,0],[.036,.47,0],.062,0x483130,.031,9);
  for(let i=0;i<10;i++){
    const a=i*2.4,x=cos(a),z=sin(a),r=.28-.022*i,y=.48+i*.04;
    const start=[x*r,y,z*r];
    m.rod([.027,.285+.015*i,0],start,.025,0x492f31,.009);
    for(let j=0;j<4;j++){
      const b=j*2.4+i,px=start[0]+.128*cos(b),py=y+rand()*.129,pz=start[2]+.128*sin(b);
      m.rod(start,[px,py,pz],.008,0x663f3e,.002,4);
      m.surface(8,5,(u,v)=>{
        const size=.151*(.72+.46*rand())*sin(PI*v);
        return [px+cos(tau*u)*size,py+.113*cos(PI*v),pz+sin(tau*u)*size];
      },[0xffd5d8,0xf1a4b3,0xe991a3,0xffc5ce][j],(_,v)=>1.15-v*.65);
    }
  }
  return m;
}

export function grove(parent,kind,points) {
  if(!points.length)return;
  // Local batches keep groves behind the camera out of the render list.
  const cells=new Map();
  for (const p of points) {
    const key=Math.floor(p[0]/155)+":"+Math.floor(p[2]/155);
    if(!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(p);
  }
  const preset=parent.userData.preset;
  if(preset==="max" || preset==="ultramax")return woodlandBatches(parent,kind,cells);
  const tree=kind==="bamboo"?bamboo():kind==="sakura"?blossom():kind==="palm"?palm():pine(kind==="snow");
  let first;
  for(const batch of cells.values()){
    if(!first) first=repeat(parent,tree,batch);
    else {
      const copy=repeat(parent,{geometry:()=>first.geometry},batch,first.material);
      copy.receiveShadow=true;
    }
  }
}

// Reuse the same local batches for avenues, windbreaks and outlying trees.
// The course's clearance check excludes all road ribbons, shortcuts and lots.
export function scenicTrees(scene,track,trees,clear,edge) {
  const fine=scene.userData.preset==="ultramax", rng=seeded(1227);
  const grove=["sakura","forest","firn","highland","snow","castle"].includes(track.theme);
  const coast=["puna","coast","harbor"].includes(track.theme);
  if(!grove && !coast)return;
  const add=(x,y,z,h)=>{
    if(!clear(x,z,Math.max(5,h*.43)))return;
    if(trees.some(p=>(p[0]-x)**2+(p[2]-z)**2<20))return;
    const width=h*(.79+rng()*.33);
    trees.push([x,y-.12,z,width,h,width,tau*rng()]);
  };
  for(let d=17;d<track.length;d+=grove?11:24){
    const side=sin(d*.012)>0?1:-1;
    const [x,y,z]=edge(d,side*(track.halfWidth+7+.89*rng()));
    add(x,y,z,6.8+rng()*3.1);
    if(!grove || rng()>.44)continue;
    const base=track.halfWidth+34+rng()*35;
    for(let k=0;k<(fine?5:3);k++){
      const [px,py,pz]=edge(d+25*rng(),-side*(base+24*rng()));
      add(px,py,pz,8+8*rng());
    }
  }
}

export function crag(seed,desert=false) {
  const m=new Model(), rand=seeded(seed);
  const tint=desert?0xb37655:0x736d62;
  for(let i=0;i<5;i++){
    const x=i===0?0:.33*cos(i*2.4),z=i===0?0:.32*sin(i*2.4),w=i===0?.49:.19+rand()*.095;
    const h=i===0?1:.29+rand()*.43, dx=.07*(rand()-.5);
    m.surface(19,9,(u,v)=>{
      const a=tau*u;
      const r=w*pow(Math.max(0,1-v**4),.35)*(.92+.086*sin(a*4+i)+.072*cos(9*a+v*3)+.06*sin(39*v));
      return [x+dx*v+r*cos(a),h*(1.16*v-.16)+r*.16*sin(3*a+v),z+r*sin(a)];
    },tint,(u,v)=>.52+v*.53+.19*rand()+.1*cos(21*v));
  }
  return m;
}
