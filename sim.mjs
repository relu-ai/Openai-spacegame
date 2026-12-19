import {Vector3,Quaternion} from 'three'
export const v=(...a)=>new Vector3(...a), axis=v(1,0,0), up=v(0,1,0)
const diff=(a,b)=>a.clone().sub(b), unit=d=>d.clone().normalize(),dist=(a,b)=>a.distanceTo(b)
const clamp=(a,b,c)=>Math.max(b,Math.min(a,c))
export const names=['Crossfire','Blind side','Return fire']
export const H=1/60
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
export function swept(a,b,x,y,r){
 return closest(diff(a,x),diff(b,y),v()).lengthSq()<=r*r
}
export function ship(){
 return {p:v(),u:v(),nose:axis.clone(),gun:axis.clone(),goal:null,face:null,
 mode:'hold',hp:3,drive:true,array:true,mount:true}
}
export function move(h,dt){
 let aim=h.face?diff(h.face,h.p):null,desired,delta
 if(h.goal){
 delta=diff(h.goal,h.p)
 let d=delta.length()
 if(d<.065&&h.u.length()<.1){h.goal=null;h.mode='hold'}
 else desired=unit(delta).multiplyScalar(Math.min(1.28,Math.sqrt(.41*d),d*2.5))
 }
 if(h.mode==='hold')desired=v()
 let wish=desired?diff(desired,h.u):v()
 if(!aim&&wish.length()>.035)aim=wish
 if(aim)turn(h.nose,aim,dt*1.95)
 const alignment=h.nose.dot(unit(wish))
 let power=h.drive?.235+.32*Math.max(0,alignment)**4:.078
 let acc=wish.divideScalar(dt).clampLength(0,power)
 if(h.mode==='burn')acc=h.nose.clone().multiplyScalar(h.drive?.56:.08)
 h.p.addScaledVector(h.u,dt).addScaledVector(acc,.5*dt*dt)
 h.u.addScaledVector(acc,dt)
 h.thrust=acc.length()
}
export function preview(h,goal){
 let tmp={...h,p:h.p.clone(),u:h.u.clone(),nose:h.nose.clone(),goal,mode:'move'}
 let path=[tmp.p.clone()]
 for(let i=0;i<800&&tmp.goal;i++){
 move(tmp,.05)
 if(i%5===0)path.push(tmp.p.clone())
 }
 return path
}
function foe(id,p,u,hp,style){
 return {id,p,u,hp,style,nose:unit(p).negate(),next:id===1?8:16,
 drive:true,array:true,mount:true,
 tr:{p:p.clone(),u:v(),error:.65,age:20,seen:false,quality:0,sample:0}}
}
export class Range{
 constructor(level=0,seed=73){
 this.level=level;this.seed=seed;this.time=0;this.live=false;this.ship=ship()
 this.rocks=level===1?[{p:v(3.8,0,0),r:1.55}]:level===2?[{p:v(-.2,-.75,-4),r:1.24}]:[]
 this.pins=[v(0,3.6,-3.5),v(1,-2.6,4.5)]
 this.targets=level===0?[foe(1,v(5.3,1,-2),v(0,0,.48),2,0)]:
 level===1?[foe(1,v(8,0,0),v(),2,1)]:
 [foe(1,v(6,1,-3),v(0,0,.35),2,2),foe(2,v(-5,1,2),v(0,0,-.31),2,3)]
 this.selected=null;this.ammo=20;this.tubes=5;this.belt=90;this.chaff=3
 this.shots=[];this.flares=[];this.events=[];this.trace=[]
 this.ready=0;this.pulse=0;this.pdc=false;this.spin=0;this.cool=0;this.gunHeat=0
 this.hits=0;this.defended=0;this.repair=null;this.salvo=0
 this.observe()
 }
 rand(){this.seed=(1664525*this.seed+1013904223)>>>0;return this.seed/4294967296}
 log(text,p=null,kind='info'){
 this.events.unshift({text,p:p?.clone(),kind,time:this.time})
 this.events.length=Math.min(20,this.events.length)
 }
 get score(){return Math.max(0,Math.floor(this.hits*250+this.defended*120+this.ammo*8+this.tubes*28+this.ship.hp*80-this.time*2))}
 get threats(){return this.shots.filter(b=>b.hostile)}
 block(a,b,margin=0){return this.rocks.some(o=>dist(closest(a,b,o.p),o.p)<o.r+margin)}
 lock(e){
 if(!e||e.hp<=0)return
 this.selected=e;this.live=true;e.tr.sample=0;this.log('Tracking   /   T0'+e.id)
 }
 order(mode,point){
 let h=this.ship
 if(mode==='move'&&this.block(h.p,point,.2)){this.log('Course blocked • aim above the rock');return false}
 if(mode==='face')h.face=point
 else if(mode==='free')h.face=null
 else {h.goal=mode==='move'?point.clone():null;h.mode=mode}
 this.live=true;this.log(({move:'Course set',face:'Heading held',free:'Auto heading',hold:'Braking',coast:'Inertial drift',burn:'Main drive'})[mode])
 return true
 }
 observe(){
 let h=this.ship,t=this.time
 for(let e of this.targets){
 if(e.hp<=0)continue
 let k=e.tr,focus=this.selected===e
 let d=Math.max(.8,dist(h.p,e.p))
 let jam=e.style===1&&e.array?14*(7/d)**2:0
 let power=(12/d)**4*(h.array?1:.15)*(t<this.pulse?30:1)/(1+jam)
 k.mask=this.block(h.p,e.p);k.jam=!!jam;k.power=power
 if(t<k.sample)continue
 k.sample=t+(focus?.125:.55)
 if(k.mask||power<1)continue
 let precision=focus&&power>2
 let err=clamp((precision?.11:.52)/Math.sqrt(power),.012,.58)
 let noise=()=>v(this.rand()-.5,this.rand()-.5,this.rand()-.5)
 let obs=e.p.clone().addScaledVector(noise(),err)
 let vel=e.u.clone().addScaledVector(noise(),err*.55)
 let blend=k.age>1?1:precision?.64:.42
 k.p.lerp(obs,blend);k.u.lerp(vel,blend);k.age=0;k.seen=true
 k.error=err;k.quality=Math.min(precision?1:.52,k.quality+(precision?.16:.08))
 }
 }
 sweep(){
 if(this.time<this.cool)return this.log('Pulse capacitor charging')
 this.live=true;this.pulse=this.time+5;this.cool=this.time+13
 for(let e of this.targets)e.tr.sample=0
 this.observe();this.log('High power sweep   /   5 seconds',this.ship.p,'pulse')
 }
 sight(){
 let e=this.selected,h=this.ship
 if(!e)return {why:'Select an orange contact'}
 let k=e.tr,r=diff(k.p,h.p),u=diff(k.u,h.u),t=intercept(r,u,4.5)
 if(!Number.isFinite(t)||t>5)return {why:'Out of range'}
 let dir=unit(r.addScaledVector(u,t)),point=k.p.clone().addScaledVector(k.u,t)
 let error=k.error+(1-k.quality)*(.25+t*.14)
 let why=k.mask||this.block(h.p,point)?'Rock masks gun':!k.seen||k.age>1.6?'Pulse or close range':
 h.nose.dot(dir)<-.5?'Outside arc • Face target':h.gun.angleTo(dir)>.055?'Turret slewing':
 this.gunHeat>80?'Barrel cooling':!this.ammo?'Magazine empty':''
 return {dir,point,t,error,why}
 }
 shoot(){
 let f=this.sight()
 if(f.why)return this.log(f.why)
 if(this.time<this.ready)return this.log('Cycling breech')
 let h=this.ship
 this.live=true;this.ammo--;this.ready=this.time+.72;this.gunHeat+=32
 let d=h.gun.clone().addScaledVector(v(this.rand()-.5,this.rand()-.5,this.rand()-.5),.006+(1-this.selected.tr.quality)*.055).normalize()
 this.shots.push({p:h.p.clone(),u:h.u.clone().addScaledVector(d,4.5),life:f.t+.45,type:'slug',path:[]})
 this.log('Rail away',h.p,'shot')
 }
 launch(via=null){
 let e=this.selected
 if(!e)return this.log('Select a track first')
 if(!this.tubes||this.salvo>this.time)return this.log(this.tubes?'Tube cycling':'Tubes empty')
 let p=this.ship.p,k=e.tr
 if(this.block(p,via||k.p)||via&&this.block(via,k.p))return this.log('Route masked • lift waypoint')
 this.tubes--;this.salvo=this.time+1.5
 this.missile(this.ship,e,via,false)
 }
 missile(src,e,via,hostile){
 let guess=hostile?e.p:e.tr.p
 let dir=unit(diff(via||guess,src.p))
 this.shots.push({p:src.p.clone(),u:src.u.clone().addScaledVector(dir,.64),dir,
 type:'guided',hostile,e,via,guess:guess.clone(),motor:13,life:19,path:[]})
 this.log(hostile?'Inbound • deploy guard or decoy':'Tube clear',src.p,hostile?'alert':'shot')
 }
 decoy(){
 if(!this.chaff)return this.log('Decoys spent')
 this.chaff--;let h=this.ship
 this.flares.push({p:h.p.clone(),u:h.u.clone().add(v(0,.68,.24)),life:4})
 this.log('Decoy live   /   4 seconds',h.p,'pulse')
 }
 guard(){this.pdc=!this.pdc;this.log(this.pdc?'Guard deploying':'Guard stowed')}
 fix(){
 if(this.repair)return
 let part=['mount','array','drive'].find(k=>!this.ship[k])
 if(part){this.repair={part,end:this.time+6};this.log('Repairing '+part)}
 else this.log('All systems online')
 }
 guide(b,dt){
 let e=b.e,rel=diff(e.p,b.p),d=rel.length()
 if(b.via&&dist(b.p,b.via)<.65)b.via=null
 if(!b.via&&b.hostile&&!b.lure){
 b.lure=this.flares.find(f=>dist(f.p,b.p)<5&&unit(diff(f.p,b.p)).dot(b.dir)>.67)
 if(b.lure)this.log('Seeker diverted')
 }
 if(b.lure?.life<=0)b.lure=null
 let target=b.lure||e
 let canSee=!this.block(b.p,target.p)&&dist(b.p,target.p)<6&&unit(diff(target.p,b.p)).dot(b.dir)>.15
 if(!b.via&&canSee){
 let lead=Math.min(1.6,dist(b.p,target.p)/Math.max(1,b.u.length()))
 b.guess.copy(target.p).addScaledVector(target.u,lead)
 }else if(!b.hostile&&e.tr.age<1)b.guess.copy(e.tr.p)
 else if(b.hostile&&d>5)b.guess.copy(e.p)
 if(b.motor>0){
 b.motor-=dt
 let speed=Math.min(b.hostile?1.22:2,b.u.length()+dt*1.7)
 turn(b.dir,diff(b.via||b.guess,b.p),dt*(b.hostile?1.9:3.6))
 b.u.copy(b.dir).multiplyScalar(speed)
 }
 }
 hit(b,e){
 let frontal=unit(b.u).dot(e.nose)<-.55
 let damage=b.type==='slug'?(frontal?1:2):2
 e.hp-=damage;this.hits++
 if(e.hp<=0){
 if(this.selected===e)this.selected=null
 this.log('T0'+e.id+' destroyed',e.p,'kill')
 }else{
 let key=e.style>=2?'mount':e.style===1?'array':'drive'
 e[key]=false;this.log('Armour hit • '+key+' disabled',e.p,'hit')
 }
 }
 tick(dt=H){
 if(!this.live||this.end)return
 this.time+=dt
 let h=this.ship,t=this.time,old=h.p.clone()
 move(h,dt)
 if(this.block(old,h.p,.14)){h.p.copy(old);h.u.setScalar(0);this.order('hold');this.log('Proximity stop')}
 if(this.repair&&this.repair.end<=t){h[this.repair.part]=true;this.repair=null;this.log('Repair complete')}
 this.spin=clamp(this.spin+(this.pdc?dt:-dt),0,1)
 this.gunHeat=Math.max(0,this.gunHeat-12*dt)
 for(let e of this.targets){
 if(e.hp<=0)continue
 e.prev=e.p.clone()
 if(e.drive){
 if(Math.abs(e.p.z)>3.6&&e.p.z*e.u.z>0)e.u.z*=-1
 if(e.style>=2){
 e.u.y=.35*Math.sin(t*.67+e.id)
 if(this.shots.some(b=>!b.hostile&&dist(b.p,e.p)<1.8))e.u.y=.7*Math.cos(t*2)
 }}
 e.p.addScaledVector(e.u,dt)
 let k=e.tr;k.age+=dt;k.p.addScaledVector(k.u,dt)
 if(k.age>.55){k.error=Math.min(5,k.error+dt*.36);k.quality=Math.max(0,k.quality-dt*.25)}
 if(e.style>=2&&e.mount&&t>=e.next&&!this.block(e.p,h.p)){
 this.missile(e,h,null,true);e.next=t+17
 }}
 this.observe()
 if(this.selected){let f=this.sight();if(f.dir&&f.dir.dot(h.nose)>=-.5)turn(h.gun,f.dir,dt*2.3)}
 else turn(h.gun,h.nose,dt*2)
 for(let f of this.flares){f.life-=dt;f.p.addScaledVector(f.u,dt)}
 this.flares=this.flares.filter(f=>f.life>0)
 this.shots=this.shots.filter(b=>{
 let from=b.p.clone();b.life-=dt
 if(b.type==='guided')this.guide(b,dt)
 b.p.addScaledVector(b.u,dt)
 if(!b.path.length||dist(b.path.at(-1),b.p)>.1){b.path.push(b.p.clone());if(b.path.length>60)b.path.shift()}
 if(this.block(from,b.p)){this.log('Impact on rock',b.p,'hit');return false}
 if(b.hostile){
 if(b.lure&&dist(b.p,b.lure.p)<.45){this.defended++;this.log('Decoy took hit',b.p,'hit');return false}
 if(this.spin>=1&&h.mount&&this.belt>=15&&dist(b.p,h.p)<2.3&&!this.block(b.p,h.p)&&unit(diff(b.p,h.p)).dot(h.nose)>-.85){
 this.belt-=15;this.defended++;this.trace=[h.p.clone(),b.p.clone(),t];this.log('Guard intercept',b.p,'hit');return false}
 if(swept(from,b.p,old,h.p,.31)){
 h.hp--;let part=['array','mount','drive'].find(k=>h[k])||'drive';h[part]=false
 this.log('Hit • '+part+' offline',h.p,'alert');return false}
 }else for(let e of this.targets)if(e.hp>0&&swept(from,b.p,e.prev,e.p,b.type==='slug'?.22:.38)){
 this.hit(b,e);return false}
 if(b.life<=0){this.log('Miss',b.p,'miss');return false}
 return true})
 if(h.hp<=0)this.end='Hull lost'
 else if(this.targets.every(e=>e.hp<=0)&&!this.threats.length)this.end='Range clear'
 else if(!this.tubes&&!this.ammo&&!this.shots.length)this.end='Magazines empty'
 }
}
