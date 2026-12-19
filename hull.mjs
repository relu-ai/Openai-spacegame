// Shared ship-local layout in km. +X is bow, +Y dorsal, +Z starboard.
import {Vector3,Quaternion,Matrix4} from 'three'
const v=(...a)=>new Vector3(...a)
export const layout={
 drive:[-.224,0,0,.088],radiator:[-.085,-.012,-.128,.059],
 mount:[.074,.102,0,.054],array:[.235,0,0,.060],
 reactor:[-.034,0,0,.068],comms:[.106,.02,.104,.050]
}
export function attitude(n){
 let z=n.clone().cross(Math.abs(n.y)>.96?v(1,0,0):v(0,1,0)).normalize()
 return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(n,z.clone().cross(n),z))
}
export function offset(key,n){
 return layout[key]?v(...layout[key]).applyQuaternion(attitude(n)):v()
}
// Segment entry on a canonical ellipsoid in the target frame.
function entry(p,d,c,s){
 const a=p.clone().sub(c).divide(s),b=d.clone().divide(s)
 let k=b.lengthSq(),m=a.dot(b),f=a.lengthSq()-1
 if(f<=0)return 0
 let disc=m*m-k*f
 if(disc<0||m>0||k===0)return Infinity
 let u=(-m-Math.sqrt(disc))/k
 return u<=1?u:Infinity
}
export function strike(from,to,target){
 let rot=attitude(target.nose).invert()
 let p=from.clone().sub(target.prev).applyQuaternion(rot)
 let d=to.clone().sub(target.p).applyQuaternion(rot).sub(p)
 let first=entry(p,d,v(),v(.247,.079,.09)),part=null
 for(let [name,data] of Object.entries(layout)){
 let t=entry(p,d,v(...data),v().setScalar(data[3]))
 if(t<first){first=t;part=name}
 }
 // A penetrating centre hit can reach the internal core.
 if(!part&&first<Infinity){
 let c=v(...layout.reactor),r=layout.reactor[3]
 let u=Math.max(first,Math.min(1,c.sub(p).dot(d)/(d.lengthSq()||1)))
 if(p.clone().addScaledVector(d,u).distanceTo(v(...layout.reactor))<r)part='reactor'
 }
 return {first,part}
}
export function exposed(key,dir,nose){
 if(!layout[key])return true
 let p=offset(key,nose)
 let hit=strike(p.clone().addScaledVector(dir,-1),p,{nose,prev:v(),p:v()})
 return hit.part===key
}
export const seconds=8
export const railSpeed=12
