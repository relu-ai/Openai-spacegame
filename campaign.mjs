import assert from 'node:assert/strict'
import {Range,ship,v,H,move,preview,crossing,turn} from './sim.mjs'
import {contact,predict,observe,share} from './contacts.mjs'
import {equip,impact,impactSector,thermal} from './systems.mjs'
import {play} from './trial.mjs'
const seconds=(r,t)=>{for(let i=0;i<Math.round(t/H);i++)r.tick()}
function exercise(i=2,seed=73){let a=new Range(i,seed);a.live=true;return a}
const eq=(x,y,eps=1e-6)=>assert(Math.abs(x-y)<=eps,x+' vs '+y)
const checks=[]
function test(name,fn){fn();checks.push(name);console.log('OK',name)}
test('frame-independent coast and empty reaction mass',()=>{
 let p=ship();p.u.set(-.4,.1,0);p.mode='burn';p.delta=0
 for(let i=0;i<600;i++)move(p,H)
 eq(p.p.x,-4);eq(p.p.y,1);eq(p.u.length(),Math.hypot(.4,.1))
})
test('angular acceleration and counter-thrust',()=>{
 let p=ship();p.face=v(0,0,9);move(p,H)
 eq(p.omega.length(),3*H);for(let i=0;i<240;i++)move(p,H)
 assert(p.nose.z>.999);assert(p.omega.length()<.001)
})
test('route preview leaves current state intact, then matches execution',()=>{
 let a=exercise(0),p=v(3,2,-4),h=a.ship
 let path=preview(h,p);assert(h.p.length()===0&&h.omega.length()===0)
 a.order('move',p)
 for(let n=1;n<path.length;n++){
 seconds(a,n===1?H:15*H)
 assert(h.p.distanceTo(path[n])<1e-5)
 }
})
test('queued manoeuvre and obstruction rejection',()=>{
 let a=exercise(1);assert(!a.order('move',v(8,0,0)))
 assert(a.order('move',a.pins[0]));assert(a.order('append',v(4,4,-4)))
 seconds(a,25);assert(a.ship.p.distanceTo(v(4,4,-4))<.1)
})
test('radar inverse fourth power and aspect',()=>{
 let r=exercise(0),e=r.targets[0];e.nose.set(-1,0,0)
 function read(d){let k=contact(v());e.p.set(d,0,0);observe(r,r.ship,e,k,true,true,false,false);return k.power}
 eq(read(4)/read(8),16);let p=read(8);e.nose.set(0,0,1);assert(read(8)>p)
})
test('unobserved manoeuvres cannot leak through rock',()=>{
 let r=exercise(1);let e=r.targets[0];r.lock(e);r.sweep()
 let old=e.tr.p.clone();e.p.y=.7;seconds(r,1);assert(!e.tr.seen);assert(e.tr.p.equals(old))
})
test('loss of updates grows uncertainty and inhibits gun',()=>{
 let r=exercise(0);r.lock(r.targets[0]);seconds(r,1)
 let k=r.selected.tr,error=k.error;r.sensor='Silent';seconds(r,2)
 assert(k.age>=1.9&&k.error>error&&k.source==='Memory')
 assert(!r.shoot());assert.equal(r.ammo,20)
})
test('comms copying is delayed and independent',()=>{
 let a=contact(v()),b=contact(v(6,1,1));b.error=.02;b.age=.01;b.last=1
 share(a,b);assert(a.seen&&a.source==='Link');b.p.setScalar(44)
 eq(a.p.x,6);assert(a.age>b.age)
})
test('actual rail projectiles inherit ship velocity',()=>{
 let r=exercise(0);r.lock(r.targets[0]);seconds(r,1.3);r.ship.u.set(.025,0,0)
 assert(r.shoot());eq(r.shots[0].u.distanceTo(r.ship.u),4.5)
 assert(!r.shoot());assert.equal(r.ammo,19)
})
test('swept entry point, aspect armour, module placement',()=>{
 let x=v();eq(crossing(v(2,0,0),v(-2,0,0),x,x,1),.25)
 let p=equip(ship())
 let bow=impact(p,v(1,0,0),v(-4.5,0,0),'slug')
 let stern=impact(p,v(-1,0,0),v(4.5,0,0),'slug')
 assert.equal(bow.part,'array');assert.equal(stern.panel,'stern');assert(stern.hull>bow.hull)
 for(let [d,part] of [[v(0,1,0),'mount'],[v(0,0,-1),'radiator'],[v(0,0,1),'comms']]){
 let hit=impact(equip(ship()),d,d.clone().multiplyScalar(-4.5),'slug')
 assert.equal(hit.part,part)
 }
})
test('overheat derating and restoration with cooling',()=>{
 let p=equip(ship());p.thrust=.55
 for(let i=0;i<1600;i++)thermal(p,H,{jamming:true})
 assert(p.hot);assert(p.output<.4);p.thrust=0
 for(let i=0;i<600;i++)thermal(p,H,{cooling:true})
 assert(!p.hot)
})
test('fire team prioritises a fire, then restores one subsystem',()=>{
 let r=exercise(1),h=r.ship;h.fire={ttl:5};h.drive=false;h.sections.drive=0
 r.fix();seconds(r,3.1);assert(!h.fire&&!h.drive);r.fix('drive');seconds(r,6.1);assert(h.drive)
})
test('point defence fails in stern blind cone',()=>{
 let r=exercise();r.ship.nose.set(-1,0,0);r.guard();seconds(r,15)
 assert.equal(r.defended,0);assert.equal(r.ship.hp,2);assert.equal(r.belt,90)
})
test('one defensive pellet cannot destroy a fresh missile',()=>{
 let r=exercise();r.belt=1;r.guard();seconds(r,15);assert.equal(r.belt,0);assert.equal(r.ship.hp,2)
})
test('a burst may be too late even with a full belt',()=>{
 let r=exercise();seconds(r,12.9);r.guard();seconds(r,2.2);assert.equal(r.ship.hp,2)
})
test('via route, memory on blocked link and terminal reacquisition',()=>{
 let r=exercise(1);r.lock(r.targets[0]);r.launch([v(1,3,0),v(5,3.8,0)])
 let stages=new Set()
 for(let i=0;i<800;i++){r.tick();if(r.shots[0])stages.add(r.shots[0].stage)}
 assert(stages.has('VIA')&&stages.has('SEEK'));assert.equal(r.end,'Range clear')
})
test('datalink loss, ballistic drift after motor exhaustion',()=>{
 let r=exercise(0);r.lock(r.targets[0]);seconds(r,.8);r.seeker='Link';r.launch()
 seconds(r,.05);let b=r.shots[0];assert(b.link);r.ship.comms=false;b.motor=0
 let u=b.u.clone();seconds(r,.1);assert(!b.link&&u.equals(b.u))
})
test('defended target engages missiles independently',()=>{
 let r=exercise(3);r.lock(r.targets[0]);seconds(r,1);r.launch(null,2);seconds(r,4.5)
 assert.equal(r.tubes,3);assert(r.targets[0].pd.budget<18)
 assert(r.events.some(e=>e.text==='Missile shot down'))
})
test('no shot from a destroyed mount',()=>{
 let a=exercise(0);a.ship.mount=false;a.lock(a.targets[0]);seconds(a,1)
 a.shoot();a.launch();assert.equal(a.shots.length,0)
})
test('breakwater deterministic integration from start to clearance',()=>{
 let a=play(),b=play();assert.equal(a.end,'Range clear')
 assert.deepEqual(a.events,b.events);assert.equal(a.score,b.score)
})
import {Recorder,encounter} from './analysis.mjs'
test('after-action snapshots isolate the ship and tracks',()=>{
 let a=exercise();a.lock(a.targets[0]);let rec=new Recorder();rec.save(a)
 let frame=rec.tape[0],p=frame.ship.p.clone(),track=frame.selected.tr.p.clone()
 a.order('move',v(3,1,2));seconds(a,5)
 assert(frame.ship.p.equals(p));assert(frame.selected.tr.p.equals(track));assert(!frame.selected.picture)
 assert(a.ship.p.distanceTo(p)>1)
})
test('preview measures a stationary target using navigational samples',()=>{
 let a=exercise(0),k=contact(v(2,0,0))
 let path=preview(a.ship,v(3,0,0)),pass=encounter(path,k)
 assert(pass.range<.2&&pass.time>2)
})
test('long-run flight and fire remain finite through multiple seeds',()=>{
 for(let i=1;i<=24;i++){
 let a=exercise(3,i);a.guard();a.lock(a.targets[0]);a.order('move',a.pins[i%2])
 for(let step=0;step<3600&&!a.end;step++){
 if(step%480===0)a.launch(null,2)
 if(step%360===0)a.fix()
 if(step%120===0)a.shoot()
 a.tick()
 if(step%60===0){
 for(let h of [a.ship,...a.targets,...a.shots])assert(isFinite(h.p.length()+h.u.length()))
 assert(a.ammo>=0&&a.tubes>=0&&a.belt>=0)
 assert.equal(a.belt+a.stats.pdShots,90)
 for(let e of a.targets)assert(Number.isFinite(e.tr.error)&&e.tr.quality>=0&&e.tr.quality<=1)
 }}
 }
})
console.log(checks.length+' verification cases')
