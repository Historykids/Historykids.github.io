import * as T from "../vendor/three.module.js";
import { Model, finish, sides, tau } from "./model-kit.mjs?v=1";

const {sin,cos,abs,sqrt,PI} = Math;
const enamel=0xffffff, carbon=0x20232a, gasket=0x0b0d11, chrome=0xced7df;
const end=2.11;
const smooth=t=>t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);

// Longitudinal stations in metres: Z, half-width, shoulder, deck centre.
// Cubic interpolation keeps paint reflections continuous over the wheel arches.
const body=[
  [-end,.965,.864,.94],[-1.92,1.052,.926,.96],[-1.37,1.098,.957,.912],
  [-.81,1.044,.891,.858],[-.21,1.005,.854,.848],[.59,1.013,.832,.801],
  [1.29,1.078,.926,.746],[1.72,1.048,.824,.706],[1.99,.968,.748,.68],[end,.889,.646,.662]
];
function profile(rows,z) {
  let i=1;
  while(i<rows.length-1 && rows[i][0]<z) i++;
  const a=rows[i-1],b=rows[i],p=rows[i-2]??a,n=rows[i+1]??b;
  const dz=b[0]-a[0], t=(z-a[0])/dz;
  return a.map((y,k)=>y+smooth(t)*(b[k]-y)+t*(1-t)*dz*(
    (1-t)*(b[k]-p[k])/(b[0]-p[0])-t*(n[k]-y)/(n[0]-a[0])));
}
function deck(a,z,lift=0) {
  const [,w,y,h]=profile(body,z), r=abs(a);
  const crease=.032*sin(PI*smooth((r-.54)/.46));
  const crown=.022*(1-r*r)+crease;
  return [w*a,h+(y-h)*smooth((r-.34)/.66)+crown+lift,
    z+Math.sign(z)*.128*(1-a*a)*smooth((abs(z)-1.78)/.33)];
}
function waist(z,y) {
  const [,w,shoulder]=profile(body,z);
  const q=smooth((shoulder-y)/.19);
  return w+.02*q-.091*smooth((.61-y)/.48)+.016*sin(PI*smooth((y-.63)/.115));
}
function flank(side,z,y,lift=0) {
  return [side*(waist(z,y)+lift),y,z];
}
function bumper(sign,x,y,lift=0) {
  const [,w]=profile(body,sign*end);
  return [x,y,sign*(end+(.128+.042*sin(PI*smooth((y-.18)/.65)))*(1-(x/w)**2)+lift)];
}

function panels({shell,trim,metal},fine) {
  const runs=fine?120:92;
  shell.surface(fine?42:32,runs,(u,v)=>deck(u*2-1,end*(v*2-1)),enamel);
  for(const side of sides) {
    shell.surface(runs,12,(u,v)=>{
      const z=end*(u*2-1), y=profile(body,z)[2], d=Math.abs(z)-1.31;
      const bottom=Math.abs(d)<.448 ? .39+sqrt(.448**2-d*d) : .176;
      return flank(side,z,bottom+(y-bottom)*v);
    },enamel,(u,v)=>.54+.46*smooth(v));
    for(const axle of sides) {
      const rim=(u,v,lift=0)=>{
        const a=u*PI, r=.432+.048*v, z=axle*1.31+r*cos(a);
        return flank(side,z,.39+r*sin(a),.031*(1-v)+.012*sin(v*PI)+lift);
      };
      shell.surface(34,4,rim,enamel);
      trim.surface(34,1,(u,v)=>rim(u,0,-.34*v),gasket);
      for(const edge of sides) {
        shell.surface(2,4,(u,v)=>flank(side,1.31*axle+edge*(.432+.048*u),.176+.214*v,.031*(1-u)),enamel);
      }
      // Black liners close off the engine bay behind the tyre.
      trim.surface(26,1,(u,v)=>[side*.732,.165+v*(.233+.45*sin(PI*u)),axle*1.31+.455*cos(PI*u)],gasket);
      // Crimson caliper behind the spinning spokes.
      if(fine) trim.surface(10,2,(u,v)=>{
        const a=(u-.5)*.94,r=.128+v*.083;
        return [side*1.065,.39+r*sin(a),axle*(1.31-r*cos(a))];
      },0xc83321);
    }
    // Recessed cooling inlet and rising sill.
    trim.surface(18,4,(u,v)=>flank(side,-.83+.31*u,.33+.197*(1-u)**4+.316*v*(1-u*u)-.19*v*(1-u)**4,.007),gasket);
    for(let i=0;i<3;i++) trim.surface(9,1,(u,v)=>
      flank(side,-.79+.192*u,.502+.041*i-.068*u+.014*v,.013),0x444952);
    shell.surface(24,4,(u,v)=>flank(side,1.71*(u-.5),.316+.201*(1-u)**8-.14*v,.077*v),enamel);
    trim.surface(26,3,(u,v)=>[side*(1.068-.029*v),.139+v*.053+.036*(2*u-1)**6,1.74*(u-.5)],carbon);
    trim.box(side*.996,.165,0,.153,.047,1.72,carbon);
    // Panel gaps and a flush handle. Follow the actual stamped surface.
    for(const z of [-.564,.724]) trim.surface(1,18,(u,v)=>
      flank(side,z+.009*u-.078*v,.331+.514*v,.004),gasket);
    trim.surface(12,4,(u,v)=>flank(side,-.545+.171*u,.733+.03*v,.012),carbon);
    metal.surface(8,1,(u,v)=>flank(side,-.538+.152*u,.748+.01*v,.015),chrome);
    // Mirror, dark lower casing, reflective inset and a slim repeater.
    trim.rod([side*.86,.945,.674],[side*1.083,1.015,.607],.033,carbon,.045);
    const mirror=(u,v)=>[side*(1.106+.154*cos(tau*u)*sin(PI*v)),
      1.053+.069*cos(PI*v),.606+.115*sin(tau*u)*sin(PI*v)];
    shell.surface(20,6,(u,v)=>mirror(u,.62*v),enamel);
    trim.surface(20,4,(u,v)=>mirror(u,.62+.38*v),carbon);
    metal.surface(18,2,(u,v)=>[side*(1.108+.132*v*cos(tau*u)),1.054+.053*v*sin(tau*u),.478+.036*v*v],chrome);
    trim.surface(10,1,(u,v)=>mirror(u*.45,.55+.054*v),chrome);
  }
  trim.box(0,.173,0,1.78,.07,4.21,gasket);
}

// Z, roof half-width, crown, glass edge. The rocker and glass meet along the
// same deck curve, even where the bonnet falls between the front fenders.
const greenhouse=[
  [-1.79,.773,.966,.961],[-1.392,.742,1.158,1.086],[-.768,.715,1.421,1.323],
  [-.394,.693,1.465,1.392],[.112,.686,1.435,1.361],[.516,.74,1.233,1.129],[1.083,.835,.832,.884]
];
function canopy(a,z,lift=0) {
  const [,w,top,edge]=profile(greenhouse,z);
  return [a*w,top+(edge-top)*(.65*a*a+.35*a**8)+lift,z-.072*a*a*smooth((z-.1)/.8)];
}
function cockpit(trim) {
  // Matte rear shelf and dashboard obscure the shell beneath the tinted glass.
  trim.surface(26,24,(u,v)=>deck((u*2-1)*.877,-1.694+2.64*v,.013),0x121820);
  for (const side of sides) {
    // Contoured bucket seat with a pair of shoulder harnesses.
    trim.surface(14,9,(u,v)=>{
      const a=u*2-1, w=.284-.136*smooth((v-.6)/.2);
      return [side*.389+w*a,.866+.454*v-.052*a*a,-.43-.143*v+.079*a*a];
    },carbon);
    for(const x of [-.068,.068]) trim.surface(4,4,(u,v)=>
      [side*.389+x+.045*(u-.5),.887+.255*v,-.498-.038*v],0x88342c);
    // Tubular roll cage and cross-brace just inside the rear glass.
    trim.rod([side*.64,.932,-1.263],[side*.552,1.289,-.619],.023,0x989da0);
    trim.rod([side*.567,.914,-1.067],[-side*.533,1.227,-.676],.019,0x909798);
  }
  trim.rod([-.552,1.289,-.619],[.552,1.289,-.619],.023,0x989da0);
  // Helmeted driver in the right-hand seat, hands at nine and three.
  const driver=-.389;
  trim.surface(16,7,(u,v)=>[driver+.218*cos(tau*u)*sin(v*PI),
    .91+.182*cos(v*PI),-.238+.168*sin(tau*u)*sin(v*PI)],carbon);
  const helmet=(u,v,offset=0)=>[driver+(.136+offset)*sin(tau*u)*sin(v*PI),
    1.207+.159*cos(v*PI),-.184+(.162+offset)*cos(tau*u)*sin(v*PI)];
  trim.surface(20,10,helmet,0xd6dce2);
  trim.surface(16,3,(u,v)=>helmet(.394*(u-.5),.391+.194*v,.007),gasket);
  trim.surface(16,1,(u,v)=>helmet(.394*(u-.5),.354+.038*v,.005),0xc3422b);
  for (const side of sides) {
    const elbow=[driver+side*.215,.904,.093];
    const hand=[driver+side*.151,.996,.348];
    trim.rod([driver+side*.143,1.024,-.214],elbow,.079,carbon,.061);
    trim.rod(elbow,hand,.059,carbon,.042);
    trim.rod([hand[0],.933,.333],[hand[0],1.043,.354],.046,0xb23827,.046);
    trim.rod([driver,.99,.343],hand,.018,carbon,.012);
  }
  trim.rod([driver,.99,.343],[driver,.891,.513],.042,gasket,.057);
  trim.surface(22,6,(u,v)=>{
    const r=.151+.019*cos(tau*v);
    return [driver+r*cos(tau*u),.99+r*sin(tau*u),.343+.019*sin(tau*v)+.035*sin(tau*u)];
  },carbon);
}
function cabin({shell,trim,glass},fine) {
  const along=u=>-1.79+2.873*u;
  glass.surface(26,44,(u,v)=>canopy(2*u-1,along(v)),0xe1edf6);
  shell.surface(28,12,(u,v)=>canopy(2*u-1,-.687+.838*v,.009),enamel);
  for(const side of sides) {
    const windowAt=(z,v,lift=0)=>{
      const [x,y,start]=canopy(side,z);
      const [bx,by]=deck(side*.91,start);
      return [x+(bx-x)*v+side*(.019*sin(PI*v)+lift),y+(by-y)*v,start];
    };
    glass.surface(46,6,(u,v)=>windowAt(along(u),v),0xe1edf6);
    // Window seals, rear quarter panel, A and B pillars.
    for (const v of [0,.935]) trim.surface(42,1,(u,t)=>windowAt(along(u),v+.065*t,.009),carbon);
    shell.surface(20,5,(u,v)=>windowAt(-1.79+u*(1.074-.493*v),v,.014),enamel);
    trim.surface(5,6,(u,v)=>windowAt(-.419-.087*v+.086*u,v,.013),gasket);
    shell.surface(14,3,(u,v)=>windowAt(.157+u*.926,v*(.101+.9*u**8),.013),enamel);
    trim.surface(4,42,(u,v)=>canopy(side*(1-.102*u),along(v),.005),gasket);
    shell.surface(4,44,(u,v)=>canopy(side*(1-.058*u),along(v),.014),enamel);
    if(fine) {
      trim.surface(12,1,(u,v)=>canopy(side*(.92-.75*u),.89+.066*u+.012*v,.008),carbon);
      trim.surface(4,1,(u,v)=>canopy(side*(.45+.008*u),-.33+.265*v,.012),carbon);
    }
  }
  for (const [z,d] of [[-1.79,.073],[-.72,.034],[.149,.029],[.962,.117]]) {
    trim.surface(24,2,(u,v)=>canopy(u*1.88-.94,z+v*d,.005),gasket);
  }
  if(fine) {
    cockpit(trim);
    for(let i=0;i<11;i++) trim.surface(16,1,(u,v)=>
      canopy(.9*(2*u-1),-1.654+.084*i+.0035*v,.004),0x664c34);
    // Low shark-fin aerial, in the body colour.
    shell.surface(12,4,(u,v)=>[.041*cos(tau*u)*(1-v),1.451+.094*v,-.54-.098*v+.112*sin(tau*u)*(1-v)],enamel);
  }
}

function fascias({shell,trim,metal,leds,headlights},fine) {
  for(const sign of sides) {
    const [,w]=profile(body,sign*end);
    shell.surface(fine?42:32,12,(u,v)=>{
      const a=2*u-1, [,top]=deck(a,sign*end);
      const y=.176+(top-.176)*v;
      const e=smooth((v-.75)/.25);
      const x=a*waist(sign*end,y);
      const curve=.128+.042*(1-e)*sin(PI*smooth((y-.18)/.65));
      return [x,y,sign*(end+curve*(1-a*a))];
    },enamel,(u,v)=>.53+.47*smooth(v*1.8));
    trim.surface(26,2,(u,v)=>bumper(sign,(u-.5)*1.82,.126+.041*v,.102-.013*v),carbon);
    trim.surface(26,3,(u,v)=>bumper(sign,(u-.5)*1.82,.167,.089-.218*v),carbon);
    // Lower cooling grille or rear diffuser, with a tapered bright edge.
    const grille=(u,v,h=0)=>{
      const width=sign>0 ? .558-.087*v : .87-.173*v;
      return bumper(sign,(u*2-1)*width,.166+v*(sign>0 ? .313 : .259),.014+h);
    };
    trim.surface(26,5,grille,gasket);
    for(let i=0;i<6;i++) trim.surface(16,1,(u,v)=>grille(u,.075+.159*i+.039*v,.006),0x323743);
    if(fine) for(let i=1;i<34;i++) trim.surface(1,4,(u,v)=>grille((i+.21*u)/34,v,.009),carbon);
    metal.surface(22,1,(u,v)=>grille(u,.982+.018*v,.016),0x8d969e);
    for(const side of sides) {
      // Small outboard ducts and louvres.
      const intake=(u,v,h=0)=>bumper(sign,side*(w-.102-.174*u+.047*v),.223+v*(sign>0 ? .246 : .312),.021+h);
      trim.surface(8,6,intake,gasket);
      for(let i=0;i<4;i++) trim.surface(8,1,(u,v)=>intake(u,.154+.208*i+.071*v,.014),0x45484f);
    }
  }
  // Smoked rear light panel, continuous lower signature, swept LED blades.
  const belt=(x,v,lift=0)=>bumper(-1,x,.611+.188*v+.051*x*x,.016+lift);
  trim.surface(36,6,(u,v)=>belt(.94*(2*u-1),v),0x121319);
  for(const side of sides) {
    const blade=(u,v,lift=0)=>belt(side*(.156+.752*u),.188+.37*u*u+.49*v*(1-.6*u),lift);
    trim.surface(26,4,(u,v)=>blade(u,v,.011),0x9c1213);
    leds.surface(27,1,(u,v)=>blade(u,.717+.283*v,.016),0xff4732);
    leds.surface(27,1,(u,v)=>blade(u,.041+.199*v,.016),0xff1507);
    if(fine) for(let i=0;i<16;i++) leds.surface(1,1,(u,v)=>blade((i+.46*u)/16,.27+v*.328,.015),0xe51c0c);
    trim.surface(14,1,(u,v)=>belt(side*(.15+.736*u),.056+.046*v,.015),chrome);
    // Paired headlights follow the bonnet into the raised fenders.
    const lamp=(u,v,lift=0)=>deck(side*(.488+.372*u+.039*v),2.106-.258*u*u-.142*v,.012+lift);
    trim.surface(24,5,lamp,0x111620);
    headlights.surface(20,1,(u,v)=>lamp(u,.086+v*.182,.008),0xd9edff);
    for(let i=0;i<3;i++) headlights.surface(6,1,(u,v)=>lamp(.125+.27*i+.179*u,.414+.304*v,.009),0xfbfeff);
    trim.surface(20,3,(u,v)=>bumper(1,side*(.478+.353*u),.511+.161*v+.039*u,.016),0x191e23);
    headlights.surface(20,1,(u,v)=>bumper(1,side*(.489+.327*u),.584+.032*v+.037*u,.022),0xd5edff);
    for(let i=0;i<5;i++) trim.surface(9,1,(u,v)=>deck(side*(.19+.166*u),1.203+.074*i+.038*v,.009),carbon);
    trim.surface(1,28,(u,v)=>deck(side*(.561+.007*u-.102*v),1.032+1.074*v,.004),gasket);
  }
  // Small geometric marque made of folded chrome.
  for(const side of sides) {
    metal.rod([side*.071,.715,-2.285],[0,.661,-2.304],.011,chrome,.014);
    metal.rod([side*.071,.715,-2.285],[0,.739,-2.304],.011,chrome,.009);
  }
}

function rear({shell,trim,metal,leds},fine) {
  const wing=(u,v,lift=0)=>{
    const a=2*u-1;
    return [1.041*a,1.117+.048*a**4+.034*sin(v*3.7)+lift,-2.141+.265*v+.083*a*a];
  };
  trim.surface(32,8,wing,carbon);
  trim.surface(32,1,(u,v)=>wing(u,0,-.027*v),carbon);
  trim.surface(32,5,(u,v)=>wing(u,v,-.027*(1-v)),0x15181f);
  for(const side of sides) {
    // Sculpted endplate, wing stanchion and fasteners.
    shell.surface(9,4,(u,v)=>[side*(1.037+.009*v),1.093+.147*v-.042*u,-2.11+.318*u+.056*v],enamel);
    trim.surface(8,1,(u,v)=>[side*1.047,1.086+.029*v-.042*u,-2.105+.318*u+.011*v],carbon);
    if(fine) for(const z of [-2.018,-1.871]) metal.box(side*1.048,1.154,z,.006,.014,.014,chrome);
    trim.surface(4,5,(u,v)=>[side*(.646+.077*v),.909+.237*v,-1.94+.132*u-.128*v],carbon);
    trim.box(side*.655,.955,-1.881,.086,.041,.166,carbon);
    metal.rod([side*.58,.95,-1.974],[side*.586,1.122,-2.07],.012,chrome);
    if(fine) for(const x of [.64,.68]) metal.box(x*side,.978,-1.92,.016,.007,.017,chrome);
    // Rolled stainless exhaust lip, recessed black bore, inner heat band.
    const pipe=(u,r,z)=>[side*.648+r*cos(tau*u),.288+r*sin(tau*u),z];
    metal.surface(28,1,(u,v)=>pipe(u,.096-.007*v,-2.175-.143*v),0x959ba4);
    metal.surface(28,2,(u,v)=>pipe(u,.089-.016*v,-2.318-.006*sin(v*PI)),chrome);
    trim.surface(28,1,(u,v)=>pipe(u,.073*v,-2.267-.051*v),gasket);
    if(fine) metal.surface(28,1,(u,v)=>pipe(u,.089+.003*v,-2.293-.012*v),0xb7a07e);
  }
  for(let i=-3;i<=3;i++) trim.surface(1,2,(u,v)=>[.144*i,.122+.179*u,-2.36+.162*v+.079*u],carbon);
  trim.box(0,.964,-1.832,.718,.056,.066,gasket);
  leds.box(0,.968,-1.868,.647,.019,.016,0xff2716);
  trim.box(0,.499,-2.259,.608,.201,.058,0x17181d);
  metal.box(0,.494,-2.29,.458,.151,.014,0xeff0db);
  // Embossed 16-03 date plate, readable at close range without a texture.
  const ink=0x12352c;
  const segments=[[-1,1,0],[0,2,1],[1,1,0],[0,0,1],[-1,-1,0],[0,-2,1],[1,-1,0]];
  ["26","013456","012456","12356"].forEach((digits,i)=>{
    for(const segment of digits) {
      const [x,y,horizontal]=segments[segment];
      trim.box((1.5-i)*.076+Math.sign(1.5-i)*.023-x*.022,.482+y*.022,-2.299,
        horizontal ? .045 : .011,horizontal ? .011 : .045,.005,ink);
    }
  });
  trim.box(0,.483,-2.298,.042,.009,.006,ink);
  if(fine) for(let i=-5;i<=5;i++) trim.box(i*.017,.551,-2.298,.011,.013,.004,ink);
}

// All cars in a race share immutable buffers. Paint, brakes and ghost materials
// remain independent, and the cache becomes collectible with the scene.
const fleet=new WeakMap();
function build(fine,wheelGeometry) {
  const models={shell:new Model(),glass:new Model(),trim:new Model(),metal:new Model(),leds:new Model(),headlights:new Model()};
  panels(models,fine);
  cabin(models,fine);
  fascias(models,fine);
  rear(models,fine);
  const geometry={wheel:wheelGeometry(fine)};
  for(const [key,model] of Object.entries(models)) geometry[key]=model.geometry();
  return geometry;
}
export function coachwork(group,paint,preset,scene,wheelGeometry) {
  const fine=preset==="ultramax";
  const key=scene??group;
  if(!fleet.has(key)) fleet.set(key,{});
  const geometry=fleet.get(key)[preset]??=build(fine,wheelGeometry);
  function add(buffer,material) {
    const mesh=new T.Mesh(buffer,material);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    return mesh;
  }
  Object.assign(paint,{side:T.DoubleSide,vertexColors:true,metalness:.47,roughness:.204,clearcoat:1,
    clearcoatRoughness:fine ? .044 : .067,envMapIntensity:1.3});
  add(geometry.shell,paint);
  const glazing=finish({color:0x193448,roughness:.087,metalness:.62,envMapIntensity:1.31,
    transparent:fine,opacity:fine ? .74 : 1});
  glazing.forceSinglePass=true;
  add(geometry.glass,glazing);
  add(geometry.trim,finish({roughness:.395,metalness:.29}));
  add(geometry.metal,finish({roughness:.248,metalness:.72,envMapIntensity:1.26}));
  const light=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  add(geometry.headlights,light);
  add(geometry.leds,light.clone()).userData.lightBars=true;
  const tire=finish({roughness:.435,metalness:.33});
  for(const side of sides) for(const axle of sides) {
    const wheel=add(geometry.wheel,tire);
    wheel.position.set(side*.948,.39,axle*1.31);
    wheel.scale.x=side;
    wheel.userData.wheel=true;
    wheel.userData.front=axle>0;
    wheel.rotation.order="YXZ";
  }
}
