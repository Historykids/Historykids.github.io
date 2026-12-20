import { isMax } from "./scene-quality.mjs?v=3";
import * as T from "../vendor/three.module.js";
import {Model, finish, repeat, sides, seeded, tau, weathering, stoneAndWood} from "./model-kit.mjs?v=1";

const {sin,cos,PI,abs}=Math;
const ivory=0xf3e6c9, red=0xac3826, slate=0x374654, oak=0x68422f, sun=0xfed18a;
const stone=0xb9ad94, glass=0x36546b, brass=0xcb944a, steel=0x718697;
function gable(m,x,y,z,w,d,r,tint) {
  for(const s of sides){
    m.quad([x-w,y,z+s*d],[x+w,y,z+s*d],[x+w,y+r,z],[x-w,y+r,z],tint);
    m.rod([x-w,y,z+s*d],[x+w,y,z+s*d],.128,slate);
    m.quad([x+s*(w-.3),y,z-d],[x+s*(w-.3),y,z+d],[x+s*(w-.3),y+r,z],[x+s*(w-.3),y+r,z],oak);
  }
}
function arch(m,x,y,z,r,tint){
  m.surface(16,1,(u,v)=>[x+(r+.23*v)*cos(PI*u),y+(r+.23*v)*sin(PI*u),z],tint);
}
function pagoda(m,l){
  m.box(0,.35,0,16,2.8,16,stone);
  for(let i=0;i<5;i++){
    const y=1.55+i*4.8,w=7.8-i*.76;
    m.box(0,y+2.13,0,w*1.14,4.34,w*1.14,red);
    for(const s of sides)for(const axis of [0,1]){
      const point=(x,h,z)=>axis?[s*z,y+h,x]:[x,y+h,s*z];
      for(let j=-3;j<=3;j++){
        const x=j*w*.16;
        const [a,b,c]=point(x,1.56,w*.576);
        l.box(a,b,c,axis?.11:w*.107,1.96,axis?w*.107:.11,sun);
        m.rod(point(x-w*.076,0,w*.62),point(x-w*.076,3.24,w*.62),.138,oak);
      }
      for(const h of [.22,.84,2.82])m.rod(point(-w*.68,h,w*.672),point(w*.68,h,w*.672),.114,red);
      const face=(u,v)=>point((2*u-1)*w*(1-v*.64),3.03+2.13*v*v+.83*(1-v)*(2*u-1)**6,w*(1-v*.64));
      m.surface(18,6,face,slate);
      for(let j=0;j<18;j++)m.rod(face(j/18,0),face((j+1)/18,0),.109,brass);
      for(let j=0;j<=12;j++)for(let k=0;k<3;k++)m.rod(face(j/12,k/3),face(j/12,(k+1)/3),.054,steel,.051,4);
    }
  }
  m.lathe(0,25.6,0,[[2.02,0],[0,2.14]],slate,8);
  m.rod([0,26,0],[0,34,0],.19,brass,.083);
  for(let i=0;i<8;i++)m.lathe(0,27.5+i*.57,0,[[.92-.073*i,0],[.12,.3]],brass);
}
function bellTower(m,l){
  m.box(0,8,0,8,19,8,0xe6ac69);
  for(const y of [1,9,16,23])m.box(0,y,0,9,.53,9,ivory);
  for(const s of sides){
    for(const t of sides)m.box(s*3.3,19.8,t*3.3,1.3,6.5,1.3,ivory);
    arch(m,0,19.88,s*4.02,2.64,ivory);
    for(let j=0;j<3;j++)l.box(0,4.6+j*4,s*4.04,1.37,2.24,.09,sun);
  }
  m.lathe(0,18,0,[[1.91,0],[1.28,.74],[.94,2.45],[.32,2.77]],brass,18);
  m.lathe(0,23,0,[[4.2,0],[4.03,1.68],[3.1,3.47],[1.5,4.39],[0,5.39]],0x287979,24);
  for(let j=0;j<16;j++){
    const a=j*tau/16;
    m.rod([4.2*cos(a),23,4.2*sin(a)],[3.18*cos(a),26.5,3.18*sin(a)],.086,ivory);
    m.rod([3.18*cos(a),26.5,3.18*sin(a)],[0,28.4,0],.089,ivory);
  }
  m.rod([0,28,0],[0,30.8,0],.137,brass);
  m.rod([-.97,30,0],[.97,30,0],.121,brass);
}
function lattice(m,l){
  const width=t=>.93+14*(1-t)**2.72;
  for(const x of sides)for(const z of sides){
    m.box(x*14,.43,z*14,5.6,3.74,5.6,stone);
    const edge=(t,k)=>[x*width(t)+k*(1.94-t*1.59),1+t*74,z*width(t)];
    for(let i=0;i<25;i++){
      for(const k of sides){
        m.rod(edge(i/25,k),edge((i+1)/25,k),.296,brass,.271,6);
        m.rod(edge(i/25,k),edge((i+1)/25,-k),.119,brass,.097,4);
      }
      l.rod(edge(i/25,0),edge((i+1)/25,0),.116,sun);
    }
  }
  for(const s of sides)for(const axis of [0,1]){
    const arc=t=>axis?[s*11,1+14*sin(t*PI),13*cos(t*PI)]:[13*cos(t*PI),1+14*sin(t*PI),s*11];
    for(let j=0;j<20;j++)m.rod(arc(j/20),arc((j+1)/20),.422,brass);
  }
  for(const h of [16,31,69,75]){
    const w=2*width((h-1)/74)+5;
    m.box(0,h,0,w,1.26,w,brass);
    l.box(0,h+.61,0,w+.3,.32,w+.3,sun);
    m.box(0,h+1.43,0,w-.4,.86,w-.4,slate);
  }
  l.rod([0,74,0],[0,85,0],.35,sun,.063);
}
function iceChurch(m,l){
  m.box(0,5,-6,14,12,26,0x9faeb3);
  gable(m,0,11,-6,7.6,14,6,ivory);
  for(let j=-16;j<=16;j++){
    const h=4+28*(1-abs(j)/17)**2;
    m.lathe(j,h-1,5-abs(j)*.32,[[.64,-h-2],[.64,0],[0,.7]],j%2?ivory:0xb1c8d4,6);
  }
  m.box(0,17,5,5,36,5,ivory);
  for(let j=-1;j<=1;j++)l.box(j*1.22,27,7.54,.52,9,.14,0x85d5ed);
  m.box(0,3,7.58,3.52,6,.23,oak);
  arch(m,0,6,7.86,1.89,slate);
  m.lathe(0,35,5,[[4.05,0],[0,8]],0x789293,4);
  m.rod([0,42,5],[0,46,5],.183,ivory);
}
function pyramids(m){
  for(const [x,z,w] of [[0,0,51],[-40,-26,32],[34,-32,23]]){
    const n=44;
    for(let i=0;i<n;i++){
      const size=w*(1-i/n);
      m.box(x,(i+.5)*w*.68/n,z,size,w*.68/n,size,[0xd9a868,0xcd994e,0xe4bc82][i%3]);
    }
    m.box(x,-2,z,w,4,w,0xc69864);
    m.lathe(x,w*.68-.95,z,[[2,0],[0,1.9]],brass,4);
  }
}
function waterTower(m,l){
  for(const x of sides)for(const z of sides){
    const at=(i,s)=>[s*(5-i*.32),i*4.9,z*(5-i*.32)];
    m.rod(at(-.6,x),at(4,x),.34,slate);
    for(let j=0;j<4;j++)m.rod(at(j,x),at(j+1,-x),.122,steel);
  }
  m.lathe(0,19,0,[[0,-3],[5.9,0],[5.9,8],[0,11]],0xa8422e,28);
  for(let i=0;i<4;i++)m.lathe(0,19+i*2.55,0,[[6,0],[6,.21]],ivory,28);
  m.lathe(0,27,0,[[6.71,0],[0,3.67]],slate,28);
  for(let j=0;j<8;j++)l.box(-3.5+j,23,5.98,.54,1.56,.18,ivory);
}
function cableway(m,l){
  for(const x of [-21,21]){
    for(const s of sides)m.rod([x,-3,s*3],[x,18,s],.42,slate);
    m.box(x,18,0,2,.67,9,steel);
  }
  for(const s of sides){
    const line=t=>[t*42-21,18.4-2.87*sin(PI*t),s*3.7];
    for(let i=0;i<20;i++)m.rod(line(i/20),line((i+1)/20),.082,slate);
    const [x,y,z]=line(s<0?.36:.74);
    m.rod([x,y,z],[x,y-2,z],.125,steel);
    m.box(x,y-4,z,6,4.3,3.68,red);
    m.box(x,y-3.56,z,6.07,1.85,3.75,glass);
    for(let i=-2;i<=2;i++)m.box(x+1.27*i,y-3.56,z,.116,2,3.82,ivory);
    l.box(x,y-5,z,6.13,.21,3.76,sun);
  }
}
function skyDeck(m,l){
  for(const x of [-16,0,16]){
    m.box(x,22,0,12.4,51,11,glass);
    for(let j=0;j<25;j++) {
      const y=1.85*j;
      m.box(x,y,0,12.7,.19,11.3,steel);
      for(let k=-2;k<=2;k++)if((j+k+x)%3===0)for(const s of sides)
          l.box(x+k*2.21,y+.77,s*(5.76+4*(1-(y+.77)/47)**3),1.67,.74,.28,sun);
    }
    for(const s of sides)m.surface(3,18,(u,v)=>[x+(u-.5)*12.6,v*47,s*(5.7+4*(1-v)**3)],0x6889a0);
    for(const s of sides)m.rod([x+6*s,0,10],[x+6*s,47,5.6],.44,ivory);
  }
  m.surface(32,24,(u,v)=>[(v-.5)*68,48.4+1.88*sin(tau*u)+1.93*v**6,9.1*cos(tau*u)*sin(v*PI)**.34],ivory);
  l.box(0,48.25,0,62,.53,17.3,0x7ad9ec);
  for(let i=-10;i<=10;i++)m.lathe(i*2.5,50,0,[[.18,0],[.18,1],[1.29,1.6],[0,2.44]],0x43634f,7);
}
function sails(m,l){
  m.box(0,0,0,46,5,28,0xab886d);
  m.box(0,4,0,44,3.75,26,glass);
  for(const s of sides)for(let j=0;j<3;j++){
    const h=10+6*j;
    const patch=(u,v)=>[(j-1)*13-8+v*16+4*sin(PI*u)*(1-v),4+h*v*(1-.37*abs(2*u-1))+3*sin(PI*u),
      s*(6+(2*u-1)*6.6*(1-.94*v))];
    m.surface(20,12,patch,ivory);
    for(let k=0;k<=10;k++)m.rod(patch(k/10,0),patch(k/10,1),.084,0xf8f7ef);
    m.surface(16,1,(u,v)=>{
      const [x,y,z]=patch(u,1);
      return [x,4+(y-4)*v,z+(u-.5)*s*(1-v)*11];
    },glass);
  }
  l.box(0,2.86,0,44.4,.37,26.45,sun);
}
function viaduct(m,l,train){
  for(let j=-3;j<=3;j++){
    m.box(j*11,3,0,2.1,19,6,stone);
    if(j===3)continue;
    for(const s of sides){
      m.surface(16,1,(u,v)=>[j*11+5.5+4.57*cos(PI*u),12.4-(1-v)*(5.6-4.64*sin(PI*u)),s*3],stone);
      arch(m,j*11+5.5,6.8,s*3.11,4.6,0x746659);
    }
  }
  m.box(0,12.56,0,69,.63,6.6,slate);
  for(const sign of sides){
    m.box(0,13,sign,68,.19,.18,steel);
    for(let k=0;k<40;k++)m.box(-33+1.69*k,13.51,sign*3,.084,1.34,.084,steel);
    m.box(0,14.16,sign*3,68,.105,.11,steel);
  }
  if(train)for(let i=-2;i<=2;i++){
    const x=i*12.75;
    m.box(x,15.22,0,12.25,3.44,3.55,red);
    m.box(x,17.04,0,12.31,.36,3.64,ivory);
    m.box(x,14.51,0,12.31,.28,3.62,ivory);
    for(let j=-3;j<=3;j++)l.box(x+1.56*j,15.76,0,1.17,1.16,3.62,sun);
    for(let j=-1;j<=1;j++)m.box(x+j*4.38,13.38,0,2,.57,2.89,slate);
  }
}
function shipyard(m,l){
  for(let i=-2;i<=2;i++)for(let j=0;j<2+(i&1);j++){
    m.box(i*9,1.35+j*2.8,2,8.83,2.74,3,[0x366c76,0xbb522d,0x997545][(i+j+3)%3]);
    for(let k=0;k<16;k++)m.box(i*9-4.16+.55*k,1.35+j*2.8,3.53,.093,2.64,.12,steel);
  }
  for(const x of [-13,12]){
    for(const s of sides){
      m.rod([x+5*s,-2,-6],[x+3*s,24,-6],.73,brass);
      m.rod([x-2,32,-6],[x+s*15,23,-6],.28,steel);
    }
    m.box(x,24,-6,36,1.12,2,brass);
    m.box(x-2,28,-6,.9,9,1,brass);
    l.box(x+4,22,-6,3,2,2.4,sun);
    for(let j=0;j<14;j++)m.rod([x-17+j*2.5,24,-6],[x-14.5+j*2.5,25.8,-6],.14,red);
    m.box(x,25.8,-6,36,.2,.25,red);
  }
}
function beacon(m,l){
  m.lathe(0,0,0,[[5,-3],[4,1],[2.61,22],[3.9,22.7],[3.9,23.4],[2.75,23.5]],ivory,32);
  for(let i=0;i<3;i++)m.lathe(0,0,0,[[3.89-.38*i,4+6*i],[3.68-.38*i,7+6*i]],red,32);
  l.lathe(0,23,0,[[2.65,0],[2.65,4.86]],sun,24);
  for(let i=0;i<20;i++){
    const a=i*tau/20,x=cos(a),z=sin(a);
    m.rod([3.79*x,23,z*3.79],[3.79*x,24.6,z*3.79],.082,slate);
    if(i%2===0)m.rod([2.68*x,23,2.68*z],[2.68*x,28,2.68*z],.135,slate);
  }
  m.lathe(0,24.6,0,[[3.83,0],[3.83,.12]],slate,24);
  m.lathe(0,27.7,0,[[3.34,0],[3.34,.55],[0,3.19]],red,24);
  for(let i=0;i<4;i++)m.box(0,3+i*5,3.88-i*.31,1.03,1.69,.34,slate);
}

// Facades point towards the nearest stretch of road. Each repeated building
// shares its geometry and finishes with the other copies in the district.
function district(m,l,style,variant,detailed,windows,ornate){
  const chalet=["lodge","station","fjord"].includes(style);
  const hot=["coast","rio","island"].includes(style);
  const wall=chalet?[0x834332,0x824f34,0x506257][variant]:
    hot?[0xffda98,0xe58d6b,0x93cbbc][variant]:[0xd3c3a7,0xe4d4ba,0xc19b76][variant];
  const floors=style==="paris"?4+variant:hot?2+variant:2;
  const h=floors*3.1+.65;
  m.box(0,h/2-1,0,10,h+2,7,wall);
  m.box(0,.24,0,10.37,.96,7.23,slate);
  for(let floor=0;floor<floors;floor++){
    const y=2.03+3.1*floor;
    for(let j=-2;j<=2;j++){
      const x=j*1.9,door=!floor&&!j;
      m.box(x,y-(door?.42:0),3.58,1.32,door?2.89:1.84,.17,door?oak:ivory);
      const pane=(floor+j+variant)%3===0?l:windows;
      pane.box(x,y,3.69,1.13,1.57,.09,pane===l?sun:glass);
      if(!detailed)continue;
      m.box(x,y,3.76,.078,1.62,.087,oak);
      m.box(x,y+.24,3.76,1.16,.069,.071,oak);
      if(hot||chalet)for(const s of sides)m.box(x+s*.752,y,3.68,.25,1.66,.087,chalet?oak:0x36716f);
      m.box(x,y-.94,3.68,1.55,.15,.43,stone);
      if(style==="paris")arch(m,x,y+.85,3.68,.59,ivory);
    }
    for(const s of sides)for(let i=-1;i<=1;i++){
      windows.box(5.04*s,y,i*2.1,.106,1.63,1.14,glass);
      if (windows!==m) {
        m.box(5.1*s,y-.87,i*2.1,.33,.144,1.45,stone);
        m.box(5.11*s,y+.32,i*2.1,.069,.087,1.21,ivory);
        if (ornate) m.box(5.11*s,y,i*2.1,.064,1.68,.087,ivory);
      }
    }
    windows.box(0,y,-3.56,8.84,1.27,.12,glass);
    if (windows!==m) for(let i=-4; i<=4; i++)m.box(i*1.1,y,-3.65,.094,1.42,.095,ivory);
    if(style==="shrine"){
      for(let i=-3;i<=3;i++)m.box(i*1.65,y,3.89,.15,3.15,.16,oak);
      for(const sign of sides)m.box(sign*4.15,y,3.87,.19,3.15,.21,oak);
      if(detailed)for(let i=-26;i<=26;i++)m.box(i*.17,y,3.82,.047,1.66,.062,oak);
      m.box(0,y+1.26,4.12,10.63,.17,1.73,slate);
      m.box(0,y+1.14,4.88,10.63,.13,.16,oak);
      if(!floor) for(const sign of sides)l.lathe(sign*1.18,y+.25,4.44,[[0,-.54],[.23,-.41],[.29,0],[.23,.41],[0,.54]],0xf4603a);
    }
    m.box(0,y+1.49,0,10.36,.21,7.39,chalet?oak:stone);
    if(floor>0 && style!=="fjord"){
      m.box(0,y-1.19,4.01,9.55,.18,1.12,ivory);
      m.rod([-4.71,y-.19,4.48],[4.71,y-.19,4.48],.061,slate);
      if(detailed)for(let j=-14;j<=14;j++)m.box(j*.33,y-.69,4.48,.051,.99,.051,slate);
    }
  }
  gable(m,0,h,0,5.68,4.48,chalet?3.64:1.84,hot?0xa74c31:chalet?0xe1e9f4:slate);
  m.box(3.4,h+1,1,1.02,4.68,.92,red);
  if (windows!==m) {
    m.box(3.4,h+3.31,1,1.24,.23,1.17,stone);
    m.box(0,h+(chalet?3.67:1.87),0,11.57,.17,.28,slate);
    for(const sign of sides) {
      m.rod([sign*4.84,0,3.87],[sign*4.84,h,3.87],.083,slate);
      if (ornate) for(let k=-10;k<=10;k++) {
        m.rod([k*.54,h+.04,sign*4.48],[k*.54,h+(chalet?3.68:1.88),0],.062,hot?0x84352a:slate,.059,4);
      }
    }
  }
  if(chalet)for(let j=0;j<18;j++)m.box(0,j*.34+.55,3.513,9.96,.037,.038,oak);
  if(hot || style==="paris")for(let j=0;j<16;j++){
    const x=-4.8+j*.6;
    m.quad([x,3.39,3.54],[x+.6,3.39,3.54],[x+.6,2.83,5.05],[x,2.83,5.05],j%2?ivory:red);
  }
  if(style==="station" || style==="island"){
    for(const s of sides)m.box(s*4.45,1.73,5.82,.2,3.65,.2,oak);
    m.box(0,3.56,4.95,11,.28,3.45,slate);
    m.box(0,.15,4.95,11,.39,3.45,stone);
  }
}
function torii(m,l){
  for(const s of sides){
    m.rod([s*3.75,-1,0],[s*3.35,7.8,0],.49,red,.32,16);
    m.lathe(s*3.7,0,0,[[.74,-1],[.65,1.07]],slate);
    l.lathe(4.9*s,0,0,[[.18,0],[.18,1.72],[.54,1.88],[.48,2.66],[0,2.94]],sun);
  }
  m.box(0,5.98,0,9.31,.46,.48,red);
  m.box(0,6.8,0,.99,1.43,.65,brass);
  for(const s of sides)m.surface(30,2,(u,v)=>[12*u-6,7.16+.67*(2*u-1)**4+v*.66,s*.56],red);
  m.surface(30,2,(u,v)=>[12.6*u-6.3,7.88+.68*(2*u-1)**4,v*1.83-.915],slate);
}
function colonnade(m, detailed) {
  m.box(0,0,0,15,1.36,6.7,stone);
  for(let i=-2;i<=2;i++)for(const s of sides){
    const x=i*3;
    m.lathe(x,0,s*2,[[1.1,.6],[1,.97],[.72,1.15],[.62,6.52],[1.04,7.27],[1.04,7.63]],0xd9b47c,16);
    if(detailed)for(let j=1;j<6;j++)m.lathe(x,1+j*.884,s*2,[[.768,0],[.768,.071]],brass,16);
  }
  m.box(0,7.98,0,15.1,.99,6.37,0xc78c57);
  m.box(0,8.65,0,15.57,.32,6.72,ivory);
}
function depot(m,l,style,i){
  const container=style==="port";
  m.box(0,2.34,0,14,6.92,8,container?steel:0xcfaa75);
  for(let j=-5;j<=5;j++)m.box(j*1.24,2.67,4.04,.147,5.62,.16,slate);
  for(const x of [-4.4,0,4.4]){
    m.box(x,1.97,4.2,3.86,3.93,.21,container?[red,glass,oak][i]:slate);
    for(let j=0;j<8;j++)m.box(x,.49+j*.41,4.32,3.78,.043,.083,steel);
    l.box(x,4.71,4.23,3.3,.36,.4,sun);
  }
  gable(m,0,5.8,0,7.51,4.74,1.68,container?slate:red);
  if(!container){
    m.box(0,4.29,6.04,15.2,.44,4.42,red);
    for(const s of sides)m.box(s*6.61,2.07,7.95,.23,4.14,.23,ivory);
  }
}
function marina(m,l,i,windows){
  const h=16+i*6;
  windows.lathe(0,0,0,[[6,-2],[6,h],[5.46,h+1.25],[0,h+1.25]],glass,22);
  for(let j=0;j<h/2;j++)(j%3?m:l).lathe(0,j*2,0,[[6.27,0],[6.27,.23]],j%3?ivory:0x8ae3ff,22);
  for(let j=0;j<12;j++){
    const a=tau*j/12;
    m.rod([6*cos(a),0,6*sin(a)],[6*cos(a),h,6*sin(a)],.12,steel);
  }
}

const designs={
  fuji:[pagoda,14,"shrine"],amalfi:[bellTower,9,"coast"],paris:[lattice,26,"paris"],
  iceland:[iceChurch,26,"fjord"],giza:[pyramids,72,"ruins"],monument:[waterTower,10,"garage"],
  rio:[cableway,26,"rio"],singapore:[skyDeck,37,"marina"],sydney:[sails,30,"marina"],
  alpine:[(m,l)=>viaduct(m,l,false),37,"lodge"],firn:[(m,l)=>viaduct(m,l,true),37,"station"],
  meridian:[shipyard,36,"port"],puna:[beacon,8,"island"]
};
export function courseArchitecture(scene,track,detailed) {
  const spec=designs[track.id];
  if(!spec)return ()=>false;
  const [landmark,radius,style]=spec, lots=[],road=[],rand=seeded(track.id.charCodeAt(1)*117);
  const enhanced=isMax(scene.userData.preset);
  const texture=detailed?weathering(enhanced ? 1.19 : .68):null;
  const occupied=(x,z,r)=>lots.some(a=>(a.x-x)**2+(a.z-z)**2<(r+a.r+2)**2);
  for(let s=0;s<track.length;s+=3)road.push(track.sample(s));
  function site(s,side,r,space){
    const p=track.sample(s),offset=side*(track.halfWidth+space+r);
    const x=p.x+p.rx*offset,z=p.z+p.rz*offset;
    if(occupied(x,z,r)||road.some(a=>(a.x-x)**2+(a.z-z)**2<(r+track.halfWidth+5)**2))return;
    if(track.shortcut?.outline.some(a=>Math.hypot(a.x-x,a.z-z)<r+track.shortcut.halfWidth+10))return;
    const y=track.heightAt?.(x,z)??0, yaw=Math.atan2(-side*p.rx,-side*p.rz);
    lots.push({x,z,r});
    return [x,y,z,yaw];
  }
  const batches=[];
  function build(fn,variant,places,label){
    if(!places.length)return;
    const m=new Model(),l=new Model();
    const windows = enhanced ? new Model() : m;
    fn(m,l,variant,windows);
    const transforms=places.map(([x,y,z,yaw])=>[x,y,z,1,1,1,yaw]);
    const solid=repeat(scene,m,transforms,finish({roughness:.76}));
    solid.name=label;
    const parts=[solid];
    if(texture)stoneAndWood(solid,texture,3.8);
    if (enhanced && windows.indices.length) {
      const panes=repeat(scene,windows,transforms,finish({roughness:.15,metalness:.55,envMapIntensity:1.6}),false);
      panes.name=label;
      parts.push(panes);
    }
    if(l.indices.length){
      const lights=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
      const glow=repeat(scene,l,transforms,lights,false);
      glow.name=label;
      parts.push(glow);
    }
    // Retain the full bounds so an instance can reappear after the car passes.
    for(const part of parts)part.computeBoundingSphere();
    batches.push({places,parts,hidden:new Uint8Array(places.length),r:label.endsWith("-street")?10:radius});
  }
  let hero;
  for(let i=0;i<90 && !hero;i++) hero=site(track.length*(.055+.013*i),i%2?-1:1,radius,10);
  if(hero)build(landmark,0,[hero],track.id+"-landmark");
  const rows=[[],[],[]];
  for(let i=0;i<42;i++){
    const point=site((i+.36)*track.length/42,i%2?-1:1,10,7+rand()*10);
    if(point) rows[i%3].push(point);
  }
  rows.forEach((places,i)=>{
    const type=style==="shrine"&&i===0?torii:style==="marina"?marina:style==="ruins"?m=>colonnade(m,detailed):
      ["garage","port"].includes(style)?(m,l)=>depot(m,l,style,i):(m,l,variant,windows)=>district(m,l,style,variant,detailed,windows,scene.userData.preset==="ultramax");
    build(type,i,places,track.id+"-street");
  });
  // Free driving has no wall collisions here. Hide the single lot between
  // the camera and the followed car, including when spectating off-road.
  scene.userData.clearView=(eye,car)=>{
    const dx=car.x-eye.x,dz=car.z-eye.z,den=dx*dx+dz*dz||1;
    for(const {places,parts,hidden,r} of batches)for(let i=0;i<places.length;i++){
      const [x,y,z]=places[i],vx=x-eye.x,vz=z-eye.z;
      const t=Math.min(1,Math.max(0,(vx*dx+vz*dz)/den));
      const hide=Number((vx-t*dx)**2+(vz-t*dz)**2<(r+1.2+hidden[i])**2);
      if(hide===hidden[i])continue;
      hidden[i]=hide;
      for(const part of parts){
        part.instanceMatrix.array[16*i+13]=hide?-400:y;
        part.instanceMatrix.needsUpdate=true;
      }
    }
  };
  return occupied;
}
