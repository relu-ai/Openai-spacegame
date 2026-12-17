// Player-facing instruments: passive reception has bearing but no range;
// active echoes are finite-range, line-of-sight snapshots, never live GPS.
import {V,clamp,lineClear,angle,forward} from './math.mjs';
export const SENSOR=Object.freeze({range:720,waveSpeed:400,passiveInterval:.30,passiveMemory:1.45,fixFresh:2.5,fixMemory:12});
export const newSensors=()=>({tracks:{},nextPassive:0,sweep:null});
export function beginSweep(w){
  w.sensors.sweep={origin:[...w.player.p],start:w.time,front:0,active:true,seen:new Set()};
}
function getTrack(w,h){
  return w.sensors.tracks[h.name]??={id:h.name,passive:null,fix:null};
}
export function hunterEmission(h){
  return h.state==='TRACK'?82:h.state==='INVESTIGATE'?60:h.state==='SEARCH'?66:42;
}
function bearingMeasurement(origin,target,strength,phase){
  const d=V.sub(target,origin);
  const error=(1-strength)*.09+.012;
  return {bearing:angle(Math.atan2(d[0],-d[2])+Math.sin(phase)*error),
    elevation:clamp(Math.atan2(d[1],Math.hypot(d[0],d[2]))+Math.cos(phase*1.7)*error,-Math.PI/2,Math.PI/2)};
}
export function updateSensors(w){
  const sys=w.sensors,s=w.player;
  if(w.time>=sys.nextPassive){
    sys.nextPassive=w.time+SENSOR.passiveInterval;
    for(const [i,h] of w.hunters.entries()){
      const dist=V.dist(s.p,h.p),range=180+hunterEmission(h)*4.6;
      if(dist>range||!lineClear(s.p,h.p,w.rocks))continue;
      const strength=clamp(1-dist/range),phase=w.time*1.9+i*4.1;
      const t=getTrack(w,h);
      const measured=bearingMeasurement(s.p,h.p,strength,phase);
      if(!t.passive||w.time-t.passive.time>SENSOR.passiveMemory)
        w.events.push({type:'contact',bearing:measured.bearing,elevation:measured.elevation});
      t.passive={...measured,strength,time:w.time};
    }
  }
  const sweep=sys.sweep;
  if(sweep?.active){
    const progress=(w.time-sweep.start)*SENSOR.waveSpeed;
    sweep.front=Math.min(SENSOR.range,progress);
    for(const [i,h] of w.hunters.entries()){
      if(sweep.seen.has(h.name))continue;
      const distance=V.dist(sweep.origin,h.p);
      if(distance>sweep.front)continue;
      sweep.seen.add(h.name);
      if(!lineClear(sweep.origin,h.p,w.rocks))continue;
      // Measurement error remains bounded and deterministic; no exact position.
      const uncertainty=3+distance*.012,phase=w.time*2.3+i*4.6;
      const p=V.add(h.p,[Math.sin(phase)*uncertainty,Math.cos(phase*.7)*uncertainty*.65,Math.sin(phase*1.3)*uncertainty]);
      const t=getTrack(w,h);
      t.fix={p,time:w.time,uncertainty:uncertainty*1.6};
      const d=V.sub(p,s.p);w.events.push({type:'echo',bearing:Math.atan2(d[0],-d[2]),elevation:Math.atan2(d[1],Math.hypot(d[0],d[2]))});
    }
    if(progress>=SENSOR.range)sweep.active=false;
  }
  for(const [id,t] of Object.entries(sys.tracks)){
    if(t.passive&&w.time-t.passive.time>SENSOR.passiveMemory)t.passive=null;
    if(t.fix&&w.time-t.fix.time>SENSOR.fixMemory)t.fix=null;
    if(!t.passive&&!t.fix)delete sys.tracks[id];
  }
}
export function contacts(w){
  return Object.values(w.sensors.tracks).map(t=>{
    const p=t.passive,fix=t.fix,age=fix?w.time-fix.time:p?w.time-p.time:0;
    // A stale fix is deliberately left at its measured position. Do not
    // silently move it with the real enemy. Fresh passive bearing is separate.
    return {id:t.id,kind:fix?(age<=SENSOR.fixFresh?'FIX':'STALE'):'BEARING',
      age, p:fix?[...fix.p]:null,range:fix?V.dist(w.player.p,fix.p):null,
      uncertainty:fix?fix.uncertainty+age*19:null,
      bearing:p?.bearing??null,elevation:p?.elevation??null,strength:p?.strength??null};
  });
}
export function coverEstimate(w){
  // Estimate line of sight against available observations, never unseen AI.
  const tracks=contacts(w);
  const estimated=tracks.map(t=>{
    if(t.bearing!==null)return V.add(w.player.p,V.mul(forward(t.bearing,t.elevation),t.range??SENSOR.range));
    return t.p;
  }).filter(Boolean);
  if(!estimated.length)return 'UNKNOWN';
  const blocked=estimated.filter(p=>!lineClear(w.player.p,p,w.rocks)).length;
  return blocked===estimated.length?'MASKED':blocked>0?'PARTIAL':'OPEN';
}
