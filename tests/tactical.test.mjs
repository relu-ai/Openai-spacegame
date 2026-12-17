import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scopeProjection} from '../src/tactical.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
test('tactical display maps forward, side and altitude relative to current ship heading',()=>{
 const p={p:[10,20,30],yaw:0},front=scopeProjection([10,25,-330],p,400,300,180);
 near(front.x,400);near(front.y,210);assert.equal(front.vertical,5);
 const side=scopeProjection([370,20,30],p,400,300,180);near(side.x,490);near(side.y,300);
});
test('tactical display rotates with craft yaw but does not change world drift',()=>{
 const p={p:[0,0,0],yaw:Math.PI/2},front=scopeProjection([360,0,0],p,300,300,180);
 near(front.x,300);near(front.y,210);
 const side=scopeProjection([0,0,360],p,300,300,180);near(side.x,390);near(side.y,300);
});
test('off-scope objectives and known fixes are clipped to readable circle edge',()=>{
 const p={p:[0,0,0],yaw:0},v=scopeProjection([10000,700,-10000],p,300,200,180,720,true);
 near(Math.hypot(v.x-300,v.y-200),171);assert.equal(v.vertical,700);
 assert.ok(v.distance>180);
});

test('tactical desktop runtime starts, handles real keyboard edges, pauses and debriefs',async()=>{
 const {bootTactical}=await import('../src/tactical.js');
 const names=['loading','play','vr','viewport','mission-select','briefing-kicker','briefing-copy','briefing-steps','menu','hud','result','abort','pause','restart','mission-menu','mission','range','bearing-arrow','speed','heat','signature','hull','heat-meter','signature-meter','hull-meter','alert','collision-warning','prompt','systems','result-kicker','result-title','result-copy','debrief'];
 const noop=()=>{},events=new Map(),frames=[];
 class Element{
  constructor(){this.listeners={};this.style={};this.children=[];this.hidden=false;this.disabled=false;this.textContent='';this.value='';}
  addEventListener(k,fn){this.listeners[k]=fn;}
  replaceChildren(...children){this.children=children;}
  append(...children){this.children.push(...children);}
  setAttribute(){}
  setPointerCapture(){}
  getContext(){return new Proxy({},{get:(target,key)=>target[key]??noop,set:(target,key,value)=>{target[key]=value;return true;}});}
  click(){this.listeners.click?.({});}
 }
 const els=Object.fromEntries(names.map(name=>[name,new Element()]));els['mission-select'].value='black-ice';
 const old=new Map(),set=(key,value)=>{old.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});};
 try{
  set('window',globalThis);set('innerWidth',1280);set('innerHeight',800);set('devicePixelRatio',1);
  set('location',{hash:'#test'});set('document',{getElementById:id=>els[id],createElement:()=>new Element(),addEventListener:(k,v)=>events.set(k,v)});
  set('addEventListener',(k,v)=>events.set(k,v));set('requestAnimationFrame',fn=>frames.push(fn));
  bootTactical('Test GPU unavailable');
  assert.equal(els.play.disabled,false);assert.match(els.loading.textContent,/TACTICAL MODE/);assert.equal(els.vr.disabled,true);
  els.play.click();assert.equal(els.hud.hidden,false);assert.equal(SilentVector.getWorld().status,'RUNNING');
  let time=0;const frame=(n=1)=>{for(let j=0;j<n;j++){const fn=frames.shift();assert.ok(fn);fn(time+=1000/60);}};
  const key=(name,code)=>events.get(name)({code,repeat:false,preventDefault:noop,target:null});
  key('keydown','KeyW');frame(60);key('keyup','KeyW');assert.ok(SilentVector.telemetry().speed>15);
  key('keydown','KeyQ');frame(3);key('keyup','KeyQ');assert.equal(SilentVector.telemetry().radiators,true);
  key('keydown','Escape');const frozen=SilentVector.getWorld().time;frame(30);assert.equal(SilentVector.getWorld().time,frozen);assert.equal(els.menu.hidden,false);
  els.play.click();frame(3);assert.ok(SilentVector.getWorld().time>frozen);
  key('keydown','Escape');els.abort.click();els['mission-select'].value='drift-check';els['mission-select'].listeners.change();els.play.click();
  assert.equal(SilentVector.getWorld().missionId,'drift-check');assert.equal(SilentVector.getWorld().hunters.length,0);
  const w=SilentVector.getWorld();w.player.p=[...w.relay];w.data=.999;SilentVector.step({},.1);
  w.player.p=[...w.uplink];w.player.heat=0;w.transmitted=.999;SilentVector.step({},.1);
  w.player.p=[...w.extraction];SilentVector.step({},.1);frame();
  assert.equal(w.status,'WON');assert.equal(els['result-title'].textContent,'EXTRACTED.');assert.equal(els.debrief.children.length,6);
  els['mission-menu'].click();assert.equal(els['mission-select'].disabled,false);
 }finally{
  delete globalThis.SilentVector;
  for(const [key,descriptor] of old){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
 }
});
