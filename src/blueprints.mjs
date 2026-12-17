// Original low-poly spacecraft component layouts in metres, nose along -Z.
// Blueprint data is independent of Three.js and can be validated in Node.
export const MATERIAL_KEYS=Object.freeze(['hull','armour','frame','tank','ceramic','copper','radiator','dark','exhaust','signal','mark','dish']);
const add=(a,kind,material,p,dimensions,role,rotation=[0,0,0])=>a.push({kind,material,p,dimensions,role,rotation});
const box=(a,m,p,size,role='structure',r)=>add(a,'box',m,p,size,role,r);
const cylinder=(a,m,p,back,front,length,role='structure',axis='z')=>add(a,'cylinder',m,p,[back,front,length,axis],role);
const ring=(a,m,p,radius,role='coupling')=>add(a,'ring',m,p,[radius],role);
const hull=(a,m,p,sections,role='pressure hull')=>add(a,'hull',m,p,sections,role);
const beam=(a,m,from,to,w=.3,h=w,role='truss')=>add(a,'beam',m,[0,0,0],[from,to,w,h],role);
const dish=(a,m,p,r,depth,rotation)=>add(a,'dish',m,p,[r,depth],'antenna',rotation);
function tank(a,x,y,z,r,l){
  cylinder(a,'tank',[x,y,z],r,r,l,'propellant');
  cylinder(a,'armour',[x,y,z-l/2-.15],r*.9,r,.65,'tank cap');
  cylinder(a,'armour',[x,y,z+l/2+.15],r,r*.9,.65,'tank cap');
  for(const s of [-1,1])ring(a,'copper',[x,y,z+s*l*.34],r*1.02,'tank band');
}
function bell(a,x,y,z,r,l){
  cylinder(a,'frame',[x,y,z-l*.47],r*.66,r*.75,l*.50,'engine mount');
  cylinder(a,'ceramic',[x,y,z],r,r*.57,l,'nozzle');
  cylinder(a,'dark',[x,y,z+l*.43],r*.88,r*.64,l*.15,'nozzle throat');
  cylinder(a,'exhaust',[x,y,z+l*.52],r*.73,r*.73,.12,'engine glow');
  ring(a,'armour',[x,y,z+l*.51],r*.98,'nozzle rim');
  ring(a,'copper',[x,y,z-l*.25],r*.74,'engine collar');
}
function radiator(a,x,y,z,w,l,orientation='horizontal'){
  if(orientation==='vertical'){
    box(a,'radiator',[x,y,z],[.28,w,l],'radiator');
    for(let i=0;i<7;i++)box(a,'frame',[x,y,z-l*.44+i*l*.147],[.52,w+.10,.10],'radiator vane');
    for(const sign of [-1,1])box(a,'copper',[x,y+sign*w*.47,z],[.52,.15,l],'coolant manifold');
  }else{
    box(a,'radiator',[x,y,z],[w,.28,l],'radiator');
    for(let i=0;i<7;i++)box(a,'frame',[x,y,z-l*.44+i*l*.147],[w+.10,.52,.10],'radiator vane');
    for(const sign of [-1,1])box(a,'copper',[x+sign*w*.47,y,z],[.15,.52,l],'coolant manifold');
  }
}
function docking(a,x,y,z,r){
  cylinder(a,'frame',[x,y,z],r,r,.65,'docking collar');
  ring(a,'armour',[x,y,z-.40],r*.94,'docking collar');
  cylinder(a,'dark',[x,y,z-.46],r*.66,r*.66,.09,'docking aperture');
}
function nav(a,x,y,z){box(a,'signal',[x,y,z],[.22,.22,.30],'navigation light');}
function rcs(a,x,y,z){
  box(a,'armour',[x,y,z],[1.06,1.14,1.55],'RCS module');
  cylinder(a,'dark',[x,y+.61,z],.29,.29,.21,'RCS port','y');
  box(a,'mark',[x,y+.62,z-.47],[.48,.035,.30],'identification');
}
function patrol(){
  const a=[];
  hull(a,'frame',[0,0,0],[[-13,1.55,1.35],[-10,2,1.6],[12,1.7,1.45],[15,1.42,1.20]],'propulsion spine');
  hull(a,'hull',[0,0,-8],[[-10,1.15,.95],[-8,2.8,2.15],[-2,3.25,2.50],[2,2.48,2.05],[4,1.52,1.20]],'command pressure hull');
  // Window recess, navigation equipment and layered armour.
  box(a,'dark',[0,1.39,-15.35],[2.62,.28,1.48],'bridge windows',[.19,0,0]);
  box(a,'armour',[0,-1.45,-12.8],[4.4,.35,4.3],'belly armour');
  box(a,'ceramic',[0,2.35,-9],[2.7,.22,3.4],'sensor deck');
  box(a,'mark',[0,2.51,-9.85],[1.80,.06,.35],'identification');
  docking(a,0,0,-18.05,.86);
  for(const sign of [-1,1]){
    box(a,'armour',[sign*2.42,.04,-10.2],[1.4,2.6,5.7],'side armour',[0,0,sign*.12]);
    box(a,'mark',[sign*3.12,.35,-10.7],[.045,.28,2.0],'identification');
    for(const y of [-1.4,1.4])tank(a,sign*3.55,y,2.2,1.13,11.4);
    for(const z of [-3,4,10]){
      beam(a,'frame',[sign*1.4,0,z],[sign*5.5,0,z],.60,.62,'outrigger');
      beam(a,'frame',[sign*1.35,1.0,z-1.8],[sign*5.5,0,z],.34,.34,'diagonal truss');
      beam(a,'frame',[sign*1.35,-1.0,z+1.8],[sign*5.5,0,z],.34,.34,'diagonal truss');
    }
    radiator(a,sign*7.0,0,1.75,3.5,14);
    rcs(a,sign*3.2,1.13,-12.5);
    bell(a,sign*2.5,0,14.7,2.15,4.5);
    beam(a,'copper',[sign*2,1.85,-3],[sign*2,1.85,12],.20,.2,'propellant pipe');
    nav(a,sign*8.7,0,8.7);
  }
  for(let z=-4;z<=10;z+=3)ring(a,'armour',[0,0,z],1.87,'spine flange');
  box(a,'frame',[0,2.15,-3],[.65,2.9,1.05],'sensor mast');dish(a,'dish',[0,3.9,-3.1],1.35,.46,[.40,0,0]);
  box(a,'ceramic',[0,1.9,10.8],[3.1,.65,3.2],'power bus');
  return a;
}
function picket(){
  const a=[];
  // Shorter, taller, single-engine sentinel with a heavy sensor tower.
  hull(a,'hull',[0,0,0],[[-16,.75,.78],[-12,2.65,2.1],[-6,3.0,2.65],[0,2.25,2.55],[8,1.55,1.55],[13,1.55,1.55]],'pressure hull');
  hull(a,'armour',[0,0,0],[[-13,1.9,1.7],[-11,2.75,2.12],[-7,3.10,2.32]],'forward armour');
  box(a,'dark',[0,1.68,-11.7],[2.8,.2,1.75],'bridge windows',[.35,0,0]);
  docking(a,0,0,-16.25,.75);
  for(const sign of [-1,1]){
    tank(a,sign*3.15,0,5,1.65,8.0);
    beam(a,'frame',[sign*1.7,0,1],[sign*4.4,0,3],.55,.55,'tank support');
    beam(a,'frame',[sign*1.7,0,9],[sign*4.4,0,8],.55,.55,'tank support');
    box(a,'frame',[sign*4.38,0,1.8],[.45,5.7,2.1],'radiator stanchion');
    radiator(a,sign*4.65,0,5.0,7.3,10,'vertical');
    rcs(a,sign*2.75,1.3,-8.8);nav(a,sign*4.65,3.70,.25);
    box(a,'mark',[sign*2.72,-.2,-10.3],[.055,1.2,.36],'identification');
  }
  bell(a,0,0,14.8,2.72,5.9);
  box(a,'frame',[0,3.15,-3],[1.75,3.1,3.2],'sensor tower');
  box(a,'ceramic',[0,4.78,-3],[2.65,.38,2.75],'sensor array');
  dish(a,'dish',[0,5.0,-3.6],2.05,.78,[.2,0,0]);nav(a,0,5.95,-3.8);
  ring(a,'copper',[0,0,8.1],1.67,'power collar');
  return a;
}
function relay(){
  const a=[];
  cylinder(a,'hull',[0,0,0],4.7,4.7,13,'station pressure hull');
  cylinder(a,'armour',[0,0,-8],3.7,3.0,3,'equipment collar');
  docking(a,0,0,-10.1,2.1);
  cylinder(a,'frame',[0,0,8],3.7,3.3,3.6,'power unit');
  for(const z of [-5.3,-2.5,3.6,6.2])ring(a,'copper',[0,0,z],4.38,'service band');
  for(const sign of [-1,1]){
    beam(a,'frame',[sign*3.4,0,0],[sign*18,0,0],.65,.66,'solar truss');
    beam(a,'frame',[sign*3.4,0,-3],[sign*17,0,0],.42,.42,'diagonal truss');
    beam(a,'frame',[sign*3.4,0,3],[sign*17,0,0],.42,.42,'diagonal truss');
    box(a,'radiator',[sign*18.1,0,0],[11,.28,8.5],'power array');
    for(let i=0;i<7;i++)box(a,'ceramic',[sign*(13.3+i*1.58),.19,0],[.10,.16,8.5],'array rib');
    for(const z of [-4.25,0,4.25])box(a,'frame',[sign*18.1,.12,z],[11,.28,.12],'array bus');
    box(a,'frame',[sign*4.0,2,0],[.4,4.6,.4],'antenna mast');
    box(a,'copper',[sign*4.0,4.31,0],[2.9,.24,.24],'antenna crossbar');nav(a,sign*23.55,0,0);
  }
  cylinder(a,'frame',[0,5,0],.5,.5,3,'dish pedestal','y');
  dish(a,'dish',[0,6.3,0],5.05,1.85,[.30,0,.10]);
  beam(a,'frame',[0,6.1,0],[0,9.1,0],.26,.26,'dish receiver arm');
  box(a,'signal',[0,9.0,0],[.28,.4,.28],'beacon');
  return a;
}
function freight(){
  const a=[];
  hull(a,'frame',[0,0,0],[[-25,1.45,1.35],[-20,1.9,1.6],[20,1.9,1.6],[23,1.4,1.25]],'cargo spine');
  hull(a,'hull',[0,0,-18],[[-7,1.5,1.3],[-4,3.1,2.5],[4,3.15,2.5],[8,2,1.5]],'command hull');
  box(a,'dark',[0,1.87,-22],[2.7,.28,1.5],'bridge windows');
  for(let i=0;i<4;i++){
    const z=-9+i*7;
    for(const sign of [-1,1]){
      box(a,i%2===0?'tank':'hull',[sign*3.15,0,z],[4.55,4.0,6.45],'cargo cassette');
      for(const dz of [-2.85,2.85])box(a,'frame',[sign*3.15,0,z+dz],[4.65,4.14,.25],'cargo strapping');
      box(a,'mark',[sign*5.46,.25,z],[.055,.35,1.4],'identification');
    }
  }
  for(const sign of [-1,1]){
    tank(a,sign*3.15,0,18,1.6,7);
    radiator(a,sign*7.5,0,15,3.4,7);
    bell(a,sign*2.25,0,25.5,2.12,4.4);
    nav(a,sign*9,0,16);
  }
  docking(a,0,0,-25.1,1.25);return a;
}
function recon(){
  const a=[];
  // The player's quiet reconnaissance courier: no fighter wings, slim
  // pressure shell, insulated tanks, folded radiator panels and aft motor.
  hull(a,'hull',[0,0,0],[[-13,.58,.68],[-10,1.45,1.12],[-6,1.75,1.44],[2,1.6,1.35],[9,1.15,1.12],[12,.95,.94]],'pressure hull');
  hull(a,'armour',[0,0,0],[[-11,1.0,.93],[-9,1.50,1.22],[-5,1.78,1.50]],'forward shielding');
  box(a,'dark',[0,1.015,-9.6],[1.55,.18,1.45],'bridge windows',[.26,0,0]);
  docking(a,0,0,-13.2,.48);box(a,'ceramic',[0,1.34,-2],[1.1,.14,2.3],'low profile sensor array');
  for(const sign of [-1,1]){
    tank(a,sign*1.87,0,4.07,.87,7.4);
    beam(a,'frame',[sign*1.1,0,.3],[sign*2.65,0,2.3],.30,.36,'tank support');
    beam(a,'frame',[sign*1.1,0,8.1],[sign*2.65,0,7.4],.30,.36,'tank support');
    // Radiators are visibly stowed along the hull rather than wing-like.
    radiator(a,sign*2.75,-.26,3,1.1,7.0,'vertical');
    box(a,'armour',[sign*1.9,-.8,-3.6],[.64,.9,3.25],'heat sink bay');
    box(a,'mark',[sign*2.1,-.35,-3.3],[.045,.28,1.15],'identification');
    rcs(a,sign*1.55,.45,-6.3);nav(a,sign*2.7,-.25,6.5);
  }
  bell(a,0,0,12.25,1.72,3.65);
  box(a,'frame',[0,1.33,3.7],[.65,.65,3.4],'service bus');ring(a,'copper',[0,0,9.05],1.19,'engine collar');
  return a;
}
const builders={recon,patrol,picket,relay,freight};
export function shipBlueprint(type='patrol'){
  const fn=builders[type];if(!fn)throw new Error('Unknown spacecraft class: '+type);return fn();
}
// Non-indexed, outward-facing hull triangles. The stations must be ordered
// from nose to stern; this is useful for testable tapered pressure hulls.
export function ringHullPositions(sections,sides=8){
  const out=[],vertex=(section,i)=>{const [z,rx,ry]=section,a=(i+.5)*Math.PI*2/sides;return [Math.cos(a)*rx,Math.sin(a)*ry,z];};
  const tri=(a,b,c)=>out.push(...a,...b,...c);
  for(let s=0;s<sections.length-1;s++)for(let i=0;i<sides;i++){
    const a=vertex(sections[s],i),b=vertex(sections[s],i+1),c=vertex(sections[s+1],i),d=vertex(sections[s+1],i+1);
    tri(a,b,d);tri(a,d,c);
  }
  const front=sections[0],back=sections.at(-1);
  for(let i=0;i<sides;i++){tri([0,0,front[0]],vertex(front,i+1),vertex(front,i));tri([0,0,back[0]],vertex(back,i),vertex(back,i+1));}
  return out;
}
