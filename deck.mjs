import * as T from 'three'
import {Range,v,up,axis,names,H,preview} from './sim.mjs'
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.01,400)
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
renderer.xr.enabled=true
renderer.xr.setReferenceSpaceType('local')
const canvas=renderer.domElement
document.body.prepend(canvas)
const xr=()=>renderer.xr.isPresenting
const clamp=T.MathUtils.clamp,Q=()=>new T.Quaternion()
const gold=0xffa354,blue=0x7adeff,red=0xff5140,white=0xe5edf1,dark=0x25374b
function group(parent){let g=new T.Group();parent.add(g);return g}
const table=group(scene),field=group(table),grid=group(field),room=group(scene)
const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(1,12,8)
const materials=new Map()
function model(parent,shape,color,lit=false){
 let key=color+'-'+lit
 if(!materials.has(key))materials.set(key,new (lit?T.MeshStandardMaterial:T.MeshBasicMaterial)({color}))
 let o=new T.Mesh(shape,materials.get(key));parent.add(o);return o
}
function block(g,col,x,y,z,w,h,d,lit=true){
 let o=model(g,cube,col,lit);o.position.set(x,y,z);o.scale.set(w,h,d);return o}
function stroke(parent,color,n=2,alpha=1){
 let buf=new T.BufferGeometry();buf.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3))
 let l=new T.Line(buf,new T.LineBasicMaterial({color,transparent:true,opacity:alpha}))
 parent.add(l);l.frustumCulled=false
 l.set=pts=>{
 let a=buf.attributes.position
 for(let i=0;i<pts.length;i++)a.setXYZ(i,pts[i].x,pts[i].y,pts[i].z)
 a.needsUpdate=true;buf.setDrawRange(0,pts.length);return l}
 return l.set([])
}
const circle=(r,n=100)=>Array.from({length:n+1},(_,i)=>v(r*Math.cos(i*2*Math.PI/n),0,r*Math.sin(i*2*Math.PI/n)))
let seed=370
function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
scene.background=new T.Color(0x030810)
scene.add(new T.HemisphereLight(0xd6efff,0x8aaed3,1.25))
let key=new T.DirectionalLight(0xffecd0,3.3);key.position.set(-6,4,2);scene.add(key)
for(let i=1;i<4;i++){
 let points=Array.from({length:4900/i**2|0},()=>v().randomDirection().multiplyScalar(140))
 scene.add(new T.Points(new T.BufferGeometry().setFromPoints(points),new T.PointsMaterial({size:.12*i,color:[0,0x627790,0x9cb4ca,0xb3c8d8][i]})))}
// Banded, obliquely lit gas giant
const planet=group(scene);planet.position.set(-57,32,-82);planet.rotation.z=-.28
const globe=model(planet,new T.SphereGeometry(33,80,60),white)
globe.material=new T.ShaderMaterial({vertexShader:`
 varying vec3 n;
 void main(){n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
 varying vec3 n;
 void main(){
 vec3 a=normalize(n);float y=a.y+.008*sin(a.x*23.+a.y*16.)+.004*sin(a.z*45.);
 float b=.5+.17*sin(y*37.)+.07*sin(y*80.)+.05*cos(y*307.)+.025*sin(y*786.);
 float light=max(0.,dot(a,normalize(vec3(.84,.28,-.32))));
 float rim=pow(1.-max(0.,dot(a,normalize(vec3(.61,-.15,.82)))),5.);
 vec3 col=vec3(.018,.047,.085)+vec3(.54,.74,.96)*b*light+vec3(.18,.46,.72)*rim*light;
 gl_FragColor=vec4(col,1.);
 }`})
for(let i=0;i<20;i++)stroke(planet,0x7894af,161,random()*.35).set(circle(40+random()*14,160))
function corvette(team){
 let hull=group(field),paint=team?gold:blue
 block(hull,dark,-.05,0,0,2.4,.54,.68)
 for(let i=0;i<4;i++)block(hull,i===2?0xcc6430:0x95a7ae,.9-i*.45,.04,0,.40,.64,.76)
 block(hull,iron(),1.33,0,0,.62,.22,.25)
 for(let z of [-1,1]){
 block(hull,dark,-.62,0,z*.54,1.4,.42,.35)
 block(hull,white,-.54,.03,z*.54,.73,.48,.38)
 block(hull,paint,.04,0,z*.49,.12,.34,.21,false)
 for(let y of [-1,1]){
 block(hull,dark,-1.28,y*.16,z*.52,.4,.25,.32)
 block(hull,paint,-1.5,y*.16,z*.52,.06,.16,.19,false)}
 block(hull,paint,.85,.15,z*.39,.14,.1,.05,false)}
 let turret=group(hull);turret.position.y=.39
 block(turret,iron(),0,0,0,.47,.19,.38)
 for(let z of [-.095,.095])block(turret,white,.48,0,z,.85,.067,.065)
 let jet=model(hull,new T.ConeGeometry(.31,1.5,8),paint);jet.rotation.z=Math.PI/2;jet.position.x=-2
 return {hull,turret,jet}
}
function iron(){return 0x435871}
let own=corvette(false)
let rockMesh=new T.IcosahedronGeometry(1,6),verts=rockMesh.attributes.position
for(let i=0;i<verts.count;i++){
 let {x,y,z}=v().fromBufferAttribute(verts,i)
 let r=.94+.046*Math.sin(7*x+z)*Math.cos(9*y)+.036*Math.cos(x*17+z*14)-.13*Math.exp(-22*((y-.38)**2+(x+.4)**2))
 verts.setXYZ(i,x*r,y*r,z*r)}
rockMesh.computeVertexNormals()
const rock=model(field,rockMesh,0x786d64,true)
let rockRim=stroke(field,0xe29357,101,.7)
for(let r of [2,4,6,8,10,12])stroke(grid,0x50839a,101,.48).set(circle(r))
for(let i=0;i<24;i++){
 let dir=v(Math.cos(i*Math.PI/12),0,Math.sin(i*Math.PI/12))
 stroke(grid,0x6897ac,2,i%6?.17:.48).set([dir.clone().multiplyScalar(1),dir.multiplyScalar(12)])}
const homeRing=stroke(field,blue,101).set(circle(1))
const course=stroke(field,blue,200),speed=stroke(field,white),trackLine=stroke(field,gold),vertical=stroke(field,gold)
const endMark=model(field,new T.OctahedronGeometry(1),blue)
let lineOfFire=stroke(field,red),defence=stroke(field,white)
let arc=stroke(grid,blue,81,.85)
const pointer=new T.Raycaster(),mouse=new T.Vector2()
function surface(parent,w,h,width){
 let canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 let c=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter
 let mesh=new T.Mesh(new T.PlaneGeometry(width,width*h/w),new T.MeshBasicMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}))
 parent.add(mesh);mesh.renderOrder=20
 let cache=''
 function paint(key,fn){if(key===cache)return;cache=key;c.clearRect(0,0,w,h);fn(c);texture.needsUpdate=true}
 return {mesh,paint,w,h}
}
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
const ice='#9ce6fa',amber='#ffa650',pale='#e5f1f4',slate='#0a1926f5',warn='#ff7257'
function text(c,str,x,y,size,color=pale,align='left',limit=1500){
 c.font='bold '+size+'px monospace';c.textBaseline='middle';c.textAlign=align;c.fillStyle=color
 c.fillText(str,x,y,limit)}
function badge(){
 let plate=surface(field,560,98,.35)
 plate.mesh.renderOrder=8
 return (p,msg,color,offset=.104)=>{
 let o=plate.mesh;o.visible=!!p
 if(!p)return
 o.quaternion.copy(table.quaternion).invert()
 o.position.copy(p).add(v(0,offset,0).applyQuaternion(o.quaternion).divideScalar(scale))
 o.scale.setScalar(1/scale)
 plate.paint(msg+color,c=>{rect(c,0,0,560,98,'#06121cec');rect(c,0,0,8,98,color);text(c,msg,280,52,52,color,'center',523)})}}
let contacts=[0,1].map(()=>({ship:corvette(true),tag:badge(),stem:stroke(grid,gold),arrow:stroke(grid,gold),ring:stroke(field,gold,65)}))
let pins=[0,1].map(()=>({tag:badge(),o:model(field,new T.OctahedronGeometry(1),blue),drop:stroke(grid,blue)}))
let ordnance=Array.from({length:18},()=>({o:model(field,ball,white),path:stroke(field,white,70),tag:badge()}))
for(let b of ordnance)b.o.material=b.o.material.clone()
let flares=Array.from({length:3},()=>model(field,ball,blue))
let effects=Array.from({length:5},()=>stroke(field,white,65))
let lead=stroke(field,blue,5)
const strip=surface(room,1600,205,1.32),head=surface(room,1400,112,1.1),panel=surface(room,1440,858,1.08)
strip.mesh.position.set(0,-.492,-1.31);strip.mesh.rotation.x=-.36
head.mesh.position.set(0,.482,-1.4);head.mesh.rotation.x=.31
panel.mesh.position.set(0,0,-1.19);panel.mesh.renderOrder=30
const exercises=[
 ['CROSSFIRE','Hit a moving drone twice.','Select T01. Wait for a tight track, then fire.','Repeat the trigger for another shot.'],
 ['BLIND SIDE','Defeat the relay behind cover.','Move to HIGH, pulse through the interference.','Or bend a missile around the rock via HIGH.'],
 ['RETURN FIRE','Survive two armed drones.','Deploy Guard before incoming rounds arrive.','Use Decoy to protect the stern.']
]
let sim,page,tool,scale,focus,hot='',pending,offset=0,notice='',until=0,timeFactor=1,sound,lastEvent,chosen,controls=[],aimPoint,selectedHand
let best=[0,0,0]
try{best=JSON.parse(localStorage.soundings||'[0,0,0]')}catch{}
function centre(){
 scale=.088;table.position.set(0,0,-1.68);table.rotation.set(.56,-.34,0,'YXZ')
}
function restart(i){
 sim=new Range(i);page='brief';tool=null;pending=null;chosen=null;hot='';notice='';until=0;timeFactor=1;lastEvent=null;centre()
}
restart(0)
function wake(){sound??=new AudioContext();sound.resume()}
function chirp(freq=490,duration=.12,end=freq*.65,vol=.05){
 if(!sound)return
 let t=sound.currentTime,o=sound.createOscillator(),g=sound.createGain()
 o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+duration)
 g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
 o.connect(g);g.connect(sound.destination);o.start();o.stop(t+duration)}
function buzz(a=.3){try{selectedHand?.source?.gamepad?.hapticActuators?.[0]?.pulse(a,65)}catch{}}
function signal(){
 let e=sim.events[0];if(!e||lastEvent===e)return;lastEvent=e
 notice=e.text;until=performance.now()+1550
 if(e.kind==='alert'){timeFactor=1;chirp(330,.5,940);buzz(.9)}
 else if(e.kind==='shot'){chirp(220,.42,33,.21);buzz(.65)}
 else if(['kill','hit'].includes(e.kind)){chirp(94,.6,22,.25);chirp(670,.22,1200);buzz(.65)}
 else chirp(540)}
function outline(c,x,y,w,h,on){
 rect(c,x,y,w,h,on?amber:'#1b3344')
 if(!on)rect(c,x,y,w,3,'#476072')}
function menu(){
 const a=sim,i=a.level,h=a.ship,spec=exercises[i]
 panel.mesh.visible=!!page
 controls=[]
 if(!page)return
 function add(k,label,x,y,w=440,b=136){controls.push({k,label,x,y,w,b})}
 if(page==='orders'){
 let options=[['Move','Move'],['face','Face track'],['hold','All stop'],['coast','Coast'],['pulse','Pulse radar'],['fire','Railgun'],['rocket','Missile'],['Dogleg','Via point'],['guard',a.pdc?'Guard ON':'Guard OFF'],['decoy','Decoy'],['fix','Repair'],['free','Free nose'],['time','Rate '+timeFactor+'×'],['brief','Ranges'],['close','Resume']]
 options.forEach(([k,l],j)=>add(k,l,45+j%4*340,135+Math.floor(j/4)*154,j===14?657:319,131))
 }else{
 add('begin',page==='brief'?'BEGIN  →':'RETRY',55,500,630,128)
 add('next',page==='brief'?'NEXT RANGE':'NEXT  →',706,500,670,128)
 names.forEach((n,j)=>add(String(j),'0'+(j+1)+'  '+n,55+445*j,670,431,119))}
 panel.paint([page,i,hot,a.pdc,timeFactor,a.end,a.score,best[i]].join(),c=>{
 rect(c,0,0,1440,858,'#081521fa');rect(c,0,0,1440,8,amber)
 text(c,page==='orders'?'KILO    /    ORDERS':'KEPLER    /    0'+(i+1),52,68,38,ice)
 text(c,page==='orders'?'TIME HELD':best[i]?'BEST   '+best[i]:'QUALIFICATION',1380,68,36,amber,'right')
 if(page!=='orders'){
 let end=page==='end'
 text(c,end?a.end.toUpperCase():spec[0],52,176,84,pale)
 text(c,end?a.score+' PTS     '+Math.floor(a.time)+' SEC     '+a.hits+' HITS':spec[1],55,285,48,amber)
 text(c,end?(20-a.ammo)+' rail rounds    '+(5-a.tubes)+' missiles used':spec[2],55,367,41,pale)
 text(c,end?a.defended+' interceptions    '+Math.max(0,h.hp)+'/3 hull':spec[3],55,428,41,pale)
 }else text(c,'Grip both to orbit / scale    •    B to cancel or reset view',48,795,35,ice)
 for(let o of controls){
 let on=hot===o.k||o.k==='begin'&&!hot
 outline(c,o.x,o.y,o.w,o.b,on)
 text(c,o.label,o.x+o.w/2,o.y+o.b/2,42,on?'#081521':pale,'center',o.w-26)
 }})
}
function beginTool(name){
 tool=name;pending=null;offset=0;aimPoint=null;chosen=null
}
function cancel(){
 if(sim.end)return
 if(tool){tool=null;pending=null}
 else if(page==='orders')page=null
 else if(!page)centre()
}
function toggle(){
 if(sim.end||page==='brief')return
 if(tool)cancel()
 else page=page?null:'orders'
 chirp()
}
function execute(k){
 let a=sim,e=a.selected
 page=null;hot='';chirp();buzz()
 if(k==='begin'){if(a.end)restart(a.level);page=null;sim.live=true;return}
 if(k==='next'){restart((a.level+1)%3);return}
 if(['0','1','2'].includes(k)){restart(Number(k));return}
 if(k==='brief'){restart(a.level);return}
 if(k==='time'){timeFactor=timeFactor===1?3:1;return}
 if(k==='Move'||k==='Dogleg'){
 if(k==='Dogleg'&&!e)return a.log('Select an orange contact first')
 beginTool(k);return}
 if(k==='face'){
 if(e)a.order('face',e.tr.p)
 else a.log('Select a contact first')
 }
 if(['free','coast','hold'].includes(k))a.order(k)
 if(k==='pulse')a.sweep()
 if(k==='guard')a.guard()
 if(k==='fire')a.shoot()
 if(k==='rocket')a.launch()
 if(k==='decoy')a.decoy()
 if(k==='fix')a.fix()
}
function uv(o){return pointer.intersectObject(o.mesh,false)[0]?.uv}
const hands=[],grab=new Set()
function handRay(h){pointer.setFromXRController(h)}
function pick(h){
 if(h)handRay(h);else pointer.setFromCamera(mouse,camera)
 if(page){
 let q=uv(panel);if(!q)return ''
 let x=q.x*panel.w,y=(1-q.y)*panel.h
 return controls.find(b=>x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.b)?.k||''}
 if(uv(strip))return 'orders'
 let pos=pointer.ray.clone().applyMatrix4(field.matrixWorld.clone().invert())
 let best=.113,tag=''
 function test(p,k){
 let d=pos.distanceToPoint(p)*scale
 if(d<best){best=d;tag=k}}
 if(!pending)sim.pins.forEach((p,i)=>test(p,'pin'+i))
 if(!tool){
 sim.targets.forEach((e,i)=>{if(e.hp>0)test(e.tr.p,'target'+i)})
 test(sim.ship.p,'orders')
 }
 return tag
}
function cursor(h){
 let id=pick(h)
 if(tool){
 if(pending){
 let rise=pending.h?(pending.h.position.y-pending.y):.6*(mouse.y-pending.y)
 aimPoint=pending.p.clone()
 aimPoint.y+=(Math.abs(rise)<.013?0:rise)/scale+offset
 }else if(id.startsWith('pin'))aimPoint=sim.pins[+id.at(-1)].clone()
 else{
 let ray=pointer.ray.clone().applyMatrix4(field.matrixWorld.clone().invert())
 aimPoint=ray.intersectPlane(new T.Plane(up,-sim.ship.p.y),v())
 if(aimPoint?.distanceTo(sim.ship.p)>20)aimPoint=null
 }}
 return id
}
function trigger(h){
 if(grab.size)return
 selectedHand=h;let k=cursor(h)
 if(page){if(k)execute(k);return}
 if(tool){
 if(!aimPoint)return
 if(!pending&&!k.startsWith('pin')){
 pending={p:aimPoint.clone(),y:h?h.position.y:mouse.y,h};buzz();chirp();return}
 if(tool==='Move')sim.order('move',aimPoint)
 else sim.launch(aimPoint.clone())
 tool=null;pending=null;return}
 if(k==='orders'){toggle();return}
 if(k.startsWith('pin')){sim.order('move',sim.pins[+k.at(-1)]);return}
 if(k.startsWith('target')){
 let e=sim.targets[+k.at(-1)]
 if(e!==sim.selected){sim.lock(e);buzz();return}}
 if(sim.selected)sim.shoot()
 else toggle()
}
let gesture
function orbit(q,factor=1){
 table.quaternion.premultiply(q).normalize();scale=clamp(scale*factor,.018,.6)
}
function manipulate(){
 if(grab.size!==2){gesture=null;return}
 let [a,b]=[...grab].map(h=>h.palm.visible?h.palm:h)
 let span=b.position.clone().sub(a.position),centre=a.position.clone().lerp(b.position,.5)
 if(gesture&&gesture.span.length()>.06&&span.length()>.06){
 let d=centre.clone().sub(gesture.centre)
 let q=Q().setFromUnitVectors(gesture.span.clone().normalize(),span.clone().normalize())
 q.premultiply(Q().setFromEuler(new T.Euler(-d.y*3,d.x*3,0)))
 orbit(q,span.length()/gesture.span.length())}
 gesture={span,centre}
}
for(let j of [0,1]){
 let h=renderer.xr.getController(j)
 h.palm=renderer.xr.getControllerGrip(j)
 h.ray=stroke(h,gold,2,.65)
 h.dot=model(h,ball,white);h.dot.scale.setScalar(.006)
 hands.push(h);scene.add(h,h.palm)
 h.addEventListener('connected',e=>{h.source=e.data;if(e.data.handedness==='right'||!selectedHand)selectedHand=h})
 h.addEventListener('disconnected',()=>{grab.delete(h);h.source=null;if(selectedHand===h)selectedHand=null;gesture=null})
 h.addEventListener('squeezestart',()=>{grab.add(h);gesture=null})
 h.addEventListener('squeezeend',()=>{grab.delete(h);gesture=null})
 h.addEventListener('selectstart',()=>trigger(h))
}
function poll(dt){
 manipulate()
 for(let h of hands){
 let g=h.source?.gamepad;if(!g)continue
 let buttons=g.buttons.map(b=>b.pressed),down=i=>buttons[i]&&!h.last?.[i]
 if(down(4)){selectedHand=h;toggle()}
 if(down(5)||down(3))cancel()
 h.last=buttons
 let x=g.axes[2]||0,y=g.axes[3]||0
 if(!page&&!grab.size&&Math.hypot(x,y)>.16){
 if(h.source.handedness==='right')orbit(Q().setFromEuler(new T.Euler(-1.6*y*dt,1.9*x*dt,0)))
 else if(pending)offset-=y*.42*dt/scale
 else orbit(Q(),Math.exp(-1.9*y*dt))}
 }
}
function point(e){mouse.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)}
let drag
canvas.onpointerdown=e=>{wake();point(e);if(!e.button)drag=[e.clientX,e.clientY]}
canvas.onpointermove=e=>{
 point(e)
 if(drag&&!page&&!tool)orbit(Q().setFromEuler(new T.Euler(e.movementY*.006,e.movementX*.006,0)))}
canvas.onpointerup=e=>{
 if(!e.button&&drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<6){point(e);trigger(null)}
 drag=null}
canvas.oncontextmenu=e=>{e.preventDefault();toggle()}
canvas.onwheel=e=>{if(pending)offset-=e.deltaY*.0004/scale;else orbit(Q(),Math.exp(-e.deltaY*.0014))}
window.onkeydown=e=>{
 if(e.repeat)return
 if(e.code==='Space')toggle()
 if(e.key==='Escape')cancel()
 if(e.key==='r')centre()
 if(!tool&&!page&&e.key==='m')execute('Move')}
function status(){
 let a=sim,h=a.ship,k=a.selected?.tr,f=a.sight(),incoming=a.threats
 let info=names[a.level].toUpperCase()+'    '+Math.round(h.u.length()*1000)+' m/s    '+(h.face?'FACING':h.mode.toUpperCase())+'    '+a.time.toFixed(0)+'s  '+timeFactor+'×'
 let msg=xr()?'A / X   Orders      B / Y   Centre      Both grips   Orbit + zoom':'Right click for orders     /     Drag to orbit'
 if(!page){
 msg=k?(f.why||'Trigger fires   /   '+f.t.toFixed(1)+' s flight   ±'+Math.round(f.error*1000)+' m spread'):'Point + trigger on an orange contact to track'
 if(k?.mask)msg='Masked   /   Move to HIGH or route missile via HIGH'
 if(a.time<a.ready)msg='Cycling   /   '+(a.ready-a.time).toFixed(1)+' s'
 if(h.hp<3&&!a.repair)msg+='    •   Repair'
 if(performance.now()<until)msg=notice
 if(incoming.length)info='▲  INBOUND  ×'+incoming.length+'     '+Math.min(...incoming.map(b=>b.p.distanceTo(h.p))).toFixed(1)+' km    GUARD '+(a.spin>=1?'ON':'OFF')
 if(tool){info=tool.toUpperCase()+'    /    PLANNING     '+(aimPoint?aimPoint.distanceTo(h.p).toFixed(1)+' km':'')
 msg=pending?'Set height • trigger confirms   /   ΔY '+(aimPoint.y-h.p.y).toFixed(1)+' km':'Pick HIGH / LOW or click the grid then lift'}
 else if(!a.selected&&a.level===2&&a.time<5)msg='Deploy Guard in Orders • first launch at 8 s'
 }else if(page==='orders')msg='Choose an order   /   Time held'
 let stats='HULL '+Math.max(0,h.hp)+'/3    RAIL '+a.ammo+'    MSL '+a.tubes+'    PD '+a.belt+(a.pdc?' ON':' OFF')+'    DECOY '+a.chaff
 if(a.repair)stats='REPAIR  /  '+a.repair.part+'   '+(a.repair.end-a.time).toFixed(1)+' s'
 head.paint(info,c=>{rect(c,0,0,1400,112,'#07141eeb');text(c,info,700,57,46,incoming.length?warn:ice,'center',1360)})
 strip.paint(stats+msg+(hot==='orders'),c=>{
 rect(c,0,0,1600,205,slate);rect(c,0,0,9,205,hot==='orders'?pale:amber)
 text(c,stats,39,58,46,pale,'left',1520)
 text(c,msg,39,149,43,incoming.length?warn:amber,'left',1510)})
}
function show(){
 let a=sim,h=a.ship,t=a.time,inv=table.quaternion.clone().invert()
 const face=q=>Q().setFromUnitVectors(axis,q.clone().normalize())
 own.hull.position.copy(h.p);own.hull.scale.setScalar(.052/scale);own.hull.quaternion.copy(face(h.nose))
 own.turret.quaternion.copy(own.hull.quaternion).invert().multiply(face(h.gun))
 own.jet.visible=h.thrust>.05
 grid.position.copy(h.p)
 homeRing.position.copy(h.p);homeRing.scale.setScalar(.11/scale)
 speed.set([h.p,h.p.clone().addScaledVector(h.u,3)])
 arc.set(Array.from({length:81},(_,i)=>{let angle=(i/40-1)*Math.PI*2/3
 return v(Math.cos(angle),0,Math.sin(angle)).applyQuaternion(own.hull.quaternion).multiplyScalar(2.3)}))
 let o=a.rocks[0]
 rock.visible=rockRim.visible=!!o
 if(o){rock.position.copy(o.p);rock.scale.setScalar(o.r);rockRim.position.copy(o.p);rockRim.scale.setScalar(o.r)}
 let dest=tool?aimPoint:h.goal
 endMark.visible=vertical.visible=course.visible=!!dest
 if(dest){
 endMark.position.copy(dest);endMark.scale.setScalar(.018/scale)
 vertical.set([dest,v(dest.x,h.p.y,dest.z)])
 let via=tool==='Dogleg'&&a.selected
 let pts=via?[h.p,dest,via.tr.p]:preview(h,dest)
 let blocked=pts.some((p,i)=>i&&a.block(pts[i-1],p))
 course.material.color.setHex(blocked?red:via?gold:blue);course.set(pts)}
 pins.forEach(({o,tag,drop},i)=>{
 let p=a.pins[i];o.position.copy(p);o.scale.setScalar((hot==='pin'+i?.036:.019)/scale)
 tag(page?null:p,i?'LOW   −2.6':'HIGH  +3.6',ice,.066)
 drop.set([p.clone().sub(h.p),v(p.x-h.p.x,0,p.z-h.p.z)])})
 contacts.forEach(({ship,ring,stem,arrow,tag},i)=>{
 let e=a.targets[i],on=e&&e.hp>0
 ship.hull.visible=ring.visible=stem.visible=arrow.visible=!!on
 if(!on){tag(null);return}
 let k=e.tr,p=k.p,lock=e===a.selected
 ship.hull.visible=k.seen&&k.age<.85
 ship.hull.position.copy(p);ship.hull.scale.setScalar(.034/scale);ship.hull.quaternion.copy(face(e.nose));ship.jet.visible=e.drive&&e.u.length()>.1
 const radius=Math.max(.076,k.error*scale)
 ring.set(circle(radius/scale,64));ring.position.copy(p)
 ring.quaternion.copy(inv).multiply(Q().setFromAxisAngle(axis,Math.PI/2))
 ring.material.color.setHex(hot==='target'+i?white:lock?blue:gold)
 let local=p.clone().sub(h.p)
 stem.set([local,v(local.x,0,local.z)]);arrow.set([local,local.clone().addScaledVector(k.u,2.5)])
 let status=k.mask?'MASK':k.age>1?k.jam?'JAM':'STALE':lock?'Q '+Math.round(100*k.quality):p.distanceTo(h.p).toFixed(1)+' km'
 tag(page?null:p,'T0'+e.id+'  '+status,lock?ice:amber,Math.min(.18,radius+.05))})
 let f=a.sight()
 lead.visible=trackLine.visible=!!f.point
 if(f.point){
 let p=f.point
 trackLine.set([h.p,p]);trackLine.material.opacity=.46
 lead.set([v(0,1),v(1,0),v(0,-1),v(-1,0),v(0,1)].map(d=>d.multiplyScalar(.026/scale).applyQuaternion(inv).add(p)))
 lead.material.color.setHex(f.why?red:blue)}
 ordnance.forEach(({o,path,tag},i)=>{
 let b=a.shots[i];o.visible=path.visible=!!b
 if(!b){tag(null);return}
 let color=b.hostile?red:b.type==='slug'?white:gold
 o.position.copy(b.p);o.scale.setScalar(.012/scale)
 o.material.color.setHex(color);path.material.color.setHex(color);path.set(b.path)
 tag(!page&&b.hostile?b.p:null,'▲  '+b.p.distanceTo(h.p).toFixed(1)+' km',warn,-.08)})
 flares.forEach((o,i)=>{let f=a.flares[i];o.visible=!!f;if(f){o.position.copy(f.p);o.scale.setScalar(.025/scale)}})
 defence.visible=!!a.trace&&t-a.trace[2]<.24
 if(defence.visible)defence.set(a.trace.slice(0,2))
 effects.forEach((o,i)=>{
 let e=a.events[i];o.visible=!!e?.p&&t-e.time<.82
 if(o.visible){let age=t-e.time
 o.position.copy(e.p);o.quaternion.copy(inv).multiply(Q().setFromAxisAngle(axis,Math.PI/2))
 o.material.color.setHex(e.kind==='pulse'?blue:e.kind==='alert'?red:gold)
 o.material.opacity=1-age/.82;o.set(circle((e.kind==='pulse'?11:1.7)*age,64))}})
}
function resize(){
 if(xr())return
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
 renderer.setSize(innerWidth,innerHeight)}
window.onresize=resize;resize()
const enter=document.querySelector('#enter')
enter.onclick=async()=>{
 try{
 wake()
 const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']})
 await renderer.xr.setSession(session)
 centre()
 session.addEventListener('end',()=>{grab.clear();gesture=null;if(!page){tool=null;page='orders'}resize()})
 }catch(e){window.onerror(e.message)}}
if(await navigator.xr?.isSessionSupported('immersive-vr').catch(()=>false)){
 enter.disabled=false;enter.textContent='ENTER VR   ↗'
}else enter.textContent='QUEST BROWSER FOR VR'
document.querySelector('#notice').textContent=''
let prev=0,bank=0
renderer.setAnimationLoop(now=>{
 const dt=clamp((now-prev)/1000,0,.1);prev=now
 if(xr())poll(dt)
 if(!page&&!tool){
 bank+=dt*timeFactor
 while(bank>=H){sim.tick();bank-=H}
 if(sim.end){
 page='end';best[sim.level]=Math.max(sim.score,best[sim.level])
 try{localStorage.soundings=JSON.stringify(best)}catch{}}
 }
 let size=xr()?1:Math.min(1,camera.aspect*.94)
 room.scale.setScalar(size);table.scale.setScalar(scale*size);field.position.copy(sim.ship.p).negate()
 scene.updateMatrixWorld(true)
 menu()
 if(xr()){
 hot=''
 for(let h of hands)if(h.source){
 let id=pick(h)
 if(id&&(h===selectedHand||!hot))hot=id
 let d=pointer.intersectObject(page?panel.mesh:strip.mesh)[0]?.distance||1.65
 h.dot.position.z=-d;h.dot.visible=h.ray.visible=!grab.size
 h.ray.set([v(),v(0,0,-d)]);h.ray.material.color.setHex(id?blue:gold)}
 if(!grab.size&&tool)cursor(pending?.h||selectedHand)
 }else hot=cursor(null)
 signal();show();menu();status();renderer.render(scene,camera)
})
if(location.search==='?qa')window.qa={get sim(){return sim},get page(){return page},get scale(){return scale},get tool(){return tool},get aim(){return aimPoint},get hot(){return hot},field,renderer,table}
