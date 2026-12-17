// All sounds are synthesised: inside-cockpit propulsion, instrument tones and
// virtual direction cues (not literal sound propagation through vacuum).
export function cueDirection(bearing,elevation=0){
  return [Math.sin(bearing)*Math.cos(elevation),Math.sin(elevation),-Math.cos(bearing)*Math.cos(elevation)];
}
export class AudioSystem {
  constructor(){this.ctx=null;this.hum=null;this.gain=null;this.noiseGain=null;this.master=null;this.forward=[0,0,-1];this.up=[0,1,0];this.warningAt=0;}
  start(){
    try{
      if(!this.ctx){
        const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
        const ctx=this.ctx=new C(),master=ctx.createGain();master.gain.value=.68;this.master=master;
        const compressor=ctx.createDynamicsCompressor();master.connect(compressor);compressor.connect(ctx.destination);
        const hum=ctx.createOscillator(),gain=ctx.createGain();hum.type='triangle';hum.frequency.value=39;gain.gain.value=0;hum.connect(gain);gain.connect(master);hum.start();this.hum=hum;this.gain=gain;
        const length=ctx.sampleRate*2,buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);let x=93216,last=0;
        for(let i=0;i<length;i++){x=(Math.imul(x,1664525)+1013904223)>>>0;last=(last*.92+(x/4294967296-.5)*.08);data[i]=last;}
        const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),ng=ctx.createGain();
        noise.buffer=buffer;noise.loop=true;filter.type='lowpass';filter.frequency.value=320;ng.gain.value=0;
        noise.connect(filter);filter.connect(ng);ng.connect(master);noise.start();this.noiseGain=ng;
      }
      this.ctx.resume().catch(()=>{});
    }catch{/* Audio is optional; flight continues if autoplay or device denies it. */}
  }
  listener(forward,up){
    this.forward=forward;this.up=up;
    if(!this.ctx)return;const l=this.ctx.listener,t=this.ctx.currentTime;
    try{
      if(l.forwardX){l.forwardX.setTargetAtTime(forward[0],t,.02);l.forwardY.setTargetAtTime(forward[1],t,.02);l.forwardZ.setTargetAtTime(forward[2],t,.02);l.upX.setTargetAtTime(up[0],t,.02);l.upY.setTargetAtTime(up[1],t,.02);l.upZ.setTargetAtTime(up[2],t,.02);}
      else l.setOrientation?.(...forward,...up);
    }catch{}
  }
  update(throttle,active,danger=0,radiators=false){
    if(!this.ctx||!this.hum)return;const t=this.ctx.currentTime;
    this.hum.frequency.setTargetAtTime(34+throttle*58,t,.10);this.gain.gain.setTargetAtTime(active ? .012+throttle*.052 : 0,t,.14);
    this.noiseGain?.gain.setTargetAtTime(active ? .016+throttle*.20+(radiators ? .025 : 0) : 0,t,.18);
    if(active&&danger>.76&&t>this.warningAt){this.warningAt=t+1.25;this.tone(240,270,.10,.026);}
  }
  tone(freq=420,end=200,duration=.25,volume=.035,direction=null){
    if(!this.ctx||this.ctx.state!=='running'||!this.master)return;
    try{
      const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type='sine';
      o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,end),t+duration);
      g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
      o.connect(g);let spatial=null;
      if(direction&&this.ctx.createPanner){
        spatial=this.ctx.createPanner();spatial.panningModel='HRTF';spatial.distanceModel='inverse';spatial.refDistance=1;spatial.maxDistance=5;spatial.rolloffFactor=.25;
        const d=direction.map(x=>x*1.65);if(spatial.positionX){spatial.positionX.value=d[0];spatial.positionY.value=d[1];spatial.positionZ.value=d[2];}else spatial.setPosition(...d);
      }else if(direction&&this.ctx.createStereoPanner){
        spatial=this.ctx.createStereoPanner();const f=this.forward,u=this.up,right=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]];spatial.pan.value=Math.max(-1,Math.min(1,direction.reduce((s,x,i)=>s+x*right[i],0)));
      }
      if(spatial){g.connect(spatial);spatial.connect(this.master);}else g.connect(this.master);
      o.onended=()=>{o.disconnect();g.disconnect();spatial?.disconnect();};o.start(t);o.stop(t+duration+.01);
    }catch{}
  }
  events(events){
    for(const e of events){
      const direction=Number.isFinite(e.bearing)?cueDirection(e.bearing,e.elevation??0):null;
      if(e.type==='ping')this.tone(700,190,1,.055);
      if(e.type==='contact')this.tone(260,290,.16,.026,direction);
      if(e.type==='echo')this.tone(540,760,.19,.034,direction);
      if(e.type==='lock')this.tone(280,480,.55,.05,direction);
      if(e.type==='lockLost')this.tone(360,220,.35,.035);
      if(e.type==='decoy')this.tone(185,340,.23,.035);
      if(e.type==='decoyHit')this.tone(80,45,.36,.055);
      if(e.type==='hit'||e.type==='collision')this.tone(90,34,.46,.10,direction);
      if(e.type==='data'||e.type==='uplink'||e.type==='win')this.tone(450,900,.65,.05);
      if(e.type==='loss')this.tone(150,50,1.2,.06);
    }
  }
}
