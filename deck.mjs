import {build} from './yard.mjs'
import {layout,attitude,seconds} from './hull.mjs'
import {Recorder,encounter} from './analysis.mjs'
let recorder=new Recorder(),review=-1,liveState=null,historyPlaying=false,historyBank=0,pass=null
import {titles,systems,tasks} from './systems.mjs'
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
const corvette=t=>build(field,t),own=corvette(false)
const edge=new T.DirectionalLight(0x9ae3ff,2.4);edge.position.set(1,2,-6);scene.add(edge)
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
 o.quaternion.copy(table.quaternion).invert();if(xr())o.quaternion.multiply(Q().setFromAxisAngle(axis,-.43))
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

const exercises=[
 ['CROSSFIRE','Disable a moving target.','Select T01 twice to aim at a component, then fire.','Repeat the trigger for another shot.'],
 ['BLIND SIDE','Defeat the relay behind cover.','Move to HIGH, pulse through the interference.','Or bend a missile around the rock via HIGH.'],
 ['RETURN FIRE','Survive two armed drones.','Deploy Guard before incoming rounds arrive.','Use Decoy to protect the stern.'],
 ['BREAKWATER','Break the relay and its two escorts.','T01 has point defence. T03 jams radar.','Flank, split their fire or use a paired salvo.']
]
let sim,page,tool,scale,focus,hot='',pending,offset=0,notice='',until=0,timeFactor=1,sound,lastEvent,chosen,controls=[],aimPoint,selectedHand
let best=[0,0,0,0],routePoints=[]
try{best=JSON.parse(localStorage.soundings||'[0,0,0]')}catch{}
function centre(){
 scale=.096;pan.setScalar(0);mapMode='follow';snap=null
}
function restart(i){
 paused=false;component="reactor";recorder=new Recorder();liveState=null;review=-1;historyPlaying=false;routePoints=[];sim=new Range(i);page='brief';tool=null;pending=null;chosen=null;hot='';notice='';until=0;timeFactor=1;lastEvent=null;centre()
}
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
const strips=['Move','target','fire','weapons','guard','systems']
const clockButtons=['slower','pause','faster']
const zone=surface(room,1560,950,1.39)
const board=zone.mesh
board.position.set(0,0,-1.29)
const display=group(room), specimen=build(display),intel=build(display,true)
const ticker=surface(room,1620,190,1.52),dial=surface(room,1540,96,1.32)
const ink='#06111b',muted='#97aebb',teal='#79e2e8',panelBg='#08141ff7'
const keys=['drive','radiator','reactor','array','mount','comms']
const roles={drive:'Acceleration and attitude control',mount:'Railgun, missiles and point defence',comms:'Missile updates and electronic warfare',array:'Radar search and fire control',radiator:'Heat rejection and sustained fire',reactor:'Power generation and recharge'}
const clock=t=>Math.floor(t*seconds/60)+':'+String(Math.floor(t*seconds)%60).padStart(2,'0')
const speedList=[1,4,12,36]
let paused=false,component='reactor',pressReturn='',mapMode='follow',pan=v(),snap=null,aimPin=null,windows=[],trackFocus=null
const pct=x=>Math.round(x*100)+'%'
const sys=k=>titles[k]||'Centre'
const leaderKeys=['drive','radiator','reactor','array','mount','comms']
function outline(c,x,y,w,h,on){
 rect(c,x,y,w,h,on?amber:'#152735');rect(c,x,y,w,2,on?pale:'#325368')}
function powerBars(c,x,y,value,w,col){
 for(let j=0;j<18;j++)rect(c,x+j*w/18,y,w/18-3,9,j<value*18?col:'#283c48')}
const modes={
 orders:['COMMAND',[['Move','Set course'],['hold','Brake'],['helm','Navigation'],['weapons','Weapons'],['systems','My ship'],['defend','Defence'],['record','Review'],['brief','Exercises'],['close','Resume']]],
 helm:['NAVIGATION',[['Move','Move'],['append','Add stop'],['hold','Brake'],['coast','Drift'],['face','Face track'],['free','Free nose'],['focus','Centre ship'],['wide','Overview'],['close','Resume']]],
 weapons:['WEAPONS',[['target','Target parts'],['fire','Railgun'],['rocket','Missile'],['salvo','Fire pair'],['Dogleg','Via point'],['route','Two points'],['seeker','Seeker'],['drop','Drop lock'],['close','Resume']]],
 defend:['DEFENCE',[['guard','Guard'],['decoy','Decoy'],['fix','Auto repair'],['jam','Jammer'],['pulse','Pulse'],['sensor','Radar'],['cool','Cooling'],['systems','My ship'],['close','Resume']]],
 contacts:['SELECT TRACK',[]]
}
function pageState(){
 const a=sim,h=a.ship,i=a.level,e=a.selected
 let title='',note='',top='',buttons=[],inspect=page==='systems'||page==='target',brief=page==='brief',enemy=page==='target'
 function add(k,label,x,y,w,height=112,sub=''){buttons.push({k,label,x,y,w,height,sub})}
 function row(items,y,width=1440){
 let step=width/items.length
 items.forEach(([k,label],n)=>add(k,label,60+step*n,y,step-14))}
 if(brief||page==='end'){
 let f=exercises[i]
 top=brief?'KEPLER   /   EXERCISE  0'+(i+1):'DEBRIEF     /     '+names[i].toUpperCase()
 title=brief?f[0]:a.end.toUpperCase()
 note=brief?f[1]:a.score+' PTS    '+clock(a.time)+'    '+a.hits+' HITS'
 if(brief){
 row(names.map((n,j)=>['level'+j,n]),598)
 row([['begin','Fly   →'],['help','Controls']],760)
 }else row([['begin','Retry'],['review','Review'],['next','Next sortie']],737)
 }else if(inspect){
 top=enemy?'T0'+e.id+'    /    TARGET ANALYSIS':'KILO    /    SHIP SYSTEMS'
 let selected=enemy?a.aim:component
 title=enemy?'Aim   /   '+sys(selected):sys(selected)+'   /   '+pct(h.sections[selected])
 note=roles[selected]||'Centre of observed hull'
 keys.forEach((k,j)=>{
 let report=e?.report?.[k]
 let sub=enemy?(report?'Hit '+pct(report.health)+' left':'Unverified'):(h[k]?pct(h.sections[k])+' online':'OFFLINE')
 add('part-'+k,titles[k],j<3?40:1180,197+(j%3)*158,340,133,sub)})
 if(enemy)row([['centreAim','Hull'],['face','Face'],['focusTarget','Follow'],['close','Track  →']],794)
 else row([['repairPart',h.sections[component]<1?'Repair':'Healthy'],['fix-fire','Fire team'],['defend','Defence'],['close','Resume']],794)
 }else if(page==='record'){
 title='Ship log';top='KILO    /    ACTIONS'
 row([['review','Replay'],['close','Resume']],796)
 }else if(page==='help'){
 title='Flight controls';top='KEPLER   /   QUICK START'
 row([['brief','Back'],['begin','Fly   →']],790)
 }else{
 let [name,items]=modes[page]||modes.orders
 top='KILO    /    '+name
 title=page==='weapons'?(e?'T0'+e.id+'  •  '+sys(a.aim):'Choose a contact'):page==='defend'?'Guard   /   '+(a.pdc?h.pd.status:'Stowed'):page==='helm'?h.mode.toUpperCase():page==='contacts'?'Select a contact':'Issue an order'
 note=page==='weapons'?a.ammo+' slugs   /   '+a.tubes+' missiles   /   '+a.seeker+' seeker':page==='defend'?a.belt+' PD rounds   /   '+a.chaff+' decoys':page==='helm'?'Select a point, lift for altitude and confirm.':'Choose an action. Time is held.'
 if(page==='contacts'){
 items=a.targets.filter(x=>x.hp>0).map(x=>['track'+x.id,'T0'+x.id+'   '+x.tr.source]);items.push(['close','Back'])
 note='Select a track to open its component view.'}
 let flags={jam:a.jamming?'Jam on':'Jam off',cool:a.cooling?'Cool on':'Cool off',sensor:a.sensor,guard:a.pdc?'Guard on':'Guard off',seeker:a.seeker}
 for(let j=0;j<items.length;j++){
 let [k,l]=items[j];add(k,flags[k]||l,60+(j%3)*484,352+Math.floor(j/3)*179,460,149)}
 }
 controls=buttons
 return {title,top,note,enemy,inspect,brief}
}
function projectPart(k,root){
 let local=v(...layout[k]).multiplyScalar(root.scale.x).applyQuaternion(root.quaternion).add(root.position)
 let ratio=board.position.z/local.z
 return [780+local.x*ratio/1.39*1560,475-local.y*ratio/1.39*1560]
}
function menu(){
 let a=sim,e=a.selected,h=a.ship
 const shown=!!page&&page!=='review'
 board.visible=shown;table.visible=!shown;display.visible=false
 if(!shown)return
 let {title,top,note,enemy,inspect,brief}=pageState()
 let ship=enemy?intel:specimen
 let active=hot.startsWith('part-')?hot.slice(5):(enemy?a.aim:component)
 if(inspect||brief){
 display.visible=true
 specimen.hull.visible=!enemy;intel.hull.visible=enemy
 let r=ship.hull
 r.position.set(0,brief?.069:.029,-1.29)
 r.rotation.set(brief?.61:1.03,brief?.36:0,brief?.09:0,'YXZ')
 r.scale.setScalar(brief?.915:.98)
 ship.highlight(brief?'':active,enemy?{}:h.sections)
 }
 zone.paint(JSON.stringify([page,title,hot,note,active,a.level,a.score,a.time,controls.map(o=>[o.label,o.sub])]),c=>{
 rect(c,0,0,1560,950,panelBg)
 rect(c,55,104,1450,2,'#385467')
 text(c,top,54,54,34,teal)
 text(c,brief?'S O U N D I N G S':page==='end'?clock(a.time):'Ⅱ   TIME HELD',1501,54,32,muted,'right')
 if(brief){
 text(c,title,55,190,69,pale);text(c,note,1500,190,34,amber,'right',800)
 c.clearRect(270,242,1020,281)
 text(c,exercises[a.level][2],780,551,34,pale,'center',1420)
 }else if(inspect){
 text(c,title,56,151,40,pale)
 text(c,enemy?'Track quality  '+pct(e.tr.quality):'Hull   '+h.hp+' / '+a.maxHP,1495,151,33,amber,'right')
 c.clearRect(386,194,788,471)
 for(let j=0;j<6;j++){
 let k=leaderKeys[j],[x,y]=projectPart(k,ship.hull),left=j<3
 let hl=k===active
 c.strokeStyle=hl?amber:'#89b1bd';c.lineWidth=hl?4:2;c.beginPath()
 c.moveTo(left?380:1180,263+j%3*158)
 c.lineTo(left?437:1123,263+j%3*158);c.lineTo(x,y);c.stroke()
 c.beginPath();c.arc(x,y,hl?13:7,0,Math.PI*2);c.fillStyle=hl?amber:ice;c.fill()
 }
 text(c,note,780,683,35,pale,'center')
 let f=a.sight()
 let msg=enemy?(e.tr.quality<=.48?'Aim queued • waiting for a better track':f.clear===false?'Obscured by hull • change approach':f.why||'Aim confirmed • resume and trigger to fire'):
 h.fire?'Fire • '+Math.ceil(h.fire.ttl*seconds)+' s to damage':a.repair?'Repairing '+sys(a.repair.part)+'    '+Math.ceil((a.repair.end-a.time)*seconds)+' s left':
 'Power '+pct(h.charge/100)+'    Heat '+pct(h.heat/100)+'    Δv '+(h.delta/seconds).toFixed(2)+' km/s'
 text(c,msg,780,746,33,amber,'center')
 }else{
 text(c,title,58,186,60,pale,'left',1440)
 text(c,note,58,268,37,amber)
 let lines=[]
 if(page==='help')lines=xr()?['One grip moves the chart. Two grips change scale.','Right stick pans. Left stick zooms. B recentres.','Select a contact. Select it again to aim at a part.','Trigger on empty space fires at the selected track.','A opens orders. Select Kilo to inspect and repair.','Move → point → lift for height → confirm.']:['Drag to pan. Wheel to zoom. R recentres.','Space opens orders. Escape cancels placement.','Click a contact twice to inspect its systems.','Click empty space to fire once tracking.','Move → click the grid → set height → click again.']
 if(page==='end')lines=[a.ammo+' slugs left   /   '+a.tubes+' missiles left',a.stats.pdHits+' PD hits from '+a.stats.pdShots+' shots',a.defended+' defences   /   '+a.stats.repaired+' repairs','Hull remaining    '+Math.max(0,h.hp)+' / '+a.maxHP]
 if(page==='record')lines=a.events.slice(0,7).map(event=>clock(event.time)+'     '+event.text)
 lines.forEach((str,i)=>text(c,str,62,302+i*67,37,pale,'left',1430))
 }
 for(let b of controls){
 let lit=hot===b.k||(!hot&&b.k==='begin')||b.k==='part-'+active||b.k==='level'+a.level
 outline(c,b.x,b.y,b.w,b.height,lit)
 text(c,b.label,b.x+b.w/2,b.y+b.height/2-(b.sub?22:0),42,lit?ink:pale,'center',b.w-28)
 if(b.sub){
 text(c,b.sub,b.x+b.w/2,b.y+90,29,lit?ink:muted,'center',b.w-30)
 if(!enemy)powerBars(c,b.x+20,b.y+116,h.sections[b.k.slice(5)],b.w-40,lit?ink:teal)
 }
 }
 })
}
function cancel(){
 if(liveState){exitReview();return}
 if(tool){tool=null;pending=null;return}
 if(page==='help')page='brief'
 else if(!['brief','end'].includes(page)){if(page)page=null;else centre()}
}
function toggle(){
 if(liveState){exitReview();return}
 if(tool){cancel();return}
 if(page==='brief'||page==='end')return
 page=page?null:'orders';chirp()
}
function execute(k){
 let a=sim,h=a.ship,e=a.selected
 if(!k)return
 chirp();buzz();hot=''
 if(k.startsWith('part-')){
 let id=k.slice(5)
 if(page==='target')a.aim=id
 else component=id
 return}
 if(k==='centreAim'){a.aim='centre';return}
 if(k==='repairPart'){if(h.sections[component]<1){a.fix(component);page=null}else a.log('Already online');return}
 if(k==='target'){page=e?'target':'contacts';return}
 if(k==='seeker'){a.seeker=({Active:'Link',Link:'Heat',Heat:'Active'})[a.seeker];return}
 if(k.startsWith('track')){a.lock(a.targets[Number(k.slice(5))-1]);page='target';return}
 if(k==='brief'){restart(a.level);return}
 if(k==='next'){restart((a.level+1)%4);return}
 if(k.startsWith('level')){restart(+k.at(-1));return}
 if(k==='begin'){if(a.end)restart(a.level);page=null;sim.live=true;return}
 if(k==='review'){
 if(!recorder.tape.length)return
 liveState=sim;page='review';review=Math.max(0,recorder.tape.length-41)
 historyPlaying=true;historyBank=0;return}
 if(k==='slower'||k==='faster'){timeFactor=speedList[clamp(speedList.indexOf(timeFactor)+(k==='faster'?1:-1),0,3)];paused=false;return}
 if(k==='pause'){paused=!paused;return}
 if(k==='sensor'){a.sensor=a.sensor==='Active'?'Silent':'Active';return}
 if(k==='jam'){a.jamming=!a.jamming;return}
 if(k==='cool'){a.cooling=!a.cooling;return}
 if(k==='focusTarget'){snap=e;mapMode='track';pan.setScalar(0);scale=.48;page=null;return}
 if(k==='focus'||k==='wide'){centre();if(k==='wide')scale=.048;page=null;return}
 if(modes[k]||['record','systems','help'].includes(k)){page=k;return}
 page=null
 if(k==='drop'){a.selected=null;a.order('free');return}
 if(k==='salvo'){a.launch(null,2);return}
 if(k.startsWith('fix-')){a.fix(k.slice(4));return}
 if(['append','route','Move','Dogleg'].includes(k)){
 if((k==='route'||k==='Dogleg')&&!e)return a.log('Select a contact first')
 beginTool(k);return}
 if(k==='face'){if(e)a.order('face',e.tr.p);else a.log('Select a contact first')}
 if(['free','coast','hold'].includes(k))a.order(k)
 if(k==='pulse')a.sweep()
 if(k==='guard')a.guard()
 if(k==='fire')a.shoot()
 if(k==='rocket')a.launch()
 if(k==='decoy')a.decoy()
 if(k==='fix')a.fix()
}

function beginTool(name){
 routePoints=[];tool=name;pending=null;offset=0;aimPoint=null;chosen=null
}
function exitReview(){
 if(!liveState)return
 sim=liveState;liveState=null;page=sim.end?'end':'record'
 lastEvent=sim.events[0];historyPlaying=false;review=-1
}

const replayKeys=['rewind','back','play','forward','exit']
restart(0)

function uv(o){return pointer.intersectObject(o.mesh,false)[0]?.uv}
const hands=[],grab=new Set()
function handRay(h){pointer.setFromXRController(h)}
function pick(h){
 if(h)handRay(h);else pointer.setFromCamera(mouse,camera)
 if(page&&page!=='review'){
 let q=uv(zone);if(!q)return ''
 let x=q.x*1560,y=(1-q.y)*950
 let key=controls.find(b=>x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.height)?.k
 if(key)return key
 if(['target','systems'].includes(page)){
 let root=page==='target'?intel.hull:specimen.hull
 let found=pointer.intersectObject(root,true)[0]
 if(found){
 let k=keys.find(k=>root.children.includes(found.object)&&found.object=== (page==='target'?intel:specimen).pieces[k])
 if(k)return 'part-'+k}
 let d=92,id=''
 for(let k of keys){let [u,w]=projectPart(k,root),r=Math.hypot(u-x,w-y);if(r<d){d=r;id='part-'+k}}
 return id}
 return ''}
 let bar=uv(ticker)
 if(bar&&bar.y<.585)return liveState?replayKeys[Math.min(4,Math.floor(bar.x*5))]:tool?'cancel':strips[Math.min(5,Math.floor(bar.x*6))]
 if(liveState)return ''
 let clock=uv(dial)
 if(!tool&&clock&&clock.x*1540>1160)return clockButtons[Math.floor((clock.x*1540-1160)/126)]||''

 let pos=pointer.ray.clone().applyMatrix4(field.matrixWorld.clone().invert())
 let best=.066,tag=''
 function test(p,k){
 let d=pos.distanceToPoint(p)*scale
 if(d<best){best=d;tag=k}}
 if(!pending)sim.pins.forEach((p,i)=>test(p,'pin'+i))
 if(!tool){
 sim.targets.forEach((e,i)=>{if(e.hp>0)test(e.tr.p,'target'+i)})
 test(sim.ship.p,'systems')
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
 else if(k){historyPlaying=false;review=clamp(k==='rewind'?0:review+(k==='back'?-4:4),0,recorder.tape.length-1)}
 return}
 if(page){if(k)execute(k);return}
 if(k==='cancel'){cancel();return}
 if([...strips,...clockButtons].includes(k)){execute(k);return}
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
 if(e!==sim.selected){sim.lock(e);buzz();return}else{page='target';return}}
 if(sim.selected)sim.shoot()
 else toggle()
}
function setPose(){
 const size=xr()?1:Math.min(1,camera.aspect*.92)
 room.scale.setScalar(size)
 table.position.set(0,xr()?-.61:0,xr()?-1.37:-1.78)
 // In the headset the XZ plane is parallel to the floor. The monitor is a
 // fixed, high oblique projection of that plane. No gesture changes attitude.
 table.rotation.set(xr()?0:1.06,0,0)
 table.scale.setScalar(size*scale)
 if(mapMode==='track'&&(!snap||snap.hp<=0))centre()
 let origin=mapMode==='follow'?sim.ship.p:mapMode==='track'?snap.tr.p:pan
 field.position.copy(origin).negate()
 ticker.mesh.position.set(0,xr()?-.69:-.503,xr()?-.89:-1.21)
 ticker.mesh.rotation.x=xr()?-.65:-.37
 dial.mesh.position.set(0,xr()?-.10:.52,xr()?-1.48:-1.21)
 dial.mesh.rotation.x=xr()?-.068:.39
 board.position.y=xr()?-.12:0
 display.position.y=board.position.y
}
function zoomAt(factor,anchor){
 let before=scale
 scale=clamp(before*factor,.028,1.18)
 if(anchor&&Math.abs(scale-before)>1e-7){
 pan.copy(field.position).negate()
 pan.addScaledVector(anchor.clone().sub(pan),1-before/scale)
 mapMode='pan'
 }}
function panBy(x,z){
 pan.copy(field.position).negate()
 pan.x-=x/scale;pan.z-=z/scale;mapMode='pan'
}
let gesture
function manipulate(){
 if(page&&page!=='review'||!grab.size){gesture=null;return}
 let [a,b]=[...grab].map(h=>h.palm.visible?h.palm:h)
 let mid=a.position.clone(),span=0
 if(b){mid.lerp(b.position,.5);span=a.position.distanceTo(b.position)}
 if(gesture&&gesture.two===!!b){
 let delta=mid.clone().sub(gesture.mid)
 if(b&&span>.05&&gesture.span>.05)zoomAt(span/gesture.span)
 if(!b)panBy(delta.x*1.7,delta.z*1.7)
 }
 gesture={mid,span,two:!!b}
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
 if(h.source.handedness==='right')panBy(-x*dt*.74,-y*dt*.74)
 else if(pending)offset-=y*.42*dt/scale
 else zoomAt(Math.exp(-1.9*y*dt))}
 }
}
function point(e){mouse.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)}
let drag
canvas.onpointerdown=e=>{wake();point(e);if(!e.button)drag=[e.clientX,e.clientY]}
canvas.onpointermove=e=>{
 point(e)
 if(drag&&!page&&!tool)panBy(e.movementX*.0027,e.movementY*.003)}
canvas.onpointerup=e=>{
 if(!e.button&&drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<6){point(e);trigger(null)}
 drag=null}
canvas.oncontextmenu=e=>{e.preventDefault();toggle()}
canvas.onwheel=e=>{if(pending)offset-=e.deltaY*.0004/scale;else if(!page){
 point(e);pointer.setFromCamera(mouse,camera)
 let r=pointer.ray.clone().applyMatrix4(field.matrixWorld.clone().invert())
 let anchor=r.intersectPlane(new T.Plane(up,field.position.y),v())
 zoomAt(Math.exp(-e.deltaY*.0017),anchor)
 }}
window.onkeydown=e=>{
 if(e.repeat)return
 if(e.code==='Space')toggle()
 if(e.key==='Escape')cancel()
 if(e.key==='r')centre()
 if(!tool&&!page&&e.key==='m')execute('Move')}
function status(){
 let a=sim,h=a.ship,e=a.selected,k=e?.tr,f=a.sight(),incoming=a.threats
 let visible=!page||!!liveState
 ticker.mesh.visible=dial.mesh.visible=visible
 if(!visible)return
 let ttl=clock(a.time)+'   '+(paused?'Ⅱ':timeFactor+'×')
 let msg=k?(f.why||('T0'+e.id+'   '+sys(a.aim)+'  /  '+(seconds*f.t).toFixed(1)+' s flight   ±'+Math.round(f.error*1000)+' m')):'Select an orange contact • select again for systems'
 if(k&&f.clear===false)msg='Hull shields '+sys(a.aim)+' • move to a different angle'
 if(a.time<a.ready)msg='Reload   '+((a.ready-a.time)*seconds).toFixed(1)+' s'
 if(a.repair)msg='Repair   '+sys(a.repair.part)+'   '+Math.ceil((a.repair.end-a.time)*seconds)+' s left'
 if(h.hot)msg='Drive limited by heat • Defence → Cool'
 if(h.fire)msg='Fire aboard • assign a repair team'
 if(performance.now()<until)msg=notice
 if(incoming.length){
 let b=incoming.slice().sort((x,y)=>x.p.distanceTo(h.p)-y.p.distanceTo(h.p))[0]
 let d=b.p.distanceTo(h.p),closure=h.u.clone().sub(b.u).dot(b.p.clone().sub(h.p).normalize())
 msg='▲ '+(b.type==='slug'?'RAIL':'MISSILE')+'   '+d.toFixed(1)+' km   '+(closure>.01?'~'+Math.ceil(d*seconds/closure)+'s':'passing')+'   PD '+h.pd.status
 }
 if(tool)msg=(tool==='route'?'Point '+(routePoints.length+1):tool)+'   '+(pending?'Lift to set altitude • click to commit':'Point at grid or beacon')+(aimPoint?'   '+aimPoint.distanceTo(h.p).toFixed(1)+' km':'')
 if(liveState)msg=a.events[0]?.text||'Replay'
 let info='KILO    '+Math.round(h.u.length()*1000/seconds)+' m/s    '+Math.max(0,h.hp)+'/'+a.maxHP+' HP    '+(h.goal?h.goal.distanceTo(h.p).toFixed(1)+' km':h.mode.toUpperCase())
 if(tool&&aimPoint&&pass&&e&&['Move','append'].includes(tool))info='Pass  '+pass.range.toFixed(1)+' km     in '+clock(pass.time)
 if(liveState)info='REVIEW   '+clock(a.time)+'   /   '+clock(liveState.time)
 dial.paint([info,ttl,hot].join(),c=>{
 rect(c,0,0,1540,96,ink);text(c,info,22,49,40,ice,'left',870)
 if(!liveState){
 text(c,ttl,1030,49,38,pale,'center')
 for(let i=0;i<3;i++){let x=1160+i*126,on=hot===clockButtons[i]
 outline(c,x,3,120,90,on);text(c,['−',paused?'▶':'Ⅱ','+'][i],x+60,51,48,on?ink:pale,'center')}
 }})
 let names=liveState?['Start','−8s',historyPlaying?'Pause':'Play','+8s','Exit']:
 tool?['Cancel']:['Move',e?'T0'+e.id+' parts':'Target','Fire '+a.ammo,'Arms '+a.tubes,a.pdc?'PD  '+a.belt:'Guard','My ship']
 ticker.paint([msg,hot,names.join()].join(),c=>{
 rect(c,0,0,1620,190,ink);text(c,msg,810,40,39,incoming.length?warn:amber,'center',1560)
 names.forEach((title,j)=>{
 let w=1620/names.length,x=w*j
 let on=hot===(liveState?replayKeys[j]:tool?'cancel':strips[j])
 outline(c,x+3,84,w-6,104,on)
 text(c,title,x+w/2,140,41,on?ink:pale,'center',w-20)
 })})
}

const rocks=[rock,...[1,2].map(()=>model(field,rockMesh,0x786d64,true))]
const rims=[rockRim,...[1,2].map(()=>stroke(field,0xe29357,101,.7))]
const rounds=Array.from({length:40},()=>stroke(field,white))
const queued=Array.from({length:5},()=>model(field,new T.OctahedronGeometry(1),gold))
const pdFan=stroke(grid,0x8afaca,90,.78),pdGun=block(own.hull,white,0,-.072,0,.116,.021,.027)
const velocityFan=stroke(field,blue,65,.6)
const rangeMark=badge(),destination=badge()
const breadcrumbs=Array.from({length:18},()=>model(field,ball,blue))
const ruled=stroke(grid,0x97bed2,10,.76)
const forward=stroke(field,blue,3)
const driftTail=stroke(field,0x739eab,72,.62)
const heatTrail=[]
let priorSample=-1
function at(p,u){return p.clone().addScaledVector(u,!paused&&!page&&!tool?bank:0)}

let nextPreview=0,cache=[],lastDest='',lastTool=''
function show(){
 let a=sim,h=a.ship,t=a.time,inv=table.quaternion.clone().invert()
 const face=attitude
 own.hull.position.copy(at(h.p,h.u));own.hull.scale.setScalar(1);own.hull.quaternion.copy(face(h.nose))
 own.turret.quaternion.copy(own.hull.quaternion).invert().multiply(face(h.gun))
 own.jet.visible=h.thrust>.05
 grid.position.copy(h.p)
 homeRing.position.copy(h.p);homeRing.scale.setScalar(Math.max(.33,.049/scale))
 speed.set([h.p,h.p.clone().addScaledVector(h.u,3)])
 arc.set(Array.from({length:81},(_,i)=>{let angle=(i/40-1)*Math.PI*2/3
 return v(Math.cos(angle),0,Math.sin(angle)).applyQuaternion(own.hull.quaternion).multiplyScalar(2.3)}))
 rocks.forEach((m,i)=>{
 let o=a.rocks[i],rim=rims[i]
 m.visible=rim.visible=!!o
 if(o){m.position.copy(o.p);m.scale.setScalar(o.r);rim.position.copy(o.p);rim.scale.setScalar(o.r)}
 })
 if(t<priorSample||t===0||liveState){heatTrail.length=0;priorSample=-1}
 if(t-priorSample>.18){heatTrail.push(h.p.clone());priorSample=t;if(heatTrail.length>70)heatTrail.shift()}
 driftTail.set([...heatTrail,own.hull.position])
 let step=scale<.055?4:scale<.13?2:scale<.22?1:scale<.47?.5:scale<.81?.25:.1
 let d=.009/scale
 ruled.set([v(-step,0,-d),v(-step,0,d),v(-step,0,0),v(-.5*step,0,0),v(-.5*step,0,d*.5),v(-.5*step,0,0),v(-.24*step,0,0)])
 rangeMark(page||tool||scale>.25?null:h.p.clone().add(v(-step-.035/scale,0,0)),step>=1?step+' KM':step*1000+' M',muted,-.037)
 let nose=own.hull.position.clone().addScaledVector(h.nose,.31+.018/scale)
 let side=v(0,0,.009/scale).applyQuaternion(face(h.nose))
 let tail=nose.clone().addScaledVector(h.nose,-.013/scale)
 forward.set([tail.clone().add(side),nose,tail.clone().sub(side)])
 forward.visible=scale>.14
 
 pdFan.visible=a.pdc
 if(a.pdc)pdFan.set(Array.from({length:81},(_,i)=>{
 let angle=(i/40-1)*Math.acos(-.82)
 return v(Math.cos(angle),0,Math.sin(angle)).applyQuaternion(own.hull.quaternion).multiplyScalar(3.1)}))
 own.highlight('',h.sections);pdGun.visible=a.spin>.1
 pdGun.quaternion.copy(own.hull.quaternion).invert().multiply(face(h.pd.direction))
 pdGun.position.y=-.06-.04*a.spin
 let markers=tool==='route'?routePoints:h.queue
 queued.forEach((o,i)=>{o.visible=!!markers[i];if(o.visible){o.position.copy(markers[i]);o.scale.setScalar(.015/scale)}})
 let dest=tool?aimPoint:h.goal
 endMark.visible=vertical.visible=course.visible=!!dest
 destination(null)
 for(let b of breadcrumbs)b.visible=false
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
 course.material.color.setHex(blocked?red:via?gold:blue);course.set(pts)
 if(!via){
 let eta=(pts.length-1)*2
 destination(dest,blocked?'BLOCKED':eta>=320?'LONG LEG':('ETA '+clock(eta/seconds)),blocked?warn:ice,.062)
 breadcrumbs.forEach((o,i)=>{
 let pt=pts[(i+1)*5]
 if(pt){o.visible=true;o.position.copy(pt);o.scale.setScalar(.0046/scale)}})
 }}
 pins.forEach(({o,tag,drop},i)=>{
 let p=a.pins[i];o.position.copy(p);o.scale.setScalar((hot==='pin'+i?.036:.019)/scale)
 tag(page||(!tool&&hot!=='pin'+i)?null:p,i?'LOW   −2.6':'HIGH  +3.6',ice,.06)
 drop.set([p.clone().sub(h.p),v(p.x-h.p.x,0,p.z-h.p.z)])})
 contacts.forEach(({ship,ring,stem,arrow,tag},i)=>{
 let e=a.targets[i],on=e&&e.hp>0
 ship.hull.visible=ring.visible=stem.visible=arrow.visible=!!on
 if(!on){tag(null);return}
 let k=e.tr,p=at(k.p,k.u),lock=e===a.selected
 ship.hull.visible=k.seen&&k.age<.85
 ship.hull.position.copy(p);ship.hull.scale.setScalar(1);ship.hull.quaternion.copy(face(k.nose));ship.jet.visible=k.u.length()>.1
 const radius=Math.max(.049,.33*scale,Math.min(.17,k.error*scale))
 ring.set(circle(radius/scale,64));ring.position.copy(p)
 ring.quaternion.copy(inv).multiply(Q().setFromAxisAngle(axis,Math.PI/2))
 ring.material.color.setHex(hot==='target'+i?white:lock?blue:gold)
 let local=p.clone().sub(h.p)
 stem.set([local,v(local.x,0,local.z)]);arrow.set([local,local.clone().addScaledVector(k.u,2.5)])
 let status=k.mask?'MASK':k.age>1?k.jam?'JAM':'STALE':lock?'Q '+Math.round(100*k.quality):p.distanceTo(h.p).toFixed(1)+' km'
 tag(page&&!liveState?null:p,'T0'+e.id+'  '+status,lock?ice:amber,Math.min(.48,radius+.043))})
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
 o.position.copy(at(b.p,b.u||v()));o.scale.setScalar(.012/scale)
 o.material.color.setHex(color);path.material.color.setHex(color);path.set(b.path)
 tag((!page||liveState)&&(b.hostile||b.type==='guided')?b.p:null,b.hostile?'▲  '+b.p.distanceTo(h.p).toFixed(1)+' km':b.stage+' '+Math.ceil(b.motor),b.hostile?warn:ice,-.08)})
 flares.forEach((o,i)=>{let f=a.flares[i];o.visible=!!f;if(f){o.position.copy(f.p);o.scale.setScalar(.025/scale)}})
 rounds.forEach((l,i)=>{
 let b=a.pellets[i];l.visible=!!b
 if(b){l.material.color.setHex(b.own?white:red);l.set([b.p,b.p.clone().addScaledVector(b.u,-.062)])}})
 effects.forEach((o,i)=>{
 let e=a.events[i];o.visible=!!e?.p&&t-e.time<.235
 if(o.visible){let age=(t-e.time)*.82/.235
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
 if(!page&&!tool&&!paused){
 bank+=dt*timeFactor/seconds
 while(bank>=H){let before=sim.threats.length;sim.tick();recorder.save(sim);bank-=H;
 if(sim.threats.length>before&&timeFactor>1){timeFactor=1;bank=0;break}
 if(sim.end){bank=0;break}}
 if(sim.end){
 page='end';best[sim.level]=Math.max(sim.score,best[sim.level])
 try{localStorage.soundings=JSON.stringify(best)}catch{}}
 }
 if(liveState){
 if(historyPlaying){
 historyBank+=dt*.55
 if(historyBank>=.25){review=Math.min(recorder.tape.length-1,review+1);historyBank-=.25}
 if(review===recorder.tape.length-1)historyPlaying=false
 }
 sim=recorder.tape[review]
 }
 setPose()
 scene.updateMatrixWorld(true)
 menu()
 if(xr()){
 hot=''
 for(let h of hands)if(h.source){
 let id=pick(h)
 if(id&&(h===selectedHand||!hot))hot=id
 let d=pointer.intersectObject(page&&!liveState?zone.mesh:ticker.mesh)[0]?.distance||1.65
 h.dot.position.z=-d;h.dot.visible=h.ray.visible=!grab.size
 h.ray.set([v(),v(0,0,-d)]);h.ray.material.color.setHex(id?blue:gold)}
 if(!grab.size&&tool)cursor(pending?.h||selectedHand)
 }else hot=cursor(null)
 if(!liveState)signal();if(table.visible)show();menu();status();renderer.render(scene,camera)
})
if(location.search==='?qa')window.qa={get sim(){return sim},get page(){return page},get review(){return review},get scale(){return scale},get tool(){return tool},get aim(){return aimPoint},get hot(){return hot},field,renderer,table,own,controls:()=>controls,get map(){return mapMode},get rate(){return timeFactor},get component(){return component}}
