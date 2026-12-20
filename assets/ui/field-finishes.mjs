import * as T from "../vendor/three.module.js";
import { Model, finish, sides, tau } from "./model-kit.mjs?v=1";

// Lacquer, inlay, silk, number of petals. These are purely visual variants.
const liveries = {
  tanegashima: [0x8f3920,0xffc364,0x302332,5],
  pocket:      [0x21575a,0xbcd9db,0x213449,3],
  long:        [0x222f53,0xf0c675,0x924035,6],
  thunder:     [0x411722,0xcc8454,0xcc3123,8],
  volley:      [0x385544,0xf7dfa0,0x7f4a35,4],
  uchigatana:  [0x1d2840,0xf2ba57,0x9e2720,5],
  wakizashi:   [0x366050,0xd8efee,0x244136,4],
  nodachi:     [0x752621,0xe9b65c,0x2c2226,8],
  tachi:       [0x56426a,0xffd879,0x5c3857,6],
  kodachi:     [0x263e57,0xcdd9ec,0x305d9b,3]
};
const {sin,cos,PI}=Math;
const iron=0x263344, linen=0xffedc7;

function blossom(m,center,r,petals,tint,axis=0) {
  const at=(x,y)=>axis===0?[center[0]+x,center[1]+y,center[2]]:[center[0],center[1]+x,center[2]+y];
  for(let i=0;i<petals;i++) {
    const a=tau*i/petals;
    const p=(x,y)=>at(r*(x*cos(a)-y*sin(a)),r*(x*sin(a)+y*cos(a)));
    const w=1.48/petals;
    m.quad(p(.12,0),p(.66,w),p(1,0),p(.66,-w),tint);
  }
}

function crescent(base,metal,palette,size,fine,craft) {
  const [lacquer,inlay,silk,petals]=palette;
  const n=craft?.fine?208:craft?128:fine?80:18;
  // Layered ribbons with a wavy silver boundary and a tinted reflected strip.
  const facets=craft?[0x465362,0xe6f6ff,0x3d536b,0xc4dae5,0xf8faff,0x7898b5,0xf0fbff]:[0x697f98,0xacc7db,0xffffff,0xdceeff];
  for(const side of sides){
    const edge=(u,i)=>{
      const tip=Math.max(0,(u-.9)*10);
      const w=.034*(1-.28*u)*(1-tip*tip);
      const wave=.47+.075*sin(35*u)+.028*sin(101*u);
      const ridge=craft?wave+.009*sin(246*u)+.014*sin(93*u):wave;
      const x=craft?[-1,-.72,-.59,-.51,ridge,ridge+.062,.91,1]:[-1,-.62,wave,wave+.073,1];
      const y=craft?[.003,.010,.007,.010,.007,.006,.002,.0001]:[.003,.011,.008,.007,.0001];
      return [.079*u*u+w*x[i],side*y[i]*(1-tip),-.72*size*u];
    };
    for(let i=0;i<facets.length;i++)metal.surface(n,1,(u,v)=>edge(u,i+v),
      facets[i],(u,v)=>.84+.16*v+.08*cos(18*u));
  }
  metal.surface(n,1,(u,v)=>[.079*u*u-.034*(1-.28*u)*(1-Math.max(0,u*10-9)**2),
    (v-.5)*.006*(1-Math.max(0,u*10-9)),-.72*size*u],0x596572);
  // Scalloped rosette, enamel rim and repeating interwoven silk bands.
  const rim=(u,r,z)=>{
    const a=u*tau,w=r*(.96+.065*cos(petals*a));
    return [w*cos(a),w*sin(a),z];
  };
  const count=fine?96:32;
  for(const s of sides) {
    const z=.016+s*.007;
    base.surface(count,1,(u,v)=>rim(u,.069*v,z),lacquer);
    metal.surface(count,1,(u,v)=>rim(u,.065+.006*v,z+s*.0005),inlay);
    if(craft)for(let j=0;j<petals;j++){
      for(const dir of sides)metal.surface(24,1,(u,v)=>{
        const a=PI*1.77*u;
        return rim((j+dir*(.35+.12*sin(a)))/petals,.043+.015*cos(a)+.0015*v,z+s*.001);
      },inlay);
    }
    if(fine)for(let j=0;j<petals;j++)
      blossom(metal,rim(j/petals,.049,z+s*.001),.011,5,inlay);
  }
  metal.surface(count,1,(u,v)=>rim(u,.071,.009+.014*v),inlay);
  metal.rod([0,0,.01],[0,0,-.033],.038,inlay,.032,12);
  base.rod([0,0,.022],[0,0,.219],.028,linen,.024,12);
  for(const s of sides)base.surface(fine?98:38,1,(u,v)=>{
    const angle=s*tau*7*u+v*1.87;
    const r=.031-.004*u+.0015*sin(14*tau*u+s*PI/2);
    return [r*cos(angle),r*sin(angle),.028+.18*u];
  },silk);
  for(const z of [.024,.206])metal.rod([0,0,z],[0,0,z+.013],.033,inlay,.032,16);
  metal.rod([0,0,.219],[0,0,.223],.032,inlay,0,16);
}

function scroll(base,metal,palette,size,fine,craft) {
  const [lacquer,inlay,silk,petals]=palette;
  const length=.74*size, radius=petals===8?.052:.036;
  const segments=craft?.fine?56:fine?32:12;
  // Swept lacquer with a gently changing cross section and baked grain.
  const shell=(u,v,offset=0)=>{
    const angle=tau*v;
    const w=.051+.012*sin(PI*u)-.022*u+offset;
    return [w*cos(angle),-.052+.026*u-.022*cos(PI*u)+w*sin(angle),.163-u*(.163+length*.72)];
  };
  base.surface(fine?48:10,segments,shell,lacquer,(u,v)=>
    .94+.17*sin(v*tau*11+sin(u*18)+2*cos(u*6))+.1*sin(v*19*tau+u*8));
  for(const u of [0,1])base.surface(segments,1,(v,k)=>{
    const p=shell(u,v);
    return [p[0]*k,shell(u,0)[1]+(p[1]-shell(u,0)[1])*k,p[2]];
  },silk);
  const band=(u,d,tint)=>metal.surface(segments,1,(a,t)=>shell(u+t*d,a,.0023),tint);
  for(const u of [.005,.31,.66,.931]){
    band(u,.031,inlay);
    if(fine)band(u+.042,.006,inlay);
  }
  metal.rod([0,.019,.083],[0,.019,-length],radius*1.06,craft?0x485564:iron,radius,segments);
  for(const f of [.04,.29,.78,.965]){
    const r=radius*(1.17-.055*f);
    metal.rod([0,.019,-f*length],[0,.019,-(f+.031)*length],r,inlay,r,segments);
    if(fine)metal.rod([0,.019,-(f-.014)*length],[0,.019,-(f-.007)*length],r,inlay,r,segments);
  }
  metal.rod([0,.019,-length],[0,.019,-length-.001],radius*1.09,iron,0,segments);
  metal.rod([0,.019,.083],[0,.019,.087],radius*1.07,inlay,0,segments);
  for(const s of sides){
    const line=(v,u)=>{
      const a=PI*.5+s*(.41+.17*sin(tau*petals*u)+v*.082);
      const r=radius*(1.075-.06*u);
      return [r*cos(a),.019+r*sin(a),-u*length];
    };
    metal.surface(1,fine?80:28,line,inlay);
    if(!fine)continue;
    for(let j=0;j<3;j++){
      const u=.4+j*.081, p=shell(u,s<0?.5:0,.002);
      blossom(metal,p,.023,petals,inlay,1);
    }
    for(let j=0;j<3;j++)
      metal.surface(36,1,(u,v)=>shell(.058+.252*u,.25+s*(.087+.033*j+.009*v+.014*sin(17*u)),.001),inlay);
  }
  blossom(metal,[0,.019,.088],radius*.83,petals,lacquer);
  if(craft) matchlock(metal,length,radius,inlay,petals,craft.fine);

}

function glove(base,metal,palette,curved,fine) {
  const [lacquer,inlay,silk]=palette;
  const oval=(x,y,z,w,h,d,tint)=>base.surface(fine?16:8,fine?10:5,
    (u,v)=>[x+w*cos(u*tau)*sin(PI*v),y+h*cos(v*PI),z+d*sin(u*tau)*sin(PI*v)],tint);
  oval(.019,-.041,.093,.052,.055,.079,0x473330);
  for(let i=0;i<4;i++)oval(-.019,-.017,.051+i*.028,.029,.039,.017,0x5f4336);
  oval(.064,-.141,.218,.074,.084,.132,silk);
  const p=u=>[.028+.055*u,-.077-.1*u,.121+.168*u];
  for(let i=0;i<5;i++){
    base.rod(p(i/5),p((i+1)/5),.067+i*.004,i%2?iron:lacquer,.071+i*.004,16);
    metal.rod(p(i/5),p(i/5+.024),.068+i*.004,inlay,.069+i*.004,16);
  }
  if(!curved){
    oval(-.047,-.066,-.28,.056,.049,.083,0x392b29);
    for(let j=0;j<4;j++)oval(-.056,-.027,-.331+j*.031,.023,.048,.018,0x62463b);
  }
}

// Inlaid matchlock plate, pan, notched sights and retained screws.
function matchlock(m,length,r,inlay,petals,fine){
  const steel=0x424952, brass=0xa77439, top=.019+r*1.06;
  const post=(x,y,z,w,h,d,tint)=>m.box(x,y,z,w,h,d,tint);
  post(0,top,-length*.915,.019,.009,.04,steel);
  post(0,top+.011,-length*.92,.006,.018,.022,inlay);
  post(0,top,-length*.376,.051,.012,.027,steel);
  for(const side of sides) {
    post(side*.017,top+.012,-length*.376,.014,.018,.022,brass);
    post(side*.017,top+.021,-length*.376,.014,.001,.022,inlay);
    const x=side*(r+.01);
    post(x,-.002,-.155,.022,.046,.164,brass);
    post(x*1.16,-.002,-.155,.011,.036,.144,steel);
    for(let i=0;i<3;i++){
      const z=-.208+i*.052;
      m.rod([x*1.16,0,z],[x*1.34,0,z],.011,inlay,.008,10);
      m.rod([x*1.34,0,z],[x*1.36,0,z],.008,brass,0,10);
      post(x*1.365,0,z,.002,.002,.012,iron);
    }
    if(fine)for(let i=0;i<7;i++){
      const z=-length*(.45+i*.043);
      const a=.885+.12*sin(i*2.4), rad=r*1.054;
      blossom(m,[side*rad*sin(a),.019+rad*cos(a),z],.004,petals,inlay,1);
    }
  }
  const x=r+.012;
  post(x,.025,-.192,.034,.024,.053,inlay);
  m.surface(32,8,(u,v)=>{
    const a=v*tau;
    return [x+.007*cos(a),.022+.049*sin(PI*u)+.009*sin(a),-.103-.089*u];
  },brass);
  post(x,.045,-.19,.017,.015,.041,iron);
  const turns=fine?52:20;
  for(const dir of sides)m.surface(turns,6,(u,v)=>{
    const a=v*tau;
    return [x+.009*sin(u*PI)+.003*cos(a),.048+.014*u+.002*dir*sin(52*u)+.003*sin(a),-.201+.125*u];
  },dir>0?0xe7c99b:0x957451);
  // A narrow gold damascene vine down the ridge of the barrel.
  const count=fine?140:82;
  for(const s of sides)m.surface(count,1,(u,v)=>{
    const a=s*(.11+v*.025+.064*sin(49*u)), rad=r*(1.068-.057*u);
    return [rad*sin(a),.019+rad*cos(a),-length*u];
  },inlay);
}

function gauntlet(leather,plates,metal,palette,craft) {
  const [lacquer,inlay,silk]=palette;
  const steps=craft.fine?20:12;
  const oval=(x,y,z,w,h,d,tint)=>leather.surface(steps,10,
    (u,v)=>[x+w*cos(u*tau)*sin(PI*v),y+h*cos(v*PI),z+d*sin(u*tau)*sin(PI*v)],tint);
  oval(-.047,-.068,-.269,.058,.047,.086,0x372724);
  for(let i=0;i<4;i++){
    const z=-.322+i*.031;
    const tip=.013-i*.003;
    // Bent fingers with a separate knuckle and a stitched leather seam.
    oval(-.076,-.044,z,.021,.045,.017,0x664737);
    oval(-.071,-.008,z,.019,.02,.017,0x52392b);
    leather.rod([-.076,-.009,z],[-.047,tip,z],.017,0x674937,.014,12);
    oval(-.046,tip,z,.013,.013,.015,0x583f2d);
    for(let j=0;j<4;j++)leather.rod([-.096,-.065+.012*j,z],[-.096,-.058+.012*j,z],.0013,0xc39962,.0013,4);
  }
  // The supporting hand is joined to the forearm even at wide desktop FOVs.
  const at=u=>[-.067-.115*u,-.088-.133*u,-.238+.32*u];
  leather.rod(at(0),at(1),.049,silk,.096,steps);
  for(let i=0;i<6;i++){
    const u=.15*i, r=.054+.044*u;
    plates.rod(at(u),at(u+.152),r,i%2?lacquer:iron,r+.006,steps);
    metal.rod(at(u),at(u+.015),r+.002,inlay,r+.003,steps);
    if(craft.fine)metal.rod(at(u+.024),at(u+.032),r+.002,inlay,r+.003,steps);
  }
}

// First-person supplies use the same hand pose and bounds as the weapons.
function supply(base,metal,type) {
  const twine=0xe3cda4, brass=0xc58e47, steel=0x4c535c;
  if(type==="bandage" || type==="ammo"){
    const bandage=type==="bandage";
    for(const side of sides){
      const x=side*.032;
      base.lathe(x,0,0,[[0,0],[.031,0],[.031,.119],[.027,.123],[0,.123]],bandage?twine:0x74432c,20);
      for(let i=0;i<4;i++)base.lathe(x,.124,0,[[.006*i,0],[.006*i+.002,.0004]],bandage?0xa69275:brass,24);
    }
    for(const y of [.032,.087])base.rod([-.065,y,.024],[.065,y,.024],.008,bandage?0x99382b:twine);
  }else if(type==="grenade"){
    metal.lathe(0,.041,0,[[0,-.07],[.051,-.045],[.07,0],[.058,.041],[.026,.068],[0,.068]],steel,22);
    metal.lathe(0,.107,0,[[.031,0],[.031,.013],[0,.013]],brass,16);
    for(const s of sides)base.surface(30,7,(u,v)=>[
      -.048*u*u+.002*s*sin(12*PI*u)+.004*cos(tau*v),
      .116+.043*sin(2*u),
      .0045*sin(tau*v)+s*.002*cos(12*PI*u)
    ],s>0?twine:0xbe8a49);
    base.rod([-.047,.155,0],[-.053,.153,0],.006,0x614328,0);
  }else{
    const tint={med:0x296a56,swift:0x288b85,leap:0x7156a5}[type] ?? 0x7e2725;
    base.lathe(0,0,0,[[0,-.03],[.047,-.023],[.054,.002],[.054,.077],[.046,.091],[.023,.108],[.023,.134],[0,.134]],tint,30);
    base.lathe(0,.134,0,[[.019,0],[.021,.024],[0,.024]],0xa87948,16);
    for(const y of [.005,.073,.112])metal.lathe(0,y,0,[[y>.1?.026:.055,0],[y>.1?.026:.055,.007]],brass,30);
    const label=(x,y,r)=>[r*sin(x),.045+y,r*cos(x)];
    base.surface(24,1,(u,v)=>label(.61*(2*u-1),.022*(2*v-1),.055),twine);
    for(let j=0;j<5;j++){
      const a=j*tau/5;
      const p=(u,v)=>label(.34*(u*cos(a)-v*sin(a)),.018*(u*sin(a)+v*cos(a)),.056);
      base.quad(p(.12,0),p(.66,.29),p(1,0),p(.66,-.29),tint);
    }
  }
}

export function ornateModel(parent,type,art,hands,decorate,craft) {
  const group=new T.Group(), close=hands && craft;
  const base=craft?new craft.Craft("wood"):new Model();
  const metal=craft?base.layer("metal"):new Model();
  const palette=liveries[type] ?? liveries.tanegashima, fine=hands && decorate;
  group.name="finish-"+type;
  if(art)(art.kind?crescent:scroll)(base,metal,palette,art.size,fine,close);
  else supply(base,metal,type);
  if(close){
    const glovePart=base.layer("leather");
    glove(glovePart,metal,palette,true,true);
    if(art?.kind===0)gauntlet(glovePart,base,metal,palette,craft);
    if(art?.kind===1){
      group.position.set(-.014,.057,-.068);
      group.rotation.z=.47;
    }
    if(!art){
      for(let j=0;j<3;j++){
        const y=.029-j*.027;
        glovePart.surface(16,10,(u,v)=>{
          const a=-2.44+1.62*u, r=(type==="grenade"?.078:.065)+.015*cos(tau*v);
          return [r*sin(a),y+.014*sin(tau*v)+u*.019,-r*cos(a)];
        },0x5f4434);
      }
      group.position.set(-.025,-.008,-.114);
    }
  }
  if(craft)base.mesh(group,craft.surface,!hands);
  else{
    if(hands)glove(base,metal,palette,art.kind,fine);
    base.mesh(group,finish({roughness:decorate?.39:.68,metalness:.12}),!hands);
    metal.mesh(group,finish({roughness:decorate?.23:.51,metalness:decorate?.56:.2}),!hands);
  }
  parent.add(group);
  return group;
}
