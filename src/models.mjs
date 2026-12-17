// Original procedural designs; no external art assets.
export function createModels(T){
  const mat=(color,metalness=.56,roughness=.72)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const steel=mat(0x63747b),dark=mat(0x26343d,.48),light=mat(0x9aaba9,.45),tank=mat(0x73776e,.35),copper=mat(0x9a6944,.65);
  const glow=new T.MeshBasicMaterial({color:0xaad9ef}),amber=new T.MeshBasicMaterial({color:0xffb475}),black=new T.MeshBasicMaterial({color:0x101419});
  const cube=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(1,1,1,12),ring=new T.TorusGeometry(1,.12,6,16);
  function box(g,w,h,d,x,y,z,m){const v=new T.Mesh(cube,m);v.scale.set(w,h,d);v.position.set(x,y,z);g.add(v);return v}
  function cylinder(g,r,h,x,y,z,m,zaxis=true){const v=new T.Mesh(cyl,m);v.scale.set(r,h,r);if(zaxis)v.rotation.x=Math.PI/2;v.position.set(x,y,z);g.add(v);return v}
  function torus(g,r,x,y,z,m){const v=new T.Mesh(ring,m);v.scale.setScalar(r);v.position.set(x,y,z);g.add(v);return v}
  function vessel(type='patrol'){
    const g=new T.Group(),freight=type==='freight',relay=type==='relay';
    if(relay){
      cylinder(g,5.5,14,0,0,0,dark);cylinder(g,4.7,4,0,0,-9,steel);cylinder(g,3,5,0,0,9,light);torus(g,5.2,0,0,-5,copper);
      for(const sign of [-1,1]){
        box(g,15,.65,2.5,sign*11,0,0,steel);box(g,11,.35,7,sign*19,0,0,dark);
        for(let i=0;i<6;i++)box(g,.24,.6,7.2,sign*(14.4+i*1.75),0,0,light);
        box(g,.7,11,.7,sign*5,0,1,copper);box(g,3,.45,.45,sign*5,5.5,1,light);
      }
      const dish=new T.Mesh(new T.SphereGeometry(5,16,8,0,Math.PI*2,0,Math.PI*.32),steel);dish.position.set(0,7,0);dish.rotation.x=.4;g.add(dish);cylinder(g,.35,6,0,6,0,light,false);
      box(g,2.1,.4,3,0,4.8,-4,amber);return g;
    }
    const length=freight?36:24;
    box(g,4.2,3.2,length,0,0,0,dark);box(g,6.8,4.3,7.5,0,0,-length*.34,steel);box(g,4.1,2.7,4.4,0,0,-length*.54,light);
    box(g,3.4,.25,2.8,0,2.29,-length*.38,black);box(g,1.2,.27,.9,0,2.45,-length*.41,amber);
    for(const sign of [-1,1]){
      // Engine bells, reaction-control pods, wrapped tanks and radiator banks.
      cylinder(g,2.05,7,sign*3.5,0,length*.27,tank);cylinder(g,2.19,.85,sign*3.5,0,length*.47,steel);
      cylinder(g,1.7,1.1,sign*3.5,0,length*.53,dark);cylinder(g,1.35,.25,sign*3.5,0,length*.59,glow);
      torus(g,2.0,sign*3.5,0,length*.19,copper);torus(g,2.0,sign*3.5,0,length*.35,steel);
      box(g,8,.8,1.5,sign*4.6,0,1.2,steel);
      box(g,5.9,.38,8.2,sign*7.7,0,1.5,dark);
      for(let i=0;i<5;i++)box(g,5.9,.52,.13,sign*7.7,.32,-2.3+i*1.85,light);
      box(g,.5,.15,7.9,sign*10.55,.3,1.5,copper);box(g,1.3,1.4,2.6,sign*3.8,1.44,-length*.29,light);
      cylinder(g,.4,.5,sign*3.8,2.28,-length*.29,black,false);
      box(g,.2,2.4,.2,sign*2.3,3.3,-length*.38,light);
      box(g,.25,.25,.25,sign*2.3,4.6,-length*.38,amber);
    }
    for(let z=-length*.15;z<length*.25;z+=2.5)box(g,4.4,3.6,.45,0,0,z,steel);
    box(g,3.2,1.1,4,0,2.05,length*.18,light);box(g,1.9,.4,4.3,0,2.8,length*.18,dark);
    if(freight)for(let n=0;n<4;n++)box(g,9,5,5,0,0,-6+n*5.5,tank);
    return g;
  }
  function cockpit(){
    const g=new T.Group();
    const panel=mat(0x202d32,.35,.8),trim=mat(0x58605f,.6),rubber=mat(0x11181b,.1);
    const beam=(a,b,w,h,m)=>{const av=new T.Vector3(...a),bv=new T.Vector3(...b);let v=box(g,w,h,av.distanceTo(bv),0,0,0,m);v.position.copy(av.clone().add(bv).multiplyScalar(.5));v.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),bv.sub(av).normalize());};
    // Seat-relative open forward viewport; structural spars are mostly peripheral.
    box(g,3.4,.35,1.12,0,-1.04,-1.39,panel);box(g,2.9,.06,.64,0,-.85,-1.2,trim);
    box(g,2.75,.20,.45,0,.98,-2.15,panel);
    for(const sign of [-1,1]){
      beam([sign*1.38,-.92,-1.85],[sign*1.46,1.02,-2.12],.13,.17,trim);
      beam([sign*1.48,1.01,-2.12],[sign*1.7,1.1,.56],.16,.17,panel);
      beam([sign*1.38,-.91,-1.8],[sign*1.64,-.8,.15],.2,.25,panel);
      box(g,.28,.43,1.1,sign*1.3,-.74,-.47,rubber);
      box(g,.2,.12,.7,sign*1.2,-.48,-.52,panel);
      for(let n=0;n<4;n++)box(g,.045,.045,.07,sign*(1.13+n*.04),-.4,-.62,amber);
      box(g,.34,.27,.65,sign*1.0,-.75,-1.43,panel);
      box(g,.18,.11,.22,sign*1.0,-.57,-1.4,black);
    }
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const screen=new T.Mesh(new T.PlaneGeometry(1.36,.68),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}));
    screen.position.set(0,-.57,-1.65);screen.rotation.x=-.13;g.add(screen);
    box(g,1.43,.75,.09,0,-.57,-1.71,panel);
    const light1=new T.PointLight(0x8fbecd,2,3);light1.position.set(0,-.18,-1.25);g.add(light1);
    return {group:g,canvas,texture};
  }
  return {vessel,cockpit};
}
