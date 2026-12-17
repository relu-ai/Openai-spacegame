import {test} from 'node:test';
import assert from 'node:assert/strict';
import {V,CONFIG,newWorld,start,step,lineClear,objective,telemetry} from '../src/sim.mjs';
const tick=(w,input={},seconds=1)=>{for(let n=0;n<Math.round(seconds/CONFIG.step);n++)step(w,input,CONFIG.step);return w;};
const free=()=>{const w=start(newWorld());w.hunters=[];w.rocks=[];return w;};
test('world generation deterministic with separated rocks and protected endpoints',()=>{
 const a=newWorld(12),b=newWorld(12);assert.deepEqual(a.rocks,b.rocks);assert.equal(a.rocks.length,52);
 for(let i=0;i<a.rocks.length;i++)for(let j=i+1;j<a.rocks.length;j++)assert.ok(V.dist(a.rocks[i].p,a.rocks[j].p)>a.rocks[i].r+a.rocks[j].r-2);
});
test('inertial drift keeps momentum without control, reverse burn and brake reduce speed',()=>{
 const w=free();tick(w,{thrust:1},1);assert.ok(V.len(w.player.v)>20);const before=V.len(w.player.v);
 tick(w,{},2);assert.ok(Math.abs(V.len(w.player.v)-before)<.01);assert.ok(w.player.p[2]<525);
 tick(w,{brake:1},1);assert.ok(V.len(w.player.v)<.01);
});
test('thrust increases signature, radiators cool but raise emission while open',()=>{
 const w=free();tick(w,{thrust:1},2);const hot=w.player.heat;assert.ok(hot>30);assert.ok(w.player.signature>40);
 step(w,{radiators:true});assert.equal(w.player.radiators,true);tick(w,{},2);assert.ok(w.player.heat<hot);assert.ok(w.player.signature>=19);step(w,{radiators:true});assert.equal(w.player.radiators,false);
});
test('rock masks line of sight and off-axis rock does not',()=>{
 assert.equal(lineClear([0,0,0],[0,0,-200],[{p:[0,0,-100],r:30}]),false);
 assert.equal(lineClear([0,0,0],[0,0,-200],[{p:[55,0,-100],r:30}]),true);
});
test('ping causes investigation of last known position through cover but does not instantly lock',()=>{
 const w=start(newWorld());const h=w.hunters[0];w.rocks=[{p:V.mul(V.add(w.player.p,h.p),.5),r:50}];step(w,{ping:true});tick(w,{},1.4);
 assert.ok(h.lastKnown);assert.equal(h.state,'INVESTIGATE');assert.ok(h.lock<.5);assert.ok(w.player.pingCooldown>0);
 const p=[...w.player.p];w.player.p=[10000,10000,10000];tick(w,{},24);assert.equal(h.state,'PATROL');assert.equal(h.lastKnown,null);
});
test('relayed data requires proximity and low speed, extraction completes mission',()=>{
 const w=free();w.player.p=[...w.relay];w.player.v=[40,0,0];tick(w,{},1);assert.equal(w.data,0);
 w.player.p=[...w.relay];w.player.v=[0,0,0];tick(w,{},9.2);assert.equal(w.stage,'EXTRACT');assert.equal(w.data,1);assert.equal(objective(w),w.extraction);
 w.player.p=[...w.extraction];step(w);assert.equal(w.status,'WON');
});
test('collision damages hull; hunter lock damages exposed stationary ship',()=>{
 const w=free();w.rocks=[{p:[0,0,500],r:30}];w.player.p=[0,0,540];w.player.v=[0,0,-80];tick(w,{},.2);assert.ok(w.player.hull<100);
 const h=start(newWorld());h.rocks=[];h.player.p=[...h.hunters[0].p];h.player.heat=100;
 tick(h,{thrust:.8},8);assert.ok(h.player.hull<100,'expected sustained exposed burn to receive damage');
});
test('hull depletion ends mission and state remains frozen',()=>{
 const w=free();w.player.hull=0;step(w);assert.equal(w.status,'LOST');const time=w.time;tick(w,{thrust:1},1);assert.equal(w.time,time);
});
test('telemetry has finite values and objective bearing',()=>{const w=newWorld();const d=telemetry(w);assert.ok(Number.isFinite(d.bearing));assert.ok(d.range>700);assert.equal(d.speed,0);});
test('a full conservative flight through the actual debris field completes without bypassing AI or collisions',()=>{
 const w=start(newWorld());let phase=0;
 const route=[[150,155,-225],[380,155,-405],[535,0,-575]];
 for(let t=0;t<130&&w.status==='RUNNING';t+=CONFIG.step){
  const s=w.player;
  if(w.stage==='EXTRACT'&&phase<2&&V.dist(s.p,route[phase])<35)phase++;
  const goal=w.stage==='EXTRACT'?route[phase]:objective(w),delta=V.sub(goal,s.p),range=V.len(delta);
  const desired=V.mul(V.norm(delta),Math.min(25,Math.max(0,(range-28)*.3))),dv=V.sub(desired,s.v);
  const yaw=Math.atan2(dv[0],-dv[2]),pitch=Math.atan2(dv[1],Math.hypot(dv[0],dv[2]));
  const u=V.len(dv)>.4?{yaw:Math.atan2(Math.sin(yaw-s.yaw),Math.cos(yaw-s.yaw)),pitch:pitch-s.pitch,thrust:Math.min(.6,V.len(dv)/12)}:{};
  step(w,u);
 }
 assert.equal(w.status,'WON');
 assert.ok(w.player.hull>80);
 assert.ok(w.time<110);
});
