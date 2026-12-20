import * as T from "../vendor/three.module.js";
import { Model, finish, seeded, tau } from "./model-kit.mjs?v=1";

// The same two small maps serve every item in the scene. Each horizontal strip
// carries its own grain, relief, roughness and metal fraction.
const STEEL=0, WOOD=1, LEATHER=2, LACQUER=3;
const {sin, cos}=Math;
const metalTints=new Set([0xd7a75c,0x36404c,0xd5ac68,0xc9994e,0x242729,0x393338]);
const clothTints=new Set([0xd7be8f,0x982d20,0x473531,0x885e35]);

export function fieldCraft(preset) {
  if(preset!=="max" && preset!=="ultramax")return null;
  const fine=preset==="ultramax", width=fine?512:256, height=width*2;
  const albedo=new Uint8Array(width*height*4), relief=new Uint8Array(albedo.length);
  const roughness=[75,109,198,106], metallic=[189,9,0,80];
  const random=seeded(317), clamp=x=>Math.min(255,Math.max(0,x));
  for(let j=0;j<height;j++){
    const band=Math.floor(4*j/height), v=tau*(4*j/height-band), grain=random()-.5;
    for(let i=0;i<width;i++){
      const k=4*(j*width+i), u=tau*i/width, grit=random()-.5;
      let surface;
      if(band===WOOD) {
        const wave=sin(27*v+sin(4*v+u)*2+sin(3*u+v)*.6);
        surface=.6*grain+.34*wave+.3*sin(12*v+sin(u*2+v))+.35*grit;
      }else if(band===LEATHER) {
        surface=.44*sin(56*u+40*v)+.22*cos(47*u-34*v)+.82*grit;
      }else {
        surface=.51*grain+.51*grit+.23*sin(v*46+sin(3*u+v));
      }
      const byte=clamp(215+surface*(band===WOOD?63:37));
      albedo[k]=albedo[k+1]=albedo[k+2]=byte;
      relief[k]=clamp(128+surface*(band===LEATHER?105:34));
      relief[k+1]=clamp(roughness[band]-surface*44);
      relief[k+2]=metallic[band];
      albedo[k+3]=relief[k+3]=255;
    }
  }
  function texture(data) {
    const t=new T.DataTexture(data,width,height);
    t.generateMipmaps=true;
    t.minFilter=T.LinearMipmapLinearFilter;
    t.magFilter=T.LinearFilter;
    t.wrapS=T.RepeatWrapping;
    t.anisotropy=fine?8:4;
    t.needsUpdate=true;
    return t;
  }
  const map=texture(albedo), bump=texture(relief);
  const surface=finish({map,bumpMap:bump,bumpScale:.0012,roughness:1,roughnessMap:bump,
    metalness:1,metalnessMap:bump});
  // Keep armor, wood, and fastenings in the same draw call. Every primitive
  // stays within one strip, so no triangles interpolate between materials.
  class Craft extends Model {
    constructor(medium="armor"){
      super();
      this.medium=medium;
      this.uv=[];
    }
    // Multiple finishes can write to the same indexed geometry.
    layer(medium) {
      const {positions,colors,indices,uv}=this;
      return Object.assign(new Craft(medium),{positions,colors,indices,uv});
    }
    point(p,tint,shade) {
      super.point(p,tint,shade);
      const [x,y,z]=p;
      let band, u, v;
      if(this.medium==="armor" || this.medium==="chest"){
        band=metalTints.has(tint)?STEEL:clothTints.has(tint)?LEATHER:this.medium==="chest"?WOOD:LACQUER;
        u=2.1*x+1.6*z;
        v=.44+.67*y+.24*z;
      }else{
        band=this.medium==="metal"?STEEL:this.medium==="wood"?WOOD:LEATHER;
        u=2.5*z;
        v=.52+2*x+1.3*y;
      }
      this.uv.push(u,(band+Math.max(.03,Math.min(.97,v)))/4);
    }
    geometry() {
      const g=super.geometry();
      g.setAttribute("uv",new T.Float32BufferAttribute(this.uv,2));
      return g;
    }
    mesh(parent,material=surface,cast=true){
      return super.mesh(parent,material,cast);
    }
  }
  return {Craft,surface,fine,dispose(){map.dispose();bump.dispose();surface.dispose();}};
}
