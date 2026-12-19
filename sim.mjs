import {strike,exposed,seconds,railSpeed} from './hull.mjs'
import {v,unit,diff,dist,clamp,turn,ship,H,move,preview,intercept,closest,crossing} from './dynamics.mjs'
import {contact,observe,predict} from './contacts.mjs'
import {equip,impact,aimOffset,tasks,recover,thermal,titles} from './systems.mjs'
import {round,guide,defend,integratePellets} from './ordnance.mjs'
import {enemyStep} from './doctrine.mjs'
export * from './dynamics.mjs'
export const names=['Crossfire','Blind side','Return fire','Breakwater']
function foe(id,p,u,hp,style){
 return Object.assign(equip(ship()),{id,p,u,hp,style,nose:unit(p).negate(),tr:contact(p),picture:contact(v()),
 cruise:.4,next:id===1?8:16,think:0,tubes:4,ready:12+id*2,rail:6,flash:0,nextFlash:0,fix:16,state:'Station'})
}
export class Range{
 constructor(level=0,seed=73){
 this.level=level;this.seed=seed;this.time=0;this.live=false
 this.ship=equip(ship());this.ship.player=true
 this.rocks=level===1?[{p:v(3.8,0,0),r:1.55}]:level===2?[{p:v(-.2,-.75,-4),r:1.24}]:
 level===3?[{p:v(3.4,.3,-.1),r:1.45},{p:v(-2,-1.7,2.3),r:1.2},{p:v(0,1.2,-5.8),r:1.1}]:[]
 this.pins=[v(0,3.6,-3.5),v(1,-2.6,4.5)]
 this.targets=level===0?[foe(1,v(5.3,1,-2),v(0,0,.48),2,0)]:
 level===1?[foe(1,v(8,0,0),v(),2,1)]:
 level===2?[foe(1,v(6,1,-3),v(0,0,.35),2,2),foe(2,v(-5,1,2),v(0,0,-.31),2,3)]:
 [foe(1,v(5,.6,-4.3),v(),3,2),foe(2,v(-4,2,4),v(),3,3),foe(3,v(8,0,0),v(),3,1)]
 if(level===3){
 this.ship.hp=6
 for(let e of this.targets){e.cruise=.67;e.defending=e.style===2;e.pd.budget=18}
 }
 this.maxHP=this.ship.hp
 this.selected=null;this.ammo=20;this.tubes=5;this.belt=90;this.chaff=3
 this.shots=[];this.pellets=[];this.flares=[];this.events=[]
 this.ready=0;this.pulse=0;this.pdc=false;this.spin=0;this.cool=0;this.gunHeat=0
 this.hits=0;this.defended=0;this.repair=null;this.salvo=0
 this.stats={pdHits:0,pdShots:0,miss:0,damage:0,repaired:0}
 this.sensor='Active';this.jamming=false;this.cooling=false;this.aim='centre';this.seeker='Active'
 this.orders=[];this.barrage=null;this.lockFace=false
 this.observe()
 }
 rand(){this.seed=(1664525*this.seed+1013904223)>>>0;return this.seed/4294967296}
 log(text,p=null,kind='info'){
 this.events.unshift({text,p:p?.clone(),kind,time:this.time})
 this.events.length=Math.min(64,this.events.length)
 }
 get score(){return Math.max(0,Math.floor(this.hits*250+this.defended*120+this.ammo*8+this.tubes*28+this.ship.hp*80-this.time*2))}
 get threats(){return this.shots.filter(b=>b.hostile)}
 block(a,b,margin=0){return this.rocks.some(o=>dist(closest(a,b,o.p),o.p)<o.r+margin)}
 lock(e){
 if(!e||e.hp<=0)return
 if(this.selected!==e)this.aim="centre";this.selected=e;this.live=true;e.tr.sample=0;this.log('Tracking   /   T0'+e.id)
 }
 order(mode,point){
 let h=this.ship
 if(mode==='move'||mode==='append'){
 let append=mode==='append'&&h.goal
 if(append&&h.queue.length>=4){this.log('Queue full');return false}
 let route=preview(h,point,append)
 if(route.some((p,i)=>i&&this.block(route[i-1],p,.22))||this.block(point,point,.22)){
 this.log('Course blocked • add a higher waypoint');return false}
 if(append)h.queue.push(point.clone())
 else{h.goal=point.clone();h.queue=[];h.mode='move'}
 }else if(mode==='face'){h.face=point;this.lockFace=true}
 else if(mode==='free'){h.face=null;this.lockFace=false}
 else{h.goal=null;h.queue=[];h.mode=mode}
 this.live=true;this.log(({move:'Course set',append:'Waypoint added',face:'Heading held',free:'Auto heading',hold:'Braking',coast:'Inertial drift',burn:'Main drive'})[mode])
 return true
 }
 observe(){
 for(let e of this.targets){
 if(e.hp<=0)continue
 let boost=this.time<this.pulse
 let noise=this.targets.some(j=>j.hp>0&&j.style===1&&j.array&&!this.block(this.ship.p,j.p)&&
 unit(diff(j.p,this.ship.p)).dot(unit(diff(e.p,this.ship.p)))>.8)
 observe(this,this.ship,e,e.tr,this.selected===e,this.sensor==='Active'||boost,boost,noise)
 }}
 sweep(){
 if(this.time<this.cool)return this.log('Pulse capacitor charging')
 if(!this.ship.array||this.ship.charge<12||this.ship.hot)return this.log('Radar offline or low power')
 this.ship.charge-=12;this.ship.heat+=12
 this.live=true;this.pulse=this.time+5;this.cool=this.time+13
 for(let e of this.targets)e.tr.sample=0
 this.observe();this.log('High power sweep   /   40 s',this.ship.p,'pulse')
 }
 sight(){
 let e=this.selected,h=this.ship
 if(!e)return {why:'Select an orange contact'}
 let k=e.tr,r=diff(k.p,h.p),u=diff(k.u,h.u)
 if(this.aim!=='centre'&&k.quality<=.48)return {why:'Resolving component'}
 if(k.quality>.48)r.add(aimOffset(this.aim,k.nose))
 let t=intercept(r,u,railSpeed)
 if(!Number.isFinite(t)||t>5)return {why:'Out of range'}
 let point=r.clone().add(h.p).addScaledVector(k.u,t)
 let dir=unit(r.addScaledVector(u,t))
 let error=Math.sqrt(Math.max(0,k.variance+2*k.cov*t+k.velVariance*t*t))*2+.01*t
 let why=!h.mount?'Repair mount':h.hot||h.charge<8?'Cool down or recharge':
 k.mask||this.block(h.p,point)?'Rock masks gun':!k.seen||k.age>1.6?'Pulse or close range':
 h.nose.dot(dir)<-.5?'Outside arc • Face target':h.gun.angleTo(dir)>(this.aim==='centre'?.022:.003)?'Turret slewing':
 this.gunHeat>80?'Barrel cooling':!this.ammo?'Magazine empty':''
 return {dir,point,t,error,why,clear:exposed(this.aim,dir,k.nose)}
 }
 shoot(){
 let f=this.sight()
 if(f.why)return this.log(f.why)
 if(this.time<this.ready)return this.log('Cycling breech')
 let h=this.ship
 this.live=true;this.ammo--;this.ready=this.time+.72;this.gunHeat+=32;h.charge-=8;h.heat+=8
 let d=h.gun.clone().addScaledVector(v(this.rand()-.5,this.rand()-.5,this.rand()-.5),.002+(1-this.selected.tr.quality)*.009).normalize()
 this.shots.push({p:h.p.clone(),u:h.u.clone().addScaledVector(d,railSpeed),life:f.t+.55,type:'slug',path:[]})
 this.log('Rail away',h.p,'shot')
 return true
 }
 launch(via=null,count=1){
 let e=this.selected
 if(!e)return this.log('Select a track first')
 if(!this.ship.mount||this.ship.hot)return this.log('Launcher offline')
 if(!this.tubes||this.salvo>this.time||this.barrage)return this.log(this.tubes?'Tube cycling':'Tubes empty')
 let route=Array.isArray(via)?via:via?[via]:[]
 let line=[this.ship.p,...route,e.tr.p]
 if(line.some((p,i)=>i&&this.block(line[i-1],p,.05)))return this.log('Route masked • lift waypoint')
 this.tubes--;this.salvo=this.time+1.5
 this.missile(this.ship,e,route,false)
 if(count>1&&this.tubes)this.barrage={at:this.time+.48,e,route,mode:this.seeker}
 }
 missile(src,e,via,hostile,mode=this.seeker){
 this.shots.push(round(src,e,hostile?src.picture:e.tr,via||[],hostile,hostile?'Active':mode))
 if(!hostile)src.heat+=6
 this.log(hostile?'Incoming • Guard or Decoy':'Tube clear',hostile?src.tr.p:src.p,hostile?'alert':'shot')
 }
 decoy(){
 if(!this.chaff)return this.log('Decoys spent')
 this.chaff--;let h=this.ship
 this.flares.push({p:h.p.clone(),u:h.u.clone().add(v(0,.68,.24)),decoy:true,life:4})
 this.log('Decoy live   /   32 s',h.p,'pulse')
 }
 guard(){this.pdc=!this.pdc;this.log(this.pdc?'Guard deploying':'Guard stowed')}
 fix(which){
 if(this.repair)return this.log('Team already working')
 let part=which||tasks(this.ship)[0]
 if(part&&tasks(this.ship).includes(part)){
 this.repair={part,end:this.time+(part==='fire'?3:6)};this.log('Repairing '+part)
 }else this.log('No work required')
 }
 hit(b,e,entry,section){
 let point=b.old.clone().lerp(b.p,entry),centre=e.prev.clone().lerp(e.p,entry)
 let normal=unit(diff(point,centre))
 let result=impact(e,normal,diff(b.u,e.u),b.type,section)
 if(e.player){
 this.stats.damage+=result.hull
 this.log(result.panel+' hit • '+titles[result.part]+' '+(e[result.part]?'damaged':'offline'),point,'alert')
 }else{
 this.hits++
 e.report??={}
 e.report[result.part]={health:e.sections[result.part],at:this.time}
 this.lastHit={id:e.id,part:result.part,panel:result.panel}
 if(e.hp<=0){
 if(this.selected===e){this.selected=null;if(this.lockFace){this.ship.face=null;this.lockFace=false}}
 this.log('T0'+e.id+' destroyed',point,'kill')
 }else this.log('T0'+e.id+' • '+result.panel+' • '+titles[result.part]+(!e[result.part]?' offline':''),point,'hit')
 }}
 advanceRounds(dt){
 for(let b of this.shots){
 b.old=b.p.clone();b.life-=dt
 if(b.type==='guided')guide(this,b,dt)
 b.p.addScaledVector(b.u,dt)
 if(!b.path.length||dist(b.path.at(-1),b.p)>.075){b.path.push(b.p.clone());if(b.path.length>60)b.path.shift()}
 }
 integratePellets(this,dt)
 this.shots=this.shots.filter(b=>{
 if(b.dead)return false
 let entry=Infinity,obj=null
 for(let o of this.rocks){
 let d=crossing(b.old,b.p,o.p,o.p,o.r)
 if(d<entry){entry=d;obj=o}}
 if(b.hostile&&b.lure){
 let d=crossing(b.old,b.p,b.lure.prev,b.lure.p,.42)
 if(d<entry){entry=d;obj=b.lure}}
 let section=null
 for(let e of b.hostile?[this.ship]:this.targets){
 if(e.hp<=0)continue
 let contact=b.type==='slug'?strike(b.old,b.p,e):{first:crossing(b.old,b.p,e.prev,e.p,.36)}
 if(contact.first<entry){entry=contact.first;obj=e;section=contact.part}}
 if(obj){
 if(obj.decoy){this.defended++;this.log('Decoy took hit',b.p,'hit')}
 else if(obj.r)this.log('Rock impact',b.p,'hit')
 else this.hit(b,obj,entry,section)
 return false}
 if(b.life<=0){if(!b.hostile)this.stats.miss++;this.log('Miss',b.p,'miss');return false}
 return true})
 }
 tick(dt=H){
 if(!this.live||this.end)return
 this.time+=dt
 let h=this.ship,t=this.time;h.prev=h.p.clone()
 if(this.lockFace&&this.selected)h.face=this.selected.tr.p
 move(h,dt)
 if(this.block(h.prev,h.p,.14)){h.p.copy(h.prev);h.u.setScalar(0);this.order('hold');this.log('Proximity stop')}
 if(this.repair&&this.repair.end<=t){recover(h,this.repair.part);this.repair=null;this.stats.repaired++;this.log('Repair complete')}
 thermal(h,dt,{silent:this.sensor==='Silent',jamming:this.jamming,tracking:!!this.selected,cooling:this.cooling})
 if(this.jamming&&(!h.comms||h.hot||h.charge<5)){this.jamming=false;this.log('Jammer shut down')}
 if(!h.charge&&this.sensor==='Silent'){this.sensor='Active';this.log('Battery empty • restart')}
 this.spin=clamp(this.spin+(this.pdc?dt:-dt),0,1)
 this.gunHeat=Math.max(0,this.gunHeat-(this.cooling?22:12)*dt)
 for(let e of this.targets)if(e.hp>0){
 enemyStep(this,e,dt)
 predict(e.tr,dt)
 }
 this.observe()
 if(this.selected?.hp<=0)this.selected=null
 if(this.selected){let f=this.sight();if(f.dir&&f.dir.dot(h.nose)>=-.5)turn(h.gun,f.dir,dt*2.3)}
 else turn(h.gun,h.nose,dt*2)
 if(this.barrage&&t>=this.barrage.at){
 let {e,route,mode}=this.barrage
 if(h.mount&&e.hp>0&&this.tubes){this.tubes--;this.missile(h,e,route,false,mode)}
 this.barrage=null}
 for(let f of this.flares){f.prev=f.p.clone();f.life-=dt;f.p.addScaledVector(f.u,dt)}
 this.flares=this.flares.filter(f=>f.life>0)
 for(let hull of [h,...this.targets])defend(this,hull,dt)
 this.advanceRounds(dt)
 if(h.hp<=0)this.end='Hull lost'
 else if(this.targets.every(e=>e.hp<=0)&&!this.threats.length)this.end='Range clear'
 else if(!this.tubes&&!this.ammo&&!this.shots.some(b=>!b.hostile))this.end='Magazines empty'
 }
}
