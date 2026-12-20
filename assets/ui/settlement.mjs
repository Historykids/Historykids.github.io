import { Model, finish, sides, seeded, tau } from "./model-kit.mjs?v=1";

const beam=0x50352a, oak=0x896145, red=0x97382a, gold=0xcd9a4f;
const tile=0x344350, ink=0x24282c, plaster=0xebe1c9, rim=0x62727b;
const {sin,cos,abs,max,round,PI} = Math;

// Hip roofs sweep upwards at the corners. Long faces meet the end hips
// along the same sampled diagonal, keeping the silhouette closed.
function eaves(m,w,d,y,h,straw=false,enhanced=false,fine=false) {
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
      if (enhanced && !straw) {
        const courses = fine ? 10 : 6;
        for (let i=1;i<courses;i++) {
          m.surface(10,1,(u,v)=>{
            const [x,yy,z] = face(u,(i+.12*v)/courses);
            return [x,yy+.037*(1-v)+.005,z];
          },ink);
        }
      }
      const num=round(span/(straw?.25:.4));
      for(let i=1;i<num;i++){
        const u=i/num;
        m.surface(3,5,(t,v)=>{
          const [x,y,z]=face(u+(t-.5)*.145/span,v);
          return [x,y+.009+.064*sin(t*PI),z];
        },straw?(i%2?0x98744b:0x675132):rim);
        if (enhanced && !straw && (fine || i%2===0)) {
          const [x,yy,z] = face(u,0);
          const disc = (a,b) => {
            const r = .079*b;
            return face===patch ? [x+r*cos(tau*a),yy+r*sin(tau*a),z+side*.021]
              : [x+side*.021,yy+r*sin(tau*a),z+r*cos(tau*a)];
          };
          m.surface(8,1,disc,rim,(_,v)=>1.1-v*.39);
        }
        if (fine && straw) {
          const [x,yy,z] = face(u,0);
          m.surface(1,1,(a,b)=>[x*(1+.017*b)+(a-.5)*.132,yy-.12-b*(.18+.064*sin(i*1.31)),z*(1+.02*b)+(a-.5)*.147],oak);
        }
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

function foundation(m,w,d,h,rand,enhanced=false) {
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
        if (enhanced) dressedStone(m,side,axis,p,depth*.5,y-.034,a,h/layers-.018,tint,rand);
        else m.box(axis?b:p,y-.038,axis?p:b,axis?thickness:a,h/layers-.022,axis?a:thickness,tint);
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

// Dressed stones have a broken bevel and a slightly projecting face. The
// darker block behind them remains visible in the recessed mortar joints.
function dressedStone(m, side, axis, p, edge, y, w, h, tint, rand) {
  const corners = [[-.4,-.5],[.39,-.5],[.5,-.32],[.5,.35],[.38,.5],[-.41,.5],[-.5,.33],[-.5,-.32]];
  const ring = corners.map(([x,y]) => [x + .049*(rand()-.5), y + .11*(rand()-.5)]);
  const depth = .065+rand()*.086;
  m.surface(8,2,(u,v) => {
    const [a,b] = ring[Math.round(u*8)%8];
    const scale = v === 0 ? 1 : v === .5 ? .87 : 0;
    const s = p+a*w*scale, t = y+b*h*scale;
    const face = side*(edge + (v === 0 ? -.08 : depth+.024*v));
    return axis ? [face,t,s] : [s,t,face];
  }, tint, (_,v) => .52+v*.63);
}

function parapet(m,w,d,h,rand,fine) {
  const base = Math.min(1.29,h*.46);
  foundation(m,w,d,base,rand,true);
  m.box(0,(base+h)*.5,0,w-.12,h-base,d-.21,plaster);
  for (const side of sides) {
    const z = side*(d/2-.085);
    for (const y of [base+.05,h-.14]) m.box(0,y,z,w,.11,.18,beam);
    const panels = Math.max(3,round(w/2.45));
    for (let i=0;i<panels;i++) {
      const x = ((i+.5)/panels-.5)*w;
      m.box(x,h-.65,z,.23,.36,.09,ink);
      m.box(x,h-.85,z+side*.057,.32,.07,.14,rim);
      m.box(x+w/panels/2-.14,(base+h)/2,z,.108,h-base,.14,beam);
      if (fine) m.box(x+w/panels/2-.14,h-.36,z+side*.065,.14,.19,.047,oak);
    }
  }
  eaves(m,w+.62,d+.55,h,.49,false,true,fine);
}

function shelter(m,lit,w,d,h,rand,fine) {
  const back = -(d-.5)*.5;
  m.box(0,h*.5,back,w,h,.5,beam);
  for (const side of sides) {
    const x = side*(w-.5)*.5;
    m.box(x,h*.5,0,.5,h,d,beam);
    for (const s of sides) {
      for (let j=0;j<12;j++)
        m.box(x+s*.24,(j+.5)*h/12,0,.067,h/12-.016,d,rand()<.5?oak:0x6a4730);
      for (const z of [back,0,-back]) {
        m.box(x+s*.25,h*.5,z,.24,h,.39,beam);
        for (const y of [.42,h-.74]) m.box(x+s*.29,y,z,.203,.13,.42,ink);
      }
      for (let j=0;j<22;j++)
        m.box(((j+.5)/22-.5)*w,h*.5,back+s*.25,w/22-.022,h,.08,j%3?oak:0x62412b);
      for (const y of [.24,h*.48,h-.24]) m.box(0,y,back+s*.312,w,.22,.16,beam);
    }
    for (let j=0;j<5;j++) {
      const z = (j/4-.5)*(d-.5);
      m.box(0,h-.08,z,w+.76,.26,.22,beam);
      m.rod([x,h-.14,z],[0,h*1.37,z],.135,oak);
    }
    m.rod([x,h-1.12,-back],[x-side*1.33,h-.25,-back],.11,red);
    lantern(m,lit,x-side*.54,h-.9,-back+.31,.268);
  }
  m.box(0,h-.3,-back,w+.36,.35,.35,red);
  eaves(m,w+1.2,d+1.4,h,h*.46,true,true,fine);
}

function bridge(m,w,d,rand,fine) {
  const boards = fine ? 52 : 39;
  for (let i=0;i<boards;i++) {
    const x = w*((i+.5)/boards-.5);
    const tone = [0x765036,0x886247,0x926f50,0x6d4633][Math.floor(rand()*4)];
    m.box(x,.327,0,w/boards-.014,.24,d,tone);
    if (fine) for (const side of sides) for (const offset of [-.09,.09]) {
      m.lathe(x+offset,.446,side*(d*.5-.32),[[.023,0],[.021,.008],[0,.012]],ink,6);
    }
  }
  for (const side of sides) {
    const z = side*(d*.5+.095);
    m.box(0,.16,z-side*.34,w,.29,.38,beam);
    m.box(0,.82,z,w-.74,.12,.14,red);
    m.box(0,1.19,z,w-.74,.17,.21,red);
    m.box(0,1.29,z,w-.74,.038,.23,oak);
    for (let i=-3;i<=3;i++) {
      const x = i*2.66;
      m.box(x,.70,z,.27,1.28,.27,red);
      m.box(x,.49,z,.36,.26,.36,ink);
      m.box(x,.63,z,.37,.043,.37,gold);
      m.box(x,1.365,z,.35,.095,.35,ink);
      m.lathe(x,1.42,z,[[.146,0],[.124,.035],[.075,.046],[.128,.139],[0,.295]],gold,10);
      if (i%2) {
        const offset = z-side*.34;
        m.rod([x,-1.43,offset],[x,.16,offset],.245,beam,.217,10);
        m.rod([x,-.61,offset],[x+1.07,.096,offset],.093,oak);
        m.rod([x,-.61,offset],[x-1.07,.096,offset],.093,oak);
        m.rod([x,-.24,offset],[x,-.14,offset],.244,ink,.244,10);
      }
    }
  }
}

function crest(m,cx,y,z,r,sign) {
  m.surface(24,1,(u,v) => {
    const size = r*(.81+.19*v);
    return [cx+size*cos(u*tau),y+size*sin(u*tau),z];
  },gold);
  for (let j=0;j<3;j++) {
    const x = cx+.355*r*cos(tau*j/3), y0 = y+.355*r*sin(tau*j/3);
    m.rod([x,y0,z],[x,y0,z+sign*.044],r*.275,gold,r*.275,10);
    m.surface(10,1,(u,v) => [x+.275*r*v*cos(u*tau),y0+.275*r*v*sin(u*tau),z+sign*.044],gold);
  }
}

export function structure(parent,kind,w,d,h,seed,preset) {
  const fine = preset === "ultramax", enhanced = fine || preset === "max";
  const m=new Model(), lit=new Model(), rand=seeded(seed+357);
  if (kind==="bridge") {
    bridge(m,w,d,rand,fine);
  } else if (kind==="shelter") {
    shelter(m,lit,w,d,h,rand,fine);
  } else if (kind==="wall") {
    parapet(m,Math.max(w,d),Math.min(w,d),h,rand,fine);
  } else if(kind==="keep"){
    const tiers=h>11?3:2, base=h*.215, step=(h-base)/tiers;
    foundation(m,w,d,base,rand,enhanced);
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
          if (enhanced) {
            m.box(axis?edge:a,level+.445,axis?a:edge,axis?.24:1.16,.085,axis?1.16:.24,ink);
            const pillar = a+width/count*.5-.084;
            m.box(axis?edge:pillar,bottom+step*.405,axis?pillar:edge,.131,step*.72,.131,beam);
          }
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
      eaves(m,span+2.7,depth+2.7,top,step*.52,false,enhanced,fine);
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
    for(const sign of sides) {
      if (enhanced) {
        crest(m,0,h*.71,sign*(d*.5+.068),.52,sign);
        m.box(0,h*.71+.66,sign*(d*.5+.08),1.67,.093,.22,gold);
        m.box(0,h*.71-.66,sign*(d*.5+.08),1.67,.093,.22,gold);
      } else m.lathe(0,h*.756,sign*d*.5,[[.52,0],[.49,.12]],gold);
    }
    eaves(m,w+2.28,d+2.14,h*.806,h*.236,false,enhanced,fine);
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
        const cloth = (u,v)=>[i*.51+(u-.5)*.483,h*.705-.915*v,z+side*(.55+.07*sin(5*u+i)+.10*v*v)];
        m.surface(6,4,cloth,[0x263951,0x8e3931,0x645433][style]);
        if (enhanced) {
          m.surface(6,1,(u,v)=>{
            const [x,y,z]=cloth(u,.9+.031*v);
            return [x,y,z+side*.008];
          },plaster);
          const [x,y,signZ] = cloth(.5,.45);
          crest(m,x,y,signZ+side*.056,.16,side);
        }
      }
      barrel(m,w*.35,z+side*.61,.416);
      barrel(m,w*.35-.81,z+side*.565,.326);
    }
    eaves(m,w+2,d+2.3,h*.797,h*.531,style!==0,enhanced,fine);
  }
  const body = m.mesh(parent,finish({roughness:.87}));
  if (kind === "wall" && d > w) body.rotation.y = PI/2;
  if(lit.indices.length) lit.mesh(parent,finish({emissive:0xff7024,emissiveIntensity:.82}),false);
}
