// Deterministic visual geometry. Each near rock has 500 original lidar cells;
// the optional close shell subdivides those cells without increasing scan work.
import * as T from 'three';
import { len, L3, dot3, sub, mad, mul } from './sim.js';
const TAU = Math.PI * 2;
const RNG = (s) => () => {
  s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) | 0;
  s ^= s >>> 13;
  return (s >>> 0) / 4294967296;
};
const smooth = (a,b,x) => {const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const unit = p => mul(p, 1/(L3(p)||1));
const mid = (a,b) => unit(mad(a,sub(b,a),.5));
const neutral = [[.64,.65,.68],[.84,.85,.87],[.46,.48,.51],[.72,.73,.75]];
function profile(n) {
  const R=RNG(n*7919+11);
  for(let i=0;i<5;i++)R();
  const q=[R()*6,R()*6,R()*6,R()*6];
  const dir=()=>{const y=R()*2-1,a=R()*TAU,k=Math.sqrt(1-y*y);return [Math.cos(a)*k,y,Math.sin(a)*k];};
  const cuts=Array.from({length:11},()=>[...dir(),.66+R()*.22]);
  const stretch=[1+R()*.12,.72+R()*.3,.82+R()*.2];
  // One or two ancient, dominant impact bowls, plus overlapping smaller
  // strikes. Angular radius, depth, worn asymmetric raised rim.
  const pits=Array.from({length:8},(_,i)=>({
    p:dir(),radius:i===0?.65+R()*.18:i===1?.44+R()*.21:.18+R()*.29,
    depth:i===0?.24+R()*.09:i===1?.18+R()*.07:.085+R()*.115,
    phase:R()*TAU
  }));
  return p=>{
    const [x,y,z]=p;
    let d=1+.17*Math.sin(2.6*x+q[0])*Math.cos(2.3*y+q[1])
      +.1*Math.sin(4.4*z+q[2]+2*x)+.05*Math.sin(8*y+6*x+q[3]);
    for(const c of cuts){const k=x*c[0]+y*c[1]+z*c[2];if(k>.2)d=Math.min(d,c[3]/k);}
    let dents=0;
    for(const pit of pits){
      const angle=Math.acos(Math.max(-1,Math.min(1,dot3(p,pit.p))));
      const r=angle/(pit.radius*(1+.13*Math.sin(9*x+7*y+pit.phase)*Math.cos(8*z+pit.phase)));
      if(r>1.45)continue;
      const bowl=(1-smooth(.08,.86,r));
      const rim=Math.max(0,1-Math.abs(r-.94)/.30);
      dents-=pit.depth*bowl;
      dents+=pit.depth*.16*rim*(.52+.48*Math.sin(10*y+6*z+pit.phase)**2);
    }
    // Smaller scallops and fractured facets on top of the old battered shape.
    const chipped=.026*Math.sin(x*17+y*13+q[1])*Math.cos(z*19-x*8+q[2])
      +.015*Math.sin(x*29-z*12+q[0])*Math.cos(y*21+q[3]);
    d=Math.max(.34,d+Math.max(-.37,dents)+chipped);
    return [x*d*stretch[0],y*d*stretch[1],z*d*stretch[2]];
  };
}
function face(a,b,c,parent) {
  const u=sub(b,a),w=sub(c,a);
  let m=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
  const A=L3(m)/2;
  m=mul(m,1/(2*A||1));
  const o=mul([a[0]+b[0]+c[0],a[1]+b[1]+c[1],a[2]+b[2]+c[2]],1/3);
  return {a,b,c,n:m,o,A,parent};
}
function triangles(detail,surface,subdivide=false) {
  const seed=new T.IcosahedronGeometry(1,detail),p=seed.attributes.position;
  const coarse=[],fine=[];
  for(let i=0;i<p.count;i+=3){
    const [a,b,c]=[i,i+1,i+2].map(j=>unit([p.getX(j),p.getY(j),p.getZ(j)]));
    const A=surface(a),B=surface(b),C=surface(c),id=i/3;
    coarse.push(face(A,B,C,id));
    if(subdivide){
      const ab=surface(mid(a,b)),bc=surface(mid(b,c)),ca=surface(mid(c,a));
      fine.push(face(A,ab,ca,id),face(ab,B,bc,id),face(ca,bc,C,id),face(ab,bc,ca,id));
    }
  }
  seed.dispose();
  return {coarse,fine};
}
function mesh(faces,far=false) {
  const p=[],ids=[],shade=[];
  for(const f of faces) {
    p.push(...f.a,...f.b,...f.c);
    for(let i=0;i<3;i++){
      ids.push(far?0:f.parent);
      shade.push(.5+.3*f.n[1]+.2*f.n[0]);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('f',new T.Float32BufferAttribute(ids,1));
  g.setAttribute('h',new T.Float32BufferAttribute(shade,1));
  return g;
}
const key=p=>p.map(x=>Math.round(x*1e5)).join();
function edges(faces) {
  const E=new Map();
  for(const f of faces)for(const [a,b] of [[f.a,f.b],[f.b,f.c],[f.c,f.a]]){
    const ka=key(a),kb=key(b),k=ka<kb?ka+'|'+kb:kb+'|'+ka;
    const e=E.get(k);
    if(e)e.f2=f;else E.set(k,{a,b,f1:f,f2:f});
  }
  return E;
}
function scanLines(faces,n,count) {
  const R=RNG(n*13159+103);
  const lp=[],lf=[],lc=[];
  const add=(a,b,id,c,k)=>{
    lp.push(...a,...b);lf.push(id,id);
    for(let i=0;i<2;i++)lc.push(c[0]*k,c[1]*k,c[2]*k);
  };
  // Mineral flecks and crease overlays stay neutral; warning/heat colours
  // are still applied by the original game shader when actually relevant.
  for(const e of edges(faces).values()){
    const d=dot3(e.f1.n,e.f2.n);
    if(d<.965)add(e.a,e.b,e.f2.parent,neutral[1],Math.min(.72,.12+(1-d)*2.2));
  }
  const folds=lp.length/3;
  const total=faces.reduce((s,f)=>s+f.A,0),cum=[];
  let t=0;
  for(const f of faces){t+=f.A/total;cum.push(t);}
  const DY=1/58;
  for(let i=0;i<count;i++){
    const z=R();let lo=0,hi=faces.length-1;
    while(lo<hi){const m=(lo+hi)>>1;cum[m]<z?lo=m+1:hi=m;}
    const f=faces[lo],ys=[f.a[1],f.b[1],f.c[1]],y0=Math.min(...ys),y1=Math.max(...ys);
    let y=(Math.round((y0+R()*(y1-y0))/DY)+.5)*DY;
    if(y<=y0||y>=y1)y=y0+R()*(y1-y0);
    const X=[];
    for(const [a,b] of [[f.a,f.b],[f.b,f.c],[f.c,f.a]])
      if((a[1]-y)*(b[1]-y)<0)X.push(mad(a,sub(b,a),(y-a[1])/(b[1]-a[1])));
    if(X.length<2)continue;
    const d=sub(X[1],X[0]),L=L3(d);
    if(L<1e-4)continue;
    const dl=Math.min(L,.014+R()*.024),s0=R()*(L-dl),
      a=mad(X[0],d,s0/L),b=mad(X[0],d,(s0+dl)/L);
    const c=neutral[Math.floor(R()*neutral.length)];
    const k=(.22+.50*R()*R())*(.65+.35*(.5+.5*f.n[1]))*(R()>.985?1.3:1);
    add(mad(a,f.n,.004),mad(b,f.n,.004),f.parent,c,k);
  }
  const L=new T.BufferGeometry();
  L.setAttribute('position',new T.Float32BufferAttribute(lp,3));
  L.setAttribute('f',new T.Float32BufferAttribute(lf,1));
  L.setAttribute('c',new T.Float32BufferAttribute(lc,3));
  return {L,folds,total:lp.length/3};
}
function rim(faces){
  const p=[],n1=[],n2=[];
  for(const e of edges(faces).values()){
    p.push(...e.a,...e.b);n1.push(...e.f1.n,...e.f1.n);n2.push(...e.f2.n,...e.f2.n);
  }
  const L=new T.BufferGeometry();
  L.setAttribute('position',new T.Float32BufferAttribute(p,3));
  L.setAttribute('f',new T.BufferAttribute(new Float32Array(p.length/3),1));
  L.setAttribute('n1',new T.Float32BufferAttribute(n1,3));
  L.setAttribute('n2',new T.Float32BufferAttribute(n2,3));
  return L;
}
export function asteroidShapes(){
  return Array.from({length:9},(_,n)=>{
    const s=profile(n),{coarse:faces,fine}=triangles(4,s,true),far=triangles(2,s).coarse;
    const high=scanLines(fine,n,15000),low=scanLines(faces,n,4000);
    return {g:mesh(fine),coarse:mesh(faces),faces,far:mesh(far,true),rim:rim(far),
      L:high.L,folds:high.folds,total:high.total,coarseLines:low.L,coarseFolds:low.folds,coarseTotal:low.total};
  });
}

// Crushed stone and grey regolith, without metallic orange mineral islands.
export const rockSurfaceGLSL = `
vec3 rockSurface(vec3 localRock,vec3 n,vec3 keyDirection){
  vec3 cell=floor(localRock*22.);
  float pix=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
  float bands=sin(localRock.x*8.1+localRock.z*4.6)+cos(localRock.y*7.4-localRock.z*5.2);
  float v=.128+.055*floor((bands+2.)*1.1)/4.;
  vec3 base=vec3(v*.95,v,v*1.05);
  float sun=.49+.51*floor(max(0.,dot(n,normalize(keyDirection)))*5.+.5)/5.;
  float tex=.68+.32*floor(pix*4.)/3.;
  return base*sun*tex;
}
`;
