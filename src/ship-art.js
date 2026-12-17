// Visual assets only. Both ships are authored along +X, in the original display-model units.
// No game state, random source, collision geometry, camera or AI is owned here.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = {
  ochre: 0xd29a36, amber: 0xe3af48, orange: 0xb96436, rust: 0x87503a,
  primer: 0x687b80, cream: 0xc4c5b1, tank: 0x899a9e, dark: 0x303b45,
  frame: 0x56636b, steel: 0x9eacb2, armor: 0xaab5b9, slate: 0x677583,
  white: 0xc1c9cb, black: 0x202b34, red: 0x9f4544,
  throat: 0x547985, heat: 0xa8ecff
};
// Atlas tiles: structural plate, battered plate, radiator, safety stripe, sealed panel,
// tank, recessed hardware, and drive throat. Real nearest-filtered 32px textures.
const TILE = 32, N = 8;
function surfaceAtlas() {
  const data = new Uint8Array(TILE * N * TILE * 4);
  const hash = (x,y,k) => {
    let h = Math.imul(x+37, 1597334677) ^ Math.imul(y+11, 3812015801) ^ Math.imul(k+1, 2798796415);
    h = Math.imul(h ^ (h >>> 16), 2246822519); return (h >>> 0) / 4294967296;
  };
  for (let t=0;t<N;t++) for (let y=0;y<TILE;y++) for (let x=0;x<TILE;x++) {
    const h = hash(x,y,t), block = hash(x>>2,y>>2,t);
    let v = 0.91 + 0.09 * block;
    const edge = Math.min(x,y,TILE-1-x,TILE-1-y);
    if (t===0 || t===1) {
      if (edge===0) v=.40;
      else if (edge===1) v=(y===1 || x===1)?1:.67;
      else if (x===16 && y>3 && y<28) v=.58;
      if ((x===3 || x===28) && (y===3 || y===28)) v=.36;
      if ((x===4 || x===27) && (y===4 || y===27)) v=1;
      if (t===1 && ((edge<3 && hash(x>>1,y>>1,t)>.82) || block>.953)) v=.46;
      if (t===1 && edge>3 && h>.997) v=.36;
    } else if (t===2) {
      v=edge<2?.76:(x%4===0?.92:x%4===1?.48:.24);
      if (y===9 || y===22) v=.67;
    } else if (t===3) {
      v=edge<1?.50:(((x+y)>>2)%2?.96:.20);
    } else if (t===4) {
      v=edge<2?.28:.68+.22*block;
      if (x===15 || x===16) v=.46;
    } else if (t===5) {
      v=(x===0 || x===31 || y===0 || y===31)?.55:.82+.15*block;
      if (y===6 || y===25) v=.66;
    } else if (t===6) {
      v=edge<2?.75:((x%8<2 || y%11<2)?.52:.34+.22*block);
    } else if (t===7) {
      v=edge<2?.48:.7+.29*block;
    }
    const i=(y*TILE*N+t*TILE+x)*4;
    data[i]=data[i+1]=data[i+2]=Math.round(v*255); data[i+3]=255;
  }
  const tex=new T.DataTexture(data,TILE*N,TILE,T.RGBAFormat);
  tex.magFilter=T.NearestFilter;
  tex.minFilter=T.NearestMipmapLinearFilter;
  tex.generateMipmaps=true; tex.needsUpdate=true;
  return tex;
}
const atlas=surfaceAtlas();
const rawColor = c => [(c>>16&255)/255,(c>>8&255)/255,(c&255)/255];

function builder() {
  const parts=[], outlines=[];
  let drives=0;
  function add(g, color, tile=0, pos=[0,0,0], rot=null, outline=false) {
    if (rot) g.applyQuaternion(rot);
    g.translate(...pos);
    if (outline) {
      const e=new T.EdgesGeometry(g, 34);
      outlines.push(...e.attributes.position.array);
      e.dispose();
    }
    if (g.index) { const old=g; g=old.toNonIndexed(); old.dispose(); }
    g.computeVertexNormals();
    const n=g.attributes.position.count, tint=new Float32Array(n*3), style=new Float32Array(n);
    for(let i=0;i<n;i++) tint.set(rawColor(color),i*3);
    style.fill(tile);
    g.setAttribute('tint',new T.BufferAttribute(tint,3));
    g.setAttribute('style',new T.BufferAttribute(style,1));
    parts.push(g);
  }
  // Chamfered cross-section extruded along the thrust axis. Varying section sizes
  // create real angled shoulders, rather than boxes with floating decorative strips.
  function hull(sections,color,tile=0, y=0,z=0, outline=false) {
    const p=[],uv=[];
    const quad=(a,b,c,d)=> {
      p.push(...a,...b,...c,...a,...c,...d); uv.push(0,0,1,0,1,1,0,0,1,1,0,1);
    };
    const loops=sections.map(([x,h,w,ch=.25])=> {
      const b=Math.min(h,w)*ch;
      return [[h-b,w],[h,w-b],[h,-w+b],[h-b,-w],[-h+b,-w],[-h,-w+b],[-h,w-b],[-h+b,w]].map(([a,b])=>[x,a+y,b+z]);
    });
    for (let i=1;i<loops.length;i++) for(let j=0;j<8;j++) {
      const k=(j+1)%8;
      quad(loops[i-1][j],loops[i-1][k],loops[i][k],loops[i][j]);
    }
    for (const [l,back] of [[loops[0],true],[loops.at(-1),false]]) for(let j=1;j<7;j++) {
      const a=l[0],b=l[back?j+1:j],c=l[back?j:j+1];
      p.push(...a,...b,...c);
      const h=Math.max(...l.map(a=>Math.abs(a[1]-y))),w=Math.max(...l.map(a=>Math.abs(a[2]-z)));
      for (const v of [a,b,c]) uv.push(.5+(v[1]-y)/(2*h),.5+(v[2]-z)/(2*w));
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    // All rings run clockwise as seen from +X. Correct the winding so
    // normals face outwards (verified by tests on the assembled parts).
    const a=g.attributes.position.array;
    const u=g.attributes.uv.array;
    for(let i=0,j=0;i<a.length;i+=9,j+=6) {
      for(let k=0;k<3;k++) [a[i+3+k],a[i+6+k]]=[a[i+6+k],a[i+3+k]];
      for(let k=0;k<2;k++) [u[j+2+k],u[j+4+k]]=[u[j+4+k],u[j+2+k]];
    }
    add(g,color,tile,[0,0,0],null,outline);
  }
  function box(x,y,z,l,h,w,c,t=0) {add(new T.BoxGeometry(l,h,w),c,t,[x,y,z]);}
  function cyl(x,y,z,l,a,b,c,t=0,n=8) {
    const g=new T.CylinderGeometry(b,a,l,n,1,false).rotateZ(-Math.PI/2);
    add(g,c,t,[x,y,z]);
  }
  function ball(x,y,z,a,b,c,col) {
    const g=new T.SphereGeometry(1,8,5);g.scale(a,b,c);add(g,col,5,[x,y,z]);
  }
  function beam(a,b,r,c,t=0) {
    const A=new T.Vector3(...a), B=new T.Vector3(...b), d=B.clone().sub(A);
    add(new T.BoxGeometry(r,d.length(),r),c,t,A.add(B).multiplyScalar(.5).toArray(),new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));
  }
  function bell(x,y,z,r) {
    drives++;
    // stepped rings with an inset dark core; no fake engine bloom while cold
    cyl(x+.55,y,z,1.2,r*.77,r*.65,C.steel,6);
    cyl(x-.50,y,z,1.0,r,r*.77,C.dark,2);
    cyl(x-1.02,y,z,.18,r*.96,r*.96,C.steel,0);
    cyl(x-1.13,y,z,.06,r*.78,r*.78,C.black,6);
    cyl(x-1.18,y,z,.06,r*.43,r*.43,C.throat,7);
  }
  function finish() {
    // Diagnostic part envelopes for the mesh connectivity regression test.
    const bounds=parts.map(p=>{p.computeBoundingBox();return {min:p.boundingBox.min.toArray(),max:p.boundingBox.max.toArray()};});
    const g=mergeGeometries(parts,false);
    g.userData.partBounds=bounds;
    g.userData.driveCount=drives;
    for(const p of parts) p.dispose();
    // Map authored dorsal +Y and lateral +Z to the original nose/A/B basis.
    g.rotateX(-Math.PI/2);
    g.computeBoundingBox();g.computeBoundingSphere();
    const e=new T.BufferGeometry();
    e.setAttribute('position',new T.Float32BufferAttribute(outlines,3));
    e.rotateX(-Math.PI/2);
    return {g,e};
  }
  return {hull,box,cyl,ball,beam,bell,finish};
}

// Game-model coordinates: +X nose, -X aft. These anchors only position
// visual exhaust; they are never used by the simulation or hit detection.
export const TUG_ART = Object.freeze({ tail: -5.43, nozzleRadius: .84, nose: 4.95 });

export function salvageGeometry() {
  const {hull,box,cyl,ball,beam,bell,finish}=builder();
  // Tiny, windowless industrial tug; the freight box is deliberately larger
  // than the pressurised crew module. Everything seats on one welded chassis.
  hull([[-4.55,.52,.74],[-3.8,.72,.88],[3.55,.60,.82],[4.15,.52,.64]],C.dark,6,0,0,true);
  // A square, sealed crew capsule with modest corner chamfers and a bolted hatch.
  hull([[2.55,.95,.99],[2.75,1.06,1.08],[4.75,1.06,1.08],[4.95,.91,.93]],C.ochre,1,.10,0,true);
  box(3.68,1.19,0,1.55,.16,1.76,C.cream,1);
  box(4.97,.03,0,.17,.88,.91,C.rust,0); // opaque forward access hatch
  box(5.06,.03,0,.07,.64,.68,C.cream,1);
  box(5.10,.04,.22,.045,.18,.12,C.steel,6);
  box(3.05,.32,-1.09,.47,.58,.20,C.frame,6); // sensor cassette, no glazing
  box(3.05,.32,-1.22,.27,.28,.10,C.black,6);
  box(3.70,-.83,-1.02,.93,.30,.29,C.dark,2);
  // Port-side intermodal freight container: flat corrugated steel walls,
  // reinforced corner posts and two actual end doors with locking bars.
  const cx=-.34,cy=.02,cz=1.96,L=6.18,H=2.02,W=2.08;
  const xmin=cx-L/2,xmax=cx+L/2,lo=cz-W/2,hi=cz+W/2;
  box(cx,cy,cz,L,H,W,C.orange,1);
  for(let i=0;i<15;i++){
    const x=xmin+.21+i*(L-.42)/14;
    box(x,cy,hi+.045,.13,H-.27,.10,C.rust,1);
    box(x,cy,lo-.045,.13,H-.27,.10,C.rust,1);
    box(x,cy+H/2+.035,cz,.16,.08,W-.27,C.amber,1);
  }
  for(const y of [cy-H/2,cy+H/2])for(const z of [lo,hi])
    box(cx,y,z,L+.05,.17,.17,C.dark,0);
  for(const x of [xmin,xmax])for(const z of [lo,hi]){
    box(x,cy,z,.22,H+.07,.22,C.dark,0);
    for(const y of [cy-H/2,cy+H/2])box(x,y,z,.28,.25,.28,C.steel,6);
  }
  for(const side of [-1,1]){
    const z=cz+side*.49;
    box(xmin-.065,cy,z,.16,H-.24,.93,C.ochre,1);
    box(xmin-.15,cy,z,.08,H-.34,.09,C.dark,6);
    box(xmin-.20,cy-.12,z+.15*side,.09,.11,.32,C.steel,0);
    for(const y of [cy-.58,cy+.58])box(xmin-.13,y,z+side*.38,.11,.16,.22,C.frame,0);
  }
  box(.78,cy+.31,hi+.11,1.18,.48,.035,C.cream,1);
  box(.78,cy+.31,hi+.135,.72,.18,.025,C.frame,3);
  // A load-bearing cradle visibly joins the container to the central spine.
  for(const x of [-2.42,1.78]){
    box(x,-.54,1.25,.37,.40,2.9,C.frame,6);
    box(x,-1.03,2.05,.50,.19,2.3,C.steel,0);
    beam([x,-.62,.53],[x,-1.02,2.8],.24,C.frame);
    beam([x,.40,.52],[x,.85,1.05],.28,C.orange);
    box(x,.90,1.11,.39,.31,.53,C.steel,0);
  }
  // Starboard tank sits in two welded saddle mounts; a compact manifold
  // connects it to the drive and all tubes meet a solid part.
  cyl(-.78,-.06,-1.48,3.64,.69,.69,C.tank,5);
  ball(-2.60,-.06,-1.48,.56,.69,.69,C.tank);
  ball(1.04,-.06,-1.48,.56,.69,.69,C.cream);
  for(const x of [-2.03,.62]){
    cyl(x,-.06,-1.48,.25,.76,.76,C.dark,6);
    box(x,-.45,-.99,.30,.43,1.41,C.frame,0);
    box(x,.28,-.92,.30,.33,1.27,C.frame,0);
  }
  cyl(-.95,.69,-1.47,2.63,.19,.19,C.orange,5);
  beam([-2.24,.69,-1.47],[-3.52,.41,-.72],.26,C.rust);
  // Small aft block and one central engine, with a welded thermal collar.
  hull([[-4.33,1.03,1.04],[-3.92,1.16,1.18],[-2.92,.78,.83]],C.frame,6,0,0,true);
  bell(-4.23,0,0,.92);
  for(const side of [-1,1]){
    box(-3.42,.79,side*.67,1.10,.19,.55,C.steel,2);
    box(-3.25,-.66,side*.69,1.19,.34,.41,C.dark,6);
  }
  box(1.76,.74,0,.75,.33,1.25,C.primer,6);
  box(1.76,.95,0,.44,.15,.69,C.steel,0);
  return finish();
}

export function patrolGeometry() {
  const {hull,box,cyl,beam,bell,finish}=builder();
  // A military patrol/interceptor: symmetric, compact armored propulsion
  // spine, buried systems, blunt sensor prow, protected radiator banks.
  hull([[-8.6,1.85,1.95],[-6.7,2.6,2.58],[-4.9,2.12,2.28],[6.2,2.1,2.28],[8.65,1.74,1.83],[11.6,.88,1.05]],C.slate,0,0,0,true);
  hull([[6.5,1.41,1.75],[8.7,1.64,1.76],[11.8,.78,1.06]],C.white,0);
  hull([[-5.5,1.98,1.72],[6.0,1.98,1.72],[8.0,1.68,1.52]],C.black,6,.20,0);
  for(const z of [-1,1]) {
    // replaceable ceramic armor plates, black service gaps and restrained red ID strip
    for(const [x,l] of [[-3.65,2.7],[-.39,3.2],[3.1,3.2],[5.89,2.0]]) {
      hull([[x-l/2,1.62,.58],[x-l/2+.30,1.91,.75],[x+l/2-.30,1.91,.75],[x+l/2,1.62,.58]],C.armor,0,.0,z*2.03,true);
      box(x,.05,z*2.79,l*.69,.37,.12,C.dark,6);
    }
    box(5.82,.26,z*2.87,1.14,.65,.12,C.red,0);
    box(8.29,.31,z*1.78,1.12,.48,.28,C.slate,6); // sealed sensor/service blister
    // recessed weapon doors (purely decorative), paired rugged sensor fairings
    hull([[.55,.52,.69],[1.0,.80,.88],[5.3,.80,.88],[5.75,.52,.69]],C.frame,0,2.03,z*1.24);
    box(3.3,2.88,z*1.24,3.4,.11,1.2,C.dark,6);
    box(-1.7,-1.93,z*1.2,3.1,.75,1.38,C.steel,0);
    hull([[-7.6,.67,.76],[-6.5,.80,1.05],[-2.8,.68,.88]],C.dark,6,0,z*3.18);
    box(-5.04,.8,z*3.25,4.1,.21,1.34,C.steel,2);
    box(-5.04,-.8,z*3.25,4.1,.21,1.34,C.steel,2);
    beam([-7.0,.25,z*2.4],[-6.1,.25,z*4.15],.38,C.armor);
    beam([-3.8,.25,z*2.4],[-4.2,.25,z*4.15],.38,C.armor);
  }
  // Four smaller bells in a 2 x 2 cluster, recessed inside a chamfered
  // propulsion armour cage. Open aft: shielding never covers the exhaust.
  for(const y of [-1,1])for(const z of [-1,1]){
    bell(-8.72,y*1.01,z*1.12,.83);
    box(-7.48,y*.99,z*1.12,1.07,1.47,1.53,C.dark,6);
  }
  for(const y of [-1,1]){
    hull([[-10.05,.19,2.15],[-9.43,.25,2.42],[-6.95,.36,2.52]],C.armor,0,y*2.19,0,true);
    box(-8.38,y*2.46,0,1.74,.18,3.64,C.slate,2);
    box(-9.30,y*2.43,0,.22,.19,3.96,C.steel,0);
  }
  for(const z of [-1,1]){
    hull([[-10.05,1.90,.20],[-9.43,2.22,.28],[-6.95,2.38,.36]],C.armor,0,0,z*2.39,true);
    box(-8.48,0,z*2.71,1.96,2.92,.14,C.dark,2);
    box(-9.32,0,z*2.69,.22,3.12,.18,C.steel,0);
  }
  // A recessed cruciform bulkhead divides the four drive bays.
  box(-8.54,0,0,1.85,.23,4.62,C.dark,6);
  box(-8.54,0,0,1.85,4.06,.22,C.dark,6);
  box(10.9,.02,0,.95,.70,1.3,C.black,6);
  box(11.47,.04,0,.10,.39,.92,C.slate,6);
  box(6.4,2.17,0,1.35,.65,1.10,C.slate,0);
  beam([6.4,2.50,0],[6.4,3.10,0],.20,C.steel);
  return finish();
}

// Lit, nearest-filtered pixel surfaces with world-space key/fill, retained
// scan-sweep animation and flash illumination. The original draw() still
// controls pose, identification, fading, minimum size and all indicators.
export function shipMaterial(nuke, player=false) {
  const U={
    uNuke:nuke,uA:{value:1},uS:{value:9},uT:{value:new T.Vector3(.45,.62,1)},
    uD:{value:new T.Vector3(1,0,0)},uAtlas:{value:atlas},
    uHull:{value:1},uBurn:{value:0},uPlayer:{value:player?1:0},
    uKey:{value:new T.Vector3(.33,.82,.47)},uLight:{value:1}
  };
  return {U,material:new T.ShaderMaterial({
    uniforms:U,side:T.FrontSide,
    vertexShader:`
      attribute vec3 tint;attribute float style;
      varying vec3 wp,lp,vN,vTint;varying vec2 vUV;varying float vStyle;
      void main(){
        lp=position;vTint=tint;vUV=uv;vStyle=style;
        vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;
        vN=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      uniform vec4 uNuke;uniform float uA,uS,uHull,uBurn,uPlayer;
      uniform sampler2D uAtlas;uniform vec3 uT,uD,uKey;uniform float uLight;
      varying vec3 wp,lp,vN,vTint;varying vec2 vUV;varying float vStyle;
      void main(){
        if(uA<.99&&fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)>uA)discard;
        vec3 n=normalize(vN);
        float style=floor(vStyle+.5);
        vec2 uv=clamp(vUV,.0,1.);
        vec2 texUV=vec2((style+(uv.x*30.+1.)/32.)/8.,(uv.y*30.+1.)/32.);
        float p=texture2D(uAtlas,texUV).r;
        float key=max(0.,dot(n,normalize(uKey)));
        float fill=max(0.,dot(n,normalize(vec3(-.7,-.25,.63))));
        float shade=.45+.69*floor(key*4.+.5)/4.+.22*fill;
        vec3 c=vTint*p*shade*uLight;
        // Crisp lit edges and subtle rim separation without flattening the silhouette.
        float rim=pow(1.-max(0.,dot(n,normalize(cameraPosition-wp))),3.);
        c+=vTint*rim*.075;
        if(style==7.&&uPlayer>.5) c+=vec3(.36,.8,1.)*uBurn*p*.84;
        if(uPlayer>.5){c=mix(c,vec3(.74,.13,.07)*(shade*.7+.3),(.50*(1.-uHull))); }
        if(uNuke.w>.004){vec3 q=uNuke.xyz-wp;float d=max(.001,length(q));c+=vec3(1.,.96,.9)*uNuke.w*max(0.,dot(n,q/d))/(1.+d*d*2.2);}
        if(uS<6.){
          float x=dot(lp,uD)/12.*.5+.5,e=uS/.75-x*1.15,ln=fract(x*16.);
          float L=exp(-abs(e)*16.),tail=e>0.?exp(-uS*.55):0.;
          c=mix(c,c*.35,tail*.8);c+=mix(uT,vec3(1.),.55)*L*1.4+uT*tail*(.16+1.05*smoothstep(.5,.7,ln)*(1.-smoothstep(.85,1.,ln)));
        }
        gl_FragColor=vec4(c,1.);
      }`
  })};
}
