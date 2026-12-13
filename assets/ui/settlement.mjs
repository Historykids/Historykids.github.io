import { Model, finish, sides, seeded, tau } from "./model-kit.mjs?v=1";

const beam=0x50352a, oak=0x896145, red=0x97382a, gold=0xcd9a4f;
const tile=0x344350, ink=0x24282c, plaster=0xebe1c9, rim=0x62727b;
const {sin,cos,abs,max,round,PI} = Math;

// Hip roofs sweep upwards at the corners. Long faces meet the end hips
// along the same sampled diagonal, keeping the silhouette closed.
function eaves(m,w,d,y,h,straw=false) {
  const half=w*.5, depth=d*.5, ridge=half-Math.min(half*.62,depth*.85);
  const lift=(x,z,t)=>y+h*(.58*t+.42*t*t)+.12*h*(x/half)**4*(z/depth)**2;
  const roof=straw?0x786140:tile;
  for(const side of sides){
    const patch=(u,v)=>{
      const x=(2*u-1)*(half+(ridge-half)*v),z=side*depth*(1-v);
      return [x,lift(x,z,v),z];
    };
    const hip=(u,v)=>{
      const x=side*(half+(ridge-half)*v),z=(u*2-1)*depth*(1-v);
      return [x,lift(x,z,v),z];
    };
    for(const [face,span] of [[patch,w],[hip,d]]){
      m.surface(20,7,face,roof,(_,v)=>.78+.32*v);
      m.surface(22,1,(u,v)=>{
        const [x,y,z]=face(u,0);return [x,y-v*.245,z];
      },straw?oak:ink);
      m.surface(22,1,(u,v)=>{
        const [x,y,z]=face(u,0);return [x*(1-.18*v),y-.244,z*(1-.18*v)];
      },beam);
      // Ridges, water channels and exposed rafter tails.
      const num=round(span/(straw?.25:.4));
      for(let i=1;i<num;i++){
        const u=i/num;
        m.surface(3,5,(t,v)=>{
          const [x,y,z]=face(u+(t-.5)*.145/span,v);
          return [x,y+.009+.064*sin(t*PI),z];
        },straw?(i%2?0x98744b:0x675132):rim);
        if(i%2===0){
          const [x,yy,z]=face(u,0);
          m.rod([x,yy-.16,z],[x*.84,yy-.2,z*.84],.092,oak,.092,5);
        }
      }
    }
    for(const edge of [0,1]) {
      m.surface(7,10,(u,v)=>{
        const [x,yy,z]=patch(edge,v);
        return [x+.12*cos(tau*u),yy+.1+.12*sin(tau*u),z];
      },straw?beam:rim);
    }
    if(!straw) {
      m.surface(7,10,(u,v)=>[side*(ridge+.56*v),y+h+.14+.64*v*v+.1*sin(tau*u),.145*cos(tau*u)],gold);
    }
  }
  m.rod([-ridge-.12,y+h+.08,0],[ridge+.12,y+h+.08,0],.18,straw?beam:ink,.18,10);
}

function foundation(m,w,d,h,rand) {
  const layers=max(2,round(h/.49));
  m.box(0,h/2-.16,0,w-.12,h+.24,d-.12,0x383b38);
  for(let row=0;row<layers;row++){
    const y=(row+.5)*h/layers;
    for (const side of sides) for(const axis of [0,1]){
      const width=axis?d:w, depth=axis?w:d;
      const count=round(width/1.14)+row%2;
      for(let n=0;n<count;n++){
        const p=(n+.5)*width/count-width*.5;
        const thickness=.17+.34*(1-y/h)+rand()*.12;
        const tint=[0x827968,0x726d61,0x67685e,0x565953,0x928879][Math.floor(rand()*5)];
        const a=width/count-.026, b=side*(depth*.5-.07);
        m.box(axis?b:p,y-.038,axis?p:b,axis?thickness:a,h/layers-.022,axis?a:thickness,tint);
      }
    }
  }
}

function lantern(m,lit,x,y,z,r) {
  lit.lathe(x,y,z,[[0,-r],[.68*r,-1.12*r],[r,-.59*r],[r,.59*r],[.68*r,1.12*r],[0,r]],0xffbd69,16);
  for (const sign of sides) {
    m.rod([x,y+sign*r,z],[x,y+sign*1.32*r,z],r*.79,ink,r*.79,12);
    for(let i=0;i<3;i++)m.lathe(x,y,z,[[1.01*r,sign*i*.28*r],[1.01*r,sign*i*.28*r+.012]],0x995132);
  }
}
function barrel(m,x,z,r) {
  m.lathe(x,0,z,[[r*.82,0],[r,.47],[r*.84,.92],[0,.92]],oak,14);
  for(const [y,scale] of [[.12,.89],[.67,.96],[.85,.89]])
    m.lathe(x,y,z,[[r*scale,0],[r*scale,.048]],ink,14);
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    m.rod([x+r*.84*cos(a),.9,z+r*.84*sin(a)],[x+r*cos(a),.45,z+r*sin(a)],.012,beam);
  }
}

export function structure(parent,kind,w,d,h,seed) {
  const m=new Model(), lit=new Model(), rand=seeded(seed+357);
  if(kind==="keep"){
    const tiers=h>11?3:2, base=h*.215, step=(h-base)/tiers;
    foundation(m,w,d,base,rand);
    for(let i=0;i<tiers;i++) {
      const span=w*(1-.228*i), depth=d*(1-.228*i), bottom=base+step*i, top=bottom+step*.77;
      m.box(0,bottom+step*.29,0,span,step*.95,depth,plaster);
      for(let n=0;n<4;n++)m.box(0,bottom+n*.133,0,span+.18,.12,depth+.18,beam);
      m.box(0,top-.18,0,span+.25,.21,depth+.25,ink);
      for(const side of sides)for(const axis of [0,1]){
        const width=axis?depth:span, edge=side*((axis?span:depth)*.5+.034);
        const count=max(3,round(width/2.2));
        for(let k=0;k<count;k++){
          const a=((k+.5)/count-.5)*width;
          const level=bottom+step*.436;
          m.box(axis?edge:a,level,axis?a:edge,axis?.08:.91,.81,axis?.91:.08,ink);
          for(let j=-1;j<=1;j++)m.box(axis?edge:a+j*.23,level,axis?a+j*.23:edge,axis?.14:.052,.86,axis?.052:.14,oak);
          m.box(axis?edge:a,level-.46,axis?a:edge,axis?.29:1.15,.085,axis?1.15:.29,beam);
        }
        if(i===tiers-1) {
          const lip=edge+side*.65;
          for(const y of [.29,.72])m.box(axis?lip:0,bottom+y,axis?0:lip,axis?.11:width+1.4,.105,axis?width+1.4:.11,red);
          for(let k=0;k<=count*2;k++){
            const x=(k/(count*2)-.5)*(width+1.28);
            m.box(axis?lip:x,bottom+.37,axis?x:lip,.091,.81,.091,red);
          }
        }
      }
      if(i===tiers-1)m.box(0,bottom-.03,0,span+1.56,.16,depth+1.56,oak);
      eaves(m,span+2.7,depth+2.7,top,step*.52);
      if (i<tiers-1) {
        // Projecting triangular gables on the front and rear roof planes.
        for (const sign of sides) {
          const z=sign*(depth*.5+1.03), rise=step*.51, width=span*.182;
          m.surface(2,1,(u,v)=>[(u*2-1)*width,top+.17+v*rise*(1-abs(2*u-1)),z],plaster);
          for (const side of sides) {
            m.surface(9,3,(u,v)=>[side*u*width*1.17,top+.26+rise*(1-u)+u*u*.15,z+sign*(.36-v*1.83)],tile);
            m.rod([0,top+rise+.25,z+sign*.31],[side*width*1.15,top+.33,z+sign*.31],.106,ink);
            m.rod([0,top+rise+.2,z+sign*.38],[side*width,top+.35,z+sign*.38],.034,gold);
          }
          for(let n=-3;n<=3;n++)m.box(n*width/8,top+rise*.32,z+sign*.04,.091,rise*.4,.105,ink);
        }
      }
    }
  }else if(kind==="gate"){
    for(const side of sides){
      const x=side*(w/2-.8);
      m.box(x,.47,0,1.78,1.08,1.9,0x68635d);
      for(const z of [-.56,.56]) {
        m.rod([x,.78,z],[x,h*.8,z],.456,red,.372,16);
        for(const y of [1.04,1.38,h*.58])m.rod([x,y,z],[x,y+.147,z],.467,ink,.467,16);
      }
      for(let i=0;i<4;i++)m.box(x,h*.62+i*.266,0,1.8+.39*i,.242,2.4+.47*i,beam);
      for (const z of sides) lantern(m,lit,x-side*1.38,h*.545,z*1.12,.39);
    }
    m.box(0,h*.733,0,w+1.56,.55,d-.22,red);
    m.box(0,h*.71,0,1.46,1.26,d+.08,ink);
    for(const sign of sides)m.lathe(0,h*.756,sign*d*.5,[[.52,0],[.49,.12]],gold);
    eaves(m,w+2.28,d+2.14,h*.806,h*.236);
  }else{
    const style=seed%3;
    m.box(0,h*.37,0,w,h*.82,d,beam);
    m.box(0,.24,0,w+.28,.52,d+.27,0x72675c);
    const count=round(w/1.8);
    for(const side of sides) {
      const z=side*(d*.5+.02);
      for(let i=0;i<count;i++){
        const x=((i+.5)/count-.5)*w, span=w/count;
        const door=i===Math.floor(count/2);
        m.box(x,h*.396,z,span-.16,h*.63,.077,door?ink:0xb69871);
        for(let n=1;n<9;n++)m.box(x+(n/9-.5)*span,h*.396,z+side*.071,.049,h*.652,.072,door?oak:beam);
        for(const level of [.2,.51,.68])m.box(x,h*level,z+side*.08,span,.081,.09,beam);
        m.box(x-span/2,h*.38,z,.17,h*.79,.233,oak);
        if(!door && i%2===0)m.box(x,h*.138,z+side*.09,span-.15,.42,.16,beam);
      }
      for(let i=0;i<round(d/.26);i++)m.box(side*w/2,h*.407,(i+.5)*.26-d*.5,.093,h*.74,.247,i%3?oak:beam);
      m.box(0,h*.74,z,w+.6,.19,.34,beam);
      m.box(0,.18,z,w,.184,.85,oak);
      m.rod([-w*.45,h*.701,z+side*.55],[w*.45,h*.701,z+side*.55],.055,beam);
      for(const x of [-w*.37,w*.37]) lantern(m,lit,x,h*.701-.43,z+side*.55,.298);
      for(let i=-2;i<=2;i++){
        m.surface(6,4,(u,v)=>[i*.51+(u-.5)*.483,h*.705-.915*v,z+side*(.55+.07*sin(5*u+i)+.10*v*v)], [0x263951,0x8e3931,0x645433][style]);
      }
      barrel(m,w*.35,z+side*.61,.416);
      barrel(m,w*.35-.81,z+side*.565,.326);
    }
    eaves(m,w+2,d+2.3,h*.797,h*.531,style!==0);
  }
  m.mesh(parent,finish({roughness:.87}));
  if(lit.indices.length) lit.mesh(parent,finish({emissive:0xff7024,emissiveIntensity:.82}),false);
}
