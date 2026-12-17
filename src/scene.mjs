import {V,rng,clamp,objective} from './sim.mjs';
import {missionById} from './missions.mjs';
// Static environment and mission rendering. The simulation stays separate.
export function createEnvironment(T,scene){
  const rand=rng(4312),stars=new Float32Array(2100*3),colors=new Float32Array(stars.length);
  for(let i=0;i<2100;i++){
    const z=rand()*2-1,a=rand()*Math.PI*2,r=8200,h=Math.sqrt(1-z*z);
    stars.set([r*h*Math.cos(a),r*z,r*h*Math.sin(a)],i*3);
    const b=.18+Math.pow(rand(),3)*.75;colors.set([b,b*.96,b*(.87+rand()*.23)],i*3);
  }
  const starGeo=new T.BufferGeometry();starGeo.setAttribute('position',new T.BufferAttribute(stars,3));starGeo.setAttribute('color',new T.BufferAttribute(colors,3));
  scene.add(new T.Points(starGeo,new T.PointsMaterial({size:1.9,sizeAttenuation:false,vertexColors:true,transparent:true,opacity:.84})));
  // Original procedural banded planet texture, created once at low resolution.
  const map=document.createElement('canvas');map.width=512;map.height=256;
  const ctx=map.getContext('2d'),px=ctx.createImageData(512,256),prng=rng(56399);
  for(let y=0;y<256;y++)for(let x=0;x<512;x++){
    const phi=x/512*2*Math.PI,theta=y/256*Math.PI;
    const turb=Math.sin(theta*39+Math.sin(phi*3+theta*7)*.86)+.47*Math.cos(theta*83+Math.sin(phi*7-theta*8)*.7);
    const band=Math.sin(theta*17+Math.sin(phi*2)*.75),grain=(prng()-.5)*5;
    const rr=105+11*band+8*turb+grain,gg=111+9*band+7*turb+grain,bb=113+6*band+8*turb+grain;
    const i=(y*512+x)*4;px.data[i]=rr;px.data[i+1]=gg;px.data[i+2]=bb;px.data[i+3]=255;
  }ctx.putImageData(px,0,0);
  const tex=new T.CanvasTexture(map);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=T.RepeatWrapping;
  const planet=new T.Mesh(new T.SphereGeometry(1020,40,26),new T.MeshStandardMaterial({map:tex,roughness:1,metalness:0}));planet.position.set(-3900,-1500,-4700);scene.add(planet);
  const ring=new T.Group();ring.position.copy(planet.position);ring.rotation.set(1.1,.48,.15);
  for(const [inner,outer,alpha] of [[1325,1460,.14],[1490,1685,.18],[1730,1960,.10]]){
    ring.add(new T.Mesh(new T.RingGeometry(inner,outer,72),new T.MeshBasicMaterial({color:0xa2aaa5,side:T.DoubleSide,transparent:true,opacity:alpha,depthWrite:false})));
  }
  scene.add(ring);
}
export function createWorldVisuals(T,scene,models){
  const group=new T.Group();scene.add(group);
  const rockGeo=[];
  for(let n=0;n<5;n++){
    const geo=new T.IcosahedronGeometry(1,2),a=geo.attributes.position;
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
      const s=.94+.047*Math.sin(x*12+n)*Math.cos(y*19+n)*Math.sin(z*14)+.012*Math.cos(x*39+y*17+z*7+n);
      a.setXYZ(i,x*s,y*s,z*s);
    }
    geo.computeVertexNormals();rockGeo.push(geo);
  }
  const rockMaterial=new T.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:true});
  const rockColors=[0x555554,0x66605a,0x475159,0x5c6565].map(x=>new T.Color(x));
  const decoyGeometry=new T.IcosahedronGeometry(1.2,0),decoyMaterial=new T.MeshBasicMaterial({color:0xd8ad77});
  const relayMarkerMat=new T.MeshBasicMaterial({color:0xa2c9c8,transparent:true,opacity:.76});
  const extractMarkerMat=new T.MeshBasicMaterial({color:0xe2bc7d,transparent:true,opacity:.60});
  const extractionRing=new T.TorusGeometry(34,1.1,5,32);
  const markerDiamond=new T.TorusGeometry(13,.35,5,4),markerCircle=new T.TorusGeometry(18,.15,5,36);
  const beamMat=new T.LineBasicMaterial({color:0xffb38c,transparent:true,opacity:.85});
  let hunters=[],beams=[],relay,uplink,extract,marker,decoys=new Map();
  const tmp=new T.Object3D(),v=new T.Vector3(),q=new T.Quaternion(),minusZ=new T.Vector3(0,0,-1);
  function clear(){
    group.traverse(o=>{
      if(o.isInstancedMesh)o.dispose?.();
      if(o.userData?.instanceMaterial)o.material.dispose();
      if(o.userData?.instanceGeometry)o.geometry.dispose();
    });group.clear();hunters=[];beams=[];decoys.clear();
  }
  function build(world){
    clear();const random=rng(world.seed+99);
    // Five instanced batches instead of one draw call per asteroid.
    for(let i=0;i<rockGeo.length;i++){
      const subset=world.rocks.filter((_,index)=>index%rockGeo.length===i);
      if(!subset.length)continue;
      const mesh=new T.InstancedMesh(rockGeo[i],rockMaterial,subset.length);
      for(const [j,r] of subset.entries()){
        tmp.position.set(...r.p);tmp.scale.setScalar(r.r);tmp.rotation.set(random()*6,random()*6,random()*6);tmp.updateMatrix();
        mesh.setMatrixAt(j,tmp.matrix);mesh.setColorAt(j,rockColors[(i+j)%rockColors.length]);
      }mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();group.add(mesh);
    }
    const mission=missionById(world.missionId);
    relay=models.vessel(mission.reconModel);relay.position.set(...world.relay);relay.rotation.y=.45;models.setEngine(relay,0);group.add(relay);
    uplink=null;
    if(world.uplink){uplink=models.vessel('relay');uplink.position.set(...world.uplink);uplink.rotation.set(.14,-.68,.15);group.add(uplink);}
    extract=new T.Group();
    for(const sign of [-1,1]){const t=new T.Mesh(extractionRing,extractMarkerMat);t.position.z=sign*13;extract.add(t);}
    extract.position.set(...world.extraction);group.add(extract);
    for(const [i,h] of world.hunters.entries()){
      const m=models.vessel(i%2===0?'patrol':'picket');m.position.set(...h.p);group.add(m);hunters.push(m);
      const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));
      const b=new T.Line(geometry,beamMat);b.frustumCulled=false;b.visible=false;b.userData.instanceGeometry=true;group.add(b);beams.push(b);
    }
    marker=new T.Group();const tor=new T.Mesh(markerDiamond,relayMarkerMat);tor.rotation.z=Math.PI/4;marker.add(tor);marker.add(new T.Mesh(markerCircle,relayMarkerMat));group.add(marker);
  }
  function update(world,camera){
    const s=world.player;
    for(const [i,h] of world.hunters.entries()){
      const m=hunters[i];m.position.set(...h.p);
      if(V.len(h.v)>.1){v.set(...V.norm(h.v));q.setFromUnitVectors(minusZ,v);m.quaternion.slerp(q,.10);}
      models.setEngine(m,h.throttle??0);
      const b=beams[i];b.visible=h.flash>0;
      if(b.visible){const p=b.geometry.attributes.position;p.setXYZ(0,...h.p);p.setXYZ(1,...(h.fireTarget??s.p));p.needsUpdate=true;}
    }
    for(const d of world.decoys){
      if(!decoys.has(d.id)){const m=new T.Mesh(decoyGeometry,decoyMaterial);group.add(m);decoys.set(d.id,m);}
      decoys.get(d.id).position.set(...d.p);
    }
    for(const [id,mesh] of decoys)if(!world.decoys.some(d=>d.id===id)){group.remove(mesh);decoys.delete(id);}
    extract.visible=world.stage==='EXTRACT';marker.position.set(...objective(world));marker.quaternion.copy(camera.getWorldQuaternion(q));
    marker.scale.setScalar(clamp(V.dist(s.p,objective(world))/380,.85,2.25));marker.visible=world.status==='RUNNING';
    relayMarkerMat.color.setHex(world.stage==='EXTRACT'?0xe2bc7d:world.stage==='UPLINK'?0x93c9a5:0xa2c9c8);
    relay.rotation.y=.45+world.time*.012;
  }
  return {build,update,clear};
}
