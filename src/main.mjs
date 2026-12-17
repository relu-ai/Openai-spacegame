import {V,CONFIG,newWorld,start,step,objective,telemetry,rng,clamp} from './sim.mjs';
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
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.45));renderer.setSize(innerWidth,innerHeight);renderer.setClearColor(0x05080e);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');renderer.xr.setFramebufferScaleFactor(1);
  $('viewport').appendChild(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(68,innerWidth/innerHeight,.06,11500);
  const rig=new T.Group(),cockpitRig=new T.Group();scene.add(rig);rig.add(camera,cockpitRig);
  scene.add(new T.HemisphereLight(0xc5dae7,0x25252d,1.15));
  const sun=new T.DirectionalLight(0xffe2bd,2.65);sun.position.set(-500,300,-450);scene.add(sun);
  const worldGroup=new T.Group();scene.add(worldGroup);
  const models=createModels(T),cockpit=models.cockpit();cockpitRig.add(cockpit.group);
  const rand=rng(4312),stars=new Float32Array(1900*3),colors=new Float32Array(stars.length);
  for(let i=0;i<1900;i++){const z=rand()*2-1,a=rand()*Math.PI*2,r=8200,h=Math.sqrt(1-z*z);stars.set([r*h*Math.cos(a),r*z,r*h*Math.sin(a)],i*3);const b=.24+rand()*.65;colors.set([b,b*.96,b*(.88+rand()*.18)],i*3);}
  const starGeo=new T.BufferGeometry();starGeo.setAttribute('position',new T.BufferAttribute(stars,3));starGeo.setAttribute('color',new T.BufferAttribute(colors,3));scene.add(new T.Points(starGeo,new T.PointsMaterial({size:3.7,sizeAttenuation:false,vertexColors:true,transparent:true,opacity:.8})));
  const planet=new T.Mesh(new T.SphereGeometry(1020,38,24),new T.MeshStandardMaterial({color:0x687879,roughness:1,metalness:0}));planet.position.set(-3900,-1500,-4700);scene.add(planet);
  const planetRing=new T.Mesh(new T.RingGeometry(1330,1960,80),new T.MeshBasicMaterial({color:0x8d9892,side:T.DoubleSide,transparent:true,opacity:.19}));planetRing.position.copy(planet.position);planetRing.rotation.set(1.1,.48,.15);scene.add(planetRing);
  const audio=new AudioSystem(),rockGeo=[];
  for(let n=0;n<5;n++){const geo=new T.IcosahedronGeometry(1,1),a=geo.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),s=.86+.13*Math.sin(x*17+n)*Math.cos(y*19+n)*Math.sin(z*13);a.setXYZ(i,x*s,y*s,z*s);}geo.computeVertexNormals();rockGeo.push(geo);}
  const rockMats=[0x494c4e,0x5c5550,0x404a50,0x545c5b].map(color=>new T.MeshStandardMaterial({color,roughness:1,flatShading:true}));
  let world=newWorld(),rockMeshes=[],hunterMeshes=[],relayMesh,extractMesh,marker,beamLines=[];
  const relayMarkerMat=new T.MeshBasicMaterial({color:0x9bc9c8,transparent:true,opacity:.76});
  const extractMarkerMat=new T.MeshBasicMaterial({color:0xe2bc7d,transparent:true,opacity:.85});
  function buildWorld(){
    worldGroup.clear();rockMeshes=[];hunterMeshes=[];beamLines=[];
    const random=rng(world.seed+99);
    for(const [i,r] of world.rocks.entries()){
      const m=new T.Mesh(rockGeo[i%rockGeo.length],rockMats[i%rockMats.length]);m.position.set(...r.p);m.scale.setScalar(r.r);
      m.rotation.set(random()*6,random()*6,random()*6);worldGroup.add(m);rockMeshes.push(m);
    }
    relayMesh=models.vessel('relay');relayMesh.position.set(...world.relay);relayMesh.rotation.y=.45;worldGroup.add(relayMesh);
    extractMesh=new T.Group();for(const s of [-1,1]){const t=new T.Mesh(new T.TorusGeometry(34,1.35,6,24),extractMarkerMat);t.position.z=s*13;extractMesh.add(t);}
    extractMesh.position.set(...world.extraction);worldGroup.add(extractMesh);
    for(const [i,h] of world.hunters.entries()){
      const m=models.vessel('patrol');m.scale.setScalar(i===1?.87:1);m.position.set(...h.p);worldGroup.add(m);hunterMeshes.push(m);
      const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));
      const beam=new T.Line(geometry,new T.LineBasicMaterial({color:0xffb38c,transparent:true,opacity:.85}));beam.frustumCulled=false;beam.visible=false;worldGroup.add(beam);beamLines.push(beam);
    }
    marker=new T.Group();const tor=new T.Mesh(new T.TorusGeometry(13,.35,5,4),relayMarkerMat);tor.rotation.z=Math.PI/4;marker.add(tor);
    const tor2=new T.Mesh(new T.TorusGeometry(18,.13,4,36),relayMarkerMat);marker.add(tor2);worldGroup.add(marker);
  }
  buildWorld();
  const controllers=[renderer.xr.getController(0),renderer.xr.getController(1)];
  for(const c of controllers){const mesh=new T.Mesh(new T.BoxGeometry(.075,.075,.16),new T.MeshStandardMaterial({color:0x677a7b,roughness:.8}));mesh.position.z=-.05;c.add(mesh);rig.add(c);c.visible=false;c.addEventListener('connected',()=>c.visible=true);c.addEventListener('disconnected',()=>c.visible=false);}
  let mode='menu',paused=false,held=new Set(),edges={radiators:false,ping:false},mouseDX=0,mouseDY=0,drag=false,acc=0,last=0,snapReady=true,buttons=new Map(),lastHud=-1;
  let pending={yaw:0,pitch:0,radiators:false,ping:false};
  const buttonEdge=(key,b)=>{const previous=buttons.get(key)||false;buttons.set(key,!!b);return !!b&&!previous;};
  const prevent=new Set(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
  addEventListener('keydown',e=>{
    if(prevent.has(e.code))e.preventDefault();held.add(e.code);if(e.repeat)return;
    if(e.code==='KeyQ')edges.radiators=true;if(e.code==='KeyE')edges.ping=true;
    if(e.code==='Escape'&&mode==='game'&&!renderer.xr.isPresenting)togglePause();
  });
  addEventListener('keyup',e=>held.delete(e.code));addEventListener('blur',()=>{held.clear();drag=false});
  renderer.domElement.addEventListener('pointerdown',e=>{if(mode!=='game'||paused||renderer.xr.isPresenting)return;drag=true;renderer.domElement.setPointerCapture(e.pointerId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(drag){mouseDX+=e.movementX;mouseDY+=e.movementY;}});
  renderer.domElement.addEventListener('pointerup',()=>drag=false);renderer.domElement.addEventListener('pointercancel',()=>drag=false);
  const dead=v=>Math.abs(v)<.16?0:v;
  function readInput(dt){
    const i={thrust:(held.has('KeyW')?1:0)-(held.has('KeyS')?1:0),strafe:(held.has('KeyD')?1:0)-(held.has('KeyA')?1:0),vertical:(held.has('KeyR')?1:0)-(held.has('KeyF')?1:0),brake:held.has('Space')?1:0,yaw:dt*1.04*((held.has('ArrowRight')?1:0)-(held.has('ArrowLeft')?1:0))+mouseDX*.0025,pitch:dt*.9*((held.has('ArrowUp')?1:0)-(held.has('ArrowDown')?1:0))-mouseDY*.0025,radiators:edges.radiators,ping:edges.ping};
    mouseDX=mouseDY=0;edges.radiators=edges.ping=false;
    if(renderer.xr.isPresenting){
      i.yaw=i.pitch=0;
      for(const source of renderer.xr.getSession()?.inputSources||[]){
        const gp=source.gamepad;if(!gp)continue;
        const hand=source.handedness,b=gp.buttons,ax=gp.axes,x=dead(ax[2]??ax[0]??0),y=dead(ax[3]??ax[1]??0);
        if(hand==='right'){
          i.thrust=b[0]?.value||0;
          if(Math.abs(x)>.64&&snapReady){i.yaw=Math.sign(x)*Math.PI/6;snapReady=false;}
          if(Math.abs(x)<.25)snapReady=true;
          if(buttonEdge('rightA',b[4]?.pressed))i.ping=true;
          if(buttonEdge('rightB',b[5]?.pressed)&&world.status!=='RUNNING')resetMission();
        }else if(hand==='left'){
          i.strafe=x;i.vertical=-y;i.brake=b[0]?.value||0;
          if(buttonEdge('leftX',b[4]?.pressed))i.radiators=true;
          if(buttonEdge('leftY',b[5]?.pressed)&&world.status!=='RUNNING')resetMission();
        }
      }
    }return i;
  }
  function resetMission(){
    world=newWorld();buildWorld();start(world);mode='game';paused=false;lastHud=-1;acc=0;held.clear();pending={yaw:0,pitch:0,radiators:false,ping:false};edges={radiators:false,ping:false};
    $('menu').hidden=true;$('result').hidden=true;$('hud').hidden=renderer.xr.isPresenting;audio.start();updateVisual();
  }
  function togglePause(){
    if(world.status!=='RUNNING')return;paused=!paused;held.clear();$('menu').hidden=!paused;$('hud').hidden=paused;
    $('play').textContent=paused?'RESUME MISSION':'BEGIN DESKTOP MISSION';if(paused)pending={yaw:0,pitch:0,radiators:false,ping:false};
  }
  $('play').addEventListener('click',()=>{if(paused)togglePause();else resetMission();});
  $('pause').addEventListener('click',togglePause);$('restart').addEventListener('click',resetMission);
  $('exit-vr').addEventListener('click',()=>renderer.xr.getSession()?.end());
  const vr=$('vr');vr.addEventListener('click',async()=>{
    audio.start();try{const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});await renderer.xr.setSession(session);}catch(e){$('loading').textContent='VR could not start: '+e.message;}
  });
  if(navigator.xr){navigator.xr.isSessionSupported('immersive-vr').then(s=>{vr.disabled=!s;vr.textContent=s?'ENTER VR':'VR NOT DETECTED';}).catch(()=>{vr.textContent='VR UNAVAILABLE';});}else vr.textContent='VR NOT DETECTED';
  renderer.xr.addEventListener('sessionstart',()=>{resetMission();$('hud').hidden=true;});
  renderer.xr.addEventListener('sessionend',()=>{if(world.status==='RUNNING')$('hud').hidden=false;else $('result').hidden=false;});
  $('loading').textContent='FLIGHT SYSTEMS READY  /  WebXR + desktop';
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  const tmp=new T.Vector3(),q=new T.Quaternion(),negativeZ=new T.Vector3(0,0,-1);
  function updateVisual(){
    const s=world.player;rig.position.set(...s.p);rig.rotation.order='YXZ';rig.rotation.y=-s.yaw;rig.rotation.x=renderer.xr.isPresenting?0:s.pitch;
    for(const [j,h] of world.hunters.entries()){
      const m=hunterMeshes[j];m.position.set(...h.p);
      if(V.len(h.v)>.1){tmp.set(...V.norm(h.v));q.setFromUnitVectors(negativeZ,tmp);m.quaternion.slerp(q,.12);}
      const beam=beamLines[j];beam.visible=h.flash>0;if(beam.visible){const p=beam.geometry.attributes.position;p.setXYZ(0,...h.p);p.setXYZ(1,...s.p);p.needsUpdate=true;}
    }
    extractMesh.visible=world.stage==='EXTRACT';marker.position.set(...objective(world));
    marker.quaternion.copy(camera.getWorldQuaternion(q));marker.scale.setScalar(clamp(V.dist(s.p,objective(world))/380,.85,2.25));marker.visible=world.status==='RUNNING';
    relayMesh.rotation.y=.45+world.time*.012;
    if(world.time-lastHud>.10||lastHud<0){lastHud=world.time;const d=telemetry(world);paintPanel(d);updateHUD(d);}
    if((world.status==='WON'||world.status==='LOST')&&mode==='game'){
      mode='result';$('hud').hidden=true;$('menu').hidden=true;$('result').hidden=renderer.xr.isPresenting;
      $('result-kicker').textContent=world.status==='WON'?'OPERATION COMPLETE':'OPERATION FAILED';
      $('result-title').textContent=world.status==='WON'?'EXTRACTED.':'SIGNAL LOST.';
      $('result-copy').textContent=world.message+'  Hull '+Math.ceil(s.hull)+'% · '+Math.round(world.time)+' sec.';
      paintPanel(telemetry(world));audio.update(0,false);
    }
  }
  function updateHUD(d){
    $('mission').textContent=d.stage==='RECON'?'RECON / INTERCEPT RELAY':'EXTRACT / EXIT CORRIDOR';
    $('range').textContent=Math.round(d.range)+' m';$('bearing-arrow').style.transform='rotate('+(d.bearing*180/Math.PI)+'deg)';
    $('speed').textContent=Math.round(d.speed);for(const k of ['heat','signature','hull']){$(k).textContent=Math.round(d[k])+'%';$(k+'-meter').value=d[k];}
    const a=$('alert');a.className='alert '+(d.danger>.7?'danger':d.danger>.26?'warn':'');a.textContent=d.danger>.7?'TRACKED / EVADE':d.danger>.26?'CONTACT INVESTIGATING':d.masked?'OCCLUDED / COLD':'PASSIVE / LISTENING';
    $('prompt').textContent=world.message;$('systems').textContent='DATA '+Math.round(d.data*100)+'%  ·  RADIATORS '+(d.radiators?'OPEN':'CLOSED')+'  ·  SCAN '+(d.ping>0?d.ping.toFixed(1)+'s':'READY')+'  ·  CONTACTS '+d.contacts.length;
  }
  function paintPanel(d){
    const c=cockpit.canvas.getContext('2d'),W=1024,H=512;
    c.fillStyle='#0a161c';c.fillRect(0,0,W,H);c.strokeStyle='#3a5961';c.lineWidth=2;c.strokeRect(12,12,W-24,H-24);
    const text=(t,x,y,size=25,color='#b2d4d5',align='left')=>{c.font='600 '+size+'px monospace';c.fillStyle=color;c.textAlign=align;c.fillText(t,x,y);};
    const bar=(label,v,x,y,color)=>{text(label,x,y,23);text(Math.round(v)+'%',x+240,y,23,color,'right');c.fillStyle='#293b42';c.fillRect(x,y+13,240,10);c.fillStyle=color;c.fillRect(x,y+13,240*clamp(v/100),10);};
    text('SILENT VECTOR / FLIGHT',35,45,28,'#c6d7d6');text(d.status==='WON'?'EXTRACTED':d.status==='LOST'?'SIGNAL LOST':d.danger>.7?'TRACKED':d.danger>.26?'INVESTIGATE':'LISTENING',990,45,24,d.danger>.6?'#ffa99a':'#a8d8c9','right');
    text(d.stage==='RECON'?'RELAY / DATA':'EXTRACTION',34,91,30,'#e8ba85');text(Math.round(d.range)+' m',34,137,41);text('VEL '+Math.round(d.speed)+' m/s',34,177,26);
    bar('HEAT',d.heat,34,226,d.heat>65?'#e6a066':'#a3cdd1');bar('SIGNATURE',d.signature,34,289,d.signature>55?'#e6a066':'#a3cdd1');bar('HULL',d.hull,34,352,d.hull<45?'#f29589':'#a3cdd1');
    // Planar, relative tactical scope. Targets and passive contacts are not omniscient.
    const cx=527,cy=263,scale=.28,R=137;
    c.strokeStyle='#37565e';for(const radius of [R,R*.66,R*.33]){c.beginPath();c.arc(cx,cy,radius,0,Math.PI*2);c.stroke();}
    c.beginPath();c.moveTo(cx-R,cy);c.lineTo(cx+R,cy);c.moveTo(cx,cy-R);c.lineTo(cx,cy+R);c.stroke();
    function dot(p,color,sz=5,diamond=false){
      const delta=V.sub(p,world.player.p),yaw=world.player.yaw,xx=delta[0]*Math.cos(yaw)+delta[2]*Math.sin(yaw),zz=-delta[0]*Math.sin(yaw)+delta[2]*Math.cos(yaw);
      let x=xx*scale,y=zz*scale,dist=Math.hypot(x,y);if(dist>R-6){x*=((R-6)/dist);y*=((R-6)/dist);}
      c.fillStyle=color;c.beginPath();if(diamond){c.moveTo(cx+x,cy+y-sz);c.lineTo(cx+x+sz,cy+y);c.lineTo(cx+x,cy+y+sz);c.lineTo(cx+x-sz,cy+y);c.closePath();}else c.arc(cx+x,cy+y,sz,0,Math.PI*2);c.fill();
    }
    for(const rock of world.rocks)if(V.dist(rock.p,world.player.p)<550)dot(rock.p,'#49626a',Math.max(2,rock.r*.065));
    for(const h of d.contacts)dot(h.p,'#ed9c81',7,true);
    dot(objective(world),'#e5c095',9,true);c.fillStyle='#d8ebe9';c.beginPath();c.moveTo(cx,cy-9);c.lineTo(cx+6,cy+7);c.lineTo(cx-6,cy+7);c.closePath();c.fill();
    text('TACTICAL / 500m',cx,110,22,'#829da7','center');
    text('DATA',742,104,25);text(Math.round(d.data*100)+'%',742,148,42,'#e8ba85');
    text('RADIATORS',742,211,21);text(d.radiators?'OPEN':'CLOSED',742,242,27,d.radiators?'#e8ba85':'#a5ced0');
    text('ACTIVE SCAN',742,292,21);text(d.ping>0?d.ping.toFixed(1)+' s':'READY',742,323,27);
    text('CONTACTS '+d.contacts.length,742,378,23);text(d.masked?'MASKED':'EXPOSED',742,410,24,d.masked?'#a3d4bb':'#e0b28a');
    c.fillStyle='#243a42';c.fillRect(24,432,976,56);const msg=d.status==='WON'?'MISSION COMPLETE — B/Y RESTART':d.status==='LOST'?'MISSION FAILED — B/Y RESTART':world.message.toUpperCase();text(msg.slice(0,66),38,467,23,d.status==='LOST'?'#ffb1a1':'#c4dcda');
    cockpit.texture.needsUpdate=true;
  }
  function loop(time){
    const dt=last?Math.min(.095,(time-last)/1000):0;last=time;
    if(mode==='game'&&!paused&&world.status==='RUNNING'){
      const input=readInput(dt);acc+=dt;
      pending.yaw+=input.yaw;pending.pitch+=input.pitch;pending.ping ||= input.ping;pending.radiators ||= input.radiators;
      while(acc>=CONFIG.step&&world.status==='RUNNING'){const i={...input,...pending};step(world,i,CONFIG.step);audio.events(world.events);acc-=CONFIG.step;pending={yaw:0,pitch:0,radiators:false,ping:false};}
      audio.update(world.player.throttle,true);
    }else{if(renderer.xr.isPresenting)readInput(dt);audio.update(0,false);}
    updateVisual();renderer.render(scene,camera);
  }
  renderer.setAnimationLoop(loop);
  // Deterministic read-only test hook, enabled explicitly on local/Pages test URLs.
  if(location.hash==='#test')window.SilentVector={getWorld:()=>world,telemetry:()=>telemetry(world),start:resetMission,step:(input,dt=CONFIG.step)=>step(world,input,dt),renderer};
}
