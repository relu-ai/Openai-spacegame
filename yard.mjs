// Modular deep-range cutter. Geometry is batched by subsystem, with one GPU
// upload per class. All offsets use the collision model in hull.mjs.
import * as T from 'three'
import {layout} from './hull.mjs'
const navy=0x233240,coal=0x101b25,steel=0x5a7180,pale=0xbcc8ca,bone=0xe2e2d5,
 copper=0xc76b34,ice=0x71deff
const bank=new Map()
function bake(enemy){
 const parts={},paint=enemy?0xb64e2c:0xe18639
 let part='frame',serial=8
 const rand=()=>((serial=serial*16807%2147483647)/2147483647)
 function add(geo,col,x,y,z,rx=0,ry=0,rz=0){
 let a=parts[part]??={pos:[],col:[],normal:[]}
 const g=geo.index?geo.toNonIndexed():geo
 let c=new T.Color(col).multiplyScalar(.87+rand()*.16)
 g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z)
 a.pos.push(...g.attributes.position.array);a.normal.push(...g.attributes.normal.array)
 for(let i=0;i<g.attributes.position.count;i++)a.col.push(c.r,c.g,c.b)
 }
 function box(col,x,y,z,w,h,d,angle=0){add(new T.BoxGeometry(w,h,d),col,x,y,z,angle)}
 function tube(col,x,y,z,length,r1,r2=r1,axis='x',n=12){
 add(new T.CylinderGeometry(r1,r2,length,n),col,x,y,z,axis==='z'?Math.PI/2:0,0,axis==='x'?-Math.PI/2:0)}
 function plate(col,x,y,z,w,h,d){
 let g=new T.CylinderGeometry(1,1,w,8,1,false,Math.PI/8)
 g.scale(d*.53,1,h*.53)
 add(g,col,x,y,z,0,Math.PI/2,Math.PI/2)}
 // geometry authored in metres
 box(coal,0,0,0,477,93,91)
 for(let i=-4;i<=5;i++){
 let x=i*35-14
 tube(navy,x,0,0,31,68,67,'x',8)
 tube(steel,x+13,0,0,4,70,70,'x',8)
 for(let j of [-1,1]){
 box(i===2?paint:i%3?bone:pale,x,4,j*63,31,57,14)
 for(let k=-1;k<=1;k++)box(i===2?coal:steel,x,13*k,j*71,17,4,2)
 box(i===-2?paint:pale,x,46,j*43,32,17,31,-j*.68)
 box(navy,x,-49,j*39,29,12,35,j*.75)
 }}
 for(let j of [-1,1]){
 box(steel,0,-21,74*j,341,7,6)
 box(copper,-12,-34,72*j,320,4,5)
 for(let xi of [-133,143]){
 box(navy,xi,6,71*j,28,56,23)
 for(let k of [-12,12])tube(coal,xi,6+k,84*j,9,9,6,'z')}
 for(let i=0;i<34;i++){
 let x=-146+rand()*287
 box(i%4?pale:paint,x,64,j*(5+rand()*25),3+rand()*19,rand()*6+1,3+rand()*8)}
 }
 // Engine bells with stepped collars, external pumps and exhaust vanes
 part='drive'
 for(let j of [-1,1]){
 tube(navy,-211,0,51*j,118,40,47)
 for(let k=-3;k<4;k++)tube(k===1?paint:steel,-211+k*13,0,51*j,6,47,47)
 for(let i of [-1,1]){
 box(pale,-194,i*38,51*j,58,11,42)
 box(paint,-188,i*44,51*j,12,3,42)
 tube(steel,-249,i*26,50*j,34,15,28)
 tube(coal,-273,i*26,50*j,30,21,26)
 tube(steel,-289,i*26,50*j,4,26,26)
 tube(coal,-292,i*26,50*j,3,23,23)
 tube(ice,-294,i*26,50*j,2,16,16)
 }
 for(let i=0;i<9;i++)box(steel,-250+i*9,0,j*99,4,42,8)
 }
 part='reactor'
 tube(navy,-40,0,0,87,73,73)
 for(let i=0;i<9;i++)tube(i%3===1?copper:steel,-76+i*9,0,0,4,77,77)
 for(let j of [-1,1]){
 box(navy,-41,j*73,0,58,16,45)
 for(let i=0;i<5;i++)box(paint,-63+i*11,j*82,0,7,4,35)}
 part='array'
 tube(pale,199,0,0,84,50,68,'x',8)
 tube(paint,194,0,0,20,56,61,'x',8)
 tube(navy,244,0,0,29,46,50,'x',8)
 tube(steel,254,0,0,17,45,32)
 tube(coal,264,0,0,3,39,39)
 for(let i=-3;i<=3;i++)box(steel,267,i*9,0,3,3,67-Math.abs(i)*9)
 tube(copper,270,0,0,42,3,6)
 for(let j of [-1,1]){
 box(steel,229,11,49*j,54,24,15)
 box(bone,250,9,51*j,54,13,12)
 box(navy,268,10,51*j,39,6,8)}
 part='radiator'
 for(let i=0;i<3;i++){
 let x=-143+i*57
 box(coal,x,-2,-128,55,10,122)
 for(let j of [-1,1]){
 box(copper,x,j*6-2,-128,54,3,118)
 box(navy,x,j*8-2,-128,51,2,115)
 for(let k=0;k<15;k++)box(steel,x,9*j-2,-181+k*7.5,50,1,1)
 box(steel,x+25*j,0,-128,4,17,115)
 }}
 part='comms'
 box(navy,96,20,97,84,38,65)
 for(let i of [68,101,134]){
 tube(steel,i,48,99,24,12,13,'y')
 tube(pale,i,60,99,14,19,9,'y')
 tube(navy,i,68,99,3,15,15,'y')
 tube(steel,i,77,99,22,1,2,'y')}
 for(let j of [76,104,135])tube(pale,j,22,138,68,2,5,'z')
 part='mount'
 tube(coal,72,70,0,35,48,42,'y')
 tube(steel,72,82,0,15,39,46,'y')
 box(navy,69,98,0,69,28,68)
 for(let j of [-1,1]){
 box(pale,68,105,j*27,68,22,18)
 box(steel,128,102,j*17,108,13,11)
 box(white(),143,110,j*17,71,3,11)
 box(paint,86,119,j*24,21,4,15)
 tube(coal,175,102,j*17,32,5,6)}
 function white(){return 0xdfe3db}
 let result={}
 for(let [k,a] of Object.entries(parts)){
 let geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(a.pos,3))
 geo.setAttribute('normal',new T.Float32BufferAttribute(a.normal,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(a.col,3))
 geo.scale(.001,.001,.001)
 if(k==='mount')geo.translate(-.072,-.085,0)
 result[k]=geo}
 return result
}
export function build(parent,hostile=false){
 if(!bank.has(hostile))bank.set(hostile,bake(hostile))
 let hull=new T.Group(),pieces={}
 parent.add(hull)
 for(let [name,geo] of Object.entries(bank.get(hostile))){
 let mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.18}))
 hull.add(mesh);pieces[name]=mesh
 }
 let turret=pieces.mount;turret.position.set(.072,.085,0)
 let jet=new T.Group();hull.add(jet)
 for(let y of [-.026,.026])for(let z of [-.05,.05]){
 let plume=new T.Mesh(new T.ConeGeometry(.015,.138,10),new T.MeshBasicMaterial({color:ice,transparent:true,opacity:.75}))
 plume.position.set(-.365,y,z);plume.rotation.z=Math.PI/2;jet.add(plume)}
 jet.visible=false
 function highlight(key,damage={}){
 for(let [name,o] of Object.entries(pieces)){
 let failed=damage[name]<=.22
 o.material.emissive.setHex(name===key?hostile?0xff772a:0x38ccff:failed?0xdc3614:0)
 o.material.color.setHex(key&&name!==key?0x526576:0xffffff)
 }}
 return {hull,pieces,turret,jet,highlight}
}
