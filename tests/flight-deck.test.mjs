import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seatCalibration,headsetCommand,navigationReadout} from '../src/flight-deck.js';
import {XRControls} from '../src/controls.js';
import {V,CONFIG,newWorld,start,step,objective,clamp} from '../src/sim.js';
const approximate=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
test('seated calibration cancels translation and horizontal heading but keeps physical pitch',()=>{
 const pos={x:1.15,y:1.62,z:-.38},yaw=-Math.PI/3,pitch=.27;
 const q={x:Math.sin(pitch/2)*Math.cos(yaw/2),y:Math.cos(pitch/2)*Math.sin(yaw/2),z:-Math.sin(pitch/2)*Math.sin(yaw/2),w:Math.cos(pitch/2)*Math.cos(yaw/2)};
 const cal=seatCalibration(pos,q),c=Math.cos(cal.yaw),s=Math.sin(cal.yaw);
 approximate(cal.yaw,-yaw);
 approximate(pos.x*c+pos.z*s+cal.position[0],0);
 approximate(pos.y+cal.position[1],0);
 approximate(-pos.x*s+pos.z*c+cal.position[2],0);
 // Y rotation cannot alter the vertical component of a physical head pitch.
 const fy=-2*(q.y*q.z-q.w*q.x);approximate(fy,Math.sin(pitch));
});
test('seat calibration remains finite even when looking vertically',()=>{
 const q={x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2};
 const c=seatCalibration({x:0,y:1.6,z:0},q);assert.equal(c.yaw,0);assert.ok(c.position.every(Number.isFinite));
});
test('headset menus never interpret throttle or countermeasure buttons as launch/resume',()=>{
 for(const mode of ['game','menu','result'])assert.equal(headsetCommand({thrust:1,ping:true,radiators:true,decoy:true},mode,true),null);
 assert.equal(headsetCommand({menuRight:true},'menu',false),'START');
 assert.equal(headsetCommand({menuLeft:true},'menu',false),'NEXT');
 assert.equal(headsetCommand({menuLeft:true},'game',false),'PAUSE');
 assert.equal(headsetCommand({menuRight:true},'game',true),'RESUME');
 assert.equal(headsetCommand({menuLeft:true},'game',true),'OPERATIONS');
 assert.equal(headsetCommand({menuRight:true},'result',false),'REPLAY');
 assert.equal(headsetCommand({menuLeft:true},'result',false),'OPERATIONS');
 assert.equal(headsetCommand({menuRight:true,recenter:true},'menu',false),'RECENTER');
});
test('flight director names signed heading, altitude, closing speed and late braking',()=>{
 const d={bearing:-Math.PI*.75,vertical:40,range:130,speed:35,stoppingDistance:23,closingSpeed:-8,objective:{range:110,speed:22}};
 const n=navigationReadout(d);assert.equal(n.heading,'LEFT 135°');assert.equal(n.altitude,'UP 40m');assert.equal(n.arrow,-1);assert.equal(n.closing,-8);assert.equal(n.overspeed,true);
 const n2=navigationReadout({...d,bearing:0,vertical:0,range:700,speed:18});assert.equal(n2.heading,'ON BEARING');assert.equal(n2.altitude,'LEVEL');assert.equal(n2.overspeed,false);
});
const pad=(hand,{x=0,y=0,trigger=0}={})=>({handedness:hand,gamepad:{axes:[0,0,x,y],buttons:[{value:trigger,pressed:trigger>.5},{pressed:false},{pressed:false},{pressed:false},{pressed:false},{pressed:false}]}});
const analog=n=>n===0?0:Math.sign(n)*(.16+.84*Math.min(1,Math.abs(n)));
for(const id of ['black-ice','ash-ledger','drift-check']){
 test(id+' can be completed through actual Quest control mapping, no artificial pitch',()=>{
  const w=start(newWorld(91287,id)),c=new XRControls();c.read([pad('left'),pad('right')]);let phase=0,snapAt=0,snaps=0;
  const route=[[150,155,-225],[380,155,-405],[535,0,-575]];
  for(let t=0;t<200&&w.status==='RUNNING';t+=CONFIG.step){
   const s=w.player;
   if(id==='black-ice'&&w.stage==='EXTRACT'&&phase<2&&V.dist(s.p,route[phase])<35)phase++;
   const goal=id==='black-ice'&&w.stage==='EXTRACT'?route[phase]:objective(w),delta=V.sub(goal,s.p),range=V.len(delta);
   const max=id==='drift-check'?15:id==='ash-ledger'?(w.stage==='UPLINK'?20:23):25,standoff=id==='ash-ledger'?55:28;
   const desired=V.mul(V.norm(delta),Math.min(max,Math.max(0,(range-standoff)*(id==='ash-ledger'?.27:.3)))),dv=V.sub(desired,s.v);
   const horizontal=Math.hypot(dv[0],dv[2]),yaw=horizontal>.4?Math.atan2(dv[0],-dv[2]):s.yaw,err=Math.atan2(Math.sin(yaw-s.yaw),Math.cos(yaw-s.yaw));
   let snap=0;if(Math.abs(err)>Math.PI/10&&t>=snapAt&&horizontal>.6){snap=Math.sign(err);snapAt=t+.15;}
   const f=[Math.sin(s.yaw),0,-Math.cos(s.yaw)],right=[Math.cos(s.yaw),0,Math.sin(s.yaw)];
   const thrust=Math.min(.6,Math.max(0,V.dot(dv,f)/12)),side=clamp(V.dot(dv,right)/8.16,-.6,.6),vertical=clamp(dv[1]/8.16,-.6,.6);
   const brake=V.dot(dv,f)<-.3&&V.dot(dv,s.v)<0?Math.min(.4,V.len(dv)/14):0;
   const input=c.read([pad('left',{x:analog(side),y:analog(-vertical),trigger:brake}),pad('right',{x:snap,trigger:thrust})]);
   if(input.yaw)snaps++;
   assert.equal(input.pitch,0);step(w,input);
  }
  assert.equal(w.status,'WON');assert.ok(w.player.hull>80);assert.ok(w.time<120);assert.ok(snaps>0);assert.equal(w.player.pitch,0);
 });
}
