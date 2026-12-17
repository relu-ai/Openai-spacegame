import {test} from 'node:test';
import assert from 'node:assert/strict';
import {V,CONFIG,newWorld,start,step,contacts,telemetry} from '../src/sim.mjs';
import {beginSweep,updateSensors,SENSOR,coverEstimate} from '../src/sensors.mjs';
import {launchDecoy,updateDecoys,newHunter,updateHunter} from '../src/hunters.mjs';
const advance=(w,t,input={})=>{for(let i=0;i<Math.round(t/CONFIG.step);i++)step(w,input);};
function fixture(position=[0,0,-220]){
 const w=start(newWorld());w.rocks=[];w.player.p=[0,0,0];w.player.v=[0,0,0];
 const h=newHunter('TEST CONTACT',[position,position],0,0);w.hunters=[h];return {w,h};
}
test('passive sensor returns approximate bearing, never distance or exact position',()=>{
 const {w,h}=fixture();updateSensors(w);
 assert.equal(contacts(w).length,1);const c=contacts(w)[0];
 assert.equal(c.kind,'BEARING');assert.equal(c.p,null);assert.equal(c.range,null);
 assert.ok(Math.abs(c.bearing)<.15);assert.ok(Math.abs(c.elevation)<.15);
 assert.ok(c.strength>0);assert.equal(coverEstimate(w),'OPEN');
 h.p=[1200,0,0];w.time=2;updateSensors(w);assert.equal(contacts(w).length,0);assert.equal(coverEstimate(w),'UNKNOWN');
});
test('passive reception is stopped by asteroid occlusion; no unknown-contact omniscience',()=>{
 const {w}=fixture();w.rocks=[{p:[0,0,-110],r:30}];updateSensors(w);
 assert.deepEqual(contacts(w),[]);assert.equal(coverEstimate(w),'UNKNOWN');
});
test('active pulse takes time to reach a contact, has a finite range and produces remembered fixes',()=>{
 const {w,h}=fixture([0,0,-600]);w.hunters.push(newHunter('OUT OF RANGE',[[0,0,-900]],0,1));
 beginSweep(w);w.time=.6;updateSensors(w);assert.equal(contacts(w).length,0);
 w.time=1.6;updateSensors(w);const first=contacts(w)[0];assert.equal(first.kind,'FIX');assert.ok(V.dist(first.p,h.p)<30);
 const old=[...first.p];h.p=[250,0,-600];w.time=2.1;updateSensors(w);assert.equal(contacts(w).length,1);assert.deepEqual(contacts(w)[0].p,old);
 w.time=5;updateSensors(w);const stale=contacts(w)[0];assert.equal(stale.kind,'STALE');assert.deepEqual(stale.p,old);assert.ok(stale.uncertainty>first.uncertainty);
 w.time=14;updateSensors(w);assert.equal(contacts(w).length,0);
});
test('active pulse cannot obtain a range fix through a rock even within range',()=>{
 const {w}=fixture([0,0,-550]);w.rocks=[{p:[0,0,-250],r:42}];beginSweep(w);w.time=1.8;updateSensors(w);
 assert.deepEqual(contacts(w),[]);
 // A subsequent move after the wavefront passes cannot create a live fix.
 w.hunters[0].p=[450,0,-250];w.time=1.9;updateSensors(w);assert.deepEqual(contacts(w),[]);
});
test('patrol remembers noisy observations, searches a lost contact and does not follow hidden live position',()=>{
 const {w,h}=fixture([0,0,-180]);w.player.heat=100;advance(w,2.2,{});
 assert.ok(h.lastKnown);assert.ok(h.confidence>.15);assert.ok(V.dist(h.lastKnown,w.player.p)>0);
 const known=[...h.lastKnown],hull=w.player.hull;
 w.player.p=[2500,40,2500];w.player.heat=0;advance(w,1,{});
 assert.equal(h.state,'SEARCH');assert.deepEqual(h.lastKnown,known);assert.equal(w.player.hull,hull);
 advance(w,25,{});assert.equal(h.state,'PATROL');assert.equal(h.lastKnown,null);
});
test('thermal decoy draws a pursuer off a cold ship, consumes limited inventory and cannot damage the ship',()=>{
 const {w,h}=fixture([0,0,-220]);w.player.heat=100;advance(w,1.9,{});
 assert.equal(h.targetId,'player');assert.ok(h.confidence>.1);
 w.player.heat=0;step(w,{decoy:true});assert.equal(w.player.decoyCharges,1);assert.equal(w.decoys.length,1);
 const decoy=w.decoys[0];step(w,{decoy:true});assert.equal(w.player.decoyCharges,1);
 advance(w,1,{});assert.equal(h.targetId,decoy.id);assert.equal(telemetry(w).danger,0);
 const before=w.player.hull;advance(w,4,{});assert.equal(w.player.hull,before);
 assert.equal(w.decoys.length,0,'the thermal emitter absorbed the shot');
 advance(w,5,{});assert.ok(w.player.hull<before,'a stationary pilot can be reacquired after the decoy is gone');
});
test('decoys drift, expire and are removed on physical impact',()=>{
 const {w}=fixture();const d=launchDecoy(w),p=[...d.p];updateDecoys(w,1);
 assert.notDeepEqual(d.p,p);assert.ok(d.signature<96);
 d.life=.05;updateDecoys(w,.1);assert.equal(w.decoys.length,0);
 const next=launchDecoy(w);w.rocks=[{p:[...next.p],r:20}];updateDecoys(w,.02);assert.equal(w.decoys.length,0);
});
test('pursuer collision constraint keeps ship outside asteroid hull',()=>{
 const {w,h}=fixture([0,0,-220]);w.rocks=[{p:[0,0,-220],r:35}];
 w.time=.3;updateHunter(w,h,.05);
 assert.ok(V.dist(h.p,w.rocks[0].p)>=42);
});
test('stopping distance is based on inertial velocity, not heading',()=>{
 const {w}=fixture();w.player.v=[0,30,40];const d=telemetry(w);
 assert.equal(d.speed,50);assert.ok(Math.abs(d.stoppingDistance-2500/(2*CONFIG.brake))<1e-9);
});
