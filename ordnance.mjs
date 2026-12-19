import {v,diff,dist,unit,turn,clamp,intercept,crossing} from './dynamics.mjs'

// Ship-launched practice rounds. Guidance uses the shooter's estimate until
// the onboard sensor acquires. A lost uplink leaves the last predicted point.
export function round(src,e,track,route,hostile,mode='Active'){
 let p=src.p.clone(),dir=unit(diff(route[0]||track.p,p))
 return {type:'guided',src,e,track,hostile,mode,p,dir,life:22,motor:15,
 u:src.u.clone().addScaledVector(dir,.69),route:[...route],via:route[0]||null,
 guess:track.p.clone(),vel:track.u.clone(),path:[],stage:'BOOST',age:0,
 next:0,acquired:false,lure:null,hp:2,link:false}
}
export function guide(game,b,dt){
 b.age+=dt
 if(b.via&&dist(b.p,b.via)<.58){b.route.shift();b.via=b.route[0]||null}
 b.link=b.src.hp>0&&b.src.comms&&b.track.age<.85&&!game.block(b.p,b.src.p)
 b.guess.addScaledVector(b.vel,dt)
 if(b.age>=b.next){
 b.next=b.age+.09
 b.acquired=false
 if(!b.via){
 let best=0,pick=null
 let list=b.hostile?[b.e,...game.flares]:game.targets.filter(e=>e.hp>0)
 for(let c of list){
 if(c.life<=0||game.block(c.p,b.p))continue
 let d=dist(c.p,b.p),cos=unit(diff(c.p,b.p)).dot(b.dir)
 if(d>6.4||cos<.35)continue
 let flare=!!c.decoy
 let strength=flare?6:c===b.e?1.8:1
 if(b.mode==='Link'&&b.link)continue
 if(b.mode==='Heat')strength*=flare?1.9:.5+(c.thrust||0)*2+c.heat/45
 if(b.hostile&&game.jamming&&!flare&&d>2.7)strength*=.07
 let signal=strength*(.45+cos)/(.8+d*d)
 if(signal>best&&signal>.016){best=signal;pick=c}
 }
 if(pick){
 if(pick.decoy&&!b.lure)game.log('Decoy captured seeker')
 b.lure=pick.decoy?pick:null;b.acquired=true
 b.guess.copy(pick.p);b.vel.copy(pick.u)
 }}
 if(!b.acquired&&b.link){b.guess.copy(b.track.p);b.vel.copy(b.track.u)}
 }
 const cruise=b.hostile?1.22:2.15
 let dest=b.via||b.guess,delta=diff(dest,b.p)
 let tof=b.via?0:Math.min(2.7,intercept(delta,b.vel,cruise))
 if(!b.via)delta.addScaledVector(b.vel,tof)
 b.stage=b.motor<=0?'DRIFT':b.via?'VIA':b.acquired?'SEEK':b.link?'LINK':'MEMORY'
 if(b.motor>0){
 let speed=b.u.length()
 let desired=unit(delta).multiplyScalar(cruise)
 // Limited lateral acceleration, thrust and delta-v. Preserve launch momentum.
 let correction=desired.sub(b.u)
 let thrust=b.hostile?2.35:6.8
 let change=correction.clampLength(0,Math.min(thrust*dt,b.motor))
 b.motor=Math.max(0,b.motor-change.length()-.18*dt)
 b.u.add(change)
 if(speed>.01)turn(b.dir,b.u,dt*5)
 }
}
export function defend(game,h,dt){
 let pd=h.pd,own=h===game.ship
 pd.temp=Math.max(0,pd.temp-dt*19)
 let active=own?game.spin>=1:h.defending
 let ammo=own?game.belt:pd.budget
 if(!active||!h.mount||ammo<=0||h.hp<=0){
 pd.status=!h.mount?'Disabled':ammo<=0?'Empty':own&&game.pdc?'Deploying':'Stowed'
 return
 }
 let best=null,soon=Infinity
 pd.status='Ready'
 for(let b of game.shots){
 if(b.type!=='guided'||b.hostile!==own||b.dead)continue
 let r=diff(b.p,h.p),u=diff(b.u,h.u)
 if(r.length()>3.1||r.dot(u)>=0||game.block(h.p,b.p))continue
 let closest=-r.dot(u)/(u.lengthSq()||1)
 if(closest>=soon)continue
 let lead=intercept(r,u,6.2)
 if(!(lead<.56))continue
 let aim=unit(r.addScaledVector(u,lead))
 if(aim.dot(h.nose)<-.82){pd.status='Stern blind';continue}
 best=aim;soon=closest
 }
 if(!best)return
 turn(pd.direction,best,dt*3.9)
 if(pd.direction.angleTo(best)>.07){pd.status='Traversing';return}
 if(pd.temp>88){pd.status='Cooling';return}
 if(game.time<pd.next){pd.status='Cycling';return}
 let spread=v(game.rand()-.5,game.rand()-.5,game.rand()-.5).multiplyScalar(.037)
 let u=h.u.clone().addScaledVector(unit(pd.direction.clone().add(spread)),6.2)
 game.pellets.push({p:h.p.clone(),u,own,life:.57})
 pd.temp+=4.8;pd.burst++
 pd.next=game.time+(pd.burst%7===0?.19:.034)
 pd.status='Firing';h.heat+=.2
 if(own){game.belt--;game.stats.pdShots++}else pd.budget--
}
export function integratePellets(game,dt){
 game.pellets=game.pellets.filter(p=>{
 let from=p.p.clone()
 p.p.addScaledVector(p.u,dt);p.life-=dt
 if(game.block(from,p.p))return false
 let first=Infinity,hit=null
 for(let b of game.shots){
 if(b.type!=='guided'||b.hostile!==p.own||b.dead)continue
 let w=crossing(from,p.p,b.old,b.p,.055)
 if(w<first){first=w;hit=b}
 }
 if(!hit)return p.life>0
 if(p.own)game.stats.pdHits++
 if(--hit.hp<=0){
 hit.dead=true
 if(p.own)game.defended++
 game.log(p.own?'Guard intercept':'Missile shot down',hit.p,'hit')
 }
 return false
 })
}
