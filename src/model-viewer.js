// Separate art inspection tool. Never starts or modifies the game simulation.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { salvageGeometry, patrolGeometry, shipMaterial } from './ship-art.js';
import { asteroidShapes, rockSurfaceGLSL } from './asteroid-art.js';

const $=id=>document.getElementById(id);
const assets=[
 {id:'salvage-tug',name:'Salvage tug',label:'Player',desc:'Compact, windowless salvage tug with a small square crew pod, ribbed shipping container in a welded cradle, exposed tank and single drive.',factory:salvageGeometry,player:true},
 {id:'patrol-interceptor',name:'Patrol interceptor',label:'Hunter',desc:'Windowless armoured military patrol vessel with protected radiator banks and four smaller drives recessed inside a reinforced exhaust cage.',factory:patrolGeometry,player:false},
 ...Array.from({length:9},(_,i)=>({id:'asteroid-'+String(i+1).padStart(2,'0'),name:'Asteroid '+String(i+1).padStart(2,'0'),label:'Procedural rock',index:i,desc:'Ancient battered stone with overlapping impact craters and chipped facets. Close, mid-range and far geometry share the original 500-cell scan layout.'}))
];
let ren;
try{ren=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});}
catch(e){$('error').hidden=false;throw e;}
ren.setPixelRatio(Math.min(2,devicePixelRatio||1));
$('viewport').prepend(ren.domElement);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.02,300),controls=new OrbitControls(cam,ren.domElement);
controls.enableDamping=false;controls.enablePan=true;controls.autoRotateSpeed=1.2;
let selected,object,wire,baseMat,uniforms,rockData,art=new Map(),size=1,scanStart=0,request=0;
const keyDirection=new T.Vector3(.33,.82,.47),nuke={value:new T.Vector4()};
const clay=new T.MeshStandardMaterial({color:0xc8bfb0,roughness:.74,metalness:.1,flatShading:true}); 
const ambient=new T.HemisphereLight(0xa5bdda,0x313a48,1.5), key=new T.DirectionalLight(0xffead1,2.1);
key.position.copy(keyDirection).multiplyScalar(30);scene.add(ambient,key);
const wireMat=new T.MeshBasicMaterial({color:0x7dd9ee,wireframe:true});
const rockMat=new T.ShaderMaterial({
 uniforms:{uKey:{value:keyDirection},uLight:{value:1}},
 vertexShader:'varying vec3 localRock,wp;void main(){localRock=position;vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:rockSurfaceGLSL+'varying vec3 localRock,wp;uniform vec3 uKey;uniform float uLight;void main(){vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));vec3 c=rockSurface(localRock,n,uKey)*uLight*3.7;gl_FragColor=vec4(c,1.);}'
});
function button(asset,parent){
 const b=document.createElement('button');b.className='asset-btn';b.dataset.id=asset.id;b.setAttribute('aria-pressed','false');
 b.textContent=asset.index===undefined?asset.name:'Rock '+String(asset.index+1).padStart(2,'0');
 if(asset.index===undefined){const detail=document.createElement('small');detail.textContent=asset.label;b.append(detail);}
 b.onclick=()=>{location.hash=asset.id;select(asset);};parent.append(b);
}
assets.forEach(a=>button(a,a.index===undefined?$('ships'):$('rocks')));
const views={quarter:[1,.85,1.25],front:[1,0,0],rear:[-1,0,0],side:[0,0,1],top:[0,1,.0001],bottom:[0,-1,.0001]};
function fitDistance(aspect=cam.aspect){const v=cam.fov*Math.PI/360;return size/Math.sin(Math.min(v,Math.atan(Math.tan(v)*aspect)))*1.18;}
function view(name='quarter'){
 controls.target.set(0,0,0);cam.position.set(...views[name]).normalize().multiplyScalar(fitDistance());
 controls.minDistance=size*.65;controls.maxDistance=Math.max(size*12,fitDistance()*3);
 cam.up.set(0,1,0);cam.lookAt(controls.target);controls.update();render();
}
function dataFor(asset){
 if(!art.has(asset.id)){
  if(asset.index!==undefined){
    rockData??=asteroidShapes();
    const s=rockData[asset.index];art.set(asset.id,{g:s.g,coarse:s.coarse,far:s.far,lines:s.L,coarseLines:s.coarseLines,rim:s.rim});
  }else art.set(asset.id,asset.factory());
 }
 return art.get(asset.id);
}
function removeModel(){
 if(!object)return;
 scene.remove(object);
 if(baseMat!==rockMat)baseMat.dispose();
 if(wire){wire.material.dispose();wire.geometry.dispose();}
}
function select(asset,force=false){
 if(selected===asset&&!force)return;
 const previous=selected;
 selected=asset;removeModel();
 const d=dataFor(asset),isRock=asset.index!==undefined,variant=isRock?$('lod').value:'near';
 const g=variant==='far'?d.far:variant==='medium'?d.coarse:d.g;
 if(!g.boundingSphere)g.computeBoundingSphere();
 if(!g.attributes.normal)g.computeVertexNormals();
 size=Math.max(.6,g.boundingSphere.radius);
 const model=isRock?null:shipMaterial(nuke,asset.player);
 baseMat=isRock?rockMat:model.material;uniforms=isRock?rockMat.uniforms:model.U;
 object=new T.Mesh(g,baseMat);
 if(!isRock)object.rotation.x=Math.PI/2;
 object.position.copy(g.boundingSphere.center).applyQuaternion(object.quaternion).negate();
 if(isRock){
  const lg=new T.BufferGeometry(),source=variant==='far'?d.rim:variant==='medium'?d.coarseLines:d.lines;
  lg.setAttribute('position',source.attributes.position);
  if(source.attributes.c)lg.setAttribute('color',source.attributes.c);
  wire=new T.LineSegments(lg,new T.LineBasicMaterial({color:0x9db7ee,vertexColors:!!source.attributes.c,transparent:true,opacity:.64,depthWrite:false}));
 }else{
  const lg=d.e.clone();
  wire=new T.LineSegments(lg,new T.LineBasicMaterial({color:0x96beed,transparent:true,opacity:.65,depthWrite:false}));
 }
 wire.visible=false;object.add(wire);scene.add(object);
 $('name').textContent=asset.name;$('id').textContent='ASSET: '+asset.id;
 $('description').textContent=asset.desc;
 $('triangles').textContent=(g.attributes.position.count/3).toLocaleString('en-GB');
 $('geometry').textContent=isRock?({near:'Close LOD',medium:'Mid-range LOD',far:'Far LOD'}[variant]):'Batched mesh';
 $('material').textContent=isRock?'Grey regolith':'256×32 atlas';
 $('length-label').hidden=$('length').hidden=isRock;
 $('drives-label').hidden=$('drives').hidden=isRock;
 if(!isRock){
   const length=g.boundingBox.max.x-g.boundingBox.min.x;
   const hunter=dataFor(assets[1]).g.boundingBox;
   const ratio=length/(hunter.max.x-hunter.min.x);
   $('length').textContent=length.toFixed(1)+' u ('+Math.round(ratio*100)+'%)';
   $('drives').textContent=g.userData.driveCount;
 }
 $('lod-row').hidden=!isRock;$('drive-row').hidden=!asset.player;$('damage-row').hidden=!asset.player;
 document.querySelectorAll('[data-id]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===asset.id)));
 if(previous!==asset)view();
 updateMode();updateLight();updateEffects();render();
}
function updateMode(){
 if(!object)return;
 const mode=$('view-mode').value;
 object.material=mode==='wire'?wireMat:mode==='clay'?clay:baseMat;
 wire.visible=mode==='scan';
 if(uniforms.uS){uniforms.uS.value=mode==='scan'?0:9;scanStart=performance.now();}
 render();tick();
}
function updateLight(){
 const a=(+$('angle').value)*Math.PI/180,intensity=+$('light').value;
 keyDirection.set(Math.cos(a)*.71,.82,Math.sin(a)*.71);
 if(uniforms?.uKey)uniforms.uKey.value.copy(keyDirection);
 if(uniforms?.uLight)uniforms.uLight.value=intensity;
 key.position.copy(keyDirection).multiplyScalar(30);
 key.intensity=intensity*2.1;render();
}
function updateEffects(){
 if(uniforms?.uBurn)uniforms.uBurn.value=+$('drive').value;
 if(uniforms?.uHull)uniforms.uHull.value=1-(+$('damage').value);
 render();
}
function resize(){
 const r=$('viewport').getBoundingClientRect();
 if(r.width<1||r.height<1)return;
 const old=cam.aspect;ren.setSize(r.width,r.height,false);cam.aspect=r.width/r.height;cam.updateProjectionMatrix();
 if(object&&Math.abs(old-cam.aspect)>.01){cam.position.sub(controls.target).multiplyScalar(fitDistance()/fitDistance(old)).add(controls.target);controls.maxDistance=Math.max(size*12,fitDistance()*3);controls.update();}
 render();
}
function render(){if(object)ren.render(scene,cam);}
function tick(){
 if(request)return;
 const animate=$('auto').checked || ($('view-mode').value==='scan'&&!!uniforms?.uS);
 if(!animate){render();return;}
 request=requestAnimationFrame(function frame(now){
  request=0;
  if($('auto').checked){controls.autoRotate=true;controls.update();}else controls.autoRotate=false;
  if($('view-mode').value==='scan'&&uniforms?.uS)uniforms.uS.value=((now-scanStart)/1000)%6;
  render();tick();
 });
}
controls.addEventListener('change',render);
new ResizeObserver(resize).observe($('viewport'));
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(b.dataset.view));
$('reset').onclick=()=>{ $('auto').checked=false;controls.autoRotate=false;$('view-mode').value='textured';$('angle').value=55;$('light').value=1;$('drive').value=0;$('damage').value=0;updateMode();updateLight();updateEffects();view(); };
$('view-mode').onchange=updateMode;$('auto').onchange=()=>{controls.autoRotate=$('auto').checked;tick();};
for(const id of ['light','angle'])$(id).oninput=updateLight;
for(const id of ['drive','damage'])$(id).oninput=updateEffects;
$('lod').onchange=()=>select(selected,true);
$('copy').onclick=async()=>{const url=new URL(location.href);url.hash=selected.id;
 try{await navigator.clipboard.writeText(url.href);$('status').textContent='Asset link copied.';}
 catch{$('status').textContent=url.href;}};
function loadHash(){select(assets.find(a=>a.id===location.hash.slice(1))||assets[0]);}
addEventListener('hashchange',loadHash);resize();loadHash();
if(new URLSearchParams(location.search).has('test'))window.ART_={get id(){return selected.id;},get triangles(){return object.geometry.attributes.position.count/3;},get camera(){return cam.position.toArray();},get mode(){return $('view-mode').value;},get wire(){return wire.visible;},get drive(){return uniforms.uBurn?.value;},get light(){return uniforms.uLight?.value;}};
