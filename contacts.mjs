import {v,unit,diff,dist,clamp} from './dynamics.mjs'

// Each observer owns independent state. Approximate isotropic covariance
// for a position/velocity filter, shared gains across three spatial axes.
export function contact(p){
 return {p:p.clone(),u:v(),nose:v(1,0,0),variance:1,cov:0,velVariance:.36,
 quality:0,error:1,seen:false,sample:0,age:60,power:0,source:'Survey',last:-1}
}
export function predict(k,dt){
 k.age+=dt
 k.p.addScaledVector(k.u,dt)
 const accel=.19**2
 k.variance+=2*k.cov*dt+k.velVariance*dt*dt+accel*dt**4/4
 k.cov+=k.velVariance*dt+accel*dt**3/2
 k.velVariance+=accel*dt**2
 k.error=Math.min(20,Math.sqrt(k.variance)*2)
 k.quality=k.seen?clamp(Math.exp(-k.age*.32)/(1+k.error*2.6+Math.sqrt(k.velVariance)),0,1):0
}
function update(k,pos,sigma,obsVel,velSigma){
 const P=k.variance,C=k.cov,V=k.velVariance,inv=1/(P+sigma*sigma)
 let residual=diff(pos,k.p)
 k.p.addScaledVector(residual,P*inv)
 k.u.addScaledVector(residual,C*inv)
 k.variance=Math.max(1e-9,P-P*P*inv)
 k.cov=C-P*C*inv;k.velVariance=Math.max(1e-8,V-C*C*inv)
 if(obsVel){
 let g=1/(k.velVariance+velSigma**2),du=diff(obsVel,k.u)
 k.p.addScaledVector(du,k.cov*g);k.u.addScaledVector(du,k.velVariance*g)
 k.variance-=k.cov*k.cov*g;k.cov*=1-k.velVariance*g
 k.velVariance*=1-k.velVariance*g
 }
 k.age=0;k.seen=true;predict(k,0)
}
function jitter(game,sigma){
 const f=()=>sigma*2*(game.rand()+game.rand()+game.rand()-1.5)
 return v(f(),f(),f())
}
export function observe(game,observer,obj,k,focus,active,boost,jamming){
 let t=game.time
 if(t+1e-8<k.sample)return
 k.sample=t+(focus?.125:.52)
 const d=Math.max(.4,dist(observer.p,obj.p)),dir=unit(diff(obj.p,observer.p))
 const occult=game.block(observer.p,obj.p)
 k.mask=game.block(observer.p,k.p)
 const aspect=.7+.65*(1-Math.abs(dir.dot(obj.nose)))
 const noise=1+(jamming&&!occult?13*(7/d)**2:0)
 const power=(12/d)**4*aspect*(observer.array?1:.085)*(boost?38:1)/noise
 k.jam=noise>1;k.power=occult||!active?0:power
 let radar=active&&!occult&&power>1
 let hot=(obj.thrust||0)>.09||(obj.heat||0)>62
 let radius=hot?7:2.9
 if(!radar&&(occult||d>radius)){
 k.source=k.seen?'Memory':'Survey';return
 }
 const resolved=radar&&focus&&power>2.1
 const sigma=radar?clamp((resolved?.067:.31)/Math.sqrt(power),.009,.32):.13+d*.023
 let p=obj.p.clone().add(jitter(game,sigma))
 let velNoise=resolved?.018:.135
 let vel=radar?obj.u.clone().add(jitter(game,velNoise)):null
 // Manoeuvre innovations raise uncertainty instead of freezing the filter.
 if(k.seen&&dist(k.p,p)>3*(sigma+Math.sqrt(k.variance))){
 k.variance+=.04;k.velVariance+=.16
 }
 update(k,p,sigma,vel,velNoise)
 k.last=t;k.mask=false;k.source=radar?resolved?'Lock':'Search':'Thermal'
 if(k.quality>.54)k.nose.copy(obj.nose)
}
export function share(to,from){
 if(from.age>.35||from.error>=to.error||from.last<=to.last)return
 to.p.copy(from.p);to.u.copy(from.u)
 to.variance=from.variance+.012;to.velVariance=from.velVariance+.02;to.cov=0
 to.age=from.age+.13;to.seen=true;to.source='Link';to.last=from.last
 predict(to,0)
}
