// GPU-independent desktop fallback. This is a sensor display, not a second
// simulation: inertial flight, mission rules, hunters and fog of war are shared.
import {V,CONFIG,newWorld,start,step,objective,telemetry,clamp} from './sim.js';
import {missionById} from './missions.js';
import {AudioSystem} from './audio.js';
import {navigationReadout} from './flight-deck.js';

export function scopeProjection(point,player,cx,cy,radius,maxRange=720,edge=false){
  const d=V.sub(point,player.p),c=Math.cos(player.yaw),s=Math.sin(player.yaw);
  let x=(d[0]*c+d[2]*s)*radius/maxRange,y=(-d[0]*s+d[2]*c)*radius/maxRange;
  const distance=Math.hypot(x,y);
  if(edge&&distance>radius-9){const scale=(radius-9)/distance;x*=scale;y*=scale;}
  return {x:cx+x,y:cy+y,vertical:d[1],distance};
}
const $=id=>document.getElementById(id);
export function bootTactical(reason){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  if(!c)throw new Error('Canvas 2D is also unavailable.');
  canvas.setAttribute('aria-label','Tactical spaceflight sensor display');
  $('viewport').replaceChildren(canvas);
  const audio=new AudioSystem(),picker=$('mission-select');
  let world=newWorld(91287,picker.value),mode='menu',paused=false,width=0,height=0,held=new Set(),drag=false,mouseDX=0,mouseDY=0,last=0,acc=0,lastHUD=-1;
  let pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};
  const clear=()=>{held.clear();drag=false;mouseDX=mouseDY=0;pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};acc=0;last=0;};
  function resize(){
    width=innerWidth;height=innerHeight;const dpr=Math.min(devicePixelRatio||1,1.5);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);c.setTransform(dpr,0,0,dpr,0,0);
  }
  resize();addEventListener('resize',resize);
  function briefing(){
    const m=missionById(world.missionId);picker.value=m.id;$('briefing-kicker').textContent='OPERATION '+m.number+' / '+m.name.toUpperCase();
    $('briefing-copy').textContent=m.summary;$('briefing-steps').replaceChildren(...m.briefing.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
  }
  function choose(id=world.missionId){
    world=newWorld(91287,id);mode='menu';paused=false;clear();lastHUD=-1;briefing();
    picker.disabled=false;$('menu').hidden=false;$('hud').hidden=true;$('result').hidden=true;$('abort').hidden=true;$('play').textContent='BEGIN TACTICAL MISSION';
  }
  function begin(id=world.missionId){
    world=start(newWorld(91287,id));mode='game';paused=false;clear();lastHUD=-1;briefing();picker.disabled=true;
    $('menu').hidden=true;$('hud').hidden=false;$('result').hidden=true;$('abort').hidden=true;audio.start();updateHUD(telemetry(world));
  }
  function pause(){
    if(mode!=='game'||world.status!=='RUNNING')return;
    paused=!paused;clear();$('menu').hidden=!paused;$('hud').hidden=paused;$('abort').hidden=!paused;
    $('play').textContent=paused?'RESUME MISSION':'BEGIN TACTICAL MISSION';
  }
  picker.addEventListener('change',()=>{if(mode==='menu')choose(picker.value);});
  $('play').addEventListener('click',()=>{if(paused)pause();else begin(picker.value);});
  $('pause').addEventListener('click',pause);$('abort').addEventListener('click',()=>choose());$('restart').addEventListener('click',()=>begin());$('mission-menu').addEventListener('click',()=>choose());
  $('vr').disabled=true;$('vr').textContent='VR REQUIRES WEBGL';$('play').disabled=false;
  $('loading').textContent='TACTICAL MODE / '+reason+' / Same mission physics. VR requires WebGL2.';
  briefing();$('play').textContent='BEGIN TACTICAL MISSION';
  addEventListener('keydown',e=>{
    if(e.code==='Escape'&&mode==='game'){if(!e.repeat)pause();return;}
    if(mode!=='game'||paused||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName??''))return;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    held.add(e.code);if(e.repeat)return;
    if(e.code==='KeyQ')pending.radiators=true;if(e.code==='KeyE')pending.ping=true;if(e.code==='KeyC')pending.decoy=true;
  });
  addEventListener('keyup',e=>held.delete(e.code));
  addEventListener('blur',()=>{if(mode==='game'&&!paused)pause();else clear();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='game'&&!paused)pause();});
  canvas.addEventListener('pointerdown',e=>{if(mode==='game'&&!paused){drag=true;canvas.setPointerCapture(e.pointerId);}});
  canvas.addEventListener('pointermove',e=>{if(drag){mouseDX+=e.movementX;mouseDY+=e.movementY;}});
  canvas.addEventListener('pointerup',()=>drag=false);canvas.addEventListener('pointercancel',()=>drag=false);
  function controls(dt){
    const key=(a,b)=>Number(held.has(a))-Number(held.has(b));
    pending.yaw+=dt*1.04*key('ArrowRight','ArrowLeft')+mouseDX*.0025;
    pending.pitch+=dt*.9*key('ArrowUp','ArrowDown')-mouseDY*.0025;
    mouseDX=mouseDY=0;
    return {thrust:key('KeyW','KeyS'),strafe:key('KeyD','KeyA'),vertical:key('KeyR','KeyF'),brake:Number(held.has('Space'))};
  }
  function updateHUD(d){
    $('mission').textContent=missionById(d.missionId).name.toUpperCase()+' / '+d.stage+' · '+d.objective.name;
    $('range').textContent=Math.round(d.range)+' m / '+Math.round(d.closingSpeed)+' m/s closing / '+(d.vertical>=0?'+':'')+Math.round(d.vertical)+' m Y';
    $('bearing-arrow').style.transform='rotate('+d.bearing*180/Math.PI+'deg)';$('speed').textContent=Math.round(d.speed);
    for(const k of ['heat','signature','hull']){$(k).textContent=Math.round(d[k])+'%';$(k+'-meter').value=d[k];}
    const a=$('alert');a.className='alert '+(d.danger>.7?'danger':d.danger>.26?'warn':'');a.textContent=missionById(d.missionId).training?'CALIBRATION RANGE':d.danger>.7?'TRACKED / EVADE':d.danger>.26?'CONTACT INVESTIGATING':d.cover==='MASKED'?'CONTACT MASKED':'PASSIVE / LISTENING';
    const hazard=$('collision-warning');hazard.hidden=!d.collision;hazard.textContent=d.collision?(d.collision.urgent?'BRAKE / ':'DRIFT PATH / ')+'ROCK IMPACT IN '+d.collision.seconds.toFixed(1)+'s':'';
    $('prompt').textContent=world.message;$('systems').textContent=d.objective.label+' '+Math.round(d.objective.progress*100)+'% · RADIATORS '+(d.radiators?'OPEN':'CLOSED')+' · SCAN '+(d.ping>0?d.ping.toFixed(1)+'s':'READY')+' · DECOYS '+d.decoys+' · STOP '+Math.round(d.stoppingDistance)+' m';
  }
  function result(d){
    mode='result';clear();$('hud').hidden=true;$('menu').hidden=true;$('result').hidden=false;
    $('result-kicker').textContent=d.status==='WON'?'OPERATION COMPLETE':'OPERATION FAILED';$('result-title').textContent=d.status==='WON'?'EXTRACTED.':'SIGNAL LOST.';
    $('result-copy').textContent=world.message+' Hull '+Math.ceil(d.hull)+'% · '+Math.round(world.time)+' sec.';
    const entries=[['Hull remaining',Math.ceil(d.hull)+'%'],['Peak signature',Math.round(d.stats.peakSignature)+'%'],['Tracked',d.stats.trackedSeconds.toFixed(1)+' s'],['Active scans',d.stats.scans],['Decoys used',d.stats.decoys],['Collisions / hits',d.stats.collisions+' / '+d.stats.hits]];
    $('debrief').replaceChildren(...entries.map(([label,value])=>{const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;div.append(dt,dd);return div;}));
  }
  function paint(d){
    const cx=mode==='menu'&&width>800?width*.73:width*.50,cy=height*.49,R=Math.max(50,Math.min(width*(mode==='menu'&&width>800?.25:.43),height*.35));
    const project=(p,edge=false)=>scopeProjection(p,world.player,cx,cy,R,720,edge);
    c.fillStyle='#080e14';c.fillRect(0,0,width,height);
    const text=(s,x,y,size=12,color='#a6c1c4',align='left')=>{c.fillStyle=color;c.font='600 '+size+'px monospace';c.textAlign=align;c.fillText(s,x,y);};
    c.strokeStyle='#2e4952';c.lineWidth=1;
    for(const fraction of [.25,.5,.75,1]){c.beginPath();c.arc(cx,cy,R*fraction,0,Math.PI*2);c.stroke();text(Math.round(720*fraction)+'m',cx+8,cy-R*fraction+14,10,'#57737a');}
    c.beginPath();c.moveTo(cx-R,cy);c.lineTo(cx+R,cy);c.moveTo(cx,cy-R);c.lineTo(cx,cy+R);c.stroke();
    text('TACTICAL SENSOR SCOPE / 720 m',cx,cy-R-18,13,'#a6c1c4','center');
    const n=navigationReadout(d);text(n.heading+' · '+n.altitude,cx,cy+R+23,14,'#e6bb8b','center');
    c.save();c.beginPath();c.arc(cx,cy,R,0,Math.PI*2);c.clip();
    for(const rock of world.rocks){
      const p=project(rock.p);if(p.distance>R+rock.r*R/720)continue;
      c.fillStyle=Math.abs(p.vertical)>rock.r+30?'#23343c':'#40515a';c.strokeStyle='#64767c';
      c.beginPath();c.arc(p.x,p.y,Math.max(2,rock.r*R/720),0,Math.PI*2);c.fill();c.stroke();
    }
    if(d.sweep>0){c.strokeStyle='#89c4c7';c.lineWidth=2;c.beginPath();c.arc(cx,cy,d.sweep*R/720,0,Math.PI*2);c.stroke();}
    function diamond(p,color,filled=false,size=7){
      c.fillStyle=color;c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.moveTo(p.x,p.y-size);c.lineTo(p.x+size,p.y);c.lineTo(p.x,p.y+size);c.lineTo(p.x-size,p.y);c.closePath();filled?c.fill():c.stroke();
    }
    // Only actual sensor observations are plotted; live hunter positions are
    // deliberately not available to this renderer.
    for(const h of d.contacts){
      if(h.p){const p=project(h.p,true);c.strokeStyle='#b98a70';c.setLineDash([4,4]);c.beginPath();c.arc(p.x,p.y,Math.max(5,Math.min(70,h.uncertainty*R/720)),0,Math.PI*2);c.stroke();c.setLineDash([]);diamond(p,'#e6a38a',h.kind==='FIX');}
      if(h.bearing!==null){
        const angle=h.bearing-world.player.yaw-Math.PI/2;c.strokeStyle='#e7ac8d';c.lineWidth=3;c.beginPath();c.arc(cx,cy,R-5,angle-.12,angle+.12);c.stroke();
      }
    }
    for(const decoy of world.decoys)diamond(project(decoy.p,true),'#8cb8e6',false,5);
    diamond(project(objective(world),true),'#ebc18c',true,9);
    const drift=project(V.add(world.player.p,V.mul(d.velocity,3)),true);c.strokeStyle='#8dccd2';c.lineWidth=2;c.beginPath();c.moveTo(cx,cy);c.lineTo(drift.x,drift.y);c.stroke();
    c.fillStyle='#d0e1df';c.beginPath();c.moveTo(cx,cy-9);c.lineTo(cx+6,cy+7);c.lineTo(cx-6,cy+7);c.closePath();c.fill();
    c.restore();
    text('◇ CONTACT FIX  ·  ARC PASSIVE BEARING  ·  ◆ OBJECTIVE',cx,cy+R+43,Math.max(9,Math.min(12,width/90)),'#8cabb1','center');
    if(mode==='game'&&!paused){
      text('TACTICAL MODE / NO 3D CONTEXT',width-20,height*.14,12,'#96b4b8','right');
      text('PITCH '+Math.round(world.player.pitch*180/Math.PI)+'°',width-20,height*.14+20,12,'#96b4b8','right');
    }
  }
  let d=telemetry(world);
  function loop(time){
    const dt=last?Math.min(.095,(time-last)/1000):0;last=time;
    if(mode==='game'&&!paused&&world.status==='RUNNING'){
      const input=controls(dt);acc+=dt;
      while(acc>=CONFIG.step&&world.status==='RUNNING'){step(world,{...input,...pending});audio.events(world.events);acc-=CONFIG.step;pending={yaw:0,pitch:0,radiators:false,ping:false,decoy:false};}
      audio.update(world.player.throttle,true,world.danger,world.player.radiators);
    }else audio.update(0,false);
    if(lastHUD<0||world.time-lastHUD>.10||mode==='game'&&world.status!=='RUNNING'){d=telemetry(world);lastHUD=world.time;updateHUD(d);}
    if(mode==='game'&&world.status!=='RUNNING')result(d);
    paint(d);requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  if(location.hash==='#test')window.SilentVector={getWorld:()=>world,telemetry:()=>telemetry(world),viewState:()=>({mode,paused,immersive:false,tactical:true}),start:begin,step:(input,dt=CONFIG.step)=>step(world,input,dt),renderer:null};
}
