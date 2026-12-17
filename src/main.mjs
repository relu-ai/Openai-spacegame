import {V,CONFIG,newWorld,start,step,objective,telemetry,clamp} from './sim.mjs';
import {createEnvironment,createWorldVisuals} from './scene.mjs';
import {missionById} from './missions.mjs';
import {XRControls} from './controls.mjs';
import {createModels} from './models.mjs';
import {AudioSystem} from './audio.mjs';
const $=id=>document.getElementById(id);
let T;
try{
  // Pin the upstream package. No npm build or backend required.
  T=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
}catch(err){$('loading').textContent='Unable to load the 3D engine. Check your internet connection and reload.';$('play').disabled=true;$('vr').textContent='VR unavailable';console.error(err);}
if(T){try{boot(T);}catch(err){$('loading').textContent='Unable to initialise WebGL: '+err.message;$('play').disabled=true;$('vr').disabled=true;$('vr').textContent='VR UNAVAILABLE';console.error(err);}}
function boot(T){
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.35));renderer.setSize(innerWidth,innerHeight);renderer.setClearColor(0x05080e);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');renderer.xr.setFramebufferScaleFactor(.90);
  $('viewport').appendChild(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(68,innerWidth/innerHeight,.06,11500);
  const rig=new T.Group(),cockpitRig=new T.Group();scene.add(rig);rig.add(camera,cockpitRig);
  scene.add(new T.HemisphereLight(0xc5dae7,0x25252d,.95));
  const sun=new T.DirectionalLight(0xffe2bd,2.45);sun.position.set(-500,300,-450);scene.add(sun);
  const models=createModels(T),cockpit=models.cockpit();cockpitRig.add(cockpit.group);
  createEnvironment(T,scene);
  const worldVisuals=createWorldVisuals(T,scene,models),audio=new AudioSystem(),xrControls=new XRControls();
  let world=newWorld();worldVisuals.build(world);
  const preview=models.vessel('recon');preview.position.set(world.player.p[0]+19,world.player.p[1]+2,world.player.p[2]-53);preview.rotation.set(.06,-.96,.12);scene.add(preview);
  const controllers=[renderer.xr.getController(0),renderer.xr.getController(1)];
  for(const c of controllers){const mesh=new T.Mesh(new T.BoxGeometry(.075,.075,.16),new T.MeshStandardMaterial({color:0x677a7b,roughness:.8}));mesh.position.z=-.05;c.add(mesh);rig.add(c);c.visible=false;c.addEventListener('connected',()=>c.visible=true);c.addEventListener('disconnected',()=>c.visible=false);}
  let mode='menu',paused=false,xrPaused=false,held=new Set(),edges={radiators:false,ping:false,decoy:false},mouseDX=0,mouseDY=0,drag=false,acc=0,last=0,lastHud=-1,lastAudioPose=-1;
  let pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};
  function clearInput(){held.clear();drag=false;mouseDX=mouseDY=0;pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};edges={radiators:false,ping:false,decoy:false};xrControls.reset();}
  const prevent=new Set(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
  addEventListener('keydown',e=>{
    if(e.code==='Escape'&&mode==='game'&&!renderer.xr.isPresenting){if(!e.repeat)togglePause();return;}
    if(mode!=='game'||paused||renderer.xr.isPresenting||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName??''))return;
    if(prevent.has(e.code))e.preventDefault();held.add(e.code);if(e.repeat)return;
    if(e.code==='KeyQ')edges.radiators=true;if(e.code==='KeyE')edges.ping=true;if(e.code==='KeyC')edges.decoy=true;
  });
  addEventListener('keyup',e=>held.delete(e.code));addEventListener('blur',()=>{held.clear();drag=false});
  renderer.domElement.addEventListener('pointerdown',e=>{if(mode!=='game'||paused||renderer.xr.isPresenting)return;drag=true;renderer.domElement.setPointerCapture(e.pointerId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(drag){mouseDX+=e.movementX;mouseDY+=e.movementY;}});
  renderer.domElement.addEventListener('pointerup',()=>drag=false);renderer.domElement.addEventListener('pointercancel',()=>drag=false);
  function readInput(dt){
    const i={thrust:(held.has('KeyW')?1:0)-(held.has('KeyS')?1:0),strafe:(held.has('KeyD')?1:0)-(held.has('KeyA')?1:0),vertical:(held.has('KeyR')?1:0)-(held.has('KeyF')?1:0),brake:held.has('Space')?1:0,yaw:dt*1.04*((held.has('ArrowRight')?1:0)-(held.has('ArrowLeft')?1:0))+mouseDX*.0025,pitch:dt*.9*((held.has('ArrowUp')?1:0)-(held.has('ArrowDown')?1:0))-mouseDY*.0025,radiators:edges.radiators,ping:edges.ping,decoy:edges.decoy};
    mouseDX=mouseDY=0;edges.radiators=edges.ping=edges.decoy=false;
    if(renderer.xr.isPresenting){
      const input=xrControls.read(renderer.xr.getSession()?.inputSources);
      if(input.restart&&world.status!=='RUNNING')resetMission();
      return input;
    }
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
    $('menu').hidden=false;$('result').hidden=true;$('hud').hidden=true;$('play').textContent='BEGIN DESKTOP MISSION';$('abort').hidden=true;
    updateVisual();
  }
  picker.addEventListener('change',()=>chooseMission(picker.value));
  briefing(world.missionId);
  function resetMission(id=world.missionId){
    world=newWorld(91287,id);worldVisuals.build(world);briefing(world.missionId);picker.disabled=true;start(world);mode='game';paused=false;xrPaused=false;lastHud=-1;acc=0;clearInput();
    $('menu').hidden=true;$('result').hidden=true;$('abort').hidden=true;$('hud').hidden=renderer.xr.isPresenting;audio.start();updateVisual();
  }
  function togglePause(){
    if(world.status!=='RUNNING')return;paused=!paused;clearInput();last=0;$('menu').hidden=!paused;$('hud').hidden=paused;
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
    if(mode==='game'&&paused&&world.status==='RUNNING'){paused=false;xrPaused=false;clearInput();acc=0;last=0;$('menu').hidden=true;$('result').hidden=true;lastHud=-1;}
    else resetMission(picker.value);
    $('hud').hidden=true;
  });
  renderer.xr.addEventListener('sessionend',()=>{xrPaused=false;clearInput();last=0;acc=0;if(world.status==='RUNNING'){paused=true;$('menu').hidden=false;$('hud').hidden=true;$('play').textContent='RESUME MISSION';$('abort').hidden=false;}else $('result').hidden=false;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!renderer.xr.isPresenting&&mode==='game'&&!paused)togglePause();});
  $('play').disabled=false;$('loading').textContent='FLIGHT SYSTEMS READY  /  WebXR + desktop';
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  const headQ=new T.Quaternion(),headForward=new T.Vector3(),headUp=new T.Vector3();
  function updateVisual(){
    cockpitRig.visible=mode!=='menu';preview.visible=mode==='menu';
    const s=world.player;rig.position.set(...s.p);rig.rotation.order='YXZ';rig.rotation.y=-s.yaw;rig.rotation.x=renderer.xr.isPresenting?0:s.pitch;
    rig.updateMatrixWorld(true);worldVisuals.update(world,camera);
    if(world.time-lastHud>.10||lastHud<0){lastHud=world.time;const d=telemetry(world);paintPanel(d);cockpit.updateStatus(d,s.throttle);updateHUD(d);}
    if((world.status==='WON'||world.status==='LOST')&&mode==='game'){
      mode='result';$('hud').hidden=true;$('menu').hidden=true;$('result').hidden=renderer.xr.isPresenting;
      $('result-kicker').textContent=world.status==='WON'?'OPERATION COMPLETE':'OPERATION FAILED';
      $('result-title').textContent=world.status==='WON'?'EXTRACTED.':'SIGNAL LOST.';
      $('result-copy').textContent=world.message+'  Hull '+Math.ceil(s.hull)+'% · '+Math.round(world.time)+' sec.';
      const entries=[['Hull remaining',Math.ceil(s.hull)+'%'],['Peak signature',Math.round(world.stats.peakSignature)+'%'],['Tracked',world.stats.trackedSeconds.toFixed(1)+' s'],['Active scans',world.stats.scans],['Decoys used',world.stats.decoys],['Collisions / hits',world.stats.collisions+' / '+world.stats.hits]];
      $('debrief').replaceChildren(...entries.map(([label,value])=>{const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;div.append(dt,dd);return div;}));
      paintPanel(telemetry(world));audio.update(0,false);
    }
  }
  function updateHUD(d){
    $('mission').textContent=missionById(d.missionId).name.toUpperCase()+' / '+d.stage+' · '+d.objective.name;
    $('range').textContent=Math.round(d.range)+' m / '+Math.round(d.closingSpeed)+' m/s closing / '+(d.vertical>=0?'+':'')+Math.round(d.vertical)+' m Y';$('bearing-arrow').style.transform='rotate('+(d.bearing*180/Math.PI)+'deg)';
    $('speed').textContent=Math.round(d.speed);for(const k of ['heat','signature','hull']){$(k).textContent=Math.round(d[k])+'%';$(k+'-meter').value=d[k];}
    const a=$('alert');a.className='alert '+(d.danger>.7?'danger':d.danger>.26?'warn':'');a.textContent=d.danger>.7?'TRACKED / EVADE':d.danger>.26?'CONTACT INVESTIGATING':d.cover==='MASKED'?'CONTACT MASKED':'PASSIVE / LISTENING';
    const hazard=$('collision-warning');hazard.hidden=!d.collision;hazard.textContent=d.collision?(d.collision.urgent?'BRAKE / ':'DRIFT PATH / ')+'ROCK IMPACT IN '+d.collision.seconds.toFixed(1)+'s':'';
    $('prompt').textContent=world.message;$('systems').textContent=d.objective.label+' '+Math.round(d.objective.progress*100)+'%  ·  RADIATORS '+(d.radiators?'OPEN':'CLOSED')+'  ·  SCAN '+(d.ping>0?d.ping.toFixed(1)+'s':'READY')+'  ·  DECOYS '+d.decoys+(d.decoyCooldown>0?' ('+Math.ceil(d.decoyCooldown)+'s)':'')+'  ·  CONTACTS '+d.contacts.length+'  ·  STOP '+Math.round(d.stoppingDistance)+' m';
  }
  function paintPanel(d){
    const c=cockpit.canvas.getContext('2d'),W=1024,H=512;
    c.fillStyle='#0a161c';c.fillRect(0,0,W,H);c.strokeStyle='#3a5961';c.lineWidth=2;c.strokeRect(12,12,W-24,H-24);
    const text=(t,x,y,size=25,color='#b2d4d5',align='left')=>{c.font='600 '+size+'px monospace';c.fillStyle=color;c.textAlign=align;c.fillText(t,x,y);};
    const bar=(label,v,x,y,color)=>{text(label,x,y,23);text(Math.round(v)+'%',x+240,y,23,color,'right');c.fillStyle='#293b42';c.fillRect(x,y+13,240,10);c.fillStyle=color;c.fillRect(x,y+13,240*clamp(v/100),10);};
    text('SILENT VECTOR / FLIGHT',35,45,28,'#c6d7d6');text(d.status==='WON'?'EXTRACTED':d.status==='LOST'?'SIGNAL LOST':d.danger>.7?'TRACKED':d.danger>.26?'INVESTIGATE':'LISTENING',990,45,24,d.danger>.6?'#ffa99a':'#a8d8c9','right');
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
    c.fillStyle='#243a42';c.fillRect(24,432,976,56);const msg=d.status==='WON'?'EXTRACTED · HULL '+Math.ceil(d.hull)+'% · '+Math.round(world.time)+'s · B/Y RESTART':d.status==='LOST'?'MISSION FAILED — B/Y RESTART':d.collision?.urgent?'BRAKE OR STRAFE — ROCK IMPACT '+d.collision.seconds.toFixed(1)+'s':world.message.toUpperCase();text(msg.slice(0,74),38,467,21,d.status==='LOST'||d.collision?.urgent?'#ffb1a1':'#c4dcda');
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
  function loop(time){
    const dt=last?Math.min(.095,(time-last)/1000):0;last=time;
    if(mode==='game'&&!paused&&!xrPaused&&world.status==='RUNNING'){
      const input=readInput(dt);acc+=dt;
      pending.yaw+=input.yaw;pending.pitch+=input.pitch;pending.ping ||= input.ping;pending.radiators ||= input.radiators;pending.decoy ||= input.decoy;
      while(acc>=CONFIG.step&&world.status==='RUNNING'){const i={...input,...pending};step(world,i,CONFIG.step);audio.events(world.events);sendHaptics(world.events);acc-=CONFIG.step;pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};}
      audio.update(world.player.throttle,true,world.danger,world.player.radiators);
    }else{if(renderer.xr.isPresenting&&!xrPaused&&mode==='result')readInput(dt);audio.update(0,false);}
    if(mode==='menu'){preview.rotation.y=-.96+Math.sin(time*.00016)*.32;models.setEngine(preview,.12);}
    updateVisual();renderer.render(scene,camera);
    if(time-lastAudioPose>32){lastAudioPose=time;const view=renderer.xr.isPresenting?renderer.xr.getCamera():camera;view.getWorldQuaternion(headQ);headForward.set(0,0,-1).applyQuaternion(headQ);headUp.set(0,1,0).applyQuaternion(headQ);audio.listener(headForward.toArray(),headUp.toArray());}
  }
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;clearInput();audio.update(0,false);$('hud').hidden=true;$('menu').hidden=false;$('play').disabled=true;$('vr').disabled=true;$('loading').textContent='Graphics context lost. Reload to recover flight systems.';});
  renderer.setAnimationLoop(loop);
  // Deterministic test hook, enabled explicitly on local/Pages test URLs only.
  if(location.hash==='#test')window.SilentVector={getWorld:()=>world,telemetry:()=>telemetry(world),start:resetMission,step:(input,dt=CONFIG.step)=>step(world,input,dt),renderer};
}
