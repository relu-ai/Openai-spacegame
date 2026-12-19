// Read-only review of player information. Snapshot the plot, never the hidden AI
// or the RNG. Ring storage keeps three minutes at 4 Hz.
import {Range} from './sim.mjs?v=2'
const clone=x=>x?.clone()
function state(h){
 const {hp,thrust,mode,heat,charge}=h
 return {hp,thrust,mode,heat,charge,p:clone(h.p),u:clone(h.u),nose:clone(h.nose),gun:clone(h.gun),
 goal:null,face:!!h.face,queue:[],pd:{status:h.pd.status,direction:clone(h.pd.direction)}}
}
export class Recorder{
 constructor(){
 this.tape=[];this.next=0
 }
 save(a){
 if(!a.end&&a.time<this.next)return
 this.next=a.time+.249
 let frame=Object.create(Range.prototype)
 for(let k of ['time','level','maxHP','ammo','tubes','belt','chaff','pdc','spin','hits','defended','rocks','pins','sensor','gunHeat'])frame[k]=a[k]
 frame.ship=state(a.ship)
 frame.targets=a.targets.map(({id,hp,tr})=>({id,hp,tr:{...tr,p:clone(tr.p),u:clone(tr.u),nose:clone(tr.nose)}}))
 frame.selected=frame.targets.find(e=>e.id===a.selected?.id)
 let solution=a.sight()
 frame.sight=()=>solution
 frame.flares=a.flares.map(x=>({p:clone(x.p)}))
 frame.shots=a.shots.map(b=>({p:clone(b.p),type:b.type,hostile:b.hostile,stage:b.stage,motor:b.motor,path:b.path.slice(-22)}))
 frame.events=a.events.slice(0,6)
 frame.pellets=a.pellets.map(b=>({p:clone(b.p),u:clone(b.u),own:b.own}))
 this.tape.push(frame)
 if(this.tape.length>720)this.tape.shift()
 }
}
// Closest pass of a moving track to a preview path. Track is extrapolated,
// not read from the future simulation. Error includes the velocity covariance.
export function encounter(trace,k,step=.25){
 if(!k||!trace?.length)return null
 let closest=Infinity,point,time
 for(let i=0;i<trace.length;i++){
 let t=Math.max(0,(i-1)*step+1/60)
 let p=k.p.clone().addScaledVector(k.u,t),d=trace[i].distanceTo(p)
 if(d<closest){closest=d;point=p;time=t}
 }
 return {point,time,range:closest,error:Math.sqrt(Math.max(0,k.variance+2*k.cov*time+k.velVariance*time*time))*2}
}
