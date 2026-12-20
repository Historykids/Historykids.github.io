import * as T from "../vendor/three.module.js";
import { Model, finish, repeat, seeded, tau } from "./model-kit.mjs?v=1";

const {sin,cos,PI,abs}=Math;

// Keep the painted material visible while the local scan loads. Stage or course
// changes may dispose it first, including while a preview is being rebuilt.
export function surfaceScan(material, name, tint, bump, invalidate) {
  if (typeof document === "undefined") return;
  let live = true;
  const cancel = () => { live = false; };
  material.addEventListener("dispose", cancel);
  const done = () => material.removeEventListener("dispose", cancel);
  const url = new URL("../textures/groves/" + name + ".webp", import.meta.url);
  new T.TextureLoader().load(url.href, map => {
    done();
    if (!live) { map.dispose(); return; }
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 8;
    map.colorSpace = T.SRGBColorSpace;
    material.map = material.bumpMap = map;
    material.bumpScale = bump;
    material.color.setRGB(...tint);
    material.needsUpdate = true;
    invalidate();
  }, undefined, done);
}

// A cutout for one spray, not a camera-facing tree. A single drawing is shared
// by every curved branch, including its cutout in the directional shadow map.
function sprayMap(kind, fine) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = fine ? 1024 : 512;
  const g = canvas.getContext("2d");
  const rng = seeded(912);
  g.translate(canvas.width / 2, canvas.height);
  g.scale(canvas.width / 512, -canvas.height / 512);
  g.lineCap = "round";
  function stroke(a,b,x,y,width,color) {
    g.beginPath(); g.moveTo(a,b); g.lineTo(x,y);
    g.strokeStyle = color; g.lineWidth = width; g.stroke();
  }
  function blade(x,y,dx,dy,w,color) {
    const px = -dy*w, py = dx*w;
    g.fillStyle = color;
    g.beginPath(); g.moveTo(x,y);
    g.quadraticCurveTo(x+dx*.33+px,y+dy*.48+py,x+dx,y+dy);
    g.quadraticCurveTo(x+dx*.45-px,y+dy*.52-py,x,y);
    g.fill();
  }
  const bamboo = kind === "bamboo", palm = kind === "palm", flower = kind === "sakura";
  stroke(0,0,0,456,6, bamboo || palm ? "#78823b" : "#593932");
  const count = palm ? 59 : bamboo ? 11 : 16;
  for(let i = 0; i < count; i++) for(const side of [-1,1]) {
    const t = (i+.62*rng())/count, y = 28 + t*376;
    const dx = side*(.74+.26*rng())*(palm ? 224 : 180)*Math.pow(sin(PI*(.12+.86*t)),.61);
    const dy = 38+rng()*42;
    if (palm) {
      const c = ["#3a692c","#71933f","#7fa747","#466331"][i%4];
      blade(0,y,dx,dy,.037,c);
      stroke(0,y,dx*.93,dy*.93+y,.95,"#9cac4a");
      continue;
    }
    stroke(0,y,dx,y+dy,3,bamboo?"#768445":"#674b32");
    for(let j=0; j<11; j++) {
      const f=(j+rng())/11, x=f*dx, h=y+dy*f;
      if (bamboo) {
        const a=side*(.4+rng()*1.74);
        blade(x,h,65*sin(a),62*cos(a),.135,["#4a752b","#94ac43","#667f2d"][j%3]);
      } else if (flower) {
        const px=x+rng()*30-15, py=h+rng()*60-25;
        stroke(x,h,px,py,1.7,"#704535");
        for(let k=0;k<12;k++){
          const a=rng()*tau, r=27*rng();
          const bx=px+r*cos(a), by=py+r*sin(a);
          const c=["#e4869f","#ffb4c4","#ffe2dc","#fff6f1","#ffc2ce"][k%5];
          g.fillStyle=c; g.beginPath();
          for(let n=0;n<5;n++) {
            const angle=n*tau/5;
            g.moveTo(bx,by);
            g.arc(bx+3*cos(angle),by+3*sin(angle),3.7,0,tau);
          }
          g.fill();
          stroke(bx,by,bx+.4,by,2.1,"#e29770");
        }
      } else {
        const a=side*(.18+rng()*1.5);
        const tx=45*sin(a), ty=47*cos(a);
        stroke(x,h,x+tx,h+ty,3,"#37492c");
        for(let k=0;k<42;k++) {
          const b=a+rng()*2.4-1.2, u=rng(), r=14+21*rng();
          const sx=x+tx*u, sy=h+ty*u;
          const c=kind==="snow" && k>10 ? ["#acc5ce","#e5eef0","#fcffff"][k%3] :
            ["#17392a","#345c39","#769054","#537c40"][k%4];
          stroke(sx,sy,sx+r*sin(b),sy+r*cos(b),kind==="snow"?5:2.2,c);
        }
      }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// Each branch tapers or folds about its own spine. Wind only displaces the tips.
function tree(kind, fine) {
  const wood=new Model(), crown=new Model(), rng=seeded(481);
  const bamboo=kind==="bamboo", palm=kind==="palm", flower=kind==="sakura";
  const uv=[];
  function spray(base, angle, length, width, rise, arch, roll, tone) {
    const x=cos(angle), z=sin(angle);
    const steps=palm?9:fine?4:3;
    crown.surface(2,steps,(u,v)=>{
      const b=(u-.5)*width, side=b*cos(roll), along=length*v;
      uv.push(u,v);
      return [base[0]+along*x+side*z, base[1]+rise*v+arch*sin(v*PI)+b*sin(roll)-.38*abs(b),base[2]+along*z-side*x];
    },0xffffff,(_,v)=>tone*(.45+.74*v));
  }
  if (bamboo) {
    for(let i=0;i<3;i++){
      const a=i*2.41, h=1-i*.103;
      const at=t=>[(.046+.041*t)*cos(a),h*t,(.046+.041*t)*sin(a)];
      wood.rod(at(-.04),at(1),.012,0x6c853e,.004,9);
      for(let j=1;j<=12;j++){
        const t=j/13, r=.013-t*.007;
        wood.rod(at(t),at(t+.005),r,0x344127,r+.0006,7);
        wood.rod(at(t+.005),at(t+.008),r+.0006,0x99a657,r,7);
      }
      for(let j=0;j<(fine?12:9);j++){
        const t=j/(fine?12:9);
        spray(at(.48+.52*t), a+j*2.38, .14+.098*rng(),.132,.018+.066*t,.04,rng()*2-1,.88+.38*rng());
      }
    }
  } else if (palm) {
    const trunk=t=>[.125*t*t,t,0];
    for(let i=0;i<22;i++){
      wood.rod(trunk((i-1)/22),trunk((i+.1)/22),.027, i%2?0x9e8462:0xe1bc97,.021,10);
    }
    for(let i=0;i<(fine?26:18);i++){
      const t=i/(fine?26:18);
      spray(trunk(.933),i*2.399,.38-.12*t,.132+.026*rng(),.49*t-.32,.112,rng()-.5,.65+t*.63);
    }
  } else {
    const stem=t=>[.028*sin(t*6),t,.018*sin(t*11)];
    const height=flower?.69:1;
    const foot=flower?.049:.035;
    wood.surface(fine?18:12,12,(u,v)=>{
      const [x,y,z]=stem(height*v-.02);
      const r=foot*(1-v*.9+.36*Math.exp(-v*21))*(1+.12*sin(5*tau*u+v*3)+.046*cos(9*tau*u-v));
      return [x+r*cos(tau*u),y,z+r*sin(tau*u)];
    },0xffffff,(_,v)=>.54+Math.min(1,v*6)*.54);
    for(let i=0;i<7;i++){
      const a=2.4*i;
      wood.rod(stem(.059),[.115*cos(a),-.012,.115*sin(a)],.018,0xc5bd9b,.005,5);
    }
    if (flower) {
      for(let i=0;i<12;i++){
        const t=i/12, a=2.399*i, radius=.24-.16*t;
        const fork=[radius*cos(a),.4+.34*t,radius*sin(a)];
        wood.rod(stem(.21+.4*t),fork,.023-.012*t,0xcbbab5,.009,7);
        for(let j=0;j<(fine?7:5);j++){
          const b=a+j*2.41;
          const tip=[fork[0]+.083*cos(b),fork[1]+.097*rng(),fork[2]+.083*sin(b)];
          wood.rod(fork,tip,.008,0xba9890,.002,4);
          spray(tip,b,.17,.264,.05+.107*rng(),.049,rng()*2.9-1.45,.89+.34*rng());
        }
      }
    } else {
      const count=fine?62:46;
      for(let i=0;i<count;i++){
        const t=i/count, a=i*2.4, y=.245+t*.737;
        const length=(.312-.264*t)*(.76+.39*rng()), root=stem(y);
        const slope=.079*t-.052;
        wood.rod(root,[root[0]+length*.66*cos(a),y+slope*.66-.02,root[2]+length*.66*sin(a)],
          .007-.005*t,0xa38d86,.0018,4);
        spray(root,a,length,length*.86,slope,-.022,(rng()-.5)*1.91,.77+.32*t+.24*rng());
      }
    }
  }
  const trunk=wood.geometry(), leaves=crown.geometry();
  leaves.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  if(!bamboo) {
    const p=trunk.attributes.position, coords=[];
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),x=p.getX(i),z=p.getZ(i);
      coords.push((x+z)*9+2*sin(6*x)-cos(12*z),y*4);
    }
    trunk.setAttribute("uv",new T.Float32BufferAttribute(coords,2));
  }
  return {trunk,leaves};
}

export function woodlandBatches(parent,kind,cells) {
  const fine = parent.userData.preset === "ultramax";
  const {trunk,leaves} = tree(kind,fine);
  const bark = finish({roughness:.95});
  if(kind!=="bamboo"){
    bark.color.set(0x614437);
    surfaceScan(bark,"japanese_cedar_bark",[1.47,1.68,2],.046,()=>parent.userData.invalidate?.());
  }
  const foliage=finish({roughness:.9, map:sprayMap(kind,fine), alphaTest:.26});
  const breeze=parent.userData.foliageWind ??= {value:0};
  foliage.onBeforeCompile = shader => {
    shader.uniforms.foliageWind=breeze;
    shader.vertexShader="uniform float foliageWind;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      float phase = foliageWind + dot(instanceMatrix[3].xz,vec2(.32,.51)) + position.y*7.;
      transformed.xz += vec2(sin(phase),cos(phase*1.57))*.006*uv.y*uv.y;
    `);
  };
  const rng=seeded(192), tint=new T.Color();
  for(const batch of cells.values()){
    repeat(parent,{geometry:()=>trunk},batch,bark);
    const tips=repeat(parent,{geometry:()=>leaves},batch,foliage);
    for(let i=0;i<batch.length;i++){
      const light=.79+.39*rng();
      tips.setColorAt(i,tint.setRGB(light*(.9+.21*rng()),light,light*(.89+.19*rng())));
    }
  }
}
