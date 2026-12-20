import * as T from "../vendor/three.module.js";
import { Model, finish, sides, tau } from "./model-kit.mjs?v=1";
import { coachwork } from "./touge-coachwork.mjs?v=1";

const white=0xffffff, rubber=0x16181d, carbon=0x222730, alloy=0xc3c9cc;
const {sin,cos,abs,sqrt,max,pow} = Math;

function wheelGeometry(detail=false) {
  const wheel = new Model();
  function ring(profile,tint) {
    wheel.surface(48,profile.length-1,(u,v)=>{
      const [x,r]=profile[Math.round(v*(profile.length-1))];
      return [x,r*cos(tau*u),r*sin(tau*u)];
    },tint);
  }
  ring([[-.16,.22],[-.16,.33],[-.148,.371],[-.12,.39],[.12,.39],[.148,.371],[.16,.33],[.16,.22]],rubber);
  for (const x of [-.08,0,.08]) ring([[x-.006,.391],[x+.006,.391]],0x08090a);
  for (let i=0;i<40;i++) for(const side of sides) {
    wheel.surface(1,2,(u,v)=>{
      const angle=tau*i/40+u*.019+v*.074;
      return [side*(.027+.092*v),.391*cos(angle),.391*sin(angle)];
    },0x08090a);
  }
  ring([[-.15,.27],[.148,.27],[.165,.253],[.162,.237],[.115,.237]],alloy);
  ring([[.086,.001],[.086,.208],[.104,.208],[.104,.001]],0x656974);
  for(let i=0;i<28;i++){
    const a=i*tau/28;
    wheel.surface(6,1,(u,v)=>[.105,.183*cos(a)+.008*v*cos(u*tau),.183*sin(a)+.008*v*sin(u*tau)],rubber);
  }
  ring([[.14,.066],[.18,.056],[.18,0]],0x4e515b);
  for(let i=0;i<10;i++){
    const a=tau*i/10;
    wheel.surface(2,5,(u,v)=>{
      const r=.042+v*.208, angle=a+.16*v+(u-.5)*.027/r;
      return [.16-.024*sin(v*Math.PI)+.013*sin(u*Math.PI),r*cos(angle),r*sin(angle)];
    },alloy);
    if(i%2===0) wheel.rod([.174,.041*cos(a),.041*sin(a)],[.192,.041*cos(a),.041*sin(a)],.009,alloy,.004);
  }
  if (detail) {
    // Diamond-cut lips, inset sidewall ribs and the centre cap spin with the rim.
    for (const r of [.278,.326]) ring([[.161,r-.003],[.163,r],[.161,r+.003]],0x34373c);
    ring([[.166,.248],[.17,.253],[.165,.261]],0xf3f5ff);
    ring([[.181,0],[.181,.024],[.184,.029],[.181,.032]],0x33383e);
    for (let i=0;i<10;i++) {
      const a=tau*i/10;
      wheel.surface(1,5,(u,v)=>{
        const r=.066+v*.18, angle=a+.16*v+(u-.5)*.009/r;
        return [.176-.024*sin(v*Math.PI),r*cos(angle),r*sin(angle)];
      },0x3b444c);
    }
  }
  return wheel.geometry();
}

// Sections are [longitudinal position, half beam, shoulder height, deck height].
const sections=[
  [-2.18,.88,.76,.89],[-2.08,1.01,.83,.93],[-1.75,1.09,.89,.94],
  [-1.31,1.1,.92,.95],[-.68,1.01,.868,.89],[.36,.992,.82,.858],
  [1.29,1.075,.905,.81],[1.76,1.02,.79,.745],[2.11,.91,.61,.667],[2.2,.73,.535,.60]
];
function sample(z) {
  let i=1;
  while(i<sections.length-1 && z>sections[i][0]) i++;
  const a=sections[i-1], b=sections[i], t=(z-a[0])/(b[0]-a[0]);
  return a.map((v,k)=>v+(b[k]-v)*t);
}
function arch(z) {
  const dz=abs(abs(z)-1.31);
  return dz<.447 ? .393+sqrt(.447**2-dz**2) : .205;
}
export function grandTourer(group,paint,preset,scene) {
  if (preset==="max" || preset==="ultramax") {
    return coachwork(group,paint,preset,scene,wheelGeometry);
  }
  const shell=new Model(), windows=new Model(), trim=new Model(), lamps=new Model();
  paint.side=T.DoubleSide;
  paint.vertexColors=true;
  paint.clearcoatRoughness=.062;
  paint.envMapIntensity=1.4;
  const deck=(u,v)=>{
    const z=-2.18+4.38*v, [,w,y,h]=sample(z);
    const a=2*u-1;
    return [a*w,h+(y-h)*a*a+.026*(1-a*a)+.052*pow(abs(a),6)*(1-pow(a,14)),z];
  };
  shell.surface(32,68,deck,white);
  for(const side of sides){
    shell.surface(116,10,(u,v)=>{
      const z=-2.18+4.38*u, [,w,y]=sample(z), bottom=arch(z);
      return [side*(w+.027*sin(v*Math.PI)-.094*pow(1-v,3)),bottom+(y-bottom)*v,z];
    },white,(u,v)=>.55+.45*v);
    for(const axle of sides) {
      const archPoint=(u,v)=>{
        const a=Math.PI*u,r=.44+.045*v, z=1.31*axle+r*cos(a);
        return [side*(sample(z)[1]+.038-.022*v),.39+r*sin(a),z];
      };
      shell.surface(32,3,archPoint,white);
      trim.surface(32,1,(u,v)=>{
        const [x,y,z]=archPoint(u,0);
        return [x-side*.36*v,y,z];
      },rubber);
    }
    trim.box(side*.988,.191,0,.152,.093,1.735,carbon);
    shell.surface(12,3,(u,v)=>[side*(.986+.08*v),.285+.064*sin(u*3)-.084*v,1.69*(u-.5)],white);
    for(const z of [-.82,.768]){
      trim.surface(1,8,(u,v)=>[side*(sample(z)[1]+.029-.09*pow(1-v,3)),.28+.56*v,z+.009*u],rubber);
    }
    trim.box(side*1.046,.755,-.54,.021,.032,.18,carbon);
    trim.rod([side*.87,.96,.624],[side*1.09,1.02,.65],.032,carbon);
    shell.surface(20,9,(u,v)=>[side*1.118+.139*cos(tau*u)*sin(Math.PI*v),1.047+.069*cos(Math.PI*v),.645+.116*sin(tau*u)*sin(Math.PI*v)],white);
  }

  // Continuous curved glasshouse, with a painted roof and swept pillars.
  const canopy=(u,v,lift=0)=>{
    const z=-1.79+2.97*v, a=2*u-1;
    const t=Math.min(1,v/.407,(1-v)/.354);
    const h=.542*sin(t*1.55);
    return [a*(.88-.237*h),sample(z)[3]+.019+h*(1-.18*a*a)+lift,z];
  };
  windows.surface(28,44,canopy,white);
  shell.surface(22,16,(u,v)=>canopy(u,.398+.246*v,.012),white);
  for(const side of [0,1]){
    const sign=side*2-1;
    const flank=(u,v,lift=0)=>{
      const [x,y,z]=canopy(side,u);
      return [x+sign*(.113*v+lift),y*(1-v)+(sample(z)[3]+.012)*v,z];
    };
    windows.surface(42,6,flank,white);
    for(const [start,span] of [[0,.315],[.427,.031],[.865,.135]])
      shell.surface(14,4,(u,v)=>flank(start+span*u-.06*v*sin(start*Math.PI),v,.012),white);
    shell.surface(3,38,(u,v)=>canopy(side===0 ? u*.038 : 1-u*.038,v,.015),white);
    for(let i=1;i<9;i++) trim.surface(10,1,(u,v)=>canopy(.09+.82*u,.043*i+.002*v,.005),0x343842);
  }

  // Recessed fascia, continuous light signatures and underbody diffuser.
  for (const end of sides) {
    const rear=end<0, width=rear?.88:.73;
    const face=(x,y,offset=0)=>[x,y,end*((rear?2.18:2.2)-.072*x*x+offset)];
    shell.surface(26,7,(u,v)=>{
      const x=(2*u-1)*width;
      return [x,.19+v*((rear?.915:.626)-.19-.096*x*x),end*((rear?2.18:2.2)+.035*sin(v*3))];
    },white);
    trim.surface(28,5,(u,v)=>face((u-.5)*(rear?1.91:1.65), (rear?.605:.248)+v*.218,.128),rubber);
    for(let i=0;i<5;i++)
      trim.surface(18,1,(u,v)=>face((u-.5)*1.48,(rear?.62:.259)+.04*i+.012*v,.136),carbon);
    for(const sign of sides){
      for(let j=0;j<2;j++) lamps.surface(25,1,(u,v)=>{
        const x=sign*((rear?.16:.42)+(rear?.756:.369)*u);
        return face(x,(rear?.71:.482)+.057*j+.027*v+.06*u*u,.148);
      },rear?0xff2315:0xe2f3ff);
      if(rear){
        trim.rod([sign*.68,.31,-2.155],[sign*.68,.31,-2.328],.106,alloy,.083,24);
        trim.rod([sign*.68,.31,-2.33],[sign*.68,.31,-2.338],.07,0x090b10,.001,24);
      }
    }
    trim.surface(24,3,(u,v)=>face((u-.5)*(rear?1.97:1.74),.14+.051*v,.156-.135*v),carbon);
  }
  // Vent slats, fine spoiler supports and a high-mounted brake strip.
  for(const side of sides){
    for(let i=0;i<6;i++){
      const z=1.14+i*.072;
      trim.surface(6,1,(u,v)=>{
        const [x,y]=deck(.5+side*(.148+u*.116),(z+v*.033+2.18)/4.38);
        return [x,y+.012,z+v*.033];
      },carbon);
    }
    for(let j=0;j<4;j++)trim.box(side*.817,.493+.043*j,-2.199,.184,.022,.071,carbon);
    trim.rod([side*.37,.95,-2.016],[side*.62,1.115,-2.02],.014,alloy);
    trim.box(side*.975,.623,-1.29,.209,.066,.18,0xbb3220);
  }
  trim.box(0,.976,-1.799,.727,.052,.064,carbon);
  lamps.box(0,.981,-1.835,.68,.019,.018,0xfa2917);
  trim.box(0,.378,-2.232,1.03,.316,.076,carbon);
  trim.box(0,.453,-2.276,.44,.133,.026,0xe1dfd1);
  for(let i=-3;i<=3;i++)trim.box(i*.147,.207,-2.205,.021,.146,.31,rubber);
  for(const s of sides) trim.rod([s*.67,.917,-1.91],[s*.67,1.112,-2.016],.031,carbon);
  trim.surface(34,6,(u,v)=>[(u-.5)*2.08,1.106+.057*pow(2*u-1,4)+.026*sin(v*4),-2.15+.253*v+.062*pow(2*u-1,2)],carbon);
  for(const s of sides) trim.box(s*1.031,1.147,-1.97,.024,.133,.33,carbon);
  trim.box(0,.201,0,1.65,.097,4.43,rubber);
  shell.mesh(group,paint);
  windows.mesh(group,finish({color:0x254055,roughness:.105,metalness:.68,envMapIntensity:1.65}));
  trim.mesh(group,finish({metalness:.38,roughness:.37}));
  const lightBars=lamps.mesh(group,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}),false);
  lightBars.userData.lightBars=true;
  const geometry=wheelGeometry(), metal=finish({roughness:.46,metalness:.35});
  for (const side of sides) for (const axle of sides) {
    const wheel=new T.Mesh(geometry,metal);
    wheel.position.set(side*.948,.39,axle*1.31);
    wheel.scale.x=side;
    wheel.userData.wheel=true;
    wheel.userData.front=axle>0;
    wheel.rotation.order="YXZ";
    wheel.castShadow=wheel.receiveShadow=true;
    group.add(wheel);
  }
}
