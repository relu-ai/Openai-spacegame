// Patrols operate on noisy observations and bounded predictions rather than
// omniscient position updates. Actual target coordinates are only used by the
// sensor/weapon resolution layer, never as a hidden navigation waypoint.
import {V,clamp,lineClear,approach} from './math.mjs';
const PROBE_INTERVAL=.30;
export function newHunter(name,path,offset,index){
  return {name,index,p:[...path[offset]],v:[0,0,0],path:path.map(v=>[...v]),waypoint:(offset+1)%path.length,
    state:'PATROL',throttle:0,confidence:0,targetId:null,lastKnown:null,knownVelocity:[0,0,0],lastKnownTime:-100,nextProbe:0,
    searchReached:false,searchPhase:index*2.1,shotTimer:0,lock:0,flash:0,fireTarget:null,heardPing:-1};
}
export function launchDecoy(w){
  const s=w.player,side=w.nextDecoy%2?1:-1;
  const lateral=[Math.cos(s.yaw)*side,0,Math.sin(s.yaw)*side];
  const d={id:'decoy-'+w.nextDecoy++,p:V.add(s.p,V.mul(lateral,7)),v:V.add(s.v,V.mul(lateral,13)),age:0,life:19,signature:96,alive:true};
  w.decoys.push(d);s.decoyCharges--;s.decoyCooldown=4;return d;
}
export function updateDecoys(w,dt){
  for(const d of w.decoys){
    d.age+=dt;d.life=Math.max(0,d.life-dt);d.p=V.add(d.p,V.mul(d.v,dt));
    d.signature=clamp(96-d.age*.95,0,100);
    if(d.life<=0||w.rocks.some(r=>V.dist(d.p,r.p)<r.r+1))d.alive=false;
  }
  w.decoys=w.decoys.filter(d=>d.alive);
}
function candidate(h,source,rocks){
  const distance=V.dist(h.p,source.p),range=95+source.signature*4.8;
  if(distance>=range||!lineClear(h.p,source.p,rocks))return null;
  const strength=clamp(1-distance/range);
  // Retention makes a tracked vessel harder to distract if still burning hot.
  return {source,distance,strength,score:strength+(source.id===h.targetId ? .11 : 0)};
}
function estimate(h,obs,t){
  const {source,strength}=obs,phase=t*2.7+h.index*3.2;
  const error=1.5+(1-strength)*10;
  const measured=V.add(source.p,[Math.sin(phase)*error,Math.cos(phase*.87)*error*.7,Math.sin(phase*1.3)*error]);
  if(h.lastKnown&&h.targetId===source.id&&h.lastKnownTime>-50){
    const dt=Math.max(.20,t-h.lastKnownTime);
    let velocity=V.mul(V.sub(measured,h.lastKnown),1/dt);
    if(V.len(velocity)>110)velocity=V.mul(V.norm(velocity),110);
    h.knownVelocity=V.add(V.mul(h.knownVelocity,.65),V.mul(velocity,.35));
  }else h.knownVelocity=[0,0,0];
  h.lastKnown=measured;h.lastKnownTime=t;h.searchReached=false;
}
function selectTarget(h,id){
  if(id!==h.targetId){
    h.confidence=Math.min(h.confidence,.25);h.lock=0;h.targetId=id;h.lastKnown=null;h.knownVelocity=[0,0,0];h.lastKnownTime=-100;h.searchReached=false;
  }
}
function avoid(h,target,rocks){
  let dir=V.norm(V.sub(target,h.p));
  const speed=V.len(h.v);
  // A speed-dependent look-ahead prevents high-speed pursuers cutting corners.
  const look=66+speed*1.8;
  for(const r of rocks){
    const rel=V.sub(r.p,h.p),dist=V.len(rel),ahead=V.dot(rel,dir),clearance=r.r+16;
    if(ahead>0&&ahead<r.r+look&&dist<r.r+look&&V.dist(V.mul(dir,ahead),rel)<clearance){
      const side=V.norm(V.sub(rel,V.mul(dir,ahead)));
      const fallback=Math.abs(dir[1])<.9?[0,1,0]:[1,0,0];
      dir=V.norm(V.sub(dir,V.mul(V.len(side)>.1?side:fallback,1.50)));
    }
    if(dist<clearance+14&&dist>.01)dir=V.norm(V.sub(dir,V.mul(V.norm(rel),clamp((clearance+14-dist)/22,0,1)*1.6)));
  }
  return dir;
}
function keepOutside(h,rocks){
  for(const r of rocks){
    const d=V.sub(h.p,r.p),distance=V.len(d),limit=r.r+7;
    if(distance>=limit)continue;
    const n=distance>.01?V.mul(d,1/distance):[0,1,0];
    h.p=V.add(r.p,V.mul(n,limit+.1));
    const impact=V.dot(h.v,n);if(impact<0)h.v=V.sub(h.v,V.mul(n,impact));
  }
}
export function updateHunter(w,h,dt){
  const player={...w.player,id:'player'};
  const observations=[player,...w.decoys.filter(d=>d.alive)].map(s=>candidate(h,s,w.rocks)).filter(Boolean);
  // Select a new contact only at discrete sensor probes. The weapon gate can
  // drop instantly when the line of sight closes.
  let obs=observations.find(o=>o.source.id===h.targetId);
  const probe=w.time>=h.nextProbe;
  if(probe){
    h.nextProbe=w.time+PROBE_INTERVAL;
    const best=observations.reduce((a,b)=>!a||b.score>a.score?b:a,null);
    if(best){
      selectTarget(h,best.source.id);obs=best;estimate(h,obs,w.time);
    }else obs=null;
  }
  const pingRange=w.noiseOrigin?(lineClear(h.p,w.noiseOrigin,w.rocks)?880:560):0;
  const pingHeard=w.noise>0&&pingRange>0&&V.dist(h.p,w.noiseOrigin)<pingRange;
  if(obs){
    h.confidence=clamp(h.confidence+dt*(.17+obs.strength*.55));
  }else if(pingHeard&&(h.targetId==='player'||h.targetId===null)){
    if(probe&&w.sensors.sweep&&h.heardPing!==w.sensors.sweep.start){
      selectTarget(h,'player');h.heardPing=w.sensors.sweep.start;
      const error=pingRange===880?18:55,phase=h.index*2.7+w.time;
      h.lastKnown=V.add(w.noiseOrigin,[Math.sin(phase)*error,Math.cos(phase)*error*.35,Math.cos(phase*1.3)*error]);
      h.lastKnownTime=w.time;h.knownVelocity=[0,0,0];h.searchReached=false;
    }
    h.confidence=clamp(h.confidence+dt*.31,0,.68);
  }else h.confidence=clamp(h.confidence-dt*(h.state==='TRACK'?.11:.053));
  const age=w.time-h.lastKnownTime,prior=h.state;
  if(obs&&h.confidence>.72)h.state='TRACK';
  else if(h.lastKnown&&(obs||pingHeard))h.state='INVESTIGATE';
  else if(h.lastKnown&&h.confidence>.07&&age<22)h.state='SEARCH';
  else{h.state='PATROL';h.lastKnown=null;h.targetId=null;h.knownVelocity=[0,0,0];}
  if(prior!==h.state&&h.state==='TRACK'&&h.targetId==='player')w.events.push({type:'lock',name:h.name,bearing:Math.atan2(h.p[0]-w.player.p[0],w.player.p[2]-h.p[2])});
  if(prior==='TRACK'&&h.state!=='TRACK'&&h.targetId==='player')w.events.push({type:'lockLost',name:h.name});
  let target=h.path[h.waypoint];
  if(h.lastKnown&&h.state!=='PATROL'){
    const predicted=V.add(h.lastKnown,V.mul(h.knownVelocity,Math.min(Math.max(age,0),3.4)));
    target=predicted;
    if(h.state==='SEARCH'){
      if(V.dist(h.p,predicted)<62)h.searchReached=true;
      if(h.searchReached){
        h.searchPhase+=dt*.28;
        const radius=Math.min(170,55+age*5);
        target=V.add(predicted,[Math.cos(h.searchPhase)*radius,Math.sin(h.searchPhase*.61)*radius*.45,Math.sin(h.searchPhase)*radius]);
      }
    }
    if(h.state==='TRACK'&&V.dist(h.p,predicted)<112)target=V.add(h.p,V.mul(V.norm(V.sub(h.p,predicted)),70));
  }else if(V.dist(h.p,target)<35){h.waypoint=(h.waypoint+1)%h.path.length;target=h.path[h.waypoint];}
  const speed=h.state==='TRACK'?50:h.state==='INVESTIGATE'?29:h.state==='SEARCH'?25:19;
  const desired=V.mul(avoid(h,target,w.rocks),speed);
  const nextV=approach(h.v,desired,dt*9);h.throttle=dt>0?clamp(V.dist(nextV,h.v)/(dt*9)):0;h.v=nextV;h.p=V.add(h.p,V.mul(h.v,dt));keepOutside(h,w.rocks);
  h.shotTimer=Math.max(0,h.shotTimer-dt);h.flash=Math.max(0,h.flash-dt);
  const direct=obs&&h.targetId===obs.source.id&&lineClear(h.p,obs.source.p,w.rocks)&&V.dist(h.p,obs.source.p)<245;
  if(h.state==='TRACK'&&direct)h.lock=clamp(h.lock+dt*.40);
  else h.lock=clamp(h.lock-dt*.70);
  if(h.lock>=1&&h.shotTimer===0&&direct){
    h.shotTimer=1.85;h.flash=.17;h.fireTarget=[...obs.source.p];
    if(obs.source.id==='player'){w.player.hull=Math.max(0,w.player.hull-16);const d=V.sub(h.p,w.player.p);w.events.push({type:'hit',name:h.name,bearing:Math.atan2(d[0],-d[2]),elevation:Math.atan2(d[1],Math.hypot(d[0],d[2]))});}
    else {obs.source.alive=false;h.confidence*=.45;h.lock=0;w.events.push({type:'decoyHit',name:h.name});}
  }
}
