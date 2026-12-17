export class AudioSystem {
  constructor(){this.ctx=null;this.hum=null;this.gain=null;}
  start(){try{if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;this.ctx=new C();const hum=this.ctx.createOscillator(),gain=this.ctx.createGain();hum.type='triangle';hum.frequency.value=39;gain.gain.value=0;hum.connect(gain);gain.connect(this.ctx.destination);hum.start();this.hum=hum;this.gain=gain;}this.ctx.resume();}catch{}}
  update(throttle,active){if(!this.ctx)return;const t=this.ctx.currentTime;this.hum.frequency.setTargetAtTime(34+throttle*58,t,.09);this.gain.gain.setTargetAtTime(active?.012+throttle*.058:0,t,.14);}
  tone(freq=420,end=200,duration=.25,volume=.035,pan=0){if(!this.ctx||this.ctx.state!=='running')return;const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,end),t+duration);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);if(this.ctx.createStereoPanner){const p=this.ctx.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(this.ctx.destination);}else g.connect(this.ctx.destination);o.start(t);o.stop(t+duration+.01);}
  events(events,yaw=0){for(const e of events){
    const pan=Number.isFinite(e.bearing)?Math.sin(e.bearing-yaw):0;
    if(e.type==='ping')this.tone(700,190,1,.055);
    if(e.type==='contact')this.tone(260,290,.16,.026,pan);
    if(e.type==='echo')this.tone(540,760,.19,.034,pan);
    if(e.type==='lock')this.tone(280,480,.55,.05,pan);
    if(e.type==='lockLost')this.tone(360,220,.35,.035);
    if(e.type==='decoy')this.tone(185,340,.23,.035);
    if(e.type==='decoyHit')this.tone(80,45,.36,.055);
    if(e.type==='hit'||e.type==='collision')this.tone(90,34,.46,.10);
    if(e.type==='data'||e.type==='win')this.tone(450,900,.65,.05);
    if(e.type==='loss')this.tone(150,50,1.2,.06);
  }}
}
