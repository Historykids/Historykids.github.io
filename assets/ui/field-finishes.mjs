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

function crescent(base,metal,palette,size,fine) {
  const [lacquer,inlay,silk,petals]=palette;
  const n=fine?80:18;
  // Layered ribbons with a wavy silver boundary and a tinted reflected strip.
  for(const side of sides){
    const edge=(u,i)=>{
      const tip=Math.max(0,(u-.9)*10);
      const w=.034*(1-.28*u)*(1-tip*tip);
      const wave=.47+.075*sin(35*u)+.028*sin(101*u);
      const x=[-1,-.62,wave,wave+.073,1][i];
      return [.079*u*u+w*x,side*[.003,.011,.008,.007,.0001][i]*(1-tip),-.72*size*u];
    };
    for(let i=0;i<4;i++)metal.surface(n,1,(u,v)=>edge(u,i+v),
      [0x697f98,0xacc7db,0xffffff,0xdceeff][i],(u,v)=>.84+.16*v+.08*cos(18*u));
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

function scroll(base,metal,palette,size,fine) {
  const [lacquer,inlay,silk,petals]=palette;
  const length=.74*size, radius=petals===8?.052:.036;
  const segments=fine?32:12;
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
  metal.rod([0,.019,.083],[0,.019,-length],radius*1.06,iron,radius,segments);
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

export function ornateModel(parent,type,art,hands,decorate) {
  const group=new T.Group(),base=new Model(),metal=new Model();
  const palette=liveries[type], fine=hands && decorate;
  group.name="finish-"+type;
  (art.kind?crescent:scroll)(base,metal,palette,art.size,fine);
  if(hands)glove(base,metal,palette,art.kind,fine);
  base.mesh(group,finish({roughness:decorate?.39:.68,metalness:.12}),!hands);
  metal.mesh(group,finish({roughness:decorate?.23:.51,metalness:decorate?.56:.2}),!hands);
  parent.add(group);
  return group;
}
