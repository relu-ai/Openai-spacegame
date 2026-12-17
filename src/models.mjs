import {shipBlueprint,ringHullPositions} from './blueprints.mjs';
// Bakes static, textureless components into one geometry per material. Ship
// templates are constructed once; every mission reuses their GPU buffers.
export function mergeStatic(T,source,name='batched'){
  source.updateMatrixWorld(true);
  const bins=new Map(), inverse=source.matrixWorld.clone().invert();
  source.traverse(node=>{
    if(!node.isMesh||Array.isArray(node.material))return;
    const geo=node.geometry.index?node.geometry.toNonIndexed():node.geometry.clone();
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,node.matrixWorld));
    if(!geo.attributes.normal)geo.computeVertexNormals();
    const material=node.material;
    if(!bins.has(material))bins.set(material,{position:[],normal:[],length:0});
    const bin=bins.get(material),p=geo.attributes.position.array,n=geo.attributes.normal.array;
    bin.position.push(p);bin.normal.push(n);bin.length+=p.length;
    // Typed arrays remain available after dispose; only GPU resources are released.
    geo.dispose();
  });
  const out=new T.Group();out.name=name;
  for(const [material,bin] of bins){
    const positions=new Float32Array(bin.length),normals=new Float32Array(bin.length);
    let offset=0;for(let i=0;i<bin.position.length;i++){positions.set(bin.position[i],offset);normals.set(bin.normal[i],offset);offset+=bin.position[i].length;}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(positions,3));geo.setAttribute('normal',new T.BufferAttribute(normals,3));geo.computeBoundingSphere();geo.computeBoundingBox();
    const m=new T.Mesh(geo,material);m.name=material.name;out.add(m);
  }
  return out;
}
export function createModels(T){
  function mat(name,color,metalness=.42,roughness=.68,extra={}){
    const m=new T.MeshStandardMaterial({color,metalness,roughness,...extra});m.name=name;return m;
  }
  function basic(name,color){const m=new T.MeshBasicMaterial({color});m.name=name;return m;}
  const materials={
    hull:mat('hull',0x7d8989,.44,.71),armour:mat('armour',0x485962,.58,.66),frame:mat('frame',0x71818a,.56,.67),
    tank:mat('tank',0x8c8c78,.32,.81),ceramic:mat('ceramic',0xa3a9a4,.24,.81),copper:mat('copper',0xb0845f,.66,.69),
    radiator:mat('radiator',0x26383d,.31,.79),dark:mat('dark',0x111c23,.22,.88),
    exhaust:basic('exhaust',0xa5d9f2),signal:basic('signal',0xf6c588),mark:basic('mark',0xc7a76a),
    dish:mat('dish',0x929c9d,.44,.72,{side:T.DoubleSide}),
  };
  const cube=new T.BoxGeometry(1,1,1),unitRing=new T.TorusGeometry(1,.085,6,20);
  const plumeGeo=new T.CylinderGeometry(1.35,.64,1,10,1,true);
  const plumeMaterial=new T.MeshBasicMaterial({color:0x8fcde8,transparent:true,opacity:.03,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});plumeMaterial.name='plume';
  const cache=new Map();
  const cached=(key,fn)=>{if(!cache.has(key))cache.set(key,fn());return cache.get(key);};
  function box(g,w,h,d,x,y,z,m){const v=new T.Mesh(cube,m);v.scale.set(w,h,d);v.position.set(x,y,z);g.add(v);return v;}
  function beam(g,a,b,w,h,m){
    const av=new T.Vector3(...a),bv=new T.Vector3(...b),v=box(g,w,h,av.distanceTo(bv),0,0,0,m);
    v.position.copy(av.clone().add(bv).multiplyScalar(.5));v.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),bv.sub(av).normalize());return v;
  }
  function drawBlueprint(part,group){
    const m=materials[part.material],d=part.dimensions;
    if(part.kind==='beam'){beam(group,d[0],d[1],d[2],d[3],m);return;}
    let geo,scale=[1,1,1],rot=part.rotation;
    if(part.kind==='box'){geo=cube;scale=d;}
    else if(part.kind==='ring'){geo=unitRing;scale=[d[0],d[0],d[0]];}
    else if(part.kind==='cylinder'){
      const [back,front,length,axis]=d,base=Math.max(back,front);
      geo=cached('cylinder:'+back/base+':'+front/base,()=>new T.CylinderGeometry(back/base,front/base,1,12,1,false));
      scale=[base,length,base];rot=axis==='z'?[Math.PI/2,0,0]:[0,0,0];
    }else if(part.kind==='hull'){
      const key='hull:'+JSON.stringify(d);
      geo=cached(key,()=>{
        const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(ringHullPositions(d),3));geometry.computeVertexNormals();return geometry;
      });
    }else if(part.kind==='dish'){
      const [radius,depth]=d;
      geo=cached('dish:'+depth/radius,()=>{
        const points=Array.from({length:7},(_,i)=>new T.Vector2(i/6,(i/6)**2*depth/radius));
        return new T.LatheGeometry(points,20);
      });scale=[radius,radius,radius];
    }else throw new Error('Unsupported model primitive: '+part.kind);
    const mesh=new T.Mesh(geo,m);mesh.position.set(...part.p);mesh.scale.set(...scale);mesh.rotation.set(...rot);group.add(mesh);
  }
  const templates=new Map();
  function vessel(type='patrol'){
    if(!templates.has(type)){
      const raw=new T.Group();for(const part of shipBlueprint(type)){
        drawBlueprint(part,raw);
        if(part.role==='engine glow'){const p=part.p,r=part.dimensions[0],mesh=new T.Mesh(plumeGeo,plumeMaterial);mesh.rotation.x=Math.PI/2;mesh.position.set(p[0],p[1],p[2]+r*2.1);mesh.scale.set(r*.66,r*4.2,r*.66);raw.add(mesh);}
      }
      templates.set(type,mergeStatic(T,raw,type));
    }
    const group=templates.get(type).clone(true),exhaust=group.getObjectByName('exhaust');
    if(exhaust){exhaust.material=exhaust.material.clone();exhaust.userData.instanceMaterial=true;}
    const plume=group.getObjectByName('plume');if(plume){plume.material=plume.material.clone();plume.userData.instanceMaterial=true;plume.visible=false;}
    return group;
  }
  function setEngine(group,throttle=0){
    const exhaust=group.getObjectByName('exhaust');
    if(exhaust){const level=.22+.78*Math.min(1,Math.max(0,throttle));exhaust.material.color.setRGB(.40*level,.67*level,level);}
    const plume=group.getObjectByName('plume');if(plume){plume.visible=throttle>.04;plume.material.opacity=.14*Math.min(1,Math.max(0,throttle));}
  }
  function cockpit(){
    // Local seated reference: fixed frames, dark nonreflective walls and
    // controls preserve a stable reference even while the ship translates.
    const g=new T.Group(),raw=new T.Group();
    const panel=mat('flight deck',0x263238,.20,.83,{emissive:0x16252a,emissiveIntensity:.24});
    const trim=mat('frames',0x687471,.33,.75),rubber=mat('soft touch',0x141c21,.05,.94);
    const grille=mat('grilles',0x394952,.32,.86),back=mat('interior',0x303d41,.10,.9,{emissive:0x152126,emissiveIntensity:.24});
    const caution=basic('caution',0x9f794f),edge=basic('instrument edge',0x526e6e);
    // Slanted dash, side armrests, overhead bridge frame and pressure ribs.
    box(raw,3.45,.31,1.22,0,-1.06,-1.35,panel);box(raw,3.10,.05,.70,0,-.88,-1.25,trim);
    box(raw,2.75,.23,.44,0,1.04,-2.15,panel);box(raw,2.79,.045,.11,0,.91,-1.95,edge);
    for(const s of [-1,1]){
      beam(raw,[s*1.40,-.93,-1.88],[s*1.46,1.06,-2.15],.15,.19,trim);
      beam(raw,[s*1.46,1.06,-2.15],[s*1.72,1.11,.75],.19,.22,panel);
      beam(raw,[s*1.40,-.92,-1.88],[s*1.65,-.79,.40],.25,.22,panel);
      beam(raw,[s*1.72,1.10,.65],[s*1.72,-1.02,.65],.16,.25,trim);
      box(raw,.16,1.36,1.58,s*1.70,-.24,.10,back);
      box(raw,.22,.52,1.48,s*1.34,-.78,-.17,rubber);
      box(raw,.32,.14,.91,s*1.15,-.55,-.54,panel);
      box(raw,.27,.26,.54,s*1.13,-.64,-1.21,grille);
      for(let i=0;i<6;i++)box(raw,.24,.05,.055,s*1.13,-.48,-1.42+i*.077,trim);
      // Upright handholds and compact throttle/translation controls.
      beam(raw,[s*1.57,-.46,-.63],[s*1.57,.27,-.63],.07,.07,trim);
      box(raw,.29,.12,.34,s*1.03,-.63,-.65,rubber);
      beam(raw,[s*1.03,-.60,-.65],[s*1.03,-.38,-.77],.09,.09,trim);
      box(raw,.16,.10,.24,s*1.03,-.38,-.77,rubber);
      for(let i=0;i<3;i++)box(raw,.055,.05,.05,s*(1.06+i*.05),-.50,-.99,caution);
      box(raw,.14,.08,.23,s*1.31,-.48,-.17,edge);
      box(raw,.19,.33,.17,s*1.65,.51,.54,grille);
    }
    // Visible cabin when looking back; harness behind eye position and floor.
    box(raw,3.46,.16,3.0,0,-1.22,.02,back);box(raw,3.30,1.86,.17,0,-.12,1.52,back);
    box(raw,.90,.96,.35,0,-.60,.64,rubber);box(raw,.73,.35,.31,0,.43,.65,rubber);
    box(raw,.90,.18,.65,0,-.99,.14,rubber);
    for(const s of [-1,1]){
      box(raw,.36,1.0,.24,s*1.04,-.10,1.34,panel);box(raw,.25,.05,.3,s*1.04,.38,1.22,caution);
      beam(raw,[s*.30,.37,.44],[s*.44,-.65,.53],.075,.055,caution);
    }
    box(raw,1.95,.10,.10,0,.84,1.35,trim);
    g.add(mergeStatic(T,raw,'cockpit structure'));
    // Panel surface and backing are in the same tilted local coordinate frame;
    // the backing can never cut through the display.
    const display=new T.Group();display.position.set(0,-.57,-1.62);display.rotation.x=-.16;g.add(display);
    box(display,1.63,.89,.11,0,0,-.075,panel);
    box(display,1.57,.055,.035,0,.413,0,trim);box(display,1.57,.055,.035,0,-.413,0,trim);
    for(const s of [-1,1])box(display,.06,.83,.035,s*.785,0,0,trim);
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
    const screen=new T.Mesh(new T.PlaneGeometry(1.50,.75),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide,toneMapped:false}));
    screen.position.z=.007;display.add(screen);
    // One physical system strip, with individual emissive LEDs for readable
    // status even when the pilot is looking away from the full tactical screen.
    const strip=new T.Group();strip.position.set(0,-.81,-1.10);strip.rotation.x=-.71;g.add(strip);
    box(strip,1.44,.24,.075,0,0,-.035,grille);
    const label=document.createElement('canvas');label.width=768;label.height=96;
    const lc=label.getContext('2d');lc.fillStyle='#182328';lc.fillRect(0,0,768,96);lc.font='600 30px monospace';lc.fillStyle='#adbec0';lc.textAlign='center';
    for(const [i,t] of ['THRUST','RADIATOR','SCAN','DECOY','THREAT'].entries())lc.fillText(t,77+i*153.5,69);
    const labelTex=new T.CanvasTexture(label);labelTex.colorSpace=T.SRGBColorSpace;
    const face=new T.Mesh(new T.PlaneGeometry(1.40,.175),new T.MeshBasicMaterial({map:labelTex,toneMapped:false}));face.position.z=.007;strip.add(face);
    const ledMaterials=[];
    for(let i=0;i<5;i++){const led=basic('status '+i,0x314347);ledMaterials.push(led);box(strip,.19,.035,.012,-.56+i*.28,.068,.018,led);}
    function updateStatus(state,throttle){
      const colors=[throttle>.045?0x81cbd8:0x314347,state.radiators?0xe0a768:0x4c6865,state.ping>0?0xcd9a5e:0x71b0aa,state.decoys>0?0x82aeba:0x5b4b41,state.danger>.70?0xe57265:state.danger>.26?0xd6a26a:0x3c625e];
      ledMaterials.forEach((m,i)=>m.color.setHex(colors[i]));
    }
    // A readable, seat-fixed flight director under the forward canopy rib.
    // Only a single small canvas texture is updated with navigation data.
    const nav=new T.Group();nav.position.set(0,.63,-2.0);g.add(nav);
    box(nav,1.39,.285,.09,0,0,-.045,panel);
    const navCanvas=document.createElement('canvas');navCanvas.width=768;navCanvas.height=144;
    const navTexture=new T.CanvasTexture(navCanvas);navTexture.colorSpace=T.SRGBColorSpace;navTexture.generateMipmaps=false;navTexture.minFilter=T.LinearFilter;
    const navScreen=new T.Mesh(new T.PlaneGeometry(1.34,.25125),new T.MeshBasicMaterial({map:navTexture,toneMapped:false}));navScreen.position.z=.007;nav.add(navScreen);
    return {group:g,canvas,texture,navCanvas,navTexture,updateStatus};
  }
  return {vessel,cockpit,setEngine};
}
