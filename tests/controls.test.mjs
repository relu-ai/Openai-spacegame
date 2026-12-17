import {test} from 'node:test';
import assert from 'node:assert/strict';
import {XRControls,axis,neutralInput} from '../src/controls.mjs';
const pad=(hand,{x=0,y=0,trigger=0,grip=false,primary=false,secondary=false,short=false}={})=>({handedness:hand,gamepad:{
 axes:short?[x,y]:[0,0,x,y],buttons:[{value:trigger,pressed:trigger>.5},{pressed:grip}, {pressed:false},{pressed:false},{pressed:primary},{pressed:secondary}]
}});
test('XR return from an overlay requires neutral controls before moving',()=>{
 const c=new XRControls();
 assert.deepEqual(c.read([pad('right',{trigger:1,primary:true})]),neutralInput());
 assert.deepEqual(c.read([pad('right',{trigger:1,primary:true})]),neutralInput());
 assert.deepEqual(c.read([pad('right',{primary:true})]),neutralInput());
 const fired=c.read([pad('right',{trigger:.7,primary:true})]);assert.equal(fired.thrust,.7);assert.equal(fired.ping,false);
 c.read([pad('right')]);assert.equal(c.read([pad('right',{primary:true})]).ping,true);
 c.reset();assert.deepEqual(c.read([pad('right',{trigger:1})]),neutralInput());
});
test('XR snap turn is discrete, hysteretic, configurable and never pitches the cockpit',()=>{
 const c=new XRControls();c.snapDegrees=45;c.read([pad('right')]);
 let i=c.read([pad('right',{x:1,y:1})]);assert.equal(i.yaw,Math.PI/4);assert.equal(i.pitch,0);
 assert.equal(c.read([pad('right',{x:1})]).yaw,0);
 assert.equal(c.read([pad('right',{x:.4})]).yaw,0);
 c.read([pad('right',{x:0})]);assert.equal(c.read([pad('right',{x:-1})]).yaw,-Math.PI/4);
});
test('XR mapping preserves analogue thrust, brake and translation on both common axis layouts',()=>{
 const c=new XRControls();c.read([pad('left'),pad('right')]);const i=c.read([pad('left',{x:.70,y:-.8,trigger:.4,short:true}),pad('right',{trigger:.85})]);
 assert.equal(i.brake,.4);assert.equal(i.thrust,.85);assert.ok(i.strafe>.5);assert.ok(i.vertical>.6);assert.equal(i.yaw,0);
 assert.equal(axis(.10),0);assert.equal(axis(-1),-1);assert.equal(axis(1),1);
});
test('XR face buttons and grip are one-shot edges, never repeated while held',()=>{
 const c=new XRControls();c.read([pad('left'),pad('right')]);
 const first=c.read([pad('left',{primary:true,secondary:true}),pad('right',{primary:true,grip:true,secondary:true})]);
 assert.equal(first.radiators,true);assert.equal(first.ping,true);assert.equal(first.decoy,true);assert.equal(first.menuRight,true);assert.equal(first.menuLeft,true);
 const again=c.read([pad('left',{primary:true,secondary:true}),pad('right',{primary:true,grip:true,secondary:true})]);
 assert.equal(again.radiators,false);assert.equal(again.ping,false);assert.equal(again.decoy,false);assert.equal(again.menuRight,false);assert.equal(again.menuLeft,false);
});
test('losing all XR controllers disarms the controls',()=>{
 const c=new XRControls();c.read([pad('right')]);assert.equal(c.read([pad('right',{trigger:1})]).thrust,1);
 assert.deepEqual(c.read([]),neutralInput());
 assert.deepEqual(c.read([pad('right',{trigger:1})]),neutralInput());
});

test('left grip recentres without spending a decoy; menu and recenter re-arm after reset',()=>{
 const c=new XRControls();c.read([pad('left'),pad('right')]);
 const a=c.read([pad('left',{grip:true}),pad('right')]);assert.equal(a.recenter,true);assert.equal(a.decoy,false);
 assert.equal(c.read([pad('left',{grip:true})]).recenter,false);
 c.reset();c.read([pad('left',{grip:true,secondary:true})]);
 const b=c.read([pad('left',{grip:true,secondary:true})]);assert.equal(b.recenter,false);assert.equal(b.menuLeft,false);
 c.read([pad('left')]);assert.equal(c.read([pad('left',{secondary:true})]).menuLeft,true);
});
test('one controller reconnecting with held trigger or grip must re-arm',()=>{
 const c=new XRControls();c.read([pad('left'),pad('right')]);assert.equal(c.controllerCount,2);
 c.read([pad('left')]);assert.equal(c.controllerCount,1);
 const blocked=c.read([pad('left'),pad('right',{trigger:1,grip:true})]);assert.equal(c.controllerCount,2);assert.equal(blocked.thrust,0);assert.equal(blocked.decoy,false);
 c.read([pad('left'),pad('right',{grip:true})]);
 const safe=c.read([pad('left'),pad('right',{trigger:.7,grip:true})]);assert.equal(safe.thrust,.7);assert.equal(safe.decoy,false);
});
