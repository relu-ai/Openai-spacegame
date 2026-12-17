// Presentation only: receives telemetry that is already observable by the pilot.
// No simulation, input, targeting or camera logic belongs in this module.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const palette = Object.freeze({
  bg: '#10151a', edge: '#505a61', line: '#303940', amber: '#efaa58',
  ink: '#f1e7d8', steel: '#a7b0b5', dim: '#30393f', red: '#ff695b',
});
const clamp = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const pct = (v) => Math.round(clamp(v) * 100);
const FONT = '"Share Tech Mono",monospace';

// Keep priority predictable; a lost contact never becomes an exact track.
export function instrumentState(s) {
  let alert = 'LISTENING', detail = 'No confirmed warning', severity = 'normal';
  const warning = (a,b) => {alert=a; detail=b; severity='danger';};
  if(s.destroyed) warning('VESSEL LOST','Flight recovery in progress');
  else if(s.blackout) warning('PILOT OVERLOAD','Flight control impaired');
  else if(s.armed) warning('TORPEDO COMMITTED','Seek asteroid cover');
  else if(s.torpedo) warning('INBOUND TORPEDO','Break contact');
  else if(s.collision) warning('COLLISION VECTOR','Change drift or brake');
  else if(s.painted) warning('TARGETING SIGNAL','You are being tracked');
  else if(s.confirmed) {alert='CONTACT IDENTIFIED'; detail='Sensor track available';}
  else if(s.heatContact) {alert='THERMAL CONTACT'; detail='Unidentified heat source';}
  else if(s.heardPulse) {alert='PULSE RECEIVED'; detail='Passive sensor return';}
  else if(s.hull < .3) warning('HULL CRITICAL','Avoid impact');
  const elapsed = Math.max(0, s.scanElapsed);
  const ready = elapsed >= 2.5;
  const drive = pct(s.drive), heat = pct(s.signature), hull = pct(s.hull);
  return {
    alert,detail,severity,drive,heat,hull,
    velocity:Math.max(0,s.velocity||0).toFixed(2),
    motion:s.destroyed?'OFFLINE':s.blackout?'IMPAIRED':s.braking?'BRAKING':drive>0?'THRUST':'DRIFT',
    mode:String(s.mode||'Mixed').toUpperCase(),
    scan:ready?'READY':s.active?'EMITTING':(2.5-elapsed).toFixed(1)+'s',
    scanPct:pct(elapsed/2.5),scanReady:ready,
    thermalHot:heat >= 45, hullHot:hull <= 30
  };
}

function panel(w,h,px,py) {
  const canvas=document.createElement('canvas');canvas.width=px;canvas.height=py;
  const ctx=canvas.getContext('2d'), texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,depthTest:false,toneMapped:false}));
  mesh.renderOrder=20;mesh.visible=false;
  return {mesh,ctx,texture,w:px,h:py};
}
const fill=(g,c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
function txt(g,t,x,y,z,color=palette.ink,align='left') {
  g.font=z+'px '+FONT;g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(t,x,y);
}
function frame(p,warning=false) {
  const {ctx:g,w,h}=p;
  g.clearRect(0,0,w,h);fill(g,'#12181dee',0,0,w,h);fill(g,warning?'#ad6155':palette.edge,0,0,w,3);
  fill(g,palette.edge,0,h-2,w,2);fill(g,palette.edge,0,0,2,h);fill(g,palette.edge,w-2,0,2,h);
  fill(g,warning?palette.red:palette.amber,0,0,132,5);
}
function segments(g,x,y,w,h,amount,hot=false,n=18) {
  const dx=w/n;
  for(let i=0;i<n;i++) fill(g,i<Math.round(amount/100*n)?(hot?palette.red:palette.amber):palette.dim,x+i*dx,y,Math.max(1,dx-4),h);
}
function drawTelemetry(p,s) {
  const {ctx:g,w}=p, warning=s.severity==='danger', c=warning?palette.red:palette.amber;
  frame(p,warning);
  txt(g,'FLIGHT SYSTEMS',26,33,24,palette.steel);
  txt(g,s.mode,480,33,24,palette.amber,'right');
  fill(g,palette.line,26,56,454,2);fill(g,palette.line,510,20,2,276);
  txt(g,s.velocity,26,101,58);
  txt(g,'KM/S',240,103,24,palette.steel);
  txt(g,s.motion,480,105,25,palette.amber,'right');
  for(const [key,value,hot,y] of [['DRIVE',s.drive,false,166],['THERMAL',s.heat,s.thermalHot,217],['HULL',s.hull,s.hullHot,268]]){
    txt(g,key,26,y,24,palette.steel);segments(g,162,y-9,244,18,value,hot);
    txt(g,value+'%',480,y,26,hot?palette.red:palette.ink,'right');
  }
  txt(g,'SENSOR ARRAY / PASSIVE',538,33,24,palette.steel);
  fill(g,palette.line,538,56,w-564,2);
  fill(g,c,540,80,12,12);
  txt(g,s.alert,564,88,31,c);
  txt(g,s.detail,538,136,24,palette.steel);
  txt(g,'ACTIVE PULSE',538,202,24,palette.steel);
  txt(g,s.scan,w-26,202,31,palette.amber,'right');
  segments(g,538,234,w-564,25,s.scanPct,false,20);
  txt(g,'X  SCAN',538,285,23,palette.steel);
  txt(g,'BOTH GRIPS  VIEW',w-26,285,23,palette.steel,'right');
  p.texture.needsUpdate=true;
}
function drawMessage(p,a,b) {
  const {ctx:g,w,h}=p;
  g.clearRect(0,0,w,h);
  if(!a){p.mesh.visible=false;p.texture.needsUpdate=true;return;}
  frame(p);
  // Keep long mode instructions on one line without clipping; the title remains larger.
  const fit=(t,max)=>{g.font=max+'px '+FONT;return Math.min(max,Math.floor(max*(w-64)/Math.max(1,g.measureText(t).width)));};
  txt(g,a.toUpperCase(),w/2,b?49:h/2,fit(a.toUpperCase(),44),palette.ink,'center');
  if(b)txt(g,b,w/2,103,fit(b,30),palette.steel,'center');
  p.texture.needsUpdate=true;
}

// Fixed to the original seat frame, not the head or rotating tactical map.
export function createInstrumentUI(pit) {
  const telemetry=panel(.69,.191,1120,310);
  telemetry.mesh.name='flight-instruments';
  telemetry.mesh.position.set(0,-.43,-.92);
  telemetry.mesh.rotation.x=-.13;
  pit.add(telemetry.mesh);
  const message=panel(.57,.088,960,148);
  message.mesh.name='flight-message';
  message.mesh.position.set(0,.265,-.86);
  message.mesh.rotation.x=.17;
  pit.add(message.mesh);
  const $=id=>document.getElementById(id), text=(id,v)=>{const e=$(id);if(e.textContent!==String(v))e.textContent=v;};
  const meter=(id,value,hot=false)=>{
    const e=$(id);
    e.firstElementChild.style.width=value+'%';
    e.classList.toggle('hot',hot);
  };
  let last='', previous=null, notice=['',''], isXR=false, next=0;
  function messageText(a='',b=''){
    notice=[a,b];
    drawMessage(message,a,b);
    message.mesh.visible=!!a&&isXR;
    $('toast').hidden=!a||isXR;
    text('toast-title',a);text('toast-desc',b);
    $('say').textContent=[a,b].filter(Boolean).join('. ');
  }
  return {
    message:messageText,
    update(now,xr,input) {
      if(xr!==isXR) {
        isXR=xr;last='';next=0;
        telemetry.mesh.visible=xr;message.mesh.visible=xr&&!!notice[0];
        $('toast').hidden=xr||!notice[0];
      }
      if(now<next)return;
      next=now+.12; // CanvasTexture upload and DOM writes are bounded to ~8 Hz.
      const s=instrumentState(input),key=JSON.stringify(s);
      if(key===last)return;
      last=key;previous=s;
      if(xr)drawTelemetry(telemetry,s);
      else {
        text('velocity',s.velocity);text('motion',s.motion);text('flight-mode',s.mode);
        text('drive',s.drive+'%');text('thermal',s.heat+'%');text('hull',s.hull+'%');
        meter('drive-meter',s.drive);meter('thermal-meter',s.heat,s.thermalHot);meter('hull-meter',s.hull,s.hullHot);
        text('alert-state',s.alert);text('alert-detail',s.detail);
        $('sensor').dataset.severity=s.severity;
        text('scan-state',s.scan);meter('scan-meter',s.scanPct);
      }
    },
    state:()=>({...previous,xr:isXR,telemetryVisible:telemetry.mesh.visible,noticeVisible:message.mesh.visible,panelPosition:telemetry.mesh.position.toArray()})
  };
}

// Rugged grip relay housing: six-faced shading is baked into the materials
// rather than needing more real-time lights. Original tracked pose/rays stay unchanged.
const gripMaterial = new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
let gripGeometry;
function gripBody(){
  if(gripGeometry)return gripGeometry;
  const parts=[];
  const box=(w,h,d,x,y,z,colors)=>{
    const base=new T.BoxGeometry(w,h,d),g=base.toNonIndexed();base.dispose();
    g.translate(x,y,z);
    const p=g.attributes.position, rgb=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      const c=new T.Color(Array.isArray(colors)?colors[Math.floor(i/6)]:colors);
      rgb.set([c.r,c.g,c.b],i*3);
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
  };
  box(.036,.035,.092,0,0,-.006,[0x58636a,0x263036,0x899298,0x242d34,0x485158,0x3b444a]);
  box(.030,.027,.027,0,0,-.055,0x738088);
  box(.042,.040,.009,0,0,.033,0x151c21);
  box(.037,.007,.047,0,.020,-.005,0x151c21);
  box(.025,.004,.027,0,.025,-.013,0x738088);
  box(.009,.004,.020,.015,.021,.011,0xefaa58);
  box(.009,.004,.020,-.015,.021,.011,0xefaa58);
  gripGeometry=mergeGeometries(parts,false);for(const p of parts)p.dispose();
  return gripGeometry;
}
export function createGrip(pit) {
  const group=new T.Group();group.name='industrial-grip';group.visible=false;
  group.add(new T.Mesh(gripBody(),gripMaterial));
  const lamp=new T.MeshBasicMaterial({color:0xefaa58,toneMapped:false});
  const status=new T.Mesh(new T.BoxGeometry(.024,.004,.007),lamp);
  status.position.set(0,.028,-.013);group.add(status);
  pit.add(group);
  return {
    update(o) {
      group.visible=!!(o.live&&o.src&&!o.src.hand);
      if(!group.visible)return;
      group.position.copy(o.p);group.quaternion.copy(o.q);
      lamp.color.setHex(o.mode==='view'?0xb3c7cf:o.trig>.05?0xffd294:0x9b6938);
    }
  };
}
