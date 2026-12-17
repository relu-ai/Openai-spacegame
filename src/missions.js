// Authored operations, original locations and mission parameters. Keep the
// geometry/briefing in one place so adding a scenario doesn't fork flight logic.
import {V,rng,clamp,lineClear} from './math.js';
export const MISSIONS=Object.freeze({
  'black-ice':{
    id:'black-ice',number:'01',name:'Black Ice',
    summary:'Intercept a covert relay in a debris belt. Recover its intelligence and reach extraction without becoming a target.',
    briefing:['Close on the relay. Slow below 22 m/s within 110 m to collect data.','Drift cold. Use rock cover, selective scans and thermal decoys.','Reach the exit corridor below 28 m/s.'],
    start:[-10,0,570],recon:[0,0,-170],reconModel:'relay',reconName:'RELAY',reconRange:110,reconSpeed:22,reconSeconds:9,
    extraction:[535,0,-575],extractRange:100,extractSpeed:28,
    patrols:[
      [[220,24,150],[310,5,-155],[120,-30,-385],[-180,28,-210],[-80,40,95]],
      [[-340,85,-490],[110,65,-590],[590,40,-430],[480,25,-180],[-140,50,-260]]
    ],
    fixedRocks:[
      {p:[-91,-3,325],r:69},{p:[118,20,120],r:65},{p:[-129,-16,-45],r:88},
      {p:[90,-40,-305],r:70},{p:[285,5,-376],r:72},{p:[385,85,-500],r:58},
      {p:[-245,-48,90],r:70},{p:[-110,65,-435],r:80}
    ]
  },
  'ash-ledger':{
    id:'ash-ledger',number:'02',name:'Ash Ledger',
    summary:'A silent cargo carrier holds a record of missing transports. Retrieve its manifest, transmit a copy from a covert optical terminal, then disappear before the wardens close in.',
    briefing:['Approach the abandoned freighter. Within 125 m, below 18 m/s, retrieve its ledger.','Move to the optical terminal. Hold an uninterrupted cold, clear link: within 145 m, below 16 m/s, signature at most 30%.','Once transmission is complete, escape below 28 m/s.'],
    start:[-420,0,535],recon:[-280,25,-95],reconModel:'freight',reconName:'FREIGHTER',reconRange:125,reconSpeed:18,reconSeconds:8,
    uplink:[310,85,-265],uplinkRange:145,uplinkSpeed:16,uplinkSignature:30,uplinkSeconds:8,
    extraction:[575,-25,-620],extractRange:100,extractSpeed:28,
    patrols:[
      [[-90,65,260],[90,90,10],[-205,-155,-255],[-430,35,-265],[-450,-40,160]],
      [[610,35,-390],[425,-60,-125],[145,-40,-450],[270,85,-660],[670,90,-570]]
    ],
    fixedRocks:[
      {p:[-520,25,310],r:69},{p:[-260,-40,245],r:79},{p:[-125,-20,65],r:75},
      {p:[-425,-20,-110],r:70},{p:[-70,-45,-260],r:87},{p:[115,8,-100],r:64},
      {p:[330,-115,-430],r:82},{p:[675,65,-410],r:69},{p:[100,65,-585],r:73},
      {p:[485,-120,-620],r:53}
    ]
  },
  'drift-check':{
    id:'drift-check',number:'00',name:'Drift Check',training:true,rockCount:16,
    summary:'A quiet calibration range. Learn inertial flight, braking, and low-signature operation without hostile patrols.',
    briefing:['Use short thrust bursts, then release. Approach the beacon within 85 m, below 12 m/s.','Fly to the optical terminal. Keep below 12 m/s and 30% signature for five seconds.','Approach the exit gate below 16 m/s. No hostile vessels in this range.'],
    start:[0,0,230],recon:[35,0,-125],reconModel:'relay',reconName:'CAL BEACON',reconRange:85,reconSpeed:12,reconSeconds:4,
    uplink:[260,65,-260],uplinkRange:100,uplinkSpeed:12,uplinkSignature:30,uplinkSeconds:5,
    extraction:[415,0,-465],extractRange:70,extractSpeed:16,
    patrols:[],
    fixedRocks:[
      {p:[-145,-25,20],r:48},{p:[140,-60,80],r:42},{p:[-145,65,-245],r:55},
      {p:[370,-90,-205],r:45},{p:[500,75,-310],r:46}
    ]
  }
});
export function missionById(id){return Object.hasOwn(MISSIONS,id)?MISSIONS[id]:MISSIONS['black-ice'];}
function segmentDistance(p,a,b){
  const d=V.sub(b,a),t=clamp(V.dot(V.sub(p,a),d)/Math.max(1,V.dot(d,d)));
  return V.dist(p,V.add(a,V.mul(d,t)));
}
export function createRocks(mission,seed){
  const random=rng(seed),rocks=mission.fixedRocks.map(r=>({p:[...r.p],r:r.r}));
  const points=[mission.start,mission.recon,...(mission.uplink?[mission.uplink]:[]),mission.extraction];
  // Preserve Black Ice's original seed/layout. New operations reserve broad
  // approach corridors, not a guaranteed safe path from every angle.
  for(let attempt=0;rocks.length<(mission.rockCount??52)&&attempt<20000;attempt++){
    const q=[(random()-.5)*1660,(random()-.5)*550,(random()-.5)*1660-80],r=22+random()*54;
    if(mission.id==='black-ice'){
      const routeX=q[2]>-170?0:(-170-q[2])*1.32;
      if(Math.abs(q[0]-routeX)<r+72&&Math.abs(q[1])<r+64)continue;
    }else if(points.slice(1).some((b,i)=>segmentDistance(q,points[i],b)<r+75))continue;
    if(points.some(x=>V.dist(x,q)<r+125))continue;
    if(rocks.some(x=>V.dist(x.p,q)<x.r+r+14))continue;
    rocks.push({p:q,r});
  }
  return rocks;
}
export function objective(w){return w.stage==='RECON'?w.relay:w.stage==='UPLINK'?w.uplink:w.extraction;}
export function objectiveInfo(w){
  const m=missionById(w.missionId);
  if(w.stage==='RECON')return {name:m.reconName,range:m.reconRange,speed:m.reconSpeed,progress:w.data,label:'DATA'};
  if(w.stage==='UPLINK')return {name:'OPTICAL LINK',range:m.uplinkRange,speed:m.uplinkSpeed,progress:w.transmitted,label:'LINK'};
  return {name:'EXTRACTION',range:m.extractRange,speed:m.extractSpeed,progress:1,label:m.uplink?'LINK':'DATA'};
}
export function updateMission(w,dt){
  const m=missionById(w.missionId),s=w.player,o=objectiveInfo(w),range=V.dist(s.p,objective(w)),speed=V.len(s.v);
  const inRange=range<o.range,slow=speed<o.speed;
  const emit=type=>w.events.push({type});
  if(w.stage==='RECON'){
    if(inRange&&slow){
      w.data=clamp(w.data+dt/m.reconSeconds);w.message='Receiving data. Hold position.';
      if(w.data>=1){w.stage=m.uplink?'UPLINK':'EXTRACT';w.message=m.training?'Calibration data received. Proceed to optical terminal.':m.uplink?'Ledger recovered. Proceed to optical terminal.':'Data secured. Reach extraction.';emit('data');}
    }else if(m.training){
      if(inRange||range<o.range+speed*speed/(2*27)+50)w.message='Brake below 12 m/s and hold near the beacon.';
      else if(speed<5)w.message='Aim at the beacon. Tap thrust to accelerate.';
      else w.message='Release thrust and coast. Speed remains until braking.';
    }else w.message=inRange?'Reduce velocity below '+o.speed+' m/s.':'Approach '+o.name.toLowerCase()+' within '+o.range+' m.';
  }else if(w.stage==='UPLINK'){
    const cold=s.signature<=m.uplinkSignature,clear=lineClear(s.p,w.uplink,w.rocks);
    if(inRange&&slow&&cold&&clear){
      w.transmitted=clamp(w.transmitted+dt/m.uplinkSeconds);w.message='Optical transmission. Hold cold and steady.';
      if(w.transmitted>=1){w.stage='EXTRACT';w.message=m.training?'Cold link verified. Proceed to exit gate.':'Ledger transmitted. Reach extraction.';emit('uplink');}
    }else{
      // This fragile optical transmission needs an uninterrupted connection.
      // A dropped link resets the packet transfer, but not the recovered ledger.
      w.transmitted=0;
      w.message=!inRange?'Approach optical terminal within '+o.range+' m.':!slow?'Slow below '+o.speed+' m/s for optical link.':!clear?'Optical path blocked. Reposition.':'Signature above '+m.uplinkSignature+'%. Coast, close radiators when cool.';
    }
  }else{
    w.message=inRange?'Slow below '+o.speed+' m/s to extract.':'Proceed to extraction. Avoid sustained exposed burns.';
    if(inRange&&slow){w.status='WON';w.message=m.training?'Calibration complete. Cleared for field operations.':m.uplink?'Extraction complete. Ledger delivered.':'Extraction complete. Intelligence recovered.';emit('win');}
  }
}
