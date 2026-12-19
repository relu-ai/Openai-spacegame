// Local inertial game space. Kilometres, seconds, radians. No global drag.
import {Vector3,Quaternion} from 'three'
export const v=(...a)=>new Vector3(...a), axis=v(1,0,0), up=v(0,1,0)
export const diff=(a,b)=>a.clone().sub(b),unit=d=>d.clone().normalize(),dist=(a,b)=>a.distanceTo(b)
export const clamp=(a,b,c)=>Math.max(b,Math.min(a,c)),H=1/60
export function turn(from,to,max){
 if(!to.lengthSq())return from
 let q=new Quaternion().setFromUnitVectors(unit(from),unit(to))
 return from.applyQuaternion(new Quaternion().rotateTowards(q,max)).normalize()
}
export function intercept(r,u,speed){
 const a=u.lengthSq()-speed**2,b=2*r.dot(u),c=r.lengthSq(),disc=b*b-4*a*c
 if(disc<0)return Infinity
 if(Math.abs(a)<1e-9)return b<0?-c/b:Infinity
 return Math.min(...[(-b-Math.sqrt(disc))/(2*a),(-b+Math.sqrt(disc))/(2*a)].filter(x=>x>0))
}
export function closest(a,b,p){
 const d=diff(b,a)
 return a.clone().addScaledVector(d,clamp(diff(p,a).dot(d)/(d.lengthSq()||1),0,1))
}
// Entry time in a relative-motion segment. Unlike closest approach, this
// preserves the impact normal and orders multiple contacts within a tick.
export function crossing(a,b,x,y,r){
 let q=diff(a,x),d=diff(b,y).sub(q),c=q.lengthSq()-r*r
 if(c<=0)return 0
 let n=d.lengthSq(),k=q.dot(d),disc=k*k-n*c
 if(n<1e-15||disc<0)return Infinity
 let t=(-k-Math.sqrt(disc))/n
 return t>=0&&t<=1?t:Infinity
}
export const swept=(...args)=>crossing(...args)!==Infinity
export function ship(){
 return {p:v(),u:v(),nose:axis.clone(),gun:axis.clone(),omega:v(),goal:null,face:null,
 mode:'hold',hp:3,drive:true,array:true,mount:true,reactor:true,radiator:true,comms:true,
 heat:10,charge:100,delta:75,output:1,hot:false,thrust:0,queue:[],cruise:1.28}
}
export function steer(h,aim,dt){
 const rot=h.omega,torque=h.drive?3:1.35
 const d=aim&&aim.lengthSq()?unit(aim):h.nose
 const angle=h.nose.angleTo(d),normal=h.nose.clone().cross(d)
 if(normal.lengthSq()<1e-10&&angle>1)normal.crossVectors(h.nose,Math.abs(h.nose.y)>.95?axis:up)
 const desired=normal.normalize().multiplyScalar(Math.min(1.86,angle*6,Math.sqrt(2*torque*angle)))
 rot.add(desired.sub(rot).clampLength(0,torque*dt))
 if(rot.lengthSq()>1e-13)h.nose.applyAxisAngle(unit(rot),rot.length()*dt).normalize()
}
export function move(h,dt){
 let aim=h.face?diff(h.face,h.p):null,desired
 if(h.goal){
 let delta=diff(h.goal,h.p),d=delta.length()
 if(d<.05&&h.u.length()<.085){
 h.goal=h.queue.shift()||null
 if(!h.goal)h.mode='hold'
 }else{
 // Side jets guarantee braking authority while the hull points elsewhere.
 let brake=h.drive?.216:.067
 desired=unit(delta).multiplyScalar(Math.min(h.cruise,Math.sqrt(2*brake*d),d*2.1))
 }}
 if(h.mode==='hold')desired=v()
 let wish=desired?diff(desired,h.u):v()
 if(!aim&&wish.length()>.035)aim=wish
 steer(h,aim,dt)
 const axial=Math.max(0,wish.dot(h.nose))
 let power=Math.min(h.output,h.delta>0?1:0)
 let main=h.drive?.55:0
 let acc=wish.clone().addScaledVector(h.nose,-axial).divideScalar(dt).clampLength(0,h.drive?.235:.078)
 acc.addScaledVector(h.nose,Math.min(axial/dt,h.drive?main:.078))
 if(h.mode==='burn')acc.copy(h.nose).multiplyScalar(main)
 acc.multiplyScalar(power).clampLength(0,h.delta/dt)
 h.p.addScaledVector(h.u,dt).addScaledVector(acc,.5*dt*dt)
 h.u.addScaledVector(acc,dt);h.thrust=acc.length()
 h.delta=Math.max(0,h.delta-h.thrust*dt)
}
export function preview(h,goal,append=false){
 let tmp={...h,p:h.p.clone(),u:h.u.clone(),nose:h.nose.clone(),omega:h.omega.clone(),
 goal:append&&h.goal?h.goal:goal,queue:append&&h.goal?[...h.queue,goal]:[],mode:'move'}
 let path=[tmp.p.clone()]
 for(let i=0;i<2400&&tmp.goal;i++){
 move(tmp,H)
 if(i%15===0)path.push(tmp.p.clone())
 }
 return path
}
export function avoid(body,goal,rocks,margin=.5){
 for(let o of rocks){
 let foot=closest(body.p,goal,o.p),rad=o.r+margin
 if(dist(foot,o.p)>=rad)continue
 let away=diff(foot,o.p)
 if(away.length()<.15)away.copy(up)
 return o.p.clone().addScaledVector(unit(away),rad+1.2)
 }
 return goal
}
