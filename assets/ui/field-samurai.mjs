import * as T from "../vendor/three.module.js";
import { Model, finish, sides, tau } from "./model-kit.mjs?v=1";

const {sin,cos,abs,PI}=Math;
const black=0x17191f, steel=0x36404c, gold=0xd7a75c, hemp=0xd7be8f, rope=0x982d20;
const styles=[
  [0x943421,0x251e21,0xd19a65], [0x244768,0x141f2d,0xe3b77b],
  [0x516447,0x192827,0xc69361], [0x694057,0x271f31,0xe3ac7d]
];
function joint(parent,x,y,z) {
  const part=new T.Group();
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}
function oval(m,x,y,z,w,h,d,color,n=12){
  m.surface(n,8,(u,v)=>[x+w*cos(u*tau)*sin(v*PI),y+h*cos(v*PI),z+d*sin(u*tau)*sin(v*PI)],color);
}
function ring(m,y,w,d,h,color,flare=0,center=0) {
  m.surface(24,2,(u,v)=>[(w+flare*(1-v))*sin(u*tau),y+h*v,center-(d+flare*(1-v))*cos(u*tau)],color,
    (_,v)=>.67+.33*v);
}
function headModel(helmet,accent,skin,style) {
  const m=new Model();
  // Face, inset eyes, cheek plates and lacquered half-mask.
  oval(m,0,.126,-.015,.118,.153,.123,skin,22);
  oval(m,0,.073,-.057,.117,.106,.113,black,18);
  for(const side of sides) {
    const x=side*.048;
    oval(m,x,.154,-.127,.048,.023,.017,0x482a21);
    oval(m,x,.153,-.14,.031,.009,.009,0xf0d8b7);
    oval(m,x,.153,-.149,.009,.009,.004,black);
    m.rod([side*.012,.167,-.147],[side*.092,.188,-.11],.011,0x291919,.006);
    oval(m,side*.084,.097,-.109,.051,.037,.033,accent);
    m.rod([side*.013,.078,-.171],[side*.104,.043,-.14],.019,steel,.008);
    m.rod([side*.097,.121,-.109],[side*.052,-.018,-.106],.008,rope);
    m.rod([side*.052,-.018,-.106],[0,-.03,-.136],.008,rope);
    for(let k=0;k<4;k++)m.rod([side*.019,.071-.005*k,-.176],[side*.1,.054-.009*k,-.147],.004,0x292324,.001);
  }
  oval(m,0,.106,-.154,.029,.034,.034,steel);
  for(let i=0;i<5;i++)m.rod([-.032,.015+i*.019,-.154],[.032,.015+i*.019,-.154],.004,black);
  // Ribbed kabuto, flared neck lames, turned-back wings and visor.
  m.lathe(0,.169,0,[[.171,0],[.166,.061],[.133,.115],[.084,.143],[0,.158]],black,32);
  for(let i=0;i<16;i++){
    const a=i*tau/16;
    m.surface(2,9,(u,v)=>{
      const t=v*1.5,r=.175*cos(t),yaw=a+.052*(u-.5);
      return [r*sin(yaw),.178+.154*sin(t),r*cos(yaw)];
    },i%4===0?gold:steel);
  }
  m.lathe(0,.318,0,[[.046,0],[.038,.018],[.018,.024],[.01,0]],gold);
  for(let i=0;i<5;i++){
    const r=.18+i*.018;
    m.surface(26,2,(u,v)=>{
      const a=(u-.5)*4.47;
      return [(r-.024*v)*sin(a),.138-.046*i+.052*v+.04*(2*u-1)**4,(r-.024*v)*cos(a)];
    },i%2?black:accent);
    for(let k=-6;k<=6;k++){
      const a=k*.327;
      m.rod([r*sin(a),.149-.046*i,r*cos(a)],[(r-.015)*sin(a),.18-.046*i,(r-.015)*cos(a)],.005,hemp,.005,4);
    }
  }
  m.surface(22,4,(u,v)=>{
    const a=2*u-1;
    return [.18*a,.201+.024*(1-a*a)-v*.027,-.077-(.069+.076*v)*(1-a*a)];
  },black);
  for(const s of sides){
    oval(m,.168*s,.154,-.076,.052,.058,.034,accent);
    oval(m,.171*s,.155,-.111,.026,.026,.005,gold);
    m.surface(4,16,(u,v)=>{
      const width=(1-v)*.059;
      const arc=style%2===0 ? .232*sin(v*1.84) : .159*sin(v*1.28);
      return [s*(arc+width*(u-.5)),.238+v*(style%2?.222:.136)-width*(1-u),-.174+.073*v*v-.014*sin(u*PI)];
    },gold);
  }
  oval(m,0,.241,-.183,.044,.044,.015,gold,16);
  oval(m,0,.241,-.197,.028,.028,.006,accent);
  m.mesh(helmet,finish({roughness:.46,metalness:.28}));
}
function torsoModel(parent,accent,fabric) {
  const m=new Model(), rank=new Model();
  oval(m,0,.319,0,.254,.319,.147,fabric);
  ring(m,.51,.097,.1,.149,black);
  for(let j=0;j<8;j++){
    const y=.084+j*.054, w=.185+.061*sin(j*.269);
    ring(m,y,w,.159,.052,j%3?black:accent,.013);
    ring(m,y,w+.011,.171,.009,steel,.004);
    for(const side of sides)for(const dir of sides){
      for(let i=0;i<3;i++){
        const a=.245+i*.293;
        const x=(w+.011)*sin(a)*side,z=dir*.174*cos(a);
        m.rod([x-.007,y+.008,z],[x+.007,y+.047,z],.0065,j%3===2?hemp:rope,.0065,4);
      }
    }
  }
  for(let i=0;i<3;i++)ring(m,.019+i*.024,.216,.178,.023,hemp,.003);
  for(let j=0;j<8;j++)for(let k=0;k<5;k++){
    const a=j*tau/8;
    const r=.227+k*.018;
    m.surface(5,2,(u,v)=>{
      const t=a+.731*(u-.5);
      return [(r-.019*v)*sin(t),.01-k*.052+v*.051,-(r-.03-.019*v)*cos(t)];
    },k%2?accent:black);
    for(const s of sides) {
      const t=a+s*.244;
      m.rod([r*sin(t),.015-k*.052,-(r-.03)*cos(t)],[(r-.016)*sin(t),.051-k*.052,-(r-.046)*cos(t)],.005,hemp,.005,4);
    }
  }
  for(const side of sides){
    // Overlapping shoulder scales and rows of paired rivets.
    for(let i=0;i<6;i++){
      const y=.504-i*.055,x=side*(.299+i*.016);
      m.surface(8,3,(u,v)=>[x+side*(.048*sin(PI*u)-.043*v),y+.07*v,.33*(u-.5)],i%2?accent:steel);
      m.rod([x,y,-.163],[x,y,.163],.007,i===5?gold:black);
      for(let j=0;j<5;j++)m.rod([x+side*.002,y+.016,(j-2)*.064],[x+side*.064,y+.016,(j-2)*.064],.008,gold,.004,5);
    }
    m.rod([side*.148,.48,-.122],[side*.062,.538,-.122],.034,accent);
    oval(m,side*.148,.453,-.146,.025,.026,.019,gold);
    rank.surface(14,5,(u,v)=>{
      const a=(u-.5)*1.05;
      return [.257*sin(a),.22+v*.248+.032*abs(2*u-1),side*.185*cos(a)];
    },0xffffff);
    for(const sign of sides){
      m.rod([sign*.127,.252,side*.166],[sign*.127,.493,side*.166],.009,gold);
    }
    // Three-petal family emblem remains visible with any equipment color.
    for(let j=0;j<3;j++)oval(m,.039*sin(j*tau/3),.36+.039*cos(j*tau/3),side*.192,.025,.026,.006,gold);
    oval(m,0,.36,side*.195,.012,.013,.005,hemp);
  }
  m.mesh(parent,finish({roughness:.52,metalness:.24}));
  const paint=finish({roughness:.37,metalness:.44});
  const equipped=rank.mesh(parent,paint);
  equipped.visible=false;
  return {paint,equipped};
}

function limb(parent,side,accent,fabric) {
  const hip=joint(parent,side*.128,0,0), knee=joint(hip,0,-.4,0);
  const ankle=joint(knee,0,-.405,0);
  const thigh=new Model(), calf=new Model(), shoe=new Model();
  oval(thigh,0,-.201,0,.11,.264,.118,fabric);
  for(let j=0;j<4;j++)ring(thigh,-.328+j*.052,.106,.108,.044,j%2?accent:steel,.006);
  thigh.mesh(hip);
  oval(calf,0,0,-.032,.094,.101,.109,accent);
  calf.rod([0,0,0],[0,-.427,0],.085,black,.049,12);
  for(let j=-2;j<=2;j++){
    const a=j*.448;
    calf.rod([.084*sin(a),-.064,-.084*cos(a)],[.056*sin(a),-.351,-.056*cos(a)],.017,steel,.011);
  }
  for(const y of [-.12,-.27,-.325])ring(calf,y,.101+.095*y,.101+.095*y,.019,hemp);
  calf.mesh(knee);
  oval(shoe,0,-.028,-.052,.084,.066,.158,black);
  oval(shoe,0,-.077,-.061,.09,.022,.163,0x885e35);
  for(const s of sides)shoe.rod([s*.088,-.055,-.026],[0,.018,-.136],.012,hemp);
  shoe.mesh(ankle);
  const arm=joint(parent,side*.24,.458,0);
  const sleeve=new Model();
  const elbow=[side*.076,-.251,-.07], hand=[side>0?-.045:.221,-.136,side>0?-.278:-.404];
  sleeve.rod([0,0,0],elbow,.096,fabric,.075,12);
  oval(sleeve,...elbow,.083,.088,.086,steel);
  sleeve.rod(elbow,hand,.087,accent,.053,10);
  for(let i=1;i<6;i++) {
    const at=t=>elbow.map((c,k)=>c+(hand[k]-c)*t);
    sleeve.rod(at(i*.15),at(i*.15+.048),.089-i*.004,i===5?gold:black);
  }
  oval(sleeve,...hand,.061,.071,.076,0x473531);
  sleeve.mesh(arm);
  return {hip,knee,ankle,arm,side};
}

export function samurai(world,index) {
  const group=joint(world,0,0,0), pelvis=joint(group,0,.9,0), trunk=joint(pelvis,0,0,0);
  const helmet=joint(trunk,0,.568,0);
  const [accent,fabric,skin]=styles[index%styles.length];
  const {paint,equipped}=torsoModel(trunk,accent,fabric);
  headModel(helmet,accent,skin,index);
  const limbs=sides.map(s=>limb(pelvis,s,accent,fabric));
  const hands=joint(pelvis,.195,.322,-.278);
  return {group,trunk,pelvis,helmet,hands,limbs,equipped,paint,armor:null,type:null,weapon:null,
    pace:0,phase:index*.73,stance:0,headHeight:2.01};
}

export function animateSamurai(actor,other,dt,time,lowMotion) {
  const {pelvis,trunk,helmet}=actor;
  const pace=actor.pace;
  actor.stance+=(Number(!!other.crouch)-actor.stance)*(lowMotion?1:1-Math.exp(-dt*20));
  const c=actor.stance;
  actor.phase+=dt*(7+6*pace);
  const swing=sin(actor.phase)*pace, bob=lowMotion?0:abs(cos(actor.phase))*.055*pace;
  pelvis.position.y=.898-.369*c-bob;
  trunk.rotation.x=-.092-.195*c-.103*pace;
  trunk.rotation.y=lowMotion?0:swing*.125;
  helmet.rotation.x=-trunk.rotation.x+T.MathUtils.clamp(other.pitch||0,-.5,.5)*.56;
  helmet.rotation.z=lowMotion?0:sin(time*2.3)*.012;
  actor.headHeight=pelvis.position.y+1.075;
  for(const {hip,knee,ankle,arm,side} of actor.limbs){
    const phase=side*swing, lift=Math.max(0,side*cos(actor.phase))*pace*.136;
    const stride=phase*.315*(1-.43*c)+side*c*.154;
    const drop=pelvis.position.y-.098-lift;
    const bend=Math.acos(T.MathUtils.clamp(Math.hypot(drop,stride)/.805,0,1));
    hip.rotation.x=Math.atan2(stride,drop)+bend;
    knee.rotation.x=-2*bend;
    ankle.rotation.x=-hip.rotation.x-knee.rotation.x;
    arm.rotation.x=other.aim?.18:phase*.117;
  }
}

// Share geometry and fixed finishes, keeping each pose and rank color independent.
export function copySamurai(world,original,index) {
  const group=original.group.clone();
  const pairs=new Map();
  function pair(a,b) {
    pairs.set(a,b);
    a.children.forEach((child,i)=>pair(child,b.children[i]));
  }
  pair(original.group,group);
  const equipped=pairs.get(original.equipped);
  equipped.material=original.paint.clone();
  world.add(group);
  return {group,trunk:pairs.get(original.trunk),pelvis:pairs.get(original.pelvis),
    helmet:pairs.get(original.helmet),hands:pairs.get(original.hands),
    limbs:original.limbs.map(l=>({side:l.side,hip:pairs.get(l.hip),knee:pairs.get(l.knee),
      ankle:pairs.get(l.ankle),arm:pairs.get(l.arm)})),
    equipped,paint:equipped.material,armor:null,type:null,weapon:null,pace:0,phase:index*.73,stance:0,headHeight:2.01};
}
