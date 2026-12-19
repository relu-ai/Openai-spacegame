import {offset,railSpeed} from './hull.mjs'
import {v,up,axis,unit,diff,clamp,dist} from './dynamics.mjs'
export const systems=['array','mount','drive','radiator','comms','reactor']
export const titles={array:'Radar',mount:'Weapons',drive:'Drive',radiator:'Cooling',comms:'Link',reactor:'Reactor'}
export function equip(h){
 h.plates={bow:2,stern:.6,port:1,starboard:1,dorsal:.8,ventral:.8}
 h.sections=Object.fromEntries(systems.map(k=>[k,1]))
 h.fire=null
 h.pd={direction:h.nose.clone(),temp:0,next:0,burst:0,status:'Stowed',budget:90}
 return h
}
export function basis(nose){
 const side=nose.clone().cross(Math.abs(nose.y)>.96?axis:up).normalize()
 return {side,top:side.clone().cross(nose)}
}
export function impactSector(h,normal){
 let {side,top}=basis(h.nose)
 let x=h.nose.dot(normal),y=top.dot(normal),z=side.dot(normal)
 if(Math.abs(x)>=Math.max(Math.abs(y),Math.abs(z)))return x>0?'bow':'stern'
 if(Math.abs(y)>Math.abs(z))return y>0?'dorsal':'ventral'
 return z>0?'starboard':'port'
}
const station={bow:'array',stern:'drive',port:'radiator',starboard:'comms',dorsal:'mount',ventral:'reactor'}
export const aimOffset=offset
export function impact(h,normal,relative,type,section=null){
 const panel=impactSector(h,normal),incidence=clamp(-normal.dot(unit(relative)),.25,1)
 const rail=type==='slug',energy=rail?clamp(relative.lengthSq()/(railSpeed**2),.42,2.4):1.9
 const armour=h.plates[panel]
 let penetration=energy*incidence/(armour+.23)
 h.plates[panel]=Math.max(0,armour-energy*.7)
 let hull=rail?(penetration>1.16?2:penetration<.12?0:1):h.player?1:2
 let part=section||station[panel]
 if(!section&&penetration>1.5&&rail&&Math.abs(normal.dot(h.nose))>.82)part='reactor'
 h.sections[part]=Math.max(0,h.sections[part]-clamp(penetration*1.35,section?.8:.26,1))
 h[part]=h.sections[part]>.22
 if(!h[part]&&part==='radiator')h.heat+=22
 if(!h[part]&&penetration>1.25&&!h.fire)h.fire={part,ttl:12}
 if(section&&type==='slug'){
 // An external module absorbs the first penetrating strike. It cannot act as permanent armour.
 if(h.sections[part]>0||!h.disabled?.includes(part))hull=Math.min(1,hull)
 if(!h[part]){h.disabled??=[];if(!h.disabled.includes(part))h.disabled.push(part)}
 }
 h.hp-=hull
 return {part,panel,hull,penetration}
}
export function thermal(h,dt,{silent=false,jamming=false,tracking=false,cooling=false}={}){
 let load=(silent?.16:1.15)+(tracking?.45:0)+(jamming?4:0)+h.thrust*6
 let regen=h.reactor&&!silent?6.5:0
 let reject=(h.radiator?3.6:1.1)*(cooling?1.65:1)
 h.heat=clamp(h.heat+dt*(load-reject+(h.fire?2.5:0)),0,110)
 h.charge=clamp(h.charge+dt*(regen-load-(cooling?3:0)),0,100)
 if(h.heat>=98)h.hot=true
 if(h.heat<=72)h.hot=false
 h.output=h.hot?.29:h.charge<4?.42:cooling?.62:1
 if(h.fire){
 h.fire.ttl-=dt
 if(h.fire.ttl<=0){h.hp--;h.fire=null}
 }
}
export function tasks(h){
 return [...(h.fire?['fire']:[]),...systems.filter(k=>h.sections[k]<1).sort((a,b)=>h.sections[a]-h.sections[b])]
}
export function recover(h,part){
 if(part==='fire')h.fire=null
 else{h.sections[part]=1;h[part]=true}
}
