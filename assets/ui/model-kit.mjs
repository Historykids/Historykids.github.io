import * as T from "../vendor/three.module.js";

export const tau = Math.PI*2;
export const sides = [-1,1];
export function seeded(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
}

// Build indexed surfaces directly into one buffer per finish. Coordinates are Y-up.
export class Model {
  constructor() {
    this.positions = [];
    this.indices = [];
    this.colors = [];
    this.palette = new Map();
  }
  point(p, tint, shade = 1) {
    if (!this.palette.has(tint)) this.palette.set(tint,new T.Color(tint));
    const c = this.palette.get(tint);
    this.positions.push(...p);
    this.colors.push(c.r*shade,c.g*shade,c.b*shade);
  }
  surface(m,n,sample,tint,shade) {
    const start = this.positions.length/3, stride = m+1;
    for (let j=0; j<=n; j++) for (let i=0; i<=m; i++) {
      const u=i/m, v=j/n;
      this.point(sample(u,v),tint,shade?.(u,v));
      if (i<m && j<n) {
        const a=start+j*stride+i;
        this.indices.push(a,a+1,a+stride,a+1,a+stride+1,a+stride);
      }
    }
  }
  quad(a,b,c,d,tint) {
    const k=this.positions.length/3;
    for (const p of [a,b,c,d]) this.point(p,tint);
    this.indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  box(x,y,z,w,h,d,tint) {
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2;
    const A=[l,b,k],B=[r,b,k],C=[r,t,k],D=[l,t,k],E=[l,b,f],F=[r,b,f],G=[r,t,f],H=[l,t,f];
    this.quad(A,D,C,B,tint); this.quad(E,F,G,H,tint);
    this.quad(D,H,G,C,tint); this.quad(A,B,F,E,tint);
    this.quad(A,E,H,D,tint); this.quad(B,C,G,F,tint);
  }
  rod(a,b,r,tint,end=r,count=7) {
    const axis=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const x=new T.Vector3(0,1,0);
    if(Math.abs(axis.y)>.98) x.set(1,0,0);
    x.cross(axis).normalize();
    const z=new T.Vector3().crossVectors(axis,x);
    const edge=(u,v)=>{
      const radius=r+(end-r)*v, dx=Math.cos(u*tau)*radius, dz=Math.sin(u*tau)*radius;
      return [a[0]+(b[0]-a[0])*v+x.x*dx+z.x*dz,a[1]+(b[1]-a[1])*v+x.y*dx+z.y*dz,a[2]+(b[2]-a[2])*v+x.z*dx+z.z*dz];
    };
    this.surface(count,1,edge,tint);
  }
  lathe(x,y,z,profile,tint,count=12) {
    this.surface(count,profile.length-1,(u,v)=>{
      const [r,h]=profile[Math.round(v*(profile.length-1))];
      return [x+r*Math.cos(tau*u),y+h,z+r*Math.sin(tau*u)];
    },tint);
  }
  geometry() {
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute("color",new T.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
  mesh(parent,material,cast=true) {
    const mesh = new T.Mesh(this.geometry(),material ?? finish());
    mesh.castShadow=cast;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
}
export function finish(extra={}) {
  return new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.82,...extra});
}

// Reuse silhouettes and vary orientation and proportions without new draw calls.
export function repeat(parent,model,placements,material,cast=true) {
  if (!placements.length) return;
  const mesh=new T.InstancedMesh(model.geometry(),material ?? finish(),placements.length);
  const pose=new T.Object3D();
  placements.forEach(([x,y,z,sx,sy,sz,yaw=0],i)=>{
    pose.position.set(x,y,z);
    pose.scale.set(sx,sy,sz);
    pose.rotation.y=yaw;
    pose.updateMatrix();
    mesh.setMatrixAt(i,pose.matrix);
  });
  mesh.castShadow=cast;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

// Tileable fine grain plus low-frequency staining. Generated once per scene.
export function weathering(strength=1) {
  const n=256, pixels=new Uint8Array(n*n*4), random=seeded(972);
  const values=new Float32Array(n*n);
  for(const size of [4,8,16,32,64,128,256]){
    const noise=Float32Array.from({length:size*size},()=>random()-.5);
    const read=(x,y)=>noise[(y%size)*size+x%size];
    for(let i=0;i<values.length;i++){
      const x=(i%n)*size/n, y=(i>>8)*size/n, a=Math.floor(x), b=Math.floor(y), u=x-a, v=y-b;
      values[i]+=(1-v)*((1-u)*read(a,b)+u*read(a+1,b))+v*((1-u)*read(a,b+1)+u*read(a+1,b+1));
    }
  }
  for(let i=0;i<values.length;i++){
    const tone=Math.min(255,Math.max(50,227+strength*values[i]*36));
    pixels.fill(tone,4*i,4*i+3);
    pixels[i*4+3]=255;
  }
  const map=new T.DataTexture(pixels,n,n);
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

export function stoneAndWood(mesh,texture,scale=2.4) {
  const {position:p,normal:n}=mesh.geometry.attributes;
  const uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),z=Math.abs(n.getZ(i));
    uv[2*i]=(x>z && x>y?p.getZ(i):p.getX(i))/scale;
    uv[2*i+1]=(y>z && y>x?p.getZ(i):p.getY(i))/scale;
  }
  mesh.geometry.setAttribute("uv",new T.BufferAttribute(uv,2));
  mesh.material.map=texture;
  mesh.material.bumpMap=texture;
  mesh.material.bumpScale=.049;
}
