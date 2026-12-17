import {test} from 'node:test';
import assert from 'node:assert/strict';
import {V,CONFIG,newWorld,start,step,objective,telemetry,collisionForecast} from '../src/sim.js';
import {MISSIONS,missionById} from '../src/missions.js';
const tick=(w,seconds=1,input={})=>{for(let i=0;i<Math.round(seconds/CONFIG.step);i++)step(w,input);return w;};
function free(){const w=start(newWorld(91287,'ash-ledger'));w.rocks=[];w.hunters=[];return w;}
function readyLink(){
  const w=free();w.player.p=[...w.relay];tick(w,8.1);
  assert.equal(w.stage,'UPLINK');w.player.p=V.add(w.uplink,[-100,0,0]);return w;
}
test('mission catalogue produces distinct authored scenarios and independent world state',()=>{
  const a=newWorld(),b=newWorld(91287,'ash-ledger'),c=newWorld(91287,'ash-ledger');
  assert.equal(a.missionId,'black-ice');assert.equal(b.missionId,'ash-ledger');assert.deepEqual(b.rocks,c.rocks);
  assert.notDeepEqual(a.rocks,b.rocks);assert.notDeepEqual(a.relay,b.relay);assert.notDeepEqual(a.hunters[0].path,b.hunters[0].path);
  assert.equal(b.rocks.length,52);assert.equal(MISSIONS[b.missionId].reconModel,'freight');
  assert.equal(missionById('unknown').id,'black-ice');
  b.player.p[0]=0;b.hunters[0].path[0][0]=0;
  assert.notDeepEqual(b.player.p,c.player.p);assert.notDeepEqual(b.hunters[0].path,c.hunters[0].path);
  for(let i=0;i<c.rocks.length;i++)for(let j=i+1;j<c.rocks.length;j++)assert.ok(V.dist(c.rocks[i].p,c.rocks[j].p)>c.rocks[i].r+c.rocks[j].r);
});
test('freighter ledger requires slow rendezvous; cannot skip the uplink or extract early',()=>{
  const w=free();w.player.p=[...w.extraction];tick(w,1);assert.equal(w.status,'RUNNING');assert.equal(w.data,0);
  w.player.p=[...w.relay];w.player.v=[20,0,0];tick(w,.2);assert.equal(w.data,0);
  w.player.v=[0,0,0];tick(w,8.1);assert.equal(w.stage,'UPLINK');assert.equal(w.data,1);assert.equal(objective(w),w.uplink);
  w.player.p=[...w.extraction];tick(w,1);assert.equal(w.status,'RUNNING');assert.equal(w.transmitted,0);
});
test('optical transmission rejects excessive signature, velocity, distance and obstructed sightline',()=>{
  const w=readyLink();
  w.player.heat=100;tick(w,.5);assert.equal(w.transmitted,0);assert.match(w.message,/Signature/);
  w.player.heat=0;w.player.v=[0,0,18];tick(w,.5);assert.equal(w.transmitted,0);assert.match(w.message,/Slow/);
  w.player.v=[0,0,0];w.player.p=V.add(w.uplink,[-100,0,0]);w.rocks=[{p:V.add(w.uplink,[-50,0,0]),r:14}];tick(w,.5);
  assert.equal(w.transmitted,0);assert.match(w.message,/blocked/);
  w.rocks=[];w.player.p=V.add(w.uplink,[-200,0,0]);tick(w,.5);assert.equal(w.transmitted,0);assert.match(w.message,/Approach/);
});
test('optical link must be uninterrupted; dropping a link resets only the packet',()=>{
  const w=readyLink();tick(w,3);assert.ok(w.transmitted>.36&&w.transmitted<.39);
  w.player.heat=85;step(w);assert.equal(w.transmitted,0);assert.equal(w.data,1);
  w.player.heat=0;tick(w,7.9);assert.equal(w.stage,'UPLINK');assert.ok(w.transmitted>.9);
  tick(w,.2);assert.equal(w.stage,'EXTRACT');assert.equal(w.transmitted,1);assert.equal(objective(w),w.extraction);
  w.player.p=[...w.extraction];step(w);assert.equal(w.status,'WON');
});
test('debrief counts actions actually executed, is frozen on loss and reset on replay',()=>{
  const w=free();step(w,{ping:true,decoy:true});step(w,{ping:true,decoy:true});assert.equal(w.stats.scans,1);assert.equal(w.stats.decoys,1);
  assert.ok(w.stats.peakHeat>12);assert.ok(w.stats.peakSignature>9);
  w.player.hull=0;step(w);assert.equal(w.status,'LOST');const stats={...w.stats};tick(w,1,{thrust:1});assert.deepEqual(w.stats,stats);
  const fresh=newWorld(91287,'ash-ledger');assert.equal(fresh.stats.scans,0);assert.equal(fresh.stats.decoys,0);
});
test('hull loss takes precedence over extraction',()=>{
  const w=readyLink();tick(w,8.1);w.player.p=[...w.extraction];w.player.hull=0;step(w);
  assert.equal(w.status,'LOST');assert.ok(!w.events.some(e=>e.type==='win'));
});
test('thermal and closing-speed telemetry describe current stage and carry independent debrief snapshots',()=>{
  const w=readyLink();const d=telemetry(w);assert.equal(d.objective.name,'OPTICAL LINK');assert.equal(d.objective.label,'LINK');assert.equal(d.objective.range,145);
  w.player.v=[10,0,0];assert.equal(telemetry(w).closingSpeed,10);
  w.player.v=[-10,0,0];assert.equal(telemetry(w).closingSpeed,-10);
  d.stats.scans=999;assert.equal(w.stats.scans,0);
});
test('drift forecast uses true 3D momentum, closest impact, and braking margin',()=>{
  const w=free();w.player.p=[0,0,0];w.player.v=[30,0,0];w.player.yaw=0;
  w.rocks=[{p:[150,0,0],r:20},{p:[80,0,0],r:20},{p:[30,0,-90],r:45}];
  let f=collisionForecast(w);assert.ok(Math.abs(f.distance-57.2)<.0001);assert.ok(f.urgent);
  w.player.v=[0,30,0];assert.equal(collisionForecast(w),null);
  w.player.v=[-30,0,0];assert.equal(collisionForecast(w),null);
  w.player.v=[0,0,0];assert.equal(collisionForecast(w),null);
  w.player.v=[30,0,0];w.rocks=[{p:[600,0,0],r:20}];assert.equal(collisionForecast(w),null);
});
test('Ash Ledger is fully flyable with real mechanics and hunters on five field seeds',()=>{
  for(const seed of [91287,12,1,808,888]){
    const w=start(newWorld(seed,'ash-ledger')),stages=new Set([w.stage]);
    for(let t=0;t<180&&w.status==='RUNNING';t+=CONFIG.step){
      const s=w.player,delta=V.sub(objective(w),s.p),range=V.len(delta);
      const desired=V.mul(V.norm(delta),Math.min(w.stage==='UPLINK'?20:23,Math.max(0,(range-55)*.27))),dv=V.sub(desired,s.v);
      const yaw=Math.atan2(dv[0],-dv[2]),pitch=Math.atan2(dv[1],Math.hypot(dv[0],dv[2]));
      const u=V.len(dv)>.4?{yaw:Math.atan2(Math.sin(yaw-s.yaw),Math.cos(yaw-s.yaw)),pitch:pitch-s.pitch,thrust:Math.min(.6,V.len(dv)/12)}:{};
      step(w,u);stages.add(w.stage);
    }
    assert.deepEqual([...stages],['RECON','UPLINK','EXTRACT']);assert.equal(w.status,'WON',String(seed));assert.ok(w.player.hull>80,String(seed));assert.ok(w.time<120);assert.equal(w.transmitted,1);
  }
});

test('Drift Check provides a non-hostile calibration range with real flight and thermal gates',()=>{
 const w=start(newWorld(91287,'drift-check'));assert.equal(w.hunters.length,0);assert.equal(w.rocks.length,16);
 step(w);assert.match(w.message,/Tap thrust/);
 for(let i=0;i<40;i++)step(w,{thrust:1});step(w,{});
 assert.match(w.message,/coast/);
 w.player.p=[...w.relay];w.player.v=[13,0,0];step(w);assert.equal(w.data,0);assert.match(w.message,/Brake/);
 w.player.v=[0,0,0];w.rocks=[];for(let i=0;i<250;i++)step(w,{});
 assert.equal(w.stage,'UPLINK');
 w.player.p=[...w.uplink];w.player.heat=90;step(w);assert.equal(w.transmitted,0);assert.match(w.message,/Signature/);
 w.player.heat=0;for(let i=0;i<310;i++)step(w,{});
 assert.equal(w.stage,'EXTRACT');w.player.p=[...w.extraction];step(w);
 assert.equal(w.status,'WON');assert.match(w.message,/Calibration complete/);
});
