import {Recorder,encounter} from './analysis.mjs'
let recorder=new Recorder(),review=-1,liveState=null,historyPlaying=false,historyBank=0,pass=null
import {titles,systems,tasks} from './systems.mjs'
import * as T from 'three'
import {Range,v,up,axis,names,H,preview} from './sim.mjs?v=2'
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
let contacts=[0,1,2].map(()=>({ship:corvette(true),tag:badge(),stem:stroke(grid,gold),arrow:stroke(grid,gold),ring:stroke(field,gold,65)}))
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
 ['RETURN FIRE','Survive two armed drones.','Deploy Guard before incoming rounds arrive.','Use Decoy to protect the stern.'],
 ['BREAKWATER','Break the relay and its two escorts.','T01 has point defence. T03 jams radar.','Flank, split their fire or use a paired salvo.']
]
let sim,page,tool,scale,focus,hot='',pending,offset=0,notice='',until=0,timeFactor=1,sound,lastEvent,chosen,controls=[],aimPoint,selectedHand
let best=[0,0,0,0],routePoints=[]
try{best=JSON.parse(localStorage.soundings||'[0,0,0]')}catch{}
function centre(){
 scale=.088;table.position.set(0,0,-1.68);table.rotation.set(.56,-.34,0,'YXZ')
}
function restart(i){
 recorder=new Recorder();liveState=null;review=-1;historyPlaying=false;routePoints=[];sim=new Range(i);page='brief';tool=null;pending=null;chosen=null;hot='';notice='';until=0;timeFactor=1;lastEvent=null;centre()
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
const tabs=[['orders','Orders'],['director','Fire control'],['engineering','Systems'],['record','Log']]
const tabNames=Object.fromEntries(tabs)
const pct=n=>Math.round(n*100)+'%'
const unitName=k=>titles[k]||({fire:'Fire',centre:'Hull'})[k]||k
function menu(){
 const a=sim,i=a.level,h=a.ship,spec=exercises[i],e=a.selected,k=e?.tr
 panel.mesh.visible=!!page&&page!=='review'
 controls=[]
 if(!page||page==='review')return
 function add(key,label,x,y,w=440,b=136){controls.push({k:key,label,x,y,w,b})}
 function buttons(rows,y,cols=4,ht=116){
 let width=1350/cols
 rows.forEach(([key,label],j)=>add(key,label,48+j%cols*width,y+Math.floor(j/cols)*ht,width-11,ht-12))}
 let lines=[]
 if(tabNames[page]){
 buttons(tabs,87,4,102)
 if(page==='orders'){
 buttons([['Move','Move'],['face','Face track'],['hold','All stop'],['coast','Coast'],
 ['pulse','Pulse'],['fire','Railgun'],['rocket','Missile'],['Dogleg','Via point'],
 ['guard',a.pdc?'Guard ON':'Guard OFF'],['decoy','Decoy'],['fix','Repair'],['free','Free nose'],
 ['time','Rate '+timeFactor+'×'],['brief','Ranges'],['append','Add leg'],['close','Resume']],201,4,144)
 }else if(page==='director'){
 let f=a.sight()
 lines=[
 k?'T0'+e.id+'    '+k.source.toUpperCase()+'    Q '+pct(k.quality)+'    AGE '+k.age.toFixed(1)+' s':'Select a contact in the plot to track it',
 k?'Range '+k.p.distanceTo(h.p).toFixed(2)+' km    Track error ±'+Math.round(k.error*1000)+' m':'Trigger on contact • second trigger fires',
 f.why||'Ready   /   '+f.t.toFixed(2)+' s flight    ±'+Math.round(f.error*1000)+' m',
 'Aim '+unitName(a.aim)+'    Seeker '+a.seeker+'    '+a.tubes+' missiles'
 ]
 buttons([['aim','Aim point'],['seeker','Seeker'],['salvo','Pair'],['route','2 points'],
 ['fire','Railgun'],['rocket','Missile'],['Dogleg','Via point'],['close','Resume'],
 ['select0','Track 01'],['select1','Track 02'],['select2','Track 03'],['drop','Drop lock']],451,4,124)
 }else if(page==='engineering'){
 lines=[
 'Heat '+Math.round(h.heat)+'%    Power '+Math.round(h.charge)+'%    Δv '+h.delta.toFixed(1)+' km/s',
 'Bow '+h.plates.bow.toFixed(1)+'   Aft '+h.plates.stern.toFixed(1)+'   Port '+h.plates.port.toFixed(1)+'   Stbd '+h.plates.starboard.toFixed(1),
 'Guard '+h.pd.status+'    Barrel '+Math.round(a.gunHeat)+'%    Belt '+a.belt,
 a.repair?'Working on '+unitName(a.repair.part)+' • '+(a.repair.end-a.time).toFixed(1)+'s':h.fire?'Fire • hull loss in '+h.fire.ttl.toFixed(1)+'s':'Choose a damaged section to repair'
 ]
 buttons([['sensor',a.sensor],['jam',a.jamming?'Jam ON':'Jam OFF'],['cool',a.cooling?'Cool ON':'Cool OFF'],['pulse','Pulse'],
 ...systems.map(part=>['fix-'+part,titles[part]+' '+pct(h.sections[part])]),['fix-fire','Fire team'],['close','Resume']],451,4,124)
 }else{
 lines=a.events.slice(0,8).map(o=>o.time.toFixed(1).padStart(6,' ')+'   '+o.text)
 if(!lines.length)lines=['No actions logged']
 buttons([['close','Resume'],['review','Review'],['brief','End sortie']],719,3,115)
 }
 }else{
 if(page==='end'){
 add('begin','Retry',55,500,420,128)
 add('review','Review',485,500,430,128)
 }else add('begin','BEGIN  →',55,500,630,128)
 add('next','NEXT  →',page==='end'?928:706,500,page==='end'?448:670,128)
 names.forEach((n,j)=>add(String(j),n,48+338*j,670,324,121))}
 panel.paint([page,i,hot,a.pdc,timeFactor,a.end,a.score,best[i],lines.join(),a.sensor,a.jamming,a.cooling].join(),c=>{
 rect(c,0,0,1440,858,'#081521fa');rect(c,0,0,1440,8,amber)
 text(c,tabNames[page]?'KILO    /    '+tabNames[page].toUpperCase():'KEPLER    /    0'+(i+1),52,48,37,ice)
 text(c,tabNames[page]?'TIME HELD':best[i]?'BEST   '+best[i]:'QUALIFICATION',1380,48,36,amber,'right')
 if(!tabNames[page]){
 let end=page==='end'
 text(c,end?a.end.toUpperCase():spec[0],52,154,76,pale)
 text(c,end?a.score+' PTS     '+Math.floor(a.time)+' SEC     '+a.hits+' HITS':spec[1],55,258,47,amber)
 text(c,end?(20-a.ammo)+' rail • '+(5-a.tubes)+' missiles • '+a.stats.pdHits+'/'+a.stats.pdShots+' PD hits':spec[2],55,337,40,pale)
 text(c,end?a.defended+' defences    '+Math.max(0,h.hp)+'/'+a.maxHP+' hull    '+a.stats.repaired+' repairs':spec[3],55,403,40,pale)
 }else{
 lines.forEach((str,j)=>text(c,str,60,216+j*61,39,j===2?amber:pale,'left',1320))
 if(page==='orders')text(c,'Add leg queues a stop   /   Face tracks during flight',53,813,33,ice)
 }
 for(let o of controls){
 let on=hot===o.k||o.k==='begin'&&!hot
 outline(c,o.x,o.y,o.w,o.b,on)
 if(o.k===page)rect(c,o.x,o.y+o.b-8,o.w,8,ice)
 let bad=o.k.startsWith('fix-')&&tasks(h).includes(o.k.slice(4))
 text(c,o.label,o.x+o.w/2,o.y+o.b/2,40,on?'#081521':bad?warn:pale,'center',o.w-21)
 }})
}
function beginTool(name){
 routePoints=[];tool=name;pending=null;offset=0;aimPoint=null;chosen=null
}
function exitReview(){
 if(!liveState)return
 sim=liveState;liveState=null;page=sim.end?'end':'record'
 lastEvent=sim.events[0];historyPlaying=false;review=-1
}
function cancel(){
 if(liveState){exitReview();return}
 if(sim.end)return
 if(tool){tool=null;pending=null}
 else if(tabNames[page])page=page==='orders'?null:'orders'
 else if(!page)centre()
}
function toggle(){
 if(liveState){exitReview();return}
 if(sim.end||page==='brief')return
 if(tool)cancel()
 else page=page?null:'orders'
 chirp()
}
function execute(k){
 let a=sim,e=a.selected
 page=null;hot='';chirp();buzz()
  if(tabNames[k]){page=k;return}
 if(k==='review'){
 if(!recorder.tape.length){page='record';return}
 liveState=sim;page='review';review=Math.max(0,recorder.tape.length-41)
 historyPlaying=true;historyBank=0;return
 }
 if(k.startsWith('select')){
 let target=a.targets[Number(k.at(-1))]
 if(target?.hp>0)a.lock(target)
 else a.log('No such active track')
 return}
 if(k==='drop'){a.selected=null;a.order('free');return}
 if(k==='aim'||k==='seeker'){
 let cycle=k==='aim'?['centre','drive','mount','array','radiator','comms']:['Active','Link','Heat']
 a[k]=cycle[(cycle.indexOf(a[k])+1)%cycle.length]
 page='director';return
 }
 if(k==='salvo'){a.launch(null,2);return}
 if(k==='sensor'){a.sensor=a.sensor==='Active'?'Silent':'Active';a.log(a.sensor+' sensors');page='engineering';return}
 if(k==='jam'){a.jamming=!a.jamming;a.log('Jammer '+(a.jamming?'on':'off'));page='engineering';return}
 if(k==='cool'){a.cooling=!a.cooling;page='engineering';return}
 if(k.startsWith('fix-')){a.fix(k.slice(4));page='engineering';return}
 if(k==='append'||k==='route'){
 if(k==='route'&&!e)return a.log('Select a track first')
 beginTool(k);return}
 if(k==='begin'){if(a.end)restart(a.level);page=null;sim.live=true;return}
 if(k==='next'){restart((a.level+1)%names.length);return}
 if(['0','1','2','3'].includes(k)){restart(Number(k));return}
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
 if(page==='review'){
 let q=uv(strip)
 return q?['rewind','back','play','forward','exit'][Math.min(4,Math.floor(q.x*5))]:''}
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
 if(page==='review'){
 if(k==='exit')exitReview()
 else if(k==='play'){if(review>=recorder.tape.length-1)review=0;historyPlaying=!historyPlaying}
 else if(k){historyPlaying=false;review=clamp(k==='rewind'?0:review+(k==='back'?-8:8),0,recorder.tape.length-1)}
 return}
 if(page){if(k)execute(k);return}
 if(tool){
 if(!aimPoint)return
 if(!pending&&!k.startsWith('pin')){
 pending={p:aimPoint.clone(),y:h?h.position.y:mouse.y,h};buzz();chirp();return}
 if(tool==='route'&&!routePoints.length){routePoints.push(aimPoint.clone());pending=null;offset=0;chirp(745);return}
 if(tool==='route')sim.launch([...routePoints,aimPoint.clone()])
 else if(tool==='Move'||tool==='append')sim.order(tool==='append'?'append':'move',aimPoint)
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
 if(liveState){
 let title='REVIEW   '+a.time.toFixed(1)+' s    /    '+liveState.time.toFixed(1)+' s'
 head.paint(title,c=>{rect(c,0,0,1400,112,slate);text(c,title,700,59,47,ice,'center')})
 let line=a.events[0]?.text||'Range start'
 strip.paint(line+review+hot+historyPlaying,c=>{
 rect(c,0,0,1600,205,slate)
 rect(c,0,0,1600*review/Math.max(1,recorder.tape.length-1),6,amber)
 text(c,line,800,52,40,pale,'center')
 const keys=['rewind','back','play','forward','exit']
 ;['Start','−2 s',historyPlaying?'Pause':'Play','+2 s','Exit'].forEach((key,j)=>{
 let on=hot===keys[j];outline(c,320*j+3,93,312,106,on);text(c,key,320*j+157,144,43,on?slate:ice,'center')})})
 return
 }
 let info=names[a.level].toUpperCase()+'    '+Math.round(h.u.length()*1000)+' m/s    '+(h.face?'FACING':h.mode.toUpperCase())+'    '+a.time.toFixed(0)+'s  '+timeFactor+'×'
 let msg=xr()?'A / X   Orders      B / Y   Centre      Both grips   Orbit + zoom':'Right click for orders     /     Drag to orbit'
 if(!page){
 msg=k?(f.why||'Trigger fires   /   '+f.t.toFixed(1)+' s flight   ±'+Math.round(f.error*1000)+' m spread'):'Point + trigger on an orange contact to track'
 if(k?.mask)msg='Masked   /   Move to HIGH or route missile via HIGH'
 if(a.time<a.ready)msg='Cycling   /   '+(a.ready-a.time).toFixed(1)+' s'
 if(tasks(h).length&&!a.repair)msg+='    •   Repair'
 if(performance.now()<until)msg=notice
 if(incoming.length)info='▲  INBOUND  ×'+incoming.length+'     '+Math.min(...incoming.map(b=>b.p.distanceTo(h.p))).toFixed(1)+' km    GUARD '+(a.spin>=1?'ON':'OFF')
 if(tool){info=(tool==='route'?'VIA  '+(routePoints.length+1)+' / 2':tool.toUpperCase())+'    /    PLANNING     '+(aimPoint?aimPoint.distanceTo(h.p).toFixed(1)+' km':'')
 msg=pending?'Set height • trigger confirms   /   ΔY '+(aimPoint.y-h.p.y).toFixed(1)+' km':'Pick HIGH / LOW or click the grid then lift'}
 else if(!a.selected&&a.level>=2&&a.time<5)msg='Orders → Guard   /   Cover your stern with a decoy'
 if(!tool&&k&&a.sensor==='Silent'&&!incoming.length)info='SILENT    '+k.source+'    '+Math.round(h.charge)+'% battery'
 if(!tool&&a.jamming&&!incoming.length)info='JAMMING    Heat '+Math.floor(h.heat)+'%    Battery '+Math.floor(h.charge)+'%'
 }else if(tabNames[page]){
 msg=page==='engineering'?'Silent stops radar search   /   Cool diverts thrust':page==='director'?'Link uses the uplink   /   Aim needs Q 48 or higher':page==='record'?'Newest event first':'Choose an order   /   Time held'
 }
 let stats='HULL '+Math.max(0,h.hp)+'/'+a.maxHP+'    RAIL '+a.ammo+'    MSL '+a.tubes+'    PD '+a.belt+(a.pdc?' ON':' OFF')+'    DECOY '+a.chaff
 if(h.hot)msg='Overheated • use Systems → Cool'
 if(h.fire)msg='FIRE  /  '+h.fire.ttl.toFixed(1)+'s    Systems → Fire team'
 if(a.repair)stats='REPAIR  /  '+a.repair.part+'   '+(a.repair.end-a.time).toFixed(1)+' s'
 head.paint(info,c=>{rect(c,0,0,1400,112,'#07141eeb');text(c,info,700,57,46,incoming.length?warn:ice,'center',1360)})
 strip.paint(stats+msg+(hot==='orders'),c=>{
 rect(c,0,0,1600,205,slate);rect(c,0,0,9,205,hot==='orders'?pale:amber)
 text(c,stats,39,58,46,pale,'left',1520)
 text(c,msg,39,149,43,incoming.length?warn:amber,'left',1510)})
}
const rocks=[rock,...[1,2].map(()=>model(field,rockMesh,0x786d64,true))]
const rims=[rockRim,...[1,2].map(()=>stroke(field,0xe29357,101,.7))]
const rounds=Array.from({length:40},()=>stroke(field,white))
const queued=Array.from({length:5},()=>model(field,new T.OctahedronGeometry(1),gold))
const pdFan=stroke(grid,0x8afaca,90,.78),pdGun=block(own.hull,white,0,-.43,0,.67,.14,.16)
const velocityFan=stroke(field,blue,65,.6)
const little=surface(room,1256,78,.95)
little.mesh.position.set(0,-.345,-1.38);little.mesh.rotation.x=-.21
let nextPreview=0,cache=[],lastDest='',lastTool=''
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
 rocks.forEach((m,i)=>{
 let o=a.rocks[i],rim=rims[i]
 m.visible=rim.visible=!!o
 if(o){m.position.copy(o.p);m.scale.setScalar(o.r);rim.position.copy(o.p);rim.scale.setScalar(o.r)}
 })
 let state=h.pd.status
 let key=(a.selected?'T0'+a.selected.id+' '+a.selected.tr.source+'   ':'')+'PD '+state+'    HEAT '+Math.round(h.heat)+'%    PWR '+Math.round(h.charge)+'%'
 if(tool&&aimPoint&&pass&&a.selected&&(tool==='Move'||tool==='append'))key='Closest pass  '+pass.range.toFixed(1)+' km    +'+pass.time.toFixed(1)+'s    ±'+pass.error.toFixed(1)+' km'
 little.mesh.visible=!page
 little.paint(key,c=>{rect(c,0,0,1256,78,'#0a1722e9');text(c,key,628,40,37,h.hot?warn:ice,'center',1220)})
 pdFan.visible=a.pdc
 if(a.pdc)pdFan.set(Array.from({length:81},(_,i)=>{
 let angle=(i/40-1)*Math.acos(-.82)
 return v(Math.cos(angle),0,Math.sin(angle)).applyQuaternion(own.hull.quaternion).multiplyScalar(3.1)}))
 pdGun.visible=a.spin>.1
 pdGun.quaternion.copy(own.hull.quaternion).invert().multiply(face(h.pd.direction))
 pdGun.position.y=-.26-.23*a.spin
 let markers=tool==='route'?routePoints:h.queue
 queued.forEach((o,i)=>{o.visible=!!markers[i];if(o.visible){o.position.copy(markers[i]);o.scale.setScalar(.015/scale)}})
 let dest=tool?aimPoint:h.goal
 endMark.visible=vertical.visible=course.visible=!!dest
 if(dest){
 endMark.position.copy(dest);endMark.scale.setScalar(.018/scale)
 vertical.set([dest,v(dest.x,h.p.y,dest.z)])
 let via=(tool==='Dogleg'||tool==='route')&&a.selected
 let id=dest.toArray().map(x=>x.toFixed(3)).join()
 if(id!==lastDest||tool!==lastTool||a.time>=nextPreview){
 cache=via?[h.p,...(tool==='route'?routePoints:[]),dest,via.tr.p]:preview(h,dest,tool==='append'||!tool)
 if(!tool&&h.queue.length)cache=preview({...h,queue:h.queue.slice(0,-1)},h.queue.at(-1),true)
 pass=!via&&a.selected?encounter(cache,a.selected.tr):null
 nextPreview=a.time+.16;lastDest=id;lastTool=tool
 }
 let pts=cache
 let blocked=pts.some((p,i)=>i&&a.block(pts[i-1],p))
 course.material.color.setHex(blocked?red:via?gold:blue);course.set(pts)}
 pins.forEach(({o,tag,drop},i)=>{
 let p=a.pins[i];o.position.copy(p);o.scale.setScalar((hot==='pin'+i?.036:.019)/scale)
 tag(page?null:p,i?'LOW   −2.6':'HIGH  +3.6',ice,i?.105:.057)
 drop.set([p.clone().sub(h.p),v(p.x-h.p.x,0,p.z-h.p.z)])})
 contacts.forEach(({ship,ring,stem,arrow,tag},i)=>{
 let e=a.targets[i],on=e&&e.hp>0
 ship.hull.visible=ring.visible=stem.visible=arrow.visible=!!on
 if(!on){tag(null);return}
 let k=e.tr,p=k.p,lock=e===a.selected
 ship.hull.visible=k.seen&&k.age<.85
 ship.hull.position.copy(p);ship.hull.scale.setScalar(.034/scale);ship.hull.quaternion.copy(face(k.nose));ship.jet.visible=k.u.length()>.1
 const radius=Math.max(.076,k.error*scale)
 ring.set(circle(radius/scale,64));ring.position.copy(p)
 ring.quaternion.copy(inv).multiply(Q().setFromAxisAngle(axis,Math.PI/2))
 ring.material.color.setHex(hot==='target'+i?white:lock?blue:gold)
 let local=p.clone().sub(h.p)
 stem.set([local,v(local.x,0,local.z)]);arrow.set([local,local.clone().addScaledVector(k.u,2.5)])
 let status=k.mask?'MASK':k.age>1?k.jam?'JAM':'STALE':lock?'Q '+Math.round(100*k.quality):p.distanceTo(h.p).toFixed(1)+' km'
 tag(page&&!liveState?null:p,'T0'+e.id+'  '+status,lock?ice:amber,Math.min(.18,radius+.05))})
 let f=a.sight()
 velocityFan.visible=lead.visible=trackLine.visible=!!f.point
 if(f.point){
 let p=f.point
 velocityFan.position.copy(p)
 velocityFan.quaternion.copy(inv).multiply(Q().setFromAxisAngle(axis,Math.PI/2))
 velocityFan.set(circle(Math.min(2,f.error),64))
 trackLine.set([h.p,p]);trackLine.material.opacity=.46
 lead.set([v(0,1),v(1,0),v(0,-1),v(-1,0),v(0,1)].map(d=>d.multiplyScalar(.026/scale).applyQuaternion(inv).add(p)))
 lead.material.color.setHex(f.why?red:blue)}
 ordnance.forEach(({o,path,tag},i)=>{
 let b=a.shots[i];o.visible=path.visible=!!b
 if(!b){tag(null);return}
 let color=b.hostile?red:b.type==='slug'?white:gold
 o.position.copy(b.p);o.scale.setScalar(.012/scale)
 o.material.color.setHex(color);path.material.color.setHex(color);path.set(b.path)
 tag((!page||liveState)&&(b.hostile||b.type==='guided')?b.p:null,b.hostile?'▲  '+b.p.distanceTo(h.p).toFixed(1)+' km':b.stage+' '+Math.ceil(b.motor),b.hostile?warn:ice,-.08)})
 flares.forEach((o,i)=>{let f=a.flares[i];o.visible=!!f;if(f){o.position.copy(f.p);o.scale.setScalar(.025/scale)}})
 rounds.forEach((l,i)=>{
 let b=a.pellets[i];l.visible=!!b
 if(b){l.material.color.setHex(b.own?white:red);l.set([b.p,b.p.clone().addScaledVector(b.u,-.062)])}})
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
 while(bank>=H){sim.tick();recorder.save(sim);bank-=H;if(sim.end){bank=0;break}}
 if(sim.end){
 page='end';best[sim.level]=Math.max(sim.score,best[sim.level])
 try{localStorage.soundings=JSON.stringify(best)}catch{}}
 }
 if(liveState){
 if(historyPlaying){
 historyBank+=dt
 if(historyBank>=.25){review=Math.min(recorder.tape.length-1,review+1);historyBank-=.25}
 if(review===recorder.tape.length-1)historyPlaying=false
 }
 sim=recorder.tape[review]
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
 let d=pointer.intersectObject(page&&!liveState?panel.mesh:strip.mesh)[0]?.distance||1.65
 h.dot.position.z=-d;h.dot.visible=h.ray.visible=!grab.size
 h.ray.set([v(),v(0,0,-d)]);h.ray.material.color.setHex(id?blue:gold)}
 if(!grab.size&&tool)cursor(pending?.h||selectedHand)
 }else hot=cursor(null)
 if(!liveState)signal();show();menu();status();renderer.render(scene,camera)
})
if(location.search==='?qa')window.qa={get sim(){return sim},get page(){return page},get review(){return review},get scale(){return scale},get tool(){return tool},get aim(){return aimPoint},get hot(){return hot},field,renderer,table}
