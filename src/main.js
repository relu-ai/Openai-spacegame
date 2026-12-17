import {V,CONFIG,newWorld,start,step,objective,telemetry,clamp} from './sim.js';
import {createEnvironment,createWorldVisuals} from './scene.js';
import {MISSIONS,missionById} from './missions.js';
import {XRControls} from './controls.js';
import {headsetCommand,seatCalibration,navigationReadout} from './flight-deck.js';
import {createModels} from './models.js';
import {AudioSystem} from './audio.js';
import {loadEngine} from './engine.js';
import {bootTactical} from './tactical.js';
const $=id=>document.getElementById(id);
let T,renderer,reason='';
function showFailure(err){$('loading').textContent='Unable to initialise flight systems: '+err.message;$('play').disabled=true;$('vr').disabled=true;$('vr').textContent='VR UNAVAILABLE';console.error(err);}
const forceTactical=new URLSearchParams(location.search).get('mode')==='tactical';
if(forceTactical)reason='Requested desktop tactical view';
else try{
  T=await loadEngine({onAttempt:(attempt,total)=>{$('loading').textContent='Loading 3D engine… ('+attempt+'/'+total+')';}});
}catch(err){reason='Three.js mirrors unavailable';console.warn(err);}
if(T){
  try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}
  catch(err){reason='WebGL context unavailable';console.warn(err);}
}
if(renderer){try{boot(T,renderer);}catch(err){showFailure(err);}}
else {try{bootTactical(reason);}catch(err){showFailure(err);}}
function boot(T,renderer){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.35));renderer.setSize(innerWidth,innerHeight);renderer.setClearColor(0x05080e);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');renderer.xr.setFramebufferScaleFactor(.90);
  $('viewport').appendChild(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(68,innerWidth/innerHeight,.06,11500);
  const rig=new T.Group(),cockpitRig=new T.Group(),trackingRig=new T.Group();scene.add(rig);rig.add(cockpitRig,trackingRig);trackingRig.add(camera);
  scene.add(new T.HemisphereLight(0xc5dae7,0x25252d,.95));
  const sun=new T.DirectionalLight(0xffe2bd,2.45);sun.position.set(-500,300,-450);scene.add(sun);
  const models=createModels(T),cockpit=models.cockpit();cockpitRig.add(cockpit.group);
  createEnvironment(T,scene);
  const worldVisuals=createWorldVisuals(T,scene,models),audio=new AudioSystem(),xrControls=new XRControls();
  let world=newWorld();worldVisuals.build(world);
  const preview=models.vessel('recon');preview.position.set(world.player.p[0]+19,world.player.p[1]+2,world.player.p[2]-53);preview.rotation.set(.06,-.96,.12);scene.add(preview);
  const controllers=[renderer.xr.getController(0),renderer.xr.getController(1)];
  for(const c of controllers){const mesh=new T.Mesh(new T.BoxGeometry(.075,.075,.16),new T.MeshStandardMaterial({color:0x677a7b,roughness:.8}));mesh.position.z=-.05;c.add(mesh);trackingRig.add(c);c.visible=false;c.addEventListener('connected',()=>c.visible=true);c.addEventListener('disconnected',()=>c.visible=false);}
  let mode='menu',paused=false,xrPaused=false,held=new Set(),edges={radiators:false,ping:false,decoy:false},mouseDX=0,mouseDY=0,drag=false,acc=0,last=0,lastHud=-1,lastAudioPose=-1,calibrationPending=false,handCount=-1;
  let pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};
  function clearInput(){held.clear();drag=false;mouseDX=mouseDY=0;pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};edges={radiators:false,ping:false,decoy:false};xrControls.reset();}
  const prevent=new Set(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
  addEventListener('keydown',e=>{
    if(e.code==='Escape'&&mode==='game'&&!renderer.xr.isPresenting){if(!e.repeat)togglePause();return;}
    if(mode!=='game'||paused||renderer.xr.isPresenting||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName??''))return;
    if(prevent.has(e.code))e.preventDefault();held.add(e.code);if(e.repeat)return;
    if(e.code==='KeyQ')edges.radiators=true;if(e.code==='KeyE')edges.ping=true;if(e.code==='KeyC')edges.decoy=true;
  });
  addEventListener('keyup',e=>held.delete(e.code));addEventListener('blur',clearInput);
  renderer.domElement.addEventListener('pointerdown',e=>{if(mode!=='game'||paused||renderer.xr.isPresenting)return;drag=true;renderer.domElement.setPointerCapture(e.pointerId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(drag){mouseDX+=e.movementX;mouseDY+=e.movementY;}});
  renderer.domElement.addEventListener('pointerup',()=>drag=false);renderer.domElement.addEventListener('pointercancel',()=>drag=false);
  function readInput(dt){
    const i={thrust:(held.has('KeyW')?1:0)-(held.has('KeyS')?1:0),strafe:(held.has('KeyD')?1:0)-(held.has('KeyA')?1:0),vertical:(held.has('KeyR')?1:0)-(held.has('KeyF')?1:0),brake:held.has('Space')?1:0,yaw:dt*1.04*((held.has('ArrowRight')?1:0)-(held.has('ArrowLeft')?1:0))+mouseDX*.0025,pitch:dt*.9*((held.has('ArrowUp')?1:0)-(held.has('ArrowDown')?1:0))-mouseDY*.0025,radiators:edges.radiators,ping:edges.ping,decoy:edges.decoy};
    mouseDX=mouseDY=0;edges.radiators=edges.ping=edges.decoy=false;
    return i;
  }
  const picker=$('mission-select');
  function briefing(id){
    const m=missionById(id);picker.value=m.id;
    $('briefing-kicker').textContent='OPERATION '+m.number+' / '+m.name.toUpperCase();
    $('briefing-copy').textContent=m.summary;
    $('briefing-steps').replaceChildren(...m.briefing.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
  }
  function chooseMission(id){
    if(mode==='game'&&!paused)return;
    world=newWorld(91287,id);worldVisuals.build(world);preview.position.set(world.player.p[0]+19,world.player.p[1]+2,world.player.p[2]-53);
    mode='menu';paused=false;lastHud=-1;clearInput();briefing(world.missionId);picker.disabled=false;
    $('menu').hidden=renderer.xr.isPresenting;$('result').hidden=true;$('hud').hidden=true;$('play').textContent='BEGIN DESKTOP MISSION';$('abort').hidden=true;
    updateVisual();
  }
  picker.addEventListener('change',()=>chooseMission(picker.value));
  briefing(world.missionId);
  function resetMission(id=world.missionId){
    world=newWorld(91287,id);worldVisuals.build(world);briefing(world.missionId);picker.disabled=true;start(world);mode='game';paused=false;xrPaused=false;lastHud=-1;acc=0;clearInput();
    $('menu').hidden=true;$('result').hidden=true;$('abort').hidden=true;$('hud').hidden=renderer.xr.isPresenting;audio.start();updateVisual();
  }
  function togglePause(){
    if(world.status!=='RUNNING')return;paused=!paused;clearInput();acc=0;last=0;lastHud=-1;$('menu').hidden=renderer.xr.isPresenting||!paused;$('hud').hidden=renderer.xr.isPresenting||paused;
    $('play').textContent=paused?'RESUME MISSION':'BEGIN DESKTOP MISSION';$('abort').hidden=!paused;if(paused)pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};
  }
  $('play').addEventListener('click',()=>{if(paused)togglePause();else resetMission(picker.value);});
  $('pause').addEventListener('click',togglePause);$('abort').addEventListener('click',()=>chooseMission(world.missionId));$('restart').addEventListener('click',()=>resetMission());$('mission-menu').addEventListener('click',()=>chooseMission(world.missionId));
  $('exit-vr').addEventListener('click',()=>renderer.xr.getSession()?.end());
  const vr=$('vr');vr.addEventListener('click',async()=>{
    audio.start();try{
      const scale=Number($('vr-quality').value)||.90;xrControls.snapDegrees=Number($('snap-angle').value)||30;renderer.xr.setFramebufferScaleFactor(scale);
      const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});
      session.addEventListener('visibilitychange',()=>{xrPaused=session.visibilityState!=='visible';clearInput();acc=0;last=0;});
      await renderer.xr.setSession(session);
      try{renderer.xr.setFoveation?.(scale<1 ? .60 : .35);}catch{}
    }catch(e){$('loading').textContent='VR could not start: '+e.message;}
  });
  if(navigator.xr){navigator.xr.isSessionSupported('immersive-vr').then(s=>{vr.disabled=!s;vr.textContent=s?'ENTER VR':'VR NOT DETECTED';}).catch(()=>{vr.textContent='VR UNAVAILABLE';});}else vr.textContent='VR NOT DETECTED';
  renderer.xr.addEventListener('sessionstart',()=>{
    calibrationPending=true;xrPaused=false;acc=0;last=0;clearInput();
    // A desktop pitch angle must not become invisible vertical thrust in XR.
    world.player.pitch=0;
    if(mode==='game'&&world.status==='RUNNING'){
      // The cockpit opens paused on transfer from desktop. B resumes.
      paused=true;lastHud=-1;
    }else chooseMission(picker.value);
    $('menu').hidden=true;$('result').hidden=true;$('hud').hidden=true;
  });
  renderer.xr.addEventListener('sessionend',()=>{
    calibrationPending=false;xrPaused=false;clearInput();last=0;acc=0;lastHud=-1;
    trackingRig.position.set(0,0,0);trackingRig.rotation.set(0,0,0);
    camera.position.set(0,0,0);camera.quaternion.identity();camera.updateMatrix();
    if(world.status==='RUNNING'){
      paused=true;$('menu').hidden=false;$('hud').hidden=true;$('play').textContent='RESUME MISSION';$('abort').hidden=false;
    }else if(mode==='menu'){$('menu').hidden=false;$('result').hidden=true;$('hud').hidden=true;}
    else {$('result').hidden=false;$('menu').hidden=true;}
  });
  function calibrateSeat(frame){
    if(!calibrationPending||!frame||!renderer.xr.isPresenting)return;
    const ref=renderer.xr.getReferenceSpace();if(!ref)return;
    let pose;try{pose=frame.getViewerPose(ref);}catch{return;}if(!pose)return;
    const {position,orientation}=pose.transform,cal=seatCalibration(position,orientation);
    trackingRig.rotation.set(0,cal.yaw,0);trackingRig.position.set(...cal.position);trackingRig.updateMatrixWorld(true);
    calibrationPending=false;
  }
  function applyHeadsetCommand(command){
    if(command==='RECENTER'){calibrationPending=true;clearInput();acc=0;}
    else if(command==='START'||command==='REPLAY')resetMission();
    else if(command==='PAUSE'||command==='RESUME')togglePause();
    else if(command==='OPERATIONS')chooseMission(world.missionId);
    else if(command==='NEXT'){
      const ids=Object.keys(MISSIONS),i=ids.indexOf(world.missionId);
      chooseMission(ids[(i+1)%ids.length]);
    }
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!renderer.xr.isPresenting&&mode==='game'&&!paused)togglePause();});
  $('play').disabled=false;$('loading').textContent='FLIGHT SYSTEMS READY  /  WebXR + desktop';
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  const headQ=new T.Quaternion(),headForward=new T.Vector3(),headUp=new T.Vector3();
  function updateVisual(){
    const immersive=renderer.xr.isPresenting;cockpitRig.visible=mode!=='menu'||immersive;preview.visible=mode==='menu'&&!immersive;
    const s=world.player;rig.position.set(...s.p);rig.rotation.order='YXZ';rig.rotation.y=-s.yaw;rig.rotation.x=renderer.xr.isPresenting?0:s.pitch;
    rig.updateMatrixWorld(true);worldVisuals.update(world,camera);
    if(world.time-lastHud>.10||lastHud<0){lastHud=world.time;const d=telemetry(world);paintPanel(d);paintNavigation(d);cockpit.updateStatus(d,s.throttle);updateHUD(d);}
    if((world.status==='WON'||world.status==='LOST')&&mode==='game'){
      mode='result';$('hud').hidden=true;$('menu').hidden=true;$('result').hidden=renderer.xr.isPresenting;
      $('result-kicker').textContent=world.status==='WON'?'OPERATION COMPLETE':'OPERATION FAILED';
      $('result-title').textContent=world.status==='WON'?'EXTRACTED.':'SIGNAL LOST.';
      $('result-copy').textContent=world.message+'  Hull '+Math.ceil(s.hull)+'% · '+Math.round(world.time)+' sec.';
      const entries=[['Hull remaining',Math.ceil(s.hull)+'%'],['Peak signature',Math.round(world.stats.peakSignature)+'%'],['Tracked',world.stats.trackedSeconds.toFixed(1)+' s'],['Active scans',world.stats.scans],['Decoys used',world.stats.decoys],['Collisions / hits',world.stats.collisions+' / '+world.stats.hits]];
      $('debrief').replaceChildren(...entries.map(([label,value])=>{const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;div.append(dt,dd);return div;}));
      const d=telemetry(world);paintPanel(d);paintNavigation(d);audio.update(0,false);
    }
  }
  function updateHUD(d){
    $('mission').textContent=missionById(d.missionId).name.toUpperCase()+' / '+d.stage+' · '+d.objective.name;
    $('range').textContent=Math.round(d.range)+' m / '+Math.round(d.closingSpeed)+' m/s closing / '+(d.vertical>=0?'+':'')+Math.round(d.vertical)+' m Y';$('bearing-arrow').style.transform='rotate('+(d.bearing*180/Math.PI)+'deg)';
    $('speed').textContent=Math.round(d.speed);for(const k of ['heat','signature','hull']){$(k).textContent=Math.round(d[k])+'%';$(k+'-meter').value=d[k];}
    const a=$('alert');a.className='alert '+(d.danger>.7?'danger':d.danger>.26?'warn':'');a.textContent=missionById(d.missionId).training?'CALIBRATION RANGE':d.danger>.7?'TRACKED / EVADE':d.danger>.26?'CONTACT INVESTIGATING':d.cover==='MASKED'?'CONTACT MASKED':'PASSIVE / LISTENING';
    const hazard=$('collision-warning');hazard.hidden=!d.collision;hazard.textContent=d.collision?(d.collision.urgent?'BRAKE / ':'DRIFT PATH / ')+'ROCK IMPACT IN '+d.collision.seconds.toFixed(1)+'s':'';
    $('prompt').textContent=world.message;$('systems').textContent=d.objective.label+' '+Math.round(d.objective.progress*100)+'%  ·  RADIATORS '+(d.radiators?'OPEN':'CLOSED')+'  ·  SCAN '+(d.ping>0?d.ping.toFixed(1)+'s':'READY')+'  ·  DECOYS '+d.decoys+(d.decoyCooldown>0?' ('+Math.ceil(d.decoyCooldown)+'s)':'')+'  ·  CONTACTS '+d.contacts.length+'  ·  STOP '+Math.round(d.stoppingDistance)+' m';
  }
  function paintNavigation(d){
    const c=cockpit.navCanvas.getContext('2d'),n=navigationReadout(d);
    c.fillStyle='#0b171d';c.fillRect(0,0,768,144);
    c.strokeStyle='#47626a';c.lineWidth=2;c.strokeRect(7,7,754,130);
    const label=(t,x,y,size=28,color='#c0d6d8',align='center')=>{c.font='600 '+size+'px monospace';c.textAlign=align;c.fillStyle=color;c.fillText(t,x,y);};
    if(renderer.xr.isPresenting&&(mode!=='game'||paused)){
      if(mode==='menu'){
        label('RT THRUST  /  LT BRAKE',384,42,27,'#e5c095');
        label('L STICK MOVE  /  R STICK TURN',384,83,24);
        label('A SCAN  /  X RADIATOR  /  R GRIP DECOY',384,120,23);
      }else {
        label(mode==='result'?'MISSION DEBRIEF':'FLIGHT PAUSED',384,56,34,'#e5c095');
        label('LEFT GRIP: RECENTER',384,109,27);
      }
    }else {
      const danger=d.collision?.urgent;
      label(danger?'BRAKE / ROCK '+d.collision.seconds.toFixed(1)+'s':n.heading,384,47,30,danger?'#ffac95':'#e5c095');
      c.strokeStyle='#455d64';c.lineWidth=3;c.beginPath();c.moveTo(274,72);c.lineTo(494,72);c.stroke();
      c.fillStyle='#e5c095';const marker=384+n.arrow*105;c.beginPath();c.moveTo(marker,59);c.lineTo(marker-8,82);c.lineTo(marker+8,82);c.closePath();c.fill();
      label(n.altitude,20,49,25,'#a5cad0','left');label(n.range+'m',748,49,25,'#a5cad0','right');
      label('CLOSING '+(n.closing>=0?'+':'')+n.closing+'m/s',384,119,24,n.overspeed?'#ffac95':'#b4d1d3');
    }
    cockpit.navTexture.needsUpdate=true;
  }
  function paintDeckMenu(d){
    const c=cockpit.canvas.getContext('2d'),m=missionById(world.missionId);
    c.fillStyle='#09181e';c.fillRect(0,0,1024,512);c.strokeStyle='#49656b';c.lineWidth=2;c.strokeRect(12,12,1000,488);
    const text=(s,x,y,size=27,color='#c0d7d8')=>{c.font='600 '+size+'px monospace';c.textAlign='left';c.fillStyle=color;c.fillText(s,x,y);};
    const wrap=(s,x,y,width,size=23)=>{
      c.font='600 '+size+'px monospace';let line='';const rows=[];
      for(const word of s.split(' ')){const next=line?line+' '+word:word;if(line&&c.measureText(next).width>width){rows.push(line);line=word;}else line=next;}if(line)rows.push(line);
      for(const row of rows){text(row,x,y,size);y+=size+6;}return y;
    };
    text('SILENT VECTOR / '+m.number,34,45,24,'#88a8ad');
    if(mode==='menu'){
      text(m.name.toUpperCase(),34,100,46,'#e5c095');
      let y=138;
      for(const [i,line] of m.briefing.entries()){text(String(i+1)+'.',34,y,24,'#e5c095');y=wrap(line,86,y,900,24)+12;}
      text('B  LAUNCH',34,422,29,'#bce3d5');text('Y  NEXT OPERATION',455,422,29,'#bce3d5');
      text(handCount<2?'CONNECT BOTH CONTROLLERS TO LAUNCH':'L GRIP  RECENTER  /  B OR Y  PAUSE IN FLIGHT',34,477,23,handCount<2?'#ffad98':'#a0b8bc');
    }else if(mode==='result'){
      text(d.status==='WON'?'EXTRACTED':'SIGNAL LOST',34,113,48,d.status==='WON'?'#bde3c8':'#ffad98');
      text('HULL '+Math.ceil(d.hull)+'%     TIME '+Math.round(world.time)+'s',34,182,34);
      text('PEAK SIGNATURE '+Math.round(d.stats.peakSignature)+'%   TRACKED '+d.stats.trackedSeconds.toFixed(1)+'s',34,239,29);
      text('SCANS '+d.stats.scans+'    DECOYS '+d.stats.decoys,34,291,29);
      text('COLLISIONS '+d.stats.collisions+'    HITS '+d.stats.hits,34,343,29);
      text('B  FLY AGAIN',34,428,29,'#bce3d5');text('Y  OPERATIONS',530,428,29,'#bce3d5');
      if(handCount<2)text('CONNECT BOTH CONTROLLERS TO REPLAY',34,477,23,'#ffad98');
    }else{
      text('FLIGHT PAUSED',34,115,48,'#e5c095');
      text(m.name.toUpperCase()+' / '+d.objective.name,34,182,32);
      text('DRIFT '+Math.round(d.speed)+'m/s    HULL '+Math.ceil(d.hull)+'%',34,249,32);
      text('SIMULATION FROZEN',34,312,28,'#9fbbbf');
      text('B  RESUME',34,422,29,'#bce3d5');text('Y  ABORT TO OPERATIONS',390,422,29,'#bce3d5');
      text(handCount<2?'CONNECT BOTH CONTROLLERS TO RESUME':'LEFT GRIP  RECENTER SEAT',34,477,23,handCount<2?'#ffad98':'#a0b8bc');
    }
    cockpit.texture.needsUpdate=true;
  }
  function paintPanel(d){
    if(renderer.xr.isPresenting&&(mode!=='game'||paused)){paintDeckMenu(d);return;}
    const c=cockpit.canvas.getContext('2d'),W=1024,H=512;
    c.fillStyle='#0a161c';c.fillRect(0,0,W,H);c.strokeStyle='#3a5961';c.lineWidth=2;c.strokeRect(12,12,W-24,H-24);
    const text=(t,x,y,size=25,color='#b2d4d5',align='left')=>{c.font='600 '+size+'px monospace';c.fillStyle=color;c.textAlign=align;c.fillText(t,x,y);};
    const bar=(label,v,x,y,color)=>{text(label,x,y,23);text(Math.round(v)+'%',x+240,y,23,color,'right');c.fillStyle='#293b42';c.fillRect(x,y+13,240,10);c.fillStyle=color;c.fillRect(x,y+13,240*clamp(v/100),10);};
    text('SILENT VECTOR / FLIGHT',35,45,28,'#c6d7d6');text(d.status==='WON'?'EXTRACTED':d.status==='LOST'?'SIGNAL LOST':missionById(d.missionId).training?'TRAINING':d.danger>.7?'TRACKED':d.danger>.26?'INVESTIGATE':'LISTENING',990,45,24,d.danger>.6?'#ffa99a':'#a8d8c9','right');
    text(d.objective.name,34,91,27,'#e8ba85');text(Math.round(d.range)+' m',34,137,41);text('VEL '+Math.round(d.speed)+' m/s',34,177,26);text('LIMIT '+d.objective.speed+'m/s · '+d.objective.range+'m',34,204,16,'#9bbac2');
    text('Y '+(d.vertical>=0?'+':'')+Math.round(d.vertical),196,137,22,'#a4c4c9');
    bar('HEAT',d.heat,34,226,d.heat>65?'#e6a066':'#a3cdd1');bar('SIGNATURE',d.signature,34,289,d.signature>55?'#e6a066':'#a3cdd1');bar('HULL',d.hull,34,352,d.hull<45?'#f29589':'#a3cdd1');
    // A relative sensor plot. A passive contact is an angular wedge, not an
    // exact point. Active fixes remain at the last observed location and age.
    const cx=527,cy=263,R=137,scale=R/720;
    c.strokeStyle='#37565e';c.lineWidth=2;for(const radius of [R,R*.66,R*.33]){c.beginPath();c.arc(cx,cy,radius,0,Math.PI*2);c.stroke();}
    c.beginPath();c.moveTo(cx-R,cy);c.lineTo(cx+R,cy);c.moveTo(cx,cy-R);c.lineTo(cx,cy+R);c.stroke();
    function project(p,edge=true){
      const delta=V.sub(p,world.player.p),yaw=world.player.yaw;
      let x=(delta[0]*Math.cos(yaw)+delta[2]*Math.sin(yaw))*scale,y=(-delta[0]*Math.sin(yaw)+delta[2]*Math.cos(yaw))*scale,dist=Math.hypot(x,y);
      if(edge&&dist>R-7){x*=((R-7)/dist);y*=((R-7)/dist);}return [cx+x,cy+y,dist];
    }
    function dot(p,color,sz=5,diamond=false,hollow=false){
      const [x,y]=project(p);c.fillStyle=color;c.strokeStyle=color;c.beginPath();
      if(diamond){c.moveTo(x,y-sz);c.lineTo(x+sz,y);c.lineTo(x,y+sz);c.lineTo(x-sz,y);c.closePath();}else c.arc(x,y,sz,0,Math.PI*2);
      if(hollow)c.stroke();else c.fill();
    }
    c.save();c.beginPath();c.arc(cx,cy,R,0,Math.PI*2);c.clip();
    for(const rock of world.rocks)if(V.dist(rock.p,world.player.p)<760){const [x,y]=project(rock.p,false);c.fillStyle='#32494f';c.beginPath();c.arc(x,y,Math.max(2,rock.r*scale),0,Math.PI*2);c.fill();}
    if(d.sweep>0){c.strokeStyle='#80b8bd';c.lineWidth=2;c.beginPath();c.arc(cx,cy,d.sweep*scale,0,Math.PI*2);c.stroke();}
    for(const h of d.contacts){
      if(h.p){
        const [x,y]=project(h.p);c.strokeStyle=h.kind==='FIX'?'#a8856f':'#705e56';c.setLineDash([3,5]);c.beginPath();c.arc(x,y,Math.min(60,Math.max(5,h.uncertainty*scale)),0,Math.PI*2);c.stroke();c.setLineDash([]);
        dot(h.p,h.kind==='FIX'?'#edb18d':'#b28c79',7,true,h.kind!=='FIX');
      }
      if(h.bearing!==null){
        const a=h.bearing-world.player.yaw-Math.PI/2;
        c.strokeStyle='#f1b18d';c.lineWidth=3;c.beginPath();c.arc(cx,cy,R-5,a-.12,a+.12);c.stroke();c.lineWidth=1;
        c.setLineDash([4,6]);c.beginPath();c.moveTo(cx+Math.cos(a)*78,cy+Math.sin(a)*78);c.lineTo(cx+Math.cos(a)*(R-8),cy+Math.sin(a)*(R-8));c.stroke();c.setLineDash([]);
      }
    }
    for(const decoy of world.decoys)dot(decoy.p,'#90bbda',5,true,true);
    dot(objective(world),'#e5c095',9,true);c.fillStyle='#d8ebe9';c.beginPath();c.moveTo(cx,cy-9);c.lineTo(cx+6,cy+7);c.lineTo(cx-6,cy+7);c.closePath();c.fill();
    // Velocity vector points where the ship is actually drifting, not the nose.
    const [vx,vy]=project(V.add(world.player.p,V.mul(d.velocity,3)));
    c.strokeStyle='#9ac9d1';c.lineWidth=2;c.beginPath();c.moveTo(cx,cy);c.lineTo(vx,vy);c.stroke();c.restore();
    text('SCOPE / 720m',cx,110,22,'#829da7','center');
    text('ARC: BEARING / ◇: FIX',cx,421,16,'#829da7','center');
    text(d.objective.label,742,104,25);text(Math.round(d.objective.progress*100)+'%',742,148,42,'#e8ba85');
    text('RADIATORS',742,211,21);text(d.radiators?'OPEN':'CLOSED',742,242,27,d.radiators?'#e8ba85':'#a5ced0');
    text('SCAN / DECOYS',742,292,21);text((d.ping>0?d.ping.toFixed(1)+'s':'RDY')+' / '+d.decoys+(d.decoyCooldown>0?' ('+Math.ceil(d.decoyCooldown)+'s)':''),742,323,24);
    text('CONTACTS '+d.contacts.length,742,376,23);
    text(d.cover==='UNKNOWN'?'NO CONTACT':d.cover==='MASKED'?'MASKED':d.cover==='PARTIAL'?'PARTIAL COVER':'OPEN BEARING',742,407,21,d.cover==='MASKED'?'#a3d4bb':'#e0b28a');
    text(d.collision?'IMPACT '+d.collision.seconds.toFixed(1)+'s':'STOP '+Math.round(d.stoppingDistance)+' m',34,405,19,d.collision?'#ffa48a':'#9bbac2');
    c.fillStyle='#243a42';c.fillRect(24,432,976,56);const msg=d.status==='WON'?'EXTRACTED · HULL '+Math.ceil(d.hull)+'% · '+Math.round(world.time)+'s · B REPLAY / Y OPERATIONS':d.status==='LOST'?'MISSION FAILED — B REPLAY / Y OPERATIONS':d.collision?.urgent?'BRAKE OR STRAFE — ROCK IMPACT '+d.collision.seconds.toFixed(1)+'s':world.message.toUpperCase();text(msg.slice(0,74),38,467,21,d.status==='LOST'||d.collision?.urgent?'#ffb1a1':'#c4dcda');
    cockpit.texture.needsUpdate=true;
  }
  function sendHaptics(events){
    if(!renderer.xr.isPresenting||!events.length)return;
    const strength=events.some(e=>e.type==='hit'||e.type==='collision') ? .40 : events.some(e=>e.type==='lock') ? .20 : events.some(e=>e.type==='decoy'||e.type==='data'||e.type==='uplink') ? .12 : 0;
    if(!strength)return;
    for(const source of renderer.xr.getSession()?.inputSources||[]){
      try{const pulse=source.gamepad?.hapticActuators?.[0]?.pulse(strength,90);pulse?.catch?.(()=>{});}catch{}
    }
  }
  function loop(time,frame){
    const dt=last?Math.min(.095,(time-last)/1000):0;last=time;
    let xrInput=null,command=null;
    if(renderer.xr.isPresenting&&!xrPaused){
      xrInput=xrControls.read(renderer.xr.getSession()?.inputSources);
      if(handCount!==xrControls.controllerCount){handCount=xrControls.controllerCount;lastHud=-1;}
      command=headsetCommand(xrInput,mode,paused);
      // A lost brake or throttle controller must not leave the pilot drifting
      // uncontrollably. Keep the simulation paused until both are back.
      if(handCount<2){
        if(mode==='game'&&!paused)command='PAUSE';
        else if(['START','REPLAY','RESUME'].includes(command))command=null;
      }
      if(command)applyHeadsetCommand(command);
      calibrateSeat(frame);
    }
    if(mode==='game'&&!paused&&!xrPaused&&!command&&world.status==='RUNNING'){
      const input=xrInput??readInput(dt);acc+=dt;
      pending.yaw+=input.yaw;pending.pitch+=input.pitch;pending.ping ||= input.ping;pending.radiators ||= input.radiators;pending.decoy ||= input.decoy;
      while(acc>=CONFIG.step&&world.status==='RUNNING'){const i={...input,...pending};step(world,i,CONFIG.step);audio.events(world.events);sendHaptics(world.events);acc-=CONFIG.step;pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};}
      audio.update(world.player.throttle,true,world.danger,world.player.radiators);
    }else audio.update(0,false);
    if(mode==='menu'){preview.rotation.y=-.96+Math.sin(time*.00016)*.32;models.setEngine(preview,.12);}
    updateVisual();renderer.render(scene,camera);
    if(time-lastAudioPose>32){lastAudioPose=time;const view=renderer.xr.isPresenting?renderer.xr.getCamera():camera;view.getWorldQuaternion(headQ);headForward.set(0,0,-1).applyQuaternion(headQ);headUp.set(0,1,0).applyQuaternion(headQ);audio.listener(headForward.toArray(),headUp.toArray());}
  }
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;clearInput();audio.update(0,false);$('hud').hidden=true;$('menu').hidden=false;$('play').disabled=true;$('vr').disabled=true;$('loading').textContent='Graphics context lost. Reload to recover flight systems.';});
  renderer.setAnimationLoop(loop);
  // Deterministic test hook, enabled explicitly on local/Pages test URLs only.
  if(location.hash==='#test')window.SilentVector={getWorld:()=>world,telemetry:()=>telemetry(world),viewState:()=>({mode,paused,immersive:renderer.xr.isPresenting}),start:resetMission,step:(input,dt=CONFIG.step)=>step(world,input,dt),renderer};
}
