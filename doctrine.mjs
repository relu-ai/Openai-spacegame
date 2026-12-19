import {v,up,unit,dist,diff,avoid,move,turn,intercept} from './dynamics.mjs'
import {observe,predict,share} from './contacts.mjs'
import {thermal,recover,tasks} from './systems.mjs'

// Hostile navigation and fire control have their own contact estimates.
// A command ship shares good observations, never the player's current transform.
export function enemyStep(a,e,dt){
 const time=a.time,k=e.picture,hard=a.level===3
 e.prev=e.p.clone()
 if(e.style===0){
 if(e.drive&&Math.abs(e.p.z)>3.6&&e.p.z*e.u.z>0)e.u.z*=-1
 e.p.addScaledVector(e.u,dt);return
 }
 if(e.style===1)return
 predict(k,dt)
 observe(a,e,a.ship,k,true,true,time<e.flash,a.jamming)
 if(hard&&e.comms)for(let other of a.targets){
 if(other!==e&&other.hp>0&&other.comms&&other.style>=2&&!a.block(e.p,other.p))share(k,other.picture)
 }
 thermal(e,dt,{tracking:true})
 if(e.hp<=0)return
 if(hard&&time>=e.fix){
 let part=tasks(e)[0]
 if(part)recover(e,part)
 e.fix=time+10
 }
 if(time>=e.think){
 e.think=time+.32+a.rand()*.16
 let d=dist(e.p,k.p),radial=unit(diff(e.p,k.p)),side=radial.clone().cross(up).normalize()
 let fresh=k.age<1.15
 if(!fresh&&!k.mask&&time>e.nextFlash){e.flash=time+2;e.nextFlash=time+14}
 let danger=a.shots.find(b=>!b.hostile&&dist(e.p,b.p)<3.8&&!a.block(e.p,b.p)&&
 diff(e.p,b.p).dot(b.u)>0)
 let destination
 if(danger){
 e.state='Evade'
 let axis=unit(danger.u).cross(side).normalize()
 destination=e.p.clone().addScaledVector(axis,e.id%2?2.8:-2.8)
 }else if(!fresh){
 e.state='Search'
 destination=k.p.clone().addScaledVector(side,e.id%2?3:-3)
 }else if(hard&&(e.heat>76||!e.mount||e.hp===1)){
 e.state='Withdraw'
 destination=k.p.clone().addScaledVector(radial,9)
 }else{
 e.state=d>8?'Close':d<3?'Extend':'Flank'
 destination=k.p.clone().addScaledVector(radial,hard?5.8:6.8)
 destination.addScaledVector(side,(e.id%2?1:-1)*2.4)
 destination.y+=Math.sin(time*.31+e.id)*1.6
 }
 e.goal=avoid(e,destination,a.rocks,.9);e.mode='move';e.face=k.p
 if(fresh&&e.array&&e.mount&&e.tubes&&time>=e.next&&!e.hot&&d<11&&!a.block(e.p,k.p)){
 a.missile(e,a.ship,null,true)
 e.tubes--;e.next=time+(hard?12:17);e.heat+=10
 }
 if(hard&&fresh&&e.mount&&time>=e.ready&&e.rail>0&&k.quality>.48&&d<8){
 let dir=diff(k.p,e.p),u=diff(k.u,e.u),lead=intercept(dir,u,3.15)
 if(lead<4&&!a.block(e.p,k.p)){
 let course=unit(dir.addScaledVector(u,lead))
 if(e.nose.dot(course)>.4){
 let fuzz=v(a.rand()-.5,a.rand()-.5,a.rand()-.5).multiplyScalar(.096)
 a.shots.push({p:e.p.clone(),u:e.u.clone().addScaledVector(unit(course.add(fuzz)),3.15),type:'slug',life:lead+.35,hostile:true,path:[]})
 e.ready=time+10;e.rail--;e.heat+=15
 a.log('Rail flash • change vector',e.tr.p,'alert')
 }}}
 }
 move(e,dt)
 if(a.block(e.prev,e.p,.25)){
 e.p.copy(e.prev);e.u.multiplyScalar(-.3);e.goal=e.p.clone().addScaledVector(up,2)
 }
 turn(e.gun,diff(k.p,e.p),2*dt)
}
