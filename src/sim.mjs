// Silent Vector: deterministic, renderer-independent fixed-step mission simulation.
// Distance in metres, speed in metres/sec, heat/signature as 0..100 units.
import {V,clamp,rng,forward,lineClear,angle} from './math.mjs';
import {newHunter,updateHunter,updateDecoys,launchDecoy} from './hunters.mjs';
import {newSensors,beginSweep,updateSensors,contacts,coverEstimate,SENSOR} from './sensors.mjs';
export {V,clamp,rng,forward,lineClear,contacts};
export const CONFIG=Object.freeze({step:1/60,maxSpeed:95,thrust:21,brake:27,relayRange:110,relaySpeed:22,downloadSeconds:9,extractRange:100,extractSpeed:28,pingCooldown:7,pingDuration:SENSOR.range/SENSOR.waveSpeed});
const patrolA=[[220,24,150],[310,5,-155],[120,-30,-385],[-180,28,-210],[-80,40,95]];
const patrolB=[[-340,85,-490],[110,65,-590],[590,40,-430],[480,25,-180],[-140,50,-260]];
const fixedRocks=[
  {p:[-91,-3,325],r:69},{p:[118,20,120],r:65},{p:[-129,-16,-45],r:88},
  {p:[90,-40,-305],r:70},{p:[285,5,-376],r:72},{p:[385,85,-500],r:58},
  {p:[-245,-48,90],r:70},{p:[-110,65,-435],r:80}
];
export function newWorld(seed=91287){
  const random=rng(seed);
  const p=[-10,0,570], relay=[0,0,-170], extraction=[535,0,-575];
  const rocks=fixedRocks.map(r=>({p:[...r.p],r:r.r}));
  while(rocks.length<52){
    const q=[(random()-.5)*1660,(random()-.5)*550,(random()-.5)*1660-80],r=22+random()*54;
    const routeX=q[2]>-170?0:(-170-q[2])*1.32;
    if(Math.abs(q[0]-routeX)<r+72&&Math.abs(q[1])<r+64)continue;
    if([p,relay,extraction].some(x=>V.dist(x,q)<r+125))continue;
    if(rocks.some(x=>V.dist(x.p,q)<x.r+r+14))continue;
    rocks.push({p:q,r});
  }
  return {seed,time:0,status:'READY',stage:'RECON',message:'Intercept the communications relay. Stay cold and use rock cover.',
    player:{p,v:[0,0,0],yaw:0,pitch:0,heat:12,signature:9,radiators:false,hull:100,
      ping:0,pingCooldown:0,throttle:0,collisionCooldown:0,decoyCharges:2,decoyCooldown:0},
    relay,extraction,rocks,hunters:[newHunter('WARDEN 01',patrolA,0,0),newHunter('WARDEN 02',patrolB,0,1)],sensors:newSensors(),decoys:[],nextDecoy:1,
    data:0,events:[],danger:0,noise:0,noiseOrigin:null};
}
export function objective(w){return w.stage==='RECON'?w.relay:w.extraction;}
export function start(w){if(w.status==='READY')w.status='RUNNING';return w;}
function emit(w,type,extra={}){w.events.push({type,...extra});}
export function step(w,input={},dt=CONFIG.step){
  if(w.status!=='RUNNING')return w;
  dt=clamp(dt,0,.1);w.events=[];w.time+=dt;
  const s=w.player;
  s.yaw=(s.yaw+(input.yaw||0)+Math.PI*3)%(Math.PI*2)-Math.PI;
  s.pitch=clamp(s.pitch+(input.pitch||0),-1.22,1.22);
  if(input.radiators){s.radiators=!s.radiators;emit(w,'radiators',{open:s.radiators});}
  s.pingCooldown=Math.max(0,s.pingCooldown-dt);s.ping=Math.max(0,s.ping-dt);
  w.noise=Math.max(0,w.noise-dt);s.decoyCooldown=Math.max(0,s.decoyCooldown-dt);
  if(input.decoy&&s.decoyCharges>0&&s.decoyCooldown===0){launchDecoy(w);emit(w,'decoy');}
  if(input.ping&&s.pingCooldown===0){
    s.ping=CONFIG.pingDuration;s.pingCooldown=CONFIG.pingCooldown;w.noise=2.4;w.noiseOrigin=[...s.p];s.heat=clamp(s.heat+12,0,100);beginSweep(w);emit(w,'ping');
  }
  const f=forward(s.yaw,s.pitch),right=[Math.cos(s.yaw),0,Math.sin(s.yaw)],up=[0,1,0];
  let a=V.add(V.add(V.mul(f,clamp(input.thrust||0,-1,1)),V.mul(right,clamp(input.strafe||0,-1,1)*.68)),V.mul(up,clamp(input.vertical||0,-1,1)*.68));
  const length=V.len(a);if(length>1)a=V.mul(a,1/length);
  const brake=clamp(input.brake||0);
  const braking=brake>0&&V.len(s.v)>.1;
  if(braking){const dv=Math.min(V.len(s.v),CONFIG.brake*brake*dt);s.v=V.sub(s.v,V.mul(V.norm(s.v),dv));}
  s.v=V.add(s.v,V.mul(a,CONFIG.thrust*dt*(1-brake*.8)));
  if(V.len(s.v)>CONFIG.maxSpeed)s.v=V.mul(V.norm(s.v),CONFIG.maxSpeed);
  s.p=V.add(s.p,V.mul(s.v,dt));s.throttle=Math.max(V.len(a),braking?brake*.72:0);
  s.heat=clamp(s.heat+dt*(s.throttle*13-(s.radiators?8.5:1.65)),0,100);
  s.signature=clamp(5+s.heat*.60+s.throttle*34+(s.radiators?19:0)+(s.ping>0?18:0),0,100);
  s.collisionCooldown=Math.max(0,s.collisionCooldown-dt);
  for(const r of w.rocks){
    const d=V.sub(s.p,r.p),l=V.len(d),min=r.r+2.8;
    if(l<min){
      const n=l>1e-6?V.mul(d,1/l):[0,1,0],impact=Math.max(0,-V.dot(s.v,n));
      s.p=V.add(r.p,V.mul(n,min+.12));s.v=V.add(s.v,V.mul(n,impact*1.45));
      if(s.collisionCooldown===0){s.hull=Math.max(0,s.hull-Math.max(3,impact*.65));s.collisionCooldown=.8;emit(w,'collision');}
    }
  }
  updateDecoys(w,dt);
  for(const h of w.hunters)updateHunter(w,h,dt);
  w.decoys=w.decoys.filter(d=>d.alive);
  updateSensors(w);
  w.danger=Math.max(0,...w.hunters.filter(h=>h.targetId==='player').map(h=>Math.max(h.confidence,h.lock)));
  const target=objective(w),range=V.dist(s.p,target),speed=V.len(s.v);
  if(w.stage==='RECON'){
    if(range<CONFIG.relayRange&&speed<CONFIG.relaySpeed){
      w.data=clamp(w.data+dt/CONFIG.downloadSeconds);w.message='Receiving encrypted reconnaissance data. Hold position.';
      if(w.data>=1){w.stage='EXTRACT';w.message='Data secured. Reach the extraction corridor.';emit(w,'data');}
    }else{
      w.message=range<CONFIG.relayRange?'Reduce velocity to receive data.':'Approach the relay and slow below 22 m/s.';
    }
  }else{
    w.message=range<CONFIG.extractRange?'Slow below 28 m/s to extract.':'Proceed to extraction. Avoid sustained burns in the open.';
    if(range<CONFIG.extractRange&&speed<CONFIG.extractSpeed){w.status='WON';w.message='Extraction complete. Intelligence recovered.';emit(w,'win');}
  }
  if(s.hull<=0){w.status='LOST';w.message='Hull integrity lost. Mission failed.';emit(w,'loss');}
  return w;
}
export function telemetry(w){
  const s=w.player,t=objective(w),delta=V.sub(t,s.p),bearing=Math.atan2(delta[0],-delta[2]);
  return {stage:w.stage,status:w.status,speed:V.len(s.v),range:V.len(delta),bearing:Math.atan2(Math.sin(bearing-s.yaw),Math.cos(bearing-s.yaw)),
    vertical:delta[1],velocity:[...s.v],stoppingDistance:V.dot(s.v,s.v)/(2*CONFIG.brake),heat:s.heat,signature:s.signature,hull:s.hull,data:w.data,danger:w.danger,radiators:s.radiators,ping:s.pingCooldown,
    cover:coverEstimate(w),contacts:contacts(w),sweep:w.sensors.sweep?.active?w.sensors.sweep.front:0,
    decoys:s.decoyCharges,decoyCooldown:s.decoyCooldown,activeDecoys:w.decoys.length};
}
