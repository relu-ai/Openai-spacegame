import assert from 'node:assert/strict'
import {Range,H,v} from './sim.mjs'
import {layout,offset,strike,seconds,railSpeed} from './hull.mjs'
const up=v(0,1,0)
const wait=(a,dt)=>{for(let n=0;n<Math.round(dt/H);n++)a.tick()}
for(let name of Object.keys(layout)){
 const a=new Range(),e=a.targets[0]
 e.u.setScalar(0)
 let radial=offset(name,v(1,0,0)).normalize()
 if(name==='reactor')radial.set(0,-1,0)
 e.p.copy(radial).multiplyScalar(-4)
 e.nose.set(1,0,0)
 a.lock(e);a.aim=name
 wait(a,2.4)
 a.order('face',e.tr.p)
 wait(a,4)
 console.log(name,a.sight().why,a.sight().clear,e.tr.quality)
 assert(a.shoot())
 wait(a,1)
 console.log(a.lastHit)
 assert.equal(a.lastHit?.part,name)
}
let a=new Range(2);a.live=true
while(!a.threats.length&&a.time<20)a.tick()
let t=a.time
while(a.ship.hp===3&&a.time<30)a.tick()
console.log('Launch / impact / warning in real seconds',t*seconds,a.time*seconds,(a.time-t)*seconds)
assert(t*seconds>=60&&(a.time-t)*seconds>25)
let b=new Range(0);b.lock(b.targets[0]);wait(b,2);b.aim='drive';assert(!b.sight().clear)
console.log('PASS: exposed components, stern occlusion and response window')
