// Silent Vector: deterministic, renderer-independent fixed-step mission simulation.
// Distance in metres, speed in metres/sec, heat/signature as 0..100 units.
import {V,clamp,rng,forward,lineClear} from './math.mjs';
import {newHunter,updateHunter,updateDecoys,launchDecoy} from './hunters.mjs';
import {missionById,createRocks,objective,objectiveInfo,updateMission} from './missions.mjs';
import {newSensors,beginSweep,updateSensors,contacts,coverEstimate,SENSOR} from './sensors.mjs';
export {V,clamp,rng,forward,lineClear,contacts};
export const CONFIG=Object.freeze({step:1/60,maxSpeed:95,thrust:21,brake:27,pingCooldown:7,pingDuration:SENSOR.range/SENSOR.waveSpeed});
export function newWorld(seed=91287,missionId='black-ice'){
  const m=missionById(missionId),rocks=createRocks(m,seed);
  return {seed,missionId:m.id,time:0,status:'READY',stage:'RECON',message:m.briefing[0],
    player:{p:[...m.start],v:[0,0,0],yaw:0,pitch:0,heat:12,signature:9,radiators:false,hull:100,
      ping:0,pingCooldown:0,throttle:0,collisionCooldown:0,decoyCharges:2,decoyCooldown:0},
    relay:[...m.recon],uplink:m.uplink?[...m.uplink]:null,extraction:[...m.extraction],rocks,
    hunters:m.patrols.map((path,i)=>newHunter('WARDEN 0'+(i+1),path,0,i)),sensors:newSensors(),decoys:[],nextDecoy:1,
    data:0,transmitted:0,events:[],danger:0,noise:0,noiseOrigin:null,
    stats:{peakSignature:9,peakHeat:12,trackedSeconds:0,scans:0,decoys:0,collisions:0,hits:0}};
}
export {objective};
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
  // Hull failure takes precedence over arriving at the exit on the same tick.
  if(s.hull<=0){w.status='LOST';w.message='Hull integrity lost. Mission failed.';emit(w,'loss');}
  else updateMission(w,dt);
  const stats=w.stats;
  stats.peakSignature=Math.max(stats.peakSignature,s.signature);stats.peakHeat=Math.max(stats.peakHeat,s.heat);
  if(w.hunters.some(h=>h.state==='TRACK'&&h.targetId==='player'))stats.trackedSeconds+=dt;
  for(const e of w.events){
    const key={ping:'scans',decoy:'decoys',collision:'collisions',hit:'hits'}[e.type];
    if(key)stats[key]++;
  }
  return w;
}
// Sweep the hull along its actual velocity vector (not its nose). The warning
// assumes no further thrust; a miss does not imply the future route is safe.
export function collisionForecast(w,horizon=12){
  const s=w.player,speed=V.len(s.v);
  if(speed<.5)return null;
  const dir=V.mul(s.v,1/speed);
  let near=null;
  for(const rock of w.rocks){
    const delta=V.sub(rock.p,s.p),along=V.dot(delta,dir),radius=rock.r+2.8;
    if(along<=0||along-radius>speed*horizon)continue;
    const perpendicular2=Math.max(0,V.dot(delta,delta)-along*along);
    if(perpendicular2>radius*radius)continue;
    const distance=Math.max(0,along-Math.sqrt(radius*radius-perpendicular2));
    if(distance>speed*horizon||near&&distance>=near.distance)continue;
    near={distance,seconds:distance/speed,urgent:distance<=speed*speed/(2*CONFIG.brake)+speed*1.5};
  }
  return near;
}
export function telemetry(w){
  const s=w.player,t=objective(w),delta=V.sub(t,s.p),bearing=Math.atan2(delta[0],-delta[2]);
  return {missionId:w.missionId,objective:objectiveInfo(w),stage:w.stage,status:w.status,speed:V.len(s.v),range:V.len(delta),bearing:Math.atan2(Math.sin(bearing-s.yaw),Math.cos(bearing-s.yaw)),
    vertical:delta[1],closingSpeed:V.dot(s.v,V.norm(delta)),velocity:[...s.v],stoppingDistance:V.dot(s.v,s.v)/(2*CONFIG.brake),heat:s.heat,signature:s.signature,hull:s.hull,data:w.data,danger:w.danger,radiators:s.radiators,ping:s.pingCooldown,
    cover:coverEstimate(w),contacts:contacts(w),sweep:w.sensors.sweep?.active?w.sensors.sweep.front:0,
    collision:collisionForecast(w),stats:{...w.stats},decoys:s.decoyCharges,decoyCooldown:s.decoyCooldown,activeDecoys:w.decoys.length};
}
