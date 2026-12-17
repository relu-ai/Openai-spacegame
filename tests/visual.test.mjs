import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shipBlueprint,MATERIAL_KEYS,ringHullPositions} from '../src/blueprints.mjs';
import {cueDirection} from '../src/audio.mjs';
const classes=['recon','patrol','picket','relay','freight'];
const roles=(type,role)=>shipBlueprint(type).filter(p=>p.role===role);
test('each spacecraft blueprint is deterministic, finite and within a static material budget',()=>{
 for(const type of classes){
  const a=shipBlueprint(type),b=shipBlueprint(type);
  assert.deepEqual(a,b);assert.ok(a.length>=30);assert.ok(a.length<220);
  assert.ok(new Set(a.map(p=>p.material)).size<=12);
  for(const part of a){
   assert.ok(MATERIAL_KEYS.includes(part.material));assert.equal(part.p.length,3);
   assert.ok(part.p.every(Number.isFinite));assert.ok(part.rotation.every(Number.isFinite));
   for(const dimension of part.dimensions.flat(Infinity))assert.ok(typeof dimension==='string'||Number.isFinite(dimension));
  }
 }
});
test('patrol and sentinel have different structural silhouettes, propulsion and equipment',()=>{
 assert.equal(roles('patrol','engine glow').length,2);assert.equal(roles('picket','engine glow').length,1);
 assert.ok(roles('patrol','propulsion spine').length);
 assert.ok(roles('picket','sensor tower').length);
 assert.ok(roles('patrol','radiator').every(p=>p.dimensions[1]<p.dimensions[0]));
 assert.ok(roles('picket','radiator').every(p=>p.dimensions[0]<p.dimensions[1]));
 assert.ok(roles('patrol','propellant').length>=4);
 assert.ok(roles('picket','docking aperture').length);
 assert.notDeepEqual(shipBlueprint('patrol'),shipBlueprint('picket'));
});
test('relay is non-propelled infrastructure and freight carries modular cargo',()=>{
 assert.equal(roles('recon','engine glow').length,1);assert.equal(roles('recon','heat sink bay').length,2);
 assert.equal(roles('relay','engine glow').length,0);assert.equal(roles('relay','power array').length,2);
 assert.equal(roles('relay','antenna').length,1);
 assert.equal(roles('freight','cargo cassette').length,8);assert.equal(roles('freight','engine glow').length,2);
});
test('custom hull has finite, non-degenerate outward-facing facets and closed caps',()=>{
 const sides=8,sections=[[-4,1,1],[-1,2,1.5],[4,1,1]],p=ringHullPositions(sections,sides);
 assert.equal(p.length,(sections.length-1)*sides*2*9+sides*2*9);
 assert.ok(p.every(Number.isFinite));
 const cross=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 for(let i=0;i<p.length;i+=9){
  const a=p.slice(i,i+3),b=p.slice(i+3,i+6),c=p.slice(i+6,i+9),n=cross(b.map((x,j)=>x-a[j]),c.map((x,j)=>x-a[j]));
  assert.ok(Math.hypot(...n)>1e-5);
  const onFront=a[2]===-4&&b[2]===-4&&c[2]===-4,onBack=a[2]===4&&b[2]===4&&c[2]===4;
  if(onFront)assert.ok(n[2]<0);else if(onBack)assert.ok(n[2]>0);else assert.ok(n[0]*(a[0]+b[0]+c[0])+n[1]*(a[1]+b[1]+c[1])>0);
 }
});
test('spatial instrument cues use the same world bearing convention as flight',()=>{
 assert.deepEqual(cueDirection(0),[0,0,-1]);const right=cueDirection(Math.PI/2);assert.ok(right[0]>.999);assert.ok(Math.abs(right[2])<1e-6);
 const up=cueDirection(.5,Math.PI/2);assert.ok(up[1]>.999);assert.ok(Math.abs(up[0])<1e-6);
});
