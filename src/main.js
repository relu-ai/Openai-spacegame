import * as T from 'three';
import {
  tgo,
  GAIN,
  MODES,
  fly,
  launch,
  nextD,
  KM,
  G,
  K,
  L3,
  dot3,
  sub,
  mad,
  mul,
  push,
  len,
  make,
  revive,
  step,
  clear,
  helm,
  haze,
  DUST,
  BLAST,
  seenFrom,
  burst,
  fill,
} from './sim.js';
import { arrive, hunt } from './enemy.js';
const TAU = Math.PI * 2,
  V = (a) => new T.Vector3(a[0], a[1], a[2]),
  fib = (n) =>
    Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / n,
        r = Math.sqrt(1 - y * y),
        a = i * 2.39996;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
const INK = [0.95, 0.95, 0.99],
  BLUE = [0.46, 0.47, 0.98],
  PALE = [0.66, 0.68, 1],
  WARN = [1, 0.89, 0.63],
  RED = [1, 0.38, 0.29],
  FOEC = [1, 0.4, 0.68];
// ---------- scene
const ren = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
ren.setClearColor(0x05040b);
ren.xr.enabled = true;
ren.xr.setReferenceSpaceType('local');
ren.xr.setFramebufferScaleFactor(1.4);
document.body.prepend(ren.domElement);
const el = ren.domElement;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(62, 1, 0.02, 60);
scene.add(cam);
const SHIP = new T.Vector3(0, -0.12, -0.68),
  RAD = 5.2,
  RING = 0.12,
  EX = 1.6,
  FULL = RING / Math.pow(0.4, 1 / EX); // metres: display centre and size, 4 g ring, 10 g pull
const pit = new T.Group(),
  tank = new T.Group();
scene.add(pit);
pit.add(tank);
tank.position.copy(SHIP);
let zoom = 0.0155;
tank.scale.setScalar(zoom); // metres per km
const centre = new T.Vector3();
// ---------- shaders
const clip = { uC: { value: centre }, uR: { value: RAD } };
const FADE = 'uniform vec3 uC;uniform float uR;float edge(vec3 w){return uR>0.?(1.-smoothstep(uR*.72,uR,distance(w,uC))):1.;}';
const ROWS = 512,
  FMAX = 512,
  NEVER = 1e6,
  seenAt = new Float32Array(FMAX * ROWS).fill(NEVER),
  seenTex = new T.DataTexture(seenAt, FMAX, ROWS, T.RedFormat, T.FloatType);
seenTex.needsUpdate = true;
const RNG = (s) => () => {
  s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) | 0;
  s ^= s >>> 13;
  return (s >>> 0) / 4294967296;
};
const LOOK = [
  [0.66, 0.64, 0.61],
  [1, 0.98, 0.95],
  [1, 0.56, 0.2],
  [0.95, 0.76, 0.2],
  [0.5, 0.62, 0.95],
]; // grey, bright, orange, ochre, blue
const shapes = Array.from({ length: 9 }, (_, n) => {
  const R = RNG(n * 7919 + 11);
  for (let i = 0; i < 5; i++) R();
  const geo = new T.IcosahedronGeometry(1, 4),
    P = geo.attributes.position,
    q = [R() * 6, R() * 6, R() * 6, R() * 6],
    cuts = Array.from({ length: 11 }, () => {
      const y = R() * 2 - 1,
        a = R() * TAU,
        k = Math.sqrt(1 - y * y);
      return [Math.cos(a) * k, y, Math.sin(a) * k, 0.66 + R() * 0.22];
    }),
    st = [1 + R() * 0.12, 0.72 + R() * 0.3, 0.82 + R() * 0.2];
  for (let i = 0; i < P.count; i++) {
    const l = len(P.getX(i), P.getY(i), P.getZ(i)),
      x = P.getX(i) / l,
      y = P.getY(i) / l,
      z = P.getZ(i) / l;
    let d =
      1 +
      0.17 * Math.sin(2.6 * x + q[0]) * Math.cos(2.3 * y + q[1]) +
      0.1 * Math.sin(4.4 * z + q[2] + 2 * x) +
      0.05 * Math.sin(8 * y + 6 * x + q[3]);
    for (const c of cuts) {
      const k = x * c[0] + y * c[1] + z * c[2];
      if (k > 0.2) d = Math.min(d, c[3] / k);
    }
    P.setXYZ(i, x * d * st[0], y * d * st[1], z * d * st[2]);
  }
  const F = P.count / 3,
    v = (i) => [P.getX(i), P.getY(i), P.getZ(i)],
    faces = [],
    fid = new Float32Array(P.count),
    shade = new Float32Array(P.count);
  let area = 0;
  for (let f = 0; f < F; f++) {
    const a = v(f * 3),
      b = v(f * 3 + 1),
      c = v(f * 3 + 2),
      u = sub(b, a),
      w = sub(c, a);
    let m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const A = L3(m) / 2;
    m = mul(m, 1 / (2 * A || 1));
    const o = mul([a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]], 1 / 3);
    faces.push({ a, b, c, n: m, o, A });
    area += A;
    for (let i = 0; i < 3; i++) {
      fid[f * 3 + i] = f;
      shade[f * 3 + i] = 0.5 + 0.3 * m[1] + 0.2 * m[0];
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', P);
  g.setAttribute('f', new T.BufferAttribute(fid, 1));
  g.setAttribute('h', new T.BufferAttribute(shade, 1));
  // what it is made of, in patches
  const t0 = R() * 9,
    warm = n % 4 !== 3,
    hue = (p) => {
      const a = Math.sin(p[0] * 2.3 + t0) + Math.sin(p[1] * 3.1 + t0 * 1.7) + Math.sin(p[2] * 2.7 + t0 * 0.6),
        b = Math.sin(p[0] * 5 + p[1] * 4 + t0 * 2.2);
      return a > 0.35 && warm ? (b > -0.1 ? 2 : 3) : a < -1.55 ? 4 : b > 0.6 ? 1 : 0;
    };
  const lp = [],
    lf = [],
    lc = [],
    add = (a, b, f, c, k) => {
      lp.push(...a, ...b);
      lf.push(f, f);
      for (let i = 0; i < 2; i++) lc.push(c[0] * k, c[1] * k, c[2] * k);
    };
  // folds between facets
  const E = new Map(),
    key = (p) => p.map((x) => Math.round(x * 1e3)).join();
  faces.forEach((f, i) => {
    for (const [a, b] of [
      [f.a, f.b],
      [f.b, f.c],
      [f.c, f.a],
    ]) {
      const ka = key(a),
        kb = key(b),
        k = ka < kb ? ka + '|' + kb : kb + '|' + ka,
        o = E.get(k);
      if (!o) E.set(k, [i, a, b]);
      else {
        const d = dot3(f.n, faces[o[0]].n);
        if (d < 0.985) add(o[1], o[2], i, LOOK[hue(o[1]) > 1 ? hue(o[1]) : 1], Math.min(0.85, 0.16 + (1 - d) * 2.6));
      }
    }
  });
  const folds = lp.length / 3;
  // dashes laid along level scan lines
  const cum = [];
  let t = 0;
  for (const f of faces) {
    t += f.A / area;
    cum.push(t);
  }
  const N = 15000,
    DY = 1 / 58;
  for (let i = 0; i < N; i++) {
    const z = R();
    let lo = 0,
      hi = F - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      cum[m] < z ? (lo = m + 1) : (hi = m);
    }
    const f = faces[lo],
      ys = [f.a[1], f.b[1], f.c[1]],
      y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    let y = (Math.round((y0 + R() * (y1 - y0)) / DY) + 0.5) * DY;
    if (y <= y0 || y >= y1) y = y0 + R() * (y1 - y0);
    const X = [];
    for (const [a, b] of [
      [f.a, f.b],
      [f.b, f.c],
      [f.c, f.a],
    ])
      if ((a[1] - y) * (b[1] - y) < 0) X.push(mad(a, sub(b, a), (y - a[1]) / (b[1] - a[1])));
    if (X.length < 2) continue;
    const d = sub(X[1], X[0]),
      L = L3(d);
    if (L < 1e-4) continue;
    const dl = Math.min(L, 0.014 + R() * 0.024),
      s0 = R() * (L - dl),
      a = mad(X[0], d, s0 / L),
      b = mad(X[0], d, (s0 + dl) / L),
      c = hue(a),
      k = (0.3 + 0.7 * R() * R()) * (c === 0 ? 0.75 : 1) * (0.62 + 0.38 * (0.5 + 0.5 * f.n[1])) * (R() > 0.97 ? 1.6 : 1);
    add(mad(a, f.n, 0.004), mad(b, f.n, 0.004), lo, LOOK[c], k);
  }
  const L = new T.BufferGeometry();
  L.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
  L.setAttribute('f', new T.Float32BufferAttribute(lf, 1));
  L.setAttribute('c', new T.Float32BufferAttribute(lc, 3));
  return { g, L, faces, folds, total: lp.length / 3 };
});
for (const [n, s] of shapes.entries()) {
  const R = RNG(n * 7919 + 11);
  for (let i = 0; i < 5; i++) R();
  const geo = new T.IcosahedronGeometry(1, 2),
    P = geo.attributes.position,
    q = [R() * 6, R() * 6, R() * 6, R() * 6],
    cuts = Array.from({ length: 11 }, () => {
      const y = R() * 2 - 1,
        a = R() * TAU,
        k = Math.sqrt(1 - y * y);
      return [Math.cos(a) * k, y, Math.sin(a) * k, 0.66 + R() * 0.22];
    }),
    st = [1 + R() * 0.12, 0.72 + R() * 0.3, 0.82 + R() * 0.2];
  for (let i = 0; i < P.count; i++) {
    const l = len(P.getX(i), P.getY(i), P.getZ(i)),
      x = P.getX(i) / l,
      y = P.getY(i) / l,
      z = P.getZ(i) / l;
    let d =
      1 +
      0.17 * Math.sin(2.6 * x + q[0]) * Math.cos(2.3 * y + q[1]) +
      0.1 * Math.sin(4.4 * z + q[2] + 2 * x) +
      0.05 * Math.sin(8 * y + 6 * x + q[3]);
    for (const c of cuts) {
      const k = x * c[0] + y * c[1] + z * c[2];
      if (k > 0.2) d = Math.min(d, c[3] / k);
    }
    P.setXYZ(i, x * d * st[0], y * d * st[1], z * d * st[2]);
  }
  const v = (i) => [P.getX(i), P.getY(i), P.getZ(i)],
    F = P.count / 3,
    shade = new Float32Array(P.count),
    E = new Map(),
    key = (p) => p.map((x) => Math.round(x * 1e3)).join();
  for (let f = 0; f < F; f++) {
    const a = v(f * 3),
      b = v(f * 3 + 1),
      c = v(f * 3 + 2),
      u = sub(b, a),
      w = sub(c, a);
    let m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    m = mul(m, 1 / (L3(m) || 1));
    for (let i = 0; i < 3; i++) shade[f * 3 + i] = 0.5 + 0.3 * m[1] + 0.2 * m[0];
    for (const [x, y] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const ka = key(x),
        kb = key(y),
        k = ka < kb ? ka + '|' + kb : kb + '|' + ka,
        o = E.get(k);
      if (o) o.n2 = m;
      else E.set(k, { x, y, n1: m, n2: m });
    }
  }
  s.far = new T.BufferGeometry();
  s.far.setAttribute('position', P);
  s.far.setAttribute('f', new T.BufferAttribute(new Float32Array(P.count), 1));
  s.far.setAttribute('h', new T.BufferAttribute(shade, 1));
  const p = [],
    n1 = [],
    n2 = [];
  for (const e of E.values()) {
    p.push(...e.x, ...e.y);
    n1.push(...e.n1, ...e.n1);
    n2.push(...e.n2, ...e.n2);
  }
  const L = (s.rim = new T.BufferGeometry());
  L.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  L.setAttribute('f', new T.BufferAttribute(new Float32Array(p.length / 3), 1));
  L.setAttribute('n1', new T.Float32BufferAttribute(n1, 3));
  L.setAttribute('n2', new T.Float32BufferAttribute(n2, 3));
}
const RU = {
    uEye: { value: new T.Vector3() },
    uFoe: { value: new T.Vector4(0, 0, 0, -1) },
    uNuke: { value: new T.Vector4() },
    ...clip,
    uSeen: { value: seenTex },
    uFront: { value: 0 },
    uCycle: { value: 0 },
    uDim: { value: 1 },
  },
  INST = `uniform vec4 uFoe;varying float fgone;uniform sampler2D uSeen;uniform float uFront,uCycle;float lamp(float d,float k){return max(k,.85*(1.-smoothstep(100.,150.,d)));}attribute float f;attribute vec3 iP;attribute vec4 iQ;attribute vec4 iK;varying vec3 wp;varying float d,vis,hot,far;
 vec3 place(){vec3 v=position*iK.x;v+=2.*cross(iQ.xyz,cross(iQ.xyz,v)+iQ.w*v);vec3 p=v+iP;d=length(p);fgone=uFoe.w>0.?uFoe.w-distance(p,uFoe.xyz):-999.;float s=iK.y<0.?-iK.y:texelFetch(uSeen,ivec2(int(f+.5),int(iK.y+.5)),0).r;vis=s<uCycle-.5||(s<uCycle+.5&&d<uFront)?1.:0.;hot=iK.z;far=(1.-smoothstep(230.,330.,d))*mix(.13,1.,exp(-max(0.,d-45.)/75.));wp=(modelMatrix*vec4(p,1.)).xyz;return wp;}`;
// a closed dark hull, so you never see the inside or the far side
const solid = new T.ShaderMaterial({
  uniforms: RU,
  side: T.FrontSide,
  polygonOffset: true,
  polygonOffsetFactor: 1.5,
  polygonOffsetUnits: 2,
  vertexShader:
    INST +
    'attribute float h;varying float k,born;void main(){k=h;born=iK.w;gl_Position=projectionMatrix*viewMatrix*vec4(place(),1.);}',
  fragmentShader:
    FADE +
    `uniform vec4 uNuke;varying float fgone;uniform float uFront,uDim;varying vec3 wp;varying float d,vis,hot,far,k,born;float uFoeD(float g){float f=fract(g*1.1);return smoothstep(.5,.72,f)*(1.-smoothstep(.85,1.,f));}void main(){float e=edge(wp)*smoothstep(0.,.06,far),nearEye=length(wp-cameraPosition);if((born>.5&&d>uFront)||e<.02||nearEye<.2+.16*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5))discard;
    vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));float lit=step(0.,dot(n,uC-wp)),gone=uFront-d;vec3 c=mix(vec3(.022,.023,.04),vec3(.075,.08,.125),clamp(k,0.,1.)*vis)*max(uDim,.85*(1.-smoothstep(100.,150.,d)));
    // the front: a hard bright edge, then contour lines trailing behind it
    float lead=exp(-abs(gone)*1.7),tail=gone>0.?exp(-gone/11.):0.,lines=smoothstep(.55,.75,fract(d*1.35))*(1.-smoothstep(.85,1.,fract(d*1.35)));c+=lit*(vec3(.75,.85,1.)*lead*.9+vec3(.28,.38,.85)*tail*(.16+.75*lines));
    if(fgone>-4.&&fgone<70.){float d2=uFoeD(fgone),L2=exp(-abs(fgone)*1.2),T2=fgone>0.?exp(-fgone/12.):0.;c+=vec3(1.,.4,.68)*L2*.95+vec3(.85,.16,.42)*T2*(.2+.8*d2);}\n    if(uNuke.w>.004){vec3 q=uNuke.xyz-wp;float m=length(q),s=dot(n,uC-wp)<0.&&dot(n,cameraPosition-wp)<0.?-1.:1.;if(dot(n,cameraPosition-wp)<0.)n=-n;c+=vec3(1.,.96,.9)*uNuke.w*max(0.,dot(n,q/m))/(1.+m*m*2.2);}
    gl_FragColor=vec4((c+vec3(.2,.062,.01)*hot)*e+vec3(.016,.013,.03),1.);}`,
});
const wire = new T.ShaderMaterial({
  uniforms: RU,
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  vertexShader:
    INST +
    'uniform float uDim;attribute vec3 c;attribute float edg;varying vec4 col;void main(){vec3 w=place();float gone=uFront-d,flare=gone>0.?exp(-gone/12.):0.,bare=(1.-vis)*edg*((iK.w<.5||d<uFront)?1.:0.);vec3 k=mix(c,vec3(1.,.88,.62)*length(c),min(hot,1.)*.7);col=vec4(k*(lamp(d,uDim)+hot*.4)+(vec3(.5,.62,1.)*.6+c)*flare*1.1+vec3(1.,.4,.68)*(fgone>0.?exp(-fgone/13.):0.)*1.2,max(vis,bare*.3)*far*(1.-smoothstep(112.,146.,d))*smoothstep(.22,.5,length(w-cameraPosition)));gl_Position=vis+bare>0.?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.);}',
  fragmentShader: FADE + 'varying vec4 col;varying vec3 wp;void main(){gl_FragColor=vec4(col.rgb,col.a*edge(wp));}',
});
// outline: an edge counts when one side of it faces you and the other does not. Worked out from between the eyes, so both see the same line
const outline = new T.ShaderMaterial({
  uniforms: RU,
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  vertexShader:
    INST +
    'uniform float uDim;uniform vec3 uEye;attribute vec3 n1,n2;varying vec4 col;vec3 spin(vec3 v){return v+2.*cross(iQ.xyz,cross(iQ.xyz,v)+iQ.w*v);}void main(){vec3 w=place(),e=spin(position*iK.x)+iP-uEye;float on=dot(spin(n1),e)*dot(spin(n2),e)<0.&&(iK.w<.5||d<uFront)?1.:0.,gone=uFront-d,flare=gone>0.?exp(-gone/16.):0.;vec3 k=mix(vec3(.5,.53,.78),vec3(1.,.88,.62),min(hot,1.)*.7);col=vec4(k*(lamp(d,uDim)+hot*.4)+vec3(.55,.68,1.)*flare*1.6+vec3(1.,.4,.68)*(fgone>0.?exp(-fgone/17.):0.)*1.9,on*(1.-smoothstep(250.,330.,d))*mix(.3,.8,exp(-max(0.,d-120.)/90.))*smoothstep(112.,146.,d));gl_Position=on>0.?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.);}',
  fragmentShader: FADE + 'varying vec4 col;varying vec3 wp;void main(){gl_FragColor=vec4(col.rgb,col.a*edge(wp));}',
});
function Batch(geo, mat, cap, count, order) {
  const g = new T.InstancedBufferGeometry();
  for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]);
  const data = new Float32Array(cap * 11),
    b = new T.InstancedInterleavedBuffer(data, 11).setUsage(T.DynamicDrawUsage);
  g.setAttribute('iP', new T.InterleavedBufferAttribute(b, 3, 0));
  g.setAttribute('iQ', new T.InterleavedBufferAttribute(b, 4, 3));
  g.setAttribute('iK', new T.InterleavedBufferAttribute(b, 4, 7));
  if (count) g.setDrawRange(0, count);
  const o = mat !== solid ? new T.LineSegments(g, mat) : new T.Mesh(g, mat);
  o.frustumCulled = false;
  o.renderOrder = order;
  tank.add(o);
  let n = 0;
  return {
    start() {
      n = 0;
    },
    add(k, p) {
      if (n >= cap) return;
      const i = n++ * 11,
        q = k.rot;
      data[i] = p[0];
      data[i + 1] = p[1];
      data[i + 2] = p[2];
      data[i + 3] = q.x;
      data[i + 4] = q.y;
      data[i + 5] = q.z;
      data[i + 6] = q.w;
      data[i + 7] = k.R;
      data[i + 8] = k.row < 0 ? -k.all : k.row;
      data[i + 9] =
        k.hotAt !== undefined
          ? Math.max(danger && danger.k === k ? 1 : 0, (k.heat || 1) * Math.exp(-(w.time - k.hotAt) / 22))
          : danger && danger.k === k
            ? 1
            : 0;
      data[i + 10] = k.born === cycle ? 1 : 0;
    },
    end() {
      g.instanceCount = n;
      o.visible = n > 0;
      b.clearUpdateRanges();
      b.addUpdateRange(0, n * 11);
      b.needsUpdate = true;
    },
  };
}
for (const s of shapes) {
  const ed = new Float32Array(s.L.getAttribute('position').count);
  ed.fill(1, 0, s.folds);
  s.L.setAttribute('edg', new T.BufferAttribute(ed, 1));
  s.hull = Batch(s.g, solid, 200, 0, 0);
  s.lod = [
    [14000, 12],
    [3600, 50],
    [520, 60],
  ].map(([n, cap]) => Batch(s.L, wire, cap, Math.min(s.total, s.folds + 2 * n), 1));
  s.lod.push(Batch(s.far, solid, 260, 0, 0), Batch(s.rim, outline, 300, 0, 1));
}
const uPx = { value: 1 };
function Dots(n, parent) {
  const p = new Float32Array(n * 3),
    c = new Float32Array(n * 4),
    z = new Float32Array(n),
    g = new T.BufferGeometry();
  const A = [
    ['position', p, 3],
    ['col', c, 4],
    ['size', z, 1],
  ].map(([k, a, s]) => {
    const b = new T.BufferAttribute(a, s).setUsage(T.DynamicDrawUsage);
    g.setAttribute(k, b);
    return b;
  });
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { ...clip, uPx },
      vertexShader:
        FADE +
        'attribute vec4 col;attribute float size;uniform float uPx;varying vec4 c;void main(){vec4 w=modelMatrix*vec4(position,1.),v=viewMatrix*w;c=col;c.a*=edge(w.xyz);gl_Position=projectionMatrix*v;gl_PointSize=uPx*size*clamp(.8/max(-v.z,.1),.6,2.);}',
      fragmentShader: 'varying vec4 c;void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=c;}',
    }),
  );
  m.frustumCulled = false;
  parent.add(m);
  let i = 0;
  return {
    start() {
      i = 0;
    },
    add(q, k, a, s = 1) {
      if (i >= n) return;
      p[i * 3] = q[0];
      p[i * 3 + 1] = q[1];
      p[i * 3 + 2] = q[2];
      c[i * 4] = k[0];
      c[i * 4 + 1] = k[1];
      c[i * 4 + 2] = k[2];
      c[i * 4 + 3] = a;
      z[i++] = s;
    },
    end() {
      g.setDrawRange(0, i);
      for (const b of A) {
        b.clearUpdateRanges();
        b.addUpdateRange(0, i * b.itemSize);
        b.needsUpdate = true;
      }
    },
  };
}
// lines with real width, so they hold up in a headset
function Lines(n, parent, clipped) {
  const a = new Float32Array(n * 3),
    b = new Float32Array(n * 3),
    c = new Float32Array(n * 4),
    d = new Float32Array(n),
    g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = [
    ['p', a, 3],
    ['q', b, 3],
    ['col', c, 4],
    ['wd', d, 1],
  ].map(([k, x, s]) => {
    const t = new T.InstancedBufferAttribute(x, s).setUsage(T.DynamicDrawUsage);
    g.setAttribute(k, t);
    return t;
  });
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: clipped === 2,
      side: T.DoubleSide,
      uniforms: clipped ? clip : { uC: clip.uC, uR: { value: -1 } },
      vertexShader:
        FADE +
        'attribute vec3 p,q;attribute vec4 col;attribute float wd;varying vec4 c;varying vec3 wp;void main(){vec4 A=modelMatrix*vec4(p,1.),B=modelMatrix*vec4(q,1.);vec4 w=mix(A,B,position.x);wp=w.xyz;vec3 a=(viewMatrix*A).xyz,b=(viewMatrix*B).xyz,v=mix(a,b,position.x),s=cross(b-a,v);float l=length(s);s=l>1e-7?s/l:vec3(0.,1.,0.);v+=s*position.y*.5*max(wd*.001,-v.z*.0009);c=col;gl_Position=projectionMatrix*vec4(v,1.);}',
      fragmentShader: FADE + 'varying vec4 c;varying vec3 wp;void main(){gl_FragColor=vec4(c.rgb,c.a*edge(wp));}',
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = clipped === 2 ? 2 : 5;
  parent.add(m);
  let i = 0;
  return {
    start() {
      i = 0;
    },
    add(u, v, k, al = 1, w = 1) {
      if (i >= n) return;
      a.set(u, i * 3);
      b.set(v, i * 3);
      c[i * 4] = k[0];
      c[i * 4 + 1] = k[1];
      c[i * 4 + 2] = k[2];
      c[i * 4 + 3] = al;
      d[i++] = w;
    },
    end() {
      g.instanceCount = i;
      for (const t of A) {
        t.clearUpdateRanges();
        t.addUpdateRange(0, i * t.itemSize);
        t.needsUpdate = true;
      }
    },
  };
}
const ink = Lines(2400, tank, true),
  streak = Lines(900, tank, 2),
  hud = Lines(400, scene, false),
  dust = Dots(7000, tank),
  shards = Lines(1400, tank, 2);
// heat
const gc = document.createElement('canvas');
gc.width = gc.height = 128;
{
  const g = gc.getContext('2d'),
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,240,220,1)');
  r.addColorStop(0.07, 'rgba(255,170,110,.85)');
  r.addColorStop(0.3, 'rgba(255,90,62,.3)');
  r.addColorStop(1, 'rgba(255,60,40,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
}
const heat = new T.Sprite(
  new T.SpriteMaterial({
    map: new T.CanvasTexture(gc),
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    transparent: true,
  }),
);
pit.add(heat);
const heats = [heat, new T.Sprite(heat.material.clone())];
pit.add(heats[1]);
const sc = document.createElement('canvas');
sc.width = sc.height = 128;
{
  const g = sc.getContext('2d'),
    q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    q.addColorStop(u, `rgba(255,255,255,${(0.5 * (1 - u * u) ** 2).toFixed(3)})`);
  }
  g.fillStyle = q;
  g.fillRect(0, 0, 128, 128);
}
const st = new T.CanvasTexture(sc),
  puffs = Array.from({ length: 24 }, () => {
    const m = new T.Sprite(new T.SpriteMaterial({ map: st, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
    m.visible = false;
    m.renderOrder = 3;
    pit.add(m);
    return m;
  });
const nc = document.createElement('canvas');
nc.width = nc.height = 256;
{
  const g = nc.getContext('2d'),
    q = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [u, a] of [
    [0, 1],
    [0.12, 1],
    [0.2, 0.82],
    [0.34, 0.4],
    [0.55, 0.14],
    [0.8, 0.03],
    [1, 0],
  ])
    q.addColorStop(u, `rgba(255,255,255,${a})`);
  g.fillStyle = q;
  g.fillRect(0, 0, 256, 256);
}
const nt = new T.CanvasTexture(nc),
  nuke = [0, 1].map((i) => {
    const m = new T.Sprite(
      new T.SpriteMaterial({ map: nt, blending: T.AdditiveBlending, depthWrite: false, depthTest: i === 0, transparent: true }),
    );
    m.visible = false;
    m.renderOrder = 4;
    pit.add(m);
    return m;
  });
const white = new T.Mesh(
  new T.SphereGeometry(0.28, 12, 8),
  new T.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    side: T.BackSide,
    depthTest: false,
    depthWrite: false,
  }),
);
white.renderOrder = 98;
white.visible = false;
white.frustumCulled = false;
cam.add(white);
const foeM = (() => {
  const P = [],
    E = [],
    rb = [
      [12, 0.05],
      [8, 1.3],
      [1, 2],
      [-5.6, 2.1],
      [-6, 3.2],
      [-8, 3],
      [-8, 1.8],
      [-10, 2.5],
    ],
    N = 8,
    pt = (i, j) => {
      const g = ((j + 0.5) / N) * TAU,
        [x, q] = rb[i];
      return [x, Math.cos(g) * q, Math.sin(g) * q];
    };
  for (let i = 1; i < rb.length; i++)
    for (let j = 0; j < N; j++) {
      const a = pt(i - 1, j),
        b = pt(i - 1, j + 1),
        c = pt(i, j + 1),
        d = pt(i, j);
      P.push(...a, ...d, ...c, ...a, ...c, ...b);
      E.push(...c, ...d);
      if (j % 2 === 0) E.push(...a, ...d);
    }
  for (let j = 0; j < N; j++) P.push(-9.4, 0, 0, ...pt(7, j + 1), ...pt(7, j));
  for (const g of [0, TAU / 3, (2 * TAU) / 3]) {
    const y = Math.cos(g),
      z = Math.sin(g),
      y2 = -z * 0.16,
      z2 = y * 0.16,
      f = [
        [-1, 1.8],
        [-5.5, 5.2],
        [-8.5, 5.2],
        [-7, 1.8],
      ].map(([x, q]) => [
        [x, y * q + y2, z * q + z2],
        [x, y * q - y2, z * q - z2],
      ]);
    for (const s of [0, 1]) P.push(...f[0][s], ...f[1][s], ...f[2][s], ...f[0][s], ...f[2][s], ...f[3][s]);
    for (let i = 0; i < 4; i++) {
      const A = f[i],
        B = f[(i + 1) % 4];
      P.push(...A[0], ...B[0], ...B[1], ...A[0], ...B[1], ...A[1]);
      E.push(...A[0], ...B[0]);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  const e = new T.BufferGeometry();
  e.setAttribute('position', new T.Float32BufferAttribute(E, 3));
  const U = {
      uNuke: RU.uNuke,
      uA: { value: 1 },
      uS: { value: 9 },
      uT: { value: new T.Vector3(0.45, 0.62, 1) },
      uD: { value: new T.Vector3(1, 0, 0) },
    },
    m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: U,
        side: T.DoubleSide,
        vertexShader:
          'varying vec3 wp,lp;void main(){lp=position;vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader:
          'uniform vec4 uNuke;uniform float uA,uS;uniform vec3 uT,uD;varying vec3 wp,lp;void main(){if(uA<.99&&fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)>uA)discard;vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));if(dot(n,cameraPosition-wp)<0.)n=-n;float panel=step(.06,fract(lp.x*.5))*step(.05,fract(atan(lp.z,lp.y)*1.2732)),tone=.82+.18*step(.5,fract(sin(dot(floor(vec2(lp.x*.5,atan(lp.z,lp.y)*1.2732)),vec2(41.,17.)))*97.));vec3 b=mix(vec3(.05,.045,.055),vec3(.36,.33,.36)*tone,panel);if(lp.x<-6.&&lp.x>-8.)b=mix(b,vec3(.62,.16,.34),.75);if(lp.x>8.)b=vec3(.5,.14,.28);float l=.3+.75*max(0.,dot(n,normalize(vec3(.35,.8,.45))))+.25*max(0.,dot(n,normalize(vec3(-.6,-.2,.5))));vec3 c=b*l;if(uNuke.w>.004){vec3 q=uNuke.xyz-wp;float d=length(q);c+=vec3(1.,.96,.9)*uNuke.w*max(0.,dot(n,q/d))/(1.+d*d*2.2);}if(uS<6.){float x=dot(lp,uD)/12.*.5+.5,e=uS/.75-x*1.15,ln=fract(x*16.);float L=exp(-abs(e)*16.),tail=e>0.?exp(-uS*.55):0.;c=mix(c,c*.35,tail*.8);c+=mix(uT,vec3(1.),.55)*L*1.4+uT*tail*(.16+1.05*smoothstep(.5,.7,ln)*(1.-smoothstep(.85,1.,ln)));}gl_FragColor=vec4(c,1.);}',
      }),
    );
  const l = new T.LineSegments(e, new T.LineBasicMaterial({ color: 0xff7fb4, transparent: true, depthWrite: false }));
  m.add(l);
  m.matrixAutoUpdate = false;
  m.frustumCulled = l.frustumCulled = false;
  m.visible = false;
  tank.add(m);
  return { m, l, U };
})();
const FAR = 3,
  flare = new T.Sprite(heat.material.clone());
flare.visible = false;
flare.material.depthTest = true;
pit.add(flare);
// text
const FONT = '"Share Tech Mono",ui-monospace,monospace',
  texts = new Map();
function textTex(t, c) {
  const k = t + c;
  let o = texts.get(k);
  if (!o) {
    if (texts.size > 160) {
      for (const v of texts.values()) v.t.dispose();
      texts.clear();
    }
    const e = document.createElement('canvas'),
      g = e.getContext('2d');
    g.font = '44px ' + FONT;
    e.width = Math.ceil(g.measureText(t).width) + 12;
    e.height = 56;
    g.font = '44px ' + FONT;
    g.fillStyle = c;
    g.textBaseline = 'middle';
    g.fillText(t, 6, 29);
    const x = new T.CanvasTexture(e);
    x.minFilter = T.LinearFilter;
    x.generateMipmaps = false;
    x.colorSpace = T.SRGBColorSpace;
    o = { t: x, r: e.width / 56 };
    texts.set(k, o);
  }
  return o;
}
const pool = Array.from({ length: 8 }, () => {
  const s = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }));
  s.center.set(0, 0.5);
  s.visible = false;
  pit.add(s);
  return s;
});
let used = 0;
function label(t, km, c = '#f2f2fc', h = 0.019) {
  const s = pool[used++];
  if (!s) return;
  const o = textTex(t, c);
  if (s.material.map !== o.t) {
    s.material.map = o.t;
    s.material.needsUpdate = true;
  }
  s.scale.set(h * o.r, h, 1);
  s.position.fromArray(km).multiplyScalar(zoom).applyQuaternion(tank.quaternion).add(SHIP);
  s.visible = s.position.distanceTo(SHIP) < RAD;
}
const board = (w, h) => {
  const e = document.createElement('canvas');
  e.width = w * 2000;
  e.height = h * 2000;
  const x = new T.CanvasTexture(e);
  x.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: x, transparent: true, depthWrite: false }));
  m.userData.set = (A) => {
    const g = e.getContext('2d');
    g.clearRect(0, 0, e.width, e.height);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let y = e.height / 2 - (A.reduce((n, a) => n + a[1], 0) * 1.35) / 2;
    for (const [t, z, c] of A) {
      g.font = z + 'px ' + FONT;
      g.fillStyle = c;
      y += (z * 1.35) / 2;
      g.fillText(t, e.width / 2, y);
      y += (z * 1.35) / 2;
    }
    x.needsUpdate = true;
  };
  return m;
};
// ---------- floating text
const heatL = new T.PointLight(0xff5a3c, 0, 2, 1.6),
  msg = board(0.7, 0.16);
msg.position.set(0, 0.3, -0.8);
msg.rotation.x = 0.2;
pit.add(msg);
// the pilot's eyes
const lids = new T.Mesh(
  new T.SphereGeometry(0.3, 24, 16),
  new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: T.BackSide,
    uniforms: { k: { value: 0 }, r: { value: 3 } },
    vertexShader:
      'varying vec3 v;void main(){v=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(v,1.);}',
    fragmentShader:
      'uniform float k,r;varying vec3 v;void main(){float a=acos(clamp(-normalize(v).z,-1.,1.));gl_FragColor=vec4(0.,0.,0.,k*smoothstep(r*.4,r,a));}',
  }),
);
lids.renderOrder = 99;
lids.frustumCulled = false;
cam.add(lids);
// ---------- state
let w,
  run = false,
  clock = 0,
  sclock = 0,
  pace = 1,
  mix = 'Mixed',
  aimAt = [0, 0, -1],
  thr = 0,
  stop = 0,
  nose = [0, 0, -1],
  trail = [],
  tt = [],
  boom = null,
  blast = null,
  downAt = 0,
  foeFix = null,
  foeRung = 0,
  pulseAt = -9,
  toast = 0,
  danger = null,
  fixAt = 0,
  bias = 0.7,
  hint = true,
  free = Array.from({ length: ROWS }, (_, i) => ROWS - 1 - i),
  seenDirty = false,
  sentAt = 0,
  cycle = 1,
  front = 0,
  mark = null,
  neutral = null;
// ---------- lidar
const RANGE = 330, // your scan
  EYE = 144, // visual range: rocks are textured inside this, outlines beyond
  NEAR = 165,
  SWEEP = 2,
  FAST = 230, // speed of a scan front, units per real second
  spin = new T.Quaternion(),
  hold = new T.Vector3();
function shape(k) {
  if (k.s) return;
  k.s = shapes[Math.floor(k.q[0] * 97) % shapes.length];
  k.rot = new T.Quaternion().setFromEuler(new T.Euler(k.q[1], k.q[2], k.q[3]));
  k.R = k.r * 1.04;
  k.n = 0;
  k.born = cycle;
  k.row = -1;
  k.all = 0;
  k.seen = null;
}
function dress(k) {
  shape(k);
  if (k.row >= 0) return true;
  if (!free.length) return false;
  const F = k.s.faces.length;
  k.row = free.pop();
  k.seen = new Uint8Array(F);
  seenAt.fill(k.all || NEVER, k.row * FMAX, (k.row + 1) * FMAX);
  if (k.all) {
    k.seen.fill(1);
    k.n = F;
  }
  seenDirty = true;
  return true;
}
function undress(k) {
  free.push(k.row);
  k.row = -1;
  k.seen = null;
  k.all = k.n ? Math.max(1, cycle - 1) : 0;
  k.n = k.all ? k.s.faces.length : 0;
}
function drop(k) {
  k.gone = true;
  if (!k.s) return;
  if (k.row >= 0) free.push(k.row);
  k.row = -1;
  k.s = null;
  k.n = 0;
}
let close = [];
// which facets can the ship see right now? Those facing it, with no other rock in the way
function look(k, eye) {
  const S = w.s.p,
    c = sub(S, k.p),
    D = L3(c);
  if (D - k.r > RANGE) return false;
  if (D > NEAR) {
    shape(k);
    if (!k.n && clear(w, S, mad(k.p, c, (k.r + 0.3) / D))) {
      k.all = cycle;
      k.n = k.s.faces.length;
    }
    return k.n > 0;
  }
  if (!dress(k)) {
    if (!k.n) {
      k.all = eye ? Math.max(1, cycle - 1) : cycle;
      k.n = k.s.faces.length;
      if (eye) k.born = cycle - 1;
    }
    return true;
  }
  if (eye && k.born === cycle && !k.n) k.born = cycle - 1;
  spin.copy(k.rot).invert();
  hold
    .set(c[0], c[1], c[2])
    .applyQuaternion(spin)
    .multiplyScalar(1 / k.R);
  const v = [hold.x, hold.y, hold.z],
    block = [];
  for (const o of close) {
    if (o === k) continue;
    const e = sub(o.p, S),
      al = -dot3(e, c) / D;
    if (al > 0 && al < D && L3(mad(e, c, al / D)) < o.r + k.r * 1.2) block.push([e, (o.r * 0.88) ** 2]);
  }
  let fresh = 0;
  const row = k.row * FMAX;
  k.s.faces.forEach((f, i) => {
    if (dot3(f.n, sub(v, f.o)) <= 0) return;
    if (block.length) {
      hold.set(f.o[0], f.o[1], f.o[2]).multiplyScalar(k.R).applyQuaternion(k.rot);
      const p = [hold.x - c[0], hold.y - c[1], hold.z - c[2]],
        L = L3(p),
        u = mul(p, 1 / L);
      for (const [e, r2] of block) {
        const al = dot3(e, u);
        if (al > 0 && al < L && dot3(e, e) - al * al < r2) return;
      }
    }
    if (!k.seen[i]) {
      k.seen[i] = 1;
      k.n++;
      fresh++;
      seenAt[row + i] = eye ? cycle - 1 : cycle;
    } else if (eye && seenAt[row + i] === cycle) {
      seenAt[row + i] = cycle - 1;
      fresh++;
    }
  });
  if (fresh) seenDirty = true;
  return fresh > 0;
}
const eyeP = new T.Vector3(),
  eyeD = new T.Vector3(),
  inv = new T.Matrix4();
let det = 1,
  fms = 13,
  fAt = 0,
  rate = false,
  rateAt = 0;
function flush() {
  const now = performance.now();
  if (fAt && now - fAt < 200) fms += (now - fAt - fms) * 0.05;
  fAt = now;
  if (fms > 16.5) det = Math.max(0.35, det * 0.994);
  else if (fms < 14.8) det = Math.min(1, det * 1.0015);
  const s = w.s.p;
  for (const h of shapes) {
    h.hull.start();
    for (const l of h.lod) l.start();
  }
  cam.getWorldPosition(eyeP);
  cam.getWorldDirection(eyeD);
  inv.copy(tank.matrixWorld).invert();
  eyeP.applyMatrix4(inv);
  eyeD.transformDirection(inv);
  RU.uEye.value.copy(eyeP);
  const e = [eyeP.x, eyeP.y, eyeP.z],
    f = [eyeD.x, eyeD.y, eyeD.z];
  for (const k of w.rocks) {
    if (!k.s || !k.n) continue;
    const p = sub(k.p, s),
      D = L3(p);
    if (D - k.r > RANGE || (D - k.r) * zoom > RAD || (det < 0.75 && D > RANGE * (0.35 + 0.8 * det))) continue;
    const v = sub(p, e),
      m = L3(v);
    if (m > k.r * 2 && dot3(v, f) < m * 0.18 - k.r * 1.3) continue;
    if (D - k.r < EYE) {
      k.s.hull.add(k, p);
      k.s.lod[m - k.r < 26 * det ? 0 : m - k.r < 72 * det ? 1 : 2].add(k, p);
    } else k.s.lod[3].add(k, p);
    if (D + k.r > 108) k.s.lod[4].add(k, p);
  }
  for (const h of shapes) {
    h.hull.end();
    for (const l of h.lod) l.end();
  }
  RU.uFront.value = front;
  RU.uCycle.value = cycle;
  RU.uDim.value = w.over ? 0.3 : 0.5 + 0.5 * Math.exp(-Math.max(0, clock - sentPulse - 2) / 10);
  if (seenDirty && clock - sentAt > 0.07) {
    seenDirty = false;
    sentAt = clock;
    seenTex.needsUpdate = true;
  }
}
const inRange = () =>
  w.rocks
    .map((k) => {
      const d = sub(k.p, w.s.p);
      return [k, ...d];
    })
    .filter((o) => len(o[1], o[2], o[3]) < RANGE + o[0].r);
// a front leaves the ship every two seconds. Rocks are worked out just before it reaches them, and it clicks as it lands
let fire = true,
  sentPulse = -99,
  foePulse = null,
  echo = null,
  nearAt = -99,
  lock = null;
function follow2(e) {
  const age = foeFix ? w.time - foeFix.t : 1e9,
    held = e.open && !(w.out > 0) && (age < 33 || clock - nearAt < 0.3),
    h = lock ? w.time - lock.t : 0;
  if (lock) {
    push(lock.p, lock.v, h);
    lock.t = w.time;
  }
  if (!held) return;
  if (!lock || clock - lock.at > 9 || L3(sub(lock.p, e.p)) > 60) lock = { p: [...e.p], v: [...e.v], n: [...e.nose], t: w.time };
  const f = 1 - Math.exp(-h * 1.6);
  lock.p = mad(lock.p, sub(e.p, lock.p), f);
  lock.v = mad(lock.v, sub(e.v, lock.v), f);
  const n = mad(lock.n, sub(e.nose, lock.n), f * 0.8);
  lock.n = mul(n, 1 / (L3(n) || 1));
  lock.a = L3(e.a);
  lock.at = clock;
}
const tq = new T.Quaternion(),
  ta = new T.Vector3();
function tumble(h) {
  for (const k of close) {
    if (!k.rot) continue;
    if (k.w) {
      const z = 1 / (1 + Math.max(0, w.time - k.age - 20) * 0.02);
      ta.set(k.w[0] * z, k.w[1] * z, k.w[2] * z);
    } else {
      if (!k.ax) {
        const a = k.q[1],
          b = Math.cos(k.q[2]);
        k.ax = [Math.cos(a) * Math.sqrt(1 - b * b), b, Math.sin(a) * Math.sqrt(1 - b * b)].map(
          (v) => v * (0.006 + 0.02 * (k.q[3] / 6)) * Math.min(1, 4 / k.r),
        );
      }
      ta.set(k.ax[0], k.ax[1], k.ax[2]);
    }
    const a = ta.length() * h;
    if (a < 1e-6) continue;
    k.rot.premultiply(tq.setFromAxisAngle(ta.normalize(), a)).normalize();
  }
}
function watch() {
  close = [];
  for (const k of w.rocks) {
    const D = L3(sub(k.p, w.s.p));
    if (D < NEAR + 15) close.push(k);
    else if (k.row >= 0 && D > NEAR + 30) undress(k);
  }
  for (let i = 0; i < 3; i++) watch1();
}
function watch1() {
  let best = null;
  for (const k of close) {
    const D = L3(sub(k.p, w.s.p)) - k.r;
    if (D > EYE) continue;
    const t = k.eyed ?? -1;
    if (!best || t < best.t) best = { k, t };
  }
  if (best && clock - best.t > 0.15) {
    best.k.eyed = clock;
    look(best.k, true);
  }
}
function theirs() {
  const f = foePulse,
    U = RU.uFoe.value;
  if (!f) {
    U.w = -1;
    return;
  }
  const q = sub(f.p, w.s.p),
    D = L3(q),
    rad = (clock - f.t) * FAST;
  U.set(q[0], q[1], q[2], rad);
  if (!f.done && rad >= D) {
    f.done = true;
    if (!w.over) {
      const u = mul(q, 1 / (D || 1));
      w.spot ??= { q: 0, seen: -1e9, heat: 0 };
      w.spot.u = u;
      w.spot.seen = w.time;
      w.spot.heardAt = clock;
      pulse({ p: f.p, R: D });
    }
  }
  if (rad > D + 560) foePulse = null;
}
function scan(dt) {
  theirs();
  watch();
  tumble(dt * 3.6);
  front += FAST * dt;
  if (fire && !w.over) {
    fire = false;
    sentPulse = clock;
    w.pulsed = w.time;
    front = 0;
    cycle++;
    ring();
  }
  w.lidar = w.time - (w.pulsed ?? -99) < 3;
  if (!w.blind) fixAt = w.time;
  const e = w.foe;
  if (e) {
    const D = L3(sub(e.p, w.s.p));
    if (foeRung !== cycle && front > D) {
      foeRung = cycle;
      if (D < K.heard && w.time > 1 && front - D < 45) {
        foeFix = { t: w.time, at: clock };
        echo = { p: [...e.p], v: [...e.v], n: [...e.nose], t: clock, w: w.time, mine: true };
        if (!e.open) lock = { p: [...e.p], v: [...e.v], n: [...e.nose], t: w.time, at: clock };
        if (au && !(w.out > 0)) {
          au.tinks = (au.tinks || 0) + 1;
          tone(2300, 0.05, 0.1, au.vol, 'sine', 1900);
          tone(3450, 0.09, 0.05, au.vol, 'sine');
        }
      }
    }
    if (D < K.eye && e.open) nearAt = clock;
    follow2(e);
  } else {
    foeFix = null;
    lock = null;
  }
  if (front < RANGE + 30)
    for (const k of w.rocks) {
      if (k.looked === cycle && k.rung === cycle) continue;
      const D = L3(sub(k.p, w.s.p)) - k.r;
      if (k.looked !== cycle && front + 24 > D) {
        k.looked = cycle;
        look(k);
      }
      if (k.looked === cycle && k.rung !== cycle && front > D) {
        k.rung = cycle;
        if (k.n && D < 85) click(k, D);
      }
    }
}
// ---------- actions
function say(a = '', b = '', hold = 0) {
  toast = hold ? clock + hold : 0;
  msg.userData.set(a ? [[a, 64, '#f2f2fc'], ...(b ? [[b, 38, '#9a9dd6']] : [])] : []);
  document.getElementById('say').textContent = [a, b].filter(Boolean).join('. ');
}
function event(x) {
  const t = w.t,
    e = w.foe;
  if (x === 'burst') {
    const P = w.clouds?.at(-1)?.p;
    if (!P) return;
    const D = L3(sub(P, w.s.p)),
      open = clear(w, P, w.s.p),
      n = 1 / (1 + (D / 55) ** 2);
    blast = { p: [...P], t: clock, white: open ? Math.min(0.72, 1.1 * n) : 0.08 * n };
    buzz(Math.min(1, 0.25 + n), 200 + 500 * n);
    if (au) {
      puff(5200, 0.16, 1.5 * n + 0.1, 'highpass', 0.5);
      puff(170, 2.6, 0.5 + 1.9 * n);
      puff(70, 6.5, 0.5 + 2 * n);
      setTimeout(() => au && puff(110, 3.5, 0.9 * n), 420);
      setTimeout(() => au && puff(85, 4, 0.7 * n), 1100);
      tone(58, 1.5, 0.2 + 0.5 * n, au.vol, 'sine', 24);
    }
    return;
  }
  if (x === 'shatter') {
    const D = w.broken ? L3(sub(w.broken.p, w.s.p)) : 99;
    if (au && D < 110) puff(700, 0.45, 0.9 * (1 - D / 120), 'bandpass', 0.7);
    return;
  }
  if (x === 'ding') {
    for (const h of w.hits || []) ding(h);
    w.hits = [];
    return;
  }
  if (x === 'foeping') {
    if (e && e.R < K.heard) {
      foePulse = { p: [...e.p], t: clock, done: false };
    }
    return;
  }
  if (x === 'paint') {
    paintAt = 0;
    return;
  }
  if (x === 'armed') {
    const q = w.armT || t;
    if (L3(sub(q.p, w.s.p)) < 150) countdown(q.armed / 3.6);
    return;
  }
  if (x === 'launch' && w.blind) return;
  if (x === 'lost') return;
  if (au) {
    if (x === 'bump') {
      puff(160, 0.35, 1.6);
      tone(90, 0.18, 0.5, au.vol, 'sine', 45);
    }
    if (x === 'hit') {
      puff(240, 1.6, 1.7);
      tone(70, 0.9, 0.55, au.vol, 'sine', 28);
    }
    if (x === 'launch') au.beepAt = 0;
    if (x === 'pass') {
      puff(700, 0.7, 1.1, 'bandpass', 0.8);
      tone(420, 0.55, 0.22, au.pan, 'triangle', 130);
    }
  }
  if (x === 'pass') {
    buzz(0.6, 140);
    return;
  }
  if (x === 'launch') buzz(0.3, 60);
  if (x === 'bump') {
    boom = { p: [...w.s.p], t: clock - 1.2, k: 0.35 };
    buzz(Math.min(1, 0.3 + w.impact * 0.1), 160);
  }
  if (x === 'hit' || x === 'wreck') {
    boom = { p: [...w.s.p], t: clock, k: 2 };
    thr = stop = 0;
    say();
    if (x === 'wreck' && au) puff(300, 1.4, 1.6);
    downAt = clock;
    buzz(1, 500);
    for (const h of hands) h.mode = null;
    mouse = null;
  }
}
const carry = () => {
  if (clock - (boom?.t ?? 0) < 0.7) return;
  revive(w);
  w.foe = null;
  w.spot = null;
  w.foeAt = w.time + 50;
  foeFix = null;
  foePulse = null;
  echo = null;
  lock = null;
  mark = null;
  fire = true;
  trail = [];
  tt = [];
  thr = stop = 0;
  say();
};
function torpedo() {
  if (w.over || w.t.state === 'live') return;
  launch(w, nextD(w));
  event('launch');
}
function mode() {
  const n = Object.keys(MODES);
  mix = n[(n.indexOf(mix) + 1) % n.length];
  say(
    'Flight: ' + mix.toLowerCase(),
    {
      Real: 'You keep drifting until you burn the other way',
      Mixed: 'Thrust bends your drift towards your nose',
      Arcade: 'You go where you point, and slow down when you let go',
    }[mix],
    3,
  );
}
function dark() {
  if (w.over || clock - sentPulse < 2.5) return;
  fire = true;
  buzz(
    0.45,
    45,
    hands.find((h) => !h.right && h.src),
  );
}
const qi = new T.Quaternion(),
  vt = new T.Vector3();
// steer: a direction in the seat's frame becomes where the nose should point
function steer(d) {
  vt.copy(d).normalize().applyQuaternion(qi.copy(tank.quaternion).invert());
  aimAt = [vt.x, vt.y, vt.z];
}
// your resting hand is 'straight ahead'. From there the ship points exactly along the line drawn from your hand
const ease = new T.Quaternion(),
  soft = new T.Vector3(0, 0, -1),
  handDir = new T.Vector3(0, 0, -1);
function wrist(d, dt) {
  if (!neutral) {
    neutral = d.clone();
    ease.setFromUnitVectors(neutral, new T.Vector3(0, 0, -1));
  }
  vt.copy(d).applyQuaternion(ease);
  soft.lerp(vt, 1 - Math.exp(-dt * 18)).normalize();
  handDir.copy(soft);
  steer(soft);
}
// follow: the view swings round behind the way you are moving, and slowly levels itself
const FWD = new T.Vector3(0, -0.04, -1).normalize(),
  fv = new T.Vector3(),
  fq = new T.Quaternion(),
  fe = new T.Quaternion(),
  upv = new T.Vector3();
let swing = 0;
const heading = () => {
  const V = L3(w.s.v),
    m = Math.min(1, V / 3);
  const d = mad(mul(nose, 1 - m * 0.75), w.s.v, V > 0.01 ? (m * 0.75) / V : 0);
  fv.set(d[0], d[1], d[2]).normalize().applyQuaternion(tank.quaternion);
  return Math.round(fv.angleTo(FWD) * 57.3);
};
function follow(dt, held) {
  const moving = !held && !w.over && !(w.out > 0) && thr > 0.02;
  swing += ((moving ? 1 : 0) - swing) * (1 - Math.exp(-dt * (moving ? 2.2 : 7)));
  if (swing < 0.01) return;
  heading();
  const ang = fv.angleTo(FWD);
  if (ang > 1e-3) {
    fq.setFromUnitVectors(fv, FWD);
    const rate = Math.min(1.5, Math.max(0, ang - 0.02) * 2.1) * swing;
    fe.identity().slerp(fq, Math.min(1, (rate * dt) / ang));
    tank.quaternion.premultiply(fe);
  }
  upv.set(0, 1, 0).applyQuaternion(tank.quaternion);
  const flat = 1 - Math.abs(upv.z);
  if (flat > 0.1) {
    const roll = Math.atan2(upv.x, upv.y);
    fe.setFromAxisAngle(FWD, 0);
    fe.setFromAxisAngle(new T.Vector3(0, 0, 1), roll * Math.min(1, dt * 0.9 * flat * swing));
    tank.quaternion.premultiply(fe);
  }
  tank.quaternion.normalize();
}
function turn(q, z) {
  tank.quaternion.premultiply(q).normalize();
  zoom = Math.max(0.0035, Math.min(0.06, zoom * z));
}
// ---------- hands
const hands = [0, 1].map((i) => {
  const c = ren.xr.getController(i),
    g = ren.xr.getControllerGrip(i),
    h = ren.xr.getHand(i);
  scene.add(c, g, h);
  const o = {
    i,
    c,
    g,
    h,
    src: null,
    p: new T.Vector3(),
    q: new T.Quaternion(),
    tip: new T.Vector3(),
    dir: new T.Vector3(),
    from: new T.Vector3(),
    mode: null,
    held: 0,
    live: false,
    btn: [],
  };
  c.addEventListener('connected', (e) => {
    o.src = e.data;
    o.right = e.data.handedness !== 'left';
  });
  c.addEventListener('disconnected', () => {
    o.src = null;
    drop1(o);
  });
  for (const n of ['select', 'squeeze']) {
    c.addEventListener(n + 'start', () => {
      o.held++;
      grab(o, n);
    });
    c.addEventListener(n + 'end', () => {
      o.held = Math.max(0, o.held - 1);
      if (n === 'squeeze' || o.src?.hand) drop1(o);
      if (n === 'select') o.busy = false;
    });
  }
  return o;
});
const buzz = (a, ms, o) => {
  for (const h of o ? [o] : hands)
    try {
      h.src?.gamepad?.hapticActuators?.[0]?.pulse(a, ms);
    } catch {}
};
function track() {
  let any = false;
  for (const o of hands) {
    o.live = false;
    if (!o.src) continue;
    const j = o.src.hand && o.h.joints,
      a = j?.['index-finger-tip'],
      b = j?.['thumb-tip'];
    if (a && b && a.visible) {
      o.p.copy(a.position).add(b.position).multiplyScalar(0.5);
      o.tip.copy(a.position);
      o.q.copy(o.c.quaternion);
      o.live = true;
    } else if (!o.src.hand && o.g.visible) {
      o.p.copy(o.g.position);
      o.q.copy(o.g.quaternion);
      o.live = true;
    }
    o.from.copy(o.c.position);
    o.dir.set(0, 0, -1).applyQuaternion(o.c.quaternion);
    if (!o.src.hand) o.tip.copy(o.p).addScaledVector(o.dir, 0.06);
    // into the seat's frame
    for (const v of [o.p, o.tip, o.from]) pit.worldToLocal(v);
    o.dir.applyQuaternion(qi.copy(pit.quaternion).invert());
    o.q.premultiply(qi);
    any ||= o.live;
    const b2 = o.src.gamepad?.buttons || [],
      hit = (n) => {
        const d = !!b2[n]?.pressed,
          r = d && !o.btn[n];
        o.btn[n] = d;
        return r;
      };
    if (!o.src.hand) {
      if (hit(4) && !o.right) dark();
      if (hit(5) && !o.right) {
        rate = !rate;
        say();
      }
      if (hit(3)) recentre();
    }
    o.squeeze = o.src.hand ? 0 : b2[1]?.value || 0;
    o.trig = o.src.hand ? (o.held && o.mode !== 'view' ? 0.84 : 0) : b2[0]?.value || 0;
  }
  return any;
}
// grips hold the display, triggers fly. With bare hands, one pinch flies and two pinches hold the display
function grab(o, n) {
  track();
  if (w.over) {
    o.busy = true;
    carry();
    return;
  }
  if (!o.live) return;
  if (n === 'select' && !o.src.hand) return;
  if (o.src.hand) {
    const q = hands[1 - o.i];
    if (q.held && q.src?.hand) {
      o.mode = q.mode = 'view';
      pair = null;
    }
    return;
  }
  o.mode = 'view';
  pair = null;
  buzz(0.3, 25, o);
}
function drop1(o) {
  o.mode = null;
  pair = null;
}
function controls(dt) {
  thr = stop = 0;
  if (viewing()) return;
  for (const o of hands) {
    if (!o.live) continue;
    if (o.right) {
      if (!o.mode && (neutral || o.trig > 0.03)) wrist(o.dir, dt);
      if (!o.busy && !o.mode) thr = Math.max(0, (o.trig - 0.06) / 0.94);
      const ax = o.src.gamepad?.axes || [],
        x = ax[2] || 0,
        y = ax[3] || 0;
      if (Math.hypot(x, y) > 0.15) {
        looking = clock;
        turn(new T.Quaternion().setFromEuler(new T.Euler(-y * dt * 1.6, x * dt * 2, 0)), 1);
      }
    } else if (!o.busy && !o.mode) stop = o.trig;
  }
  if (thr < 0.04) thr = 0;
  if (stop < 0.04) stop = 0;
}
let pair = null,
  looking = -9;
const viewing = () => hands[0].mode === 'view' && hands[1].mode === 'view';
// both hands hold the display like a ball: their line turns it, their spread zooms it, and moving both together rolls it any way you push
function twoHands() {
  if (!viewing()) {
    pair = null;
    return;
  }
  const a = hands[0],
    b = hands[1],
    d = b.p.clone().sub(a.p),
    m = a.p.clone().add(b.p).multiplyScalar(0.5).sub(SHIP),
    now = { d, m, qa: a.q.clone(), qb: b.q.clone() };
  if (pair && d.length() > 0.04 && pair.d.length() > 0.04) {
    const u0 = pair.d.clone().normalize(),
      u = d.clone().normalize(),
      sw = new T.Quaternion().setFromUnitVectors(u0, u);
    const tw = (q0, q1) => {
        const r = q1.clone().multiply(q0.clone().invert());
        if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w);
        return 2 * Math.atan2(r.x * u.x + r.y * u.y + r.z * u.z, r.w);
      },
      wrist = (tw(pair.qa, a.q) + tw(pair.qb, b.q)) / 2;
    const mv = m.clone().sub(pair.m),
      roll = new T.Vector3(-mv.y, mv.x, 0).multiplyScalar(1 / 0.3),
      rl = roll.length(),
      q = new T.Quaternion().setFromAxisAngle(u, a.src?.hand ? 0 : wrist * 0.8).multiply(sw);
    if (rl > 1e-6) q.premultiply(new T.Quaternion().setFromAxisAngle(roll.multiplyScalar(1 / rl), rl));
    turn(q, d.length() / pair.d.length());
  }
  pair = now;
}
function recentre() {
  const p = new T.Vector3(),
    d = new T.Vector3();
  cam.getWorldPosition(p);
  cam.getWorldDirection(d);
  neutral = null;
  pit.position.copy(p);
  pit.rotation.set(0, Math.atan2(-d.x, -d.z), 0);
  pit.updateMatrixWorld(true);
}
// ---------- drawing
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit3 = (a) => mul(a, 1 / (L3(a) || 1));
const rim = fib(900);
function forecast(T1, dt) {
  const A = [[0, 0, 0]];
  let p = [0, 0, 0],
    v = [...w.s.v],
    n = [...nose];
  const acc = L3(w.s.a);
  for (let u = 0; u < T1; u += dt) {
    v = fly(v, n, acc > 0.001 ? Math.max(thr, 0.05) : 0, mix, dt);
    v = mad(v, n, acc * dt);
    if (stop) {
      const V = L3(v);
      v = V > 0 ? mul(v, Math.max(0, 1 - (K.safe * stop * dt) / V)) : v;
    }
    p = mad(p, v, dt);
    A.push(p);
  }
  return A;
}
function chevrons(d, r, st, n, c, eye) {
  const e = mul(d, 1 / L3(d));
  let s = [e[1] * eye[2] - e[2] * eye[1], e[2] * eye[0] - e[0] * eye[2], e[0] * eye[1] - e[1] * eye[0]];
  const l = L3(s);
  if (l < 0.02) return;
  s = mul(s, 1 / l);
  const k = 1 / zoom;
  for (let i = 0; i < n; i++) {
    const t = mul(e, (r + st * i) * k),
      b = mad(t, e, -0.011 * k);
    ink.add(mad(b, s, 0.009 * k), t, c, 1, 1.6);
    ink.add(t, mad(b, s, -0.009 * k), c, 1, 1.6);
  }
}
function draw() {
  const { s, t } = w,
    live = t.state === 'live' && !w.over,
    k = 1 / zoom,
    rel = (p) => sub(p, s.p);
  ink.start();
  streak.start();
  hud.start();
  dust.start();
  used = 0;
  const v = L3(s.v),
    acc = L3(s.a),
    burning = acc > 0.0001,
    R = RING * k;
  tank.scale.setScalar(zoom);
  pit.updateMatrixWorld(true);
  tank.getWorldPosition(centre);
  cam.getWorldPosition(vt);
  tank.worldToLocal(vt);
  const eye = mul([vt.x, vt.y, vt.z], 1 / (vt.length() || 1));
  const path = (A, c, a, wd) => {
    for (let i = 1; i < A.length; i++) ink.add(A[i - 1], A[i], c, a, wd);
  };
  // dust to feel movement against
  const G0 = 19;
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++)
      for (let l = -4; l <= 4; l++) {
        const q = [
          (Math.round(s.p[0] / G0) + i) * G0 - s.p[0],
          (Math.round(s.p[1] / G0) + j) * G0 - s.p[1],
          (Math.round(s.p[2] / G0) + l) * G0 - s.p[2],
        ];
        if (v > 0.4) streak.add(q, mad(q, s.v, 0.35), BLUE, Math.min(0.75, 0.3 + v * 0.06), 0.8);
        else dust.add(q, BLUE, 0.5, 0.8);
      }
  path(
    trail
      .slice(-9)
      .map(rel)
      .concat([[0, 0, 0]]),
    BLUE,
    0.45,
    1,
  );
  for (const q of w.ts || []) {
    const tr = q.tr || [],
      n = tr.length;
    for (let i = 1; i < n; i++) {
      const f = i / n;
      ink.add(rel(tr[i - 1]), rel(tr[i]), [0.55 + 0.45 * f, 0.18 + 0.68 * f * f, 0.17 + 0.58 * f * f], 0.9, 1.2);
    }
  }
  if (!w.over) {
    const A = forecast(14, 0.35);
    if (burning) path(A, INK, 1, 1.6);
    else if (v > 0.05) for (let i = 1; i < A.length; i += 2) ink.add(A[i - 1], A[i], PALE, 0.9, 1.3);
    for (let i = 0; i < 16; i++) {
      const a = (RING * 0.2 + i * 0.016) * k,
        f = 1 - i / 16;
      ink.add(mul(nose, a), mul(nose, a + 0.006 * k), burning ? WARN : PALE, 0.75 * f, 1);
    }
  }
  // heat
  heats[0].visible = heats[1].visible = false;
  heatL.intensity = 0;
  mark = null;
  const air = w.over
    ? []
    : (w.ts?.length ? w.ts : live ? [t] : [])
        .slice()
        .sort((a, b) => (b === w.t) - (a === w.t))
        .slice(0, 2);
  air.forEach((q, i) => {
    const bl = q === w.t ? w.blind : q.c?.blind;
    if (!bl) q.mark = [...q.p];
    if (bl) return;
    const r = rel(q.p),
      D = L3(r) || 1,
      u = mul(r, 1 / D),
      m = Math.min(RAD * 0.9, D * zoom),
      h = heats[i];
    h.visible = true;
    h.position.copy(V(u)).multiplyScalar(m).applyQuaternion(tank.quaternion).add(SHIP);
    const b = L3(q.a) > 0 ? 1 : 0.45,
      fl = 1 + 1.6 * Math.max(0, 1 - (w.time - q.at) / 5),
      z = Math.min(0.5, 0.09 + 2.4 / (D * KM + 9)) * fl * (0.5 + m * 0.75);
    h.scale.set(z, z, 1);
    h.material.opacity = b;
    if (!i) {
      heatL.position.copy(h.position);
      heatL.intensity = 0.35 * b * fl;
    }
  });
  // the other ship, drawn where it really is, never smaller than you can make out
  flare.visible = false;
  const sp = w.spot,
    awake = !(w.out > 0) && !w.over;
  foeM.m.visible = false;
  if (lock && awake) {
    const al = Math.max(
      foeFix ? Math.min(1, Math.max(0, 1 - (clock - foeFix.at - 6) / 3)) : 0,
      Math.min(1, Math.max(0, 1 - (clock - nearAt) / 1.5)),
    );
    if (al > 0) {
      const o = rel(lock.p),
        n = lock.n,
        A = unit3(cross3(n, Math.abs(n[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])),
        B = cross3(n, A),
        far = L3(sub(o, [vt.x, vt.y, vt.z])) * zoom,
        z = Math.max(Math.max(0.0046, far * 0.0044) * k, 0.22),
        gone = front - L3(o);
      foeM.m.visible = true;
      foeM.m.matrix.set(
        n[0] * z,
        A[0] * z,
        B[0] * z,
        o[0],
        n[1] * z,
        A[1] * z,
        B[1] * z,
        o[1],
        n[2] * z,
        A[2] * z,
        B[2] * z,
        o[2],
        0,
        0,
        0,
        1,
      );
      foeM.m.matrixWorldNeedsUpdate = true;
      foeM.U.uA.value = al;
      {
        const a = echo ? clock - echo.t : 9,
          h = Math.max(0, 1 - a / 4);
        foeM.U.uS.value = a;
        if (echo?.mine) foeM.U.uT.value.set(0.45, 0.62, 1);
        else foeM.U.uT.value.set(1, 0.4, 0.68);
        const d = unit3(o);
        foeM.U.uD.value.set(dot3(d, n), dot3(d, A), dot3(d, B));
        foeM.l.material.opacity = Math.min(1, 0.75 + h) * al;
        if (echo?.mine) foeM.l.material.color.setRGB(1 - 0.45 * h, 0.5 + 0.25 * h, 0.7 + 0.3 * h);
        else foeM.l.material.color.setRGB(1, 0.5 + 0.3 * h, 0.7 + 0.2 * h);
      }
    }
  }
  // heat is seen as heat, whether or not you know how far off it is
  {
    const e = w.foe;
    if (e && awake && e.open && e.R < seenFrom(e.sig)) {
      const P = lock && clock - lock.at < 0.3 ? lock.p : e.p,
        o = rel(P),
        D = L3(o),
        n = Math.min(1, e.sig * 1.5),
        dd = Math.min(RAD * 0.9, D * zoom),
        nn = lock && clock - lock.at < 0.3 ? lock.n : e.nose,
        back = mad(o, nn, -9 * Math.max(Math.max(0.0046, dd * 0.0044) * k, 0.22));
      flare.visible = true;
      flare.position
        .copy(V(unit3(back)))
        .multiplyScalar(Math.min(dd, L3(back) * zoom))
        .applyQuaternion(tank.quaternion)
        .add(SHIP);
      const f = (0.09 + 2.4 / (D * KM + 9)) * (0.35 + 1.5 * n) * (0.5 + dd * 0.75) * (0.95 + 0.1 * Math.random());
      flare.scale.set(f, f, 1);
      flare.material.opacity = Math.min(1, 0.3 + 0.8 * n);
    }
  }
  // proximity sphere
  if (awake) {
    const pa = (clock - pulseAt) / 1.25;
    if (pa >= 0 && pa < 1 && sp?.u) {
      const u = sp.u,
        a = unit3(cross3(u, Math.abs(u[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])),
        b = cross3(a, u);
      for (let i = 0; i < 7; i++) {
        const th = pa * Math.PI * 1.35 - i * 0.15;
        if (th <= 0.03 || th >= Math.PI - 0.03) continue;
        const c = Math.cos(th),
          q = Math.sin(th),
          f = (i ? 0.6 * (1 - i / 7) : 1) * (1 - pa * 0.35) * Math.min(1, q * 2.2);
        for (let j = 0; j < 48; j++) {
          const g = (j / 48) * TAU,
            h = ((j + 1) / 48) * TAU,
            P = (g) => mul(mad(mad(mul(u, c), a, Math.cos(g) * q), b, Math.sin(g) * q), R);
          ink.add(P(g), P(h), FOEC, f, i ? 1.3 : 2.6);
        }
      }
    }
    const face = (u) => {
      let a = cross3(u, eye);
      const l = L3(a);
      a = l > 0.05 ? mul(a, 1 / l) : unit3([eye[2], 0, -eye[0]]);
      return [a, cross3(a, u), 0.55 + 0.45 * Math.max(0, Math.min(1, dot3(u, eye) * 2 + 1))];
    };
    for (const q of air) {
      if (!q.mark) continue;
      const ar = q.armed !== undefined,
        u = unit3(rel(q.mark)),
        old = (q === w.t ? w.blind : q.c?.blind) && !ar,
        [a, b, d] = face(u),
        al = (ar ? ((clock * 16) % 1 < 0.5 ? 1 : 0.15) : old ? 0.6 + 0.3 * Math.sin(clock * 7) : 1) * d,
        z = ar ? 0.14 + 0.16 * (q.armed / 3.6) : 0.14,
        on = (x, y) => mul(unit3(mad(mad(u, a, x), b, y)), R),
        c = [on(z, 0), on(0, z), on(-z, 0), on(0, -z)];
      ink.add(mul(u, R * 0.8), mul(u, R), RED, al, old ? 1.6 : 2.6);
      for (let i = 0; i < 4; i++) ink.add(c[i], c[(i + 1) % 4], RED, al, 2.6);
      if (!old) dust.add(mul(u, R), RED, al, 6);
    }
  }
  if (!w.over && !(w.out > 0)) {
    const c = mul(aimAt, 0.62 * k),
      e2 = [aimAt[1] * eye[2] - aimAt[2] * eye[1], aimAt[2] * eye[0] - aimAt[0] * eye[2], aimAt[0] * eye[1] - aimAt[1] * eye[0]],
      l2 = L3(e2),
      A2 =
        l2 > 0.05
          ? mul(e2, 1 / l2)
          : Math.abs(aimAt[1]) < 0.9
            ? mul([aimAt[2], 0, -aimAt[0]], 1 / Math.hypot(aimAt[2], aimAt[0]))
            : [1, 0, 0],
      B2 = [A2[1] * aimAt[2] - A2[2] * aimAt[1], A2[2] * aimAt[0] - A2[0] * aimAt[2], A2[0] * aimAt[1] - A2[1] * aimAt[0]],
      o = danger ? WARN : INK;
    for (let i = 0; i < 24; i++) {
      if (i % 6 === 5) continue;
      const g = ((i + 0.5) / 24) * TAU,
        g2 = ((i + 1.5) / 24) * TAU,
        r0 = 0.026 * k;
      ink.add(
        mad(mad(c, A2, Math.cos(g) * r0), B2, Math.sin(g) * r0),
        mad(mad(c, A2, Math.cos(g2) * r0), B2, Math.sin(g2) * r0),
        o,
        0.95,
        1.6,
      );
    }
  }
  // ship
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let A = cr(nose, Math.abs(nose[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  A = mul(A, 1 / L3(A));
  const B = cr(nose, A),
    z = 0.0028 * k,
    tip = mul(nose, 11 * z),
    tail = mul(nose, -4 * z),
    sa = w.over ? 0.35 : 1,
    hl = w.hull ?? 1,
    HC =
      hl > 0.85
        ? INK
        : hl > 0.45
          ? WARN.map((v, i) => v + ((INK[i] - v) * (hl - 0.45)) / 0.4)
          : RED.map((v, i) => v + ((WARN[i] - v) * hl) / 0.45),
    fk = hl < 0.5 && Math.random() < 0.25 * (1 - hl) ? 0.35 : 1;
  for (const [d, m] of [
    [A, 5],
    [B, 3],
    [A, -5],
    [B, -3],
  ]) {
    const f = mad(mul(nose, -7 * z), d, m * z);
    ink.add(tip, f, HC, sa * fk, 1.4 + (1 - hl) * 0.8);
    ink.add(f, tail, HC, sa * fk, 1.4 + (1 - hl) * 0.8);
  }
  if (!w.over && burning) {
    const hard = acc / G / GAIN > 4.2,
      fl = (0.02 + 0.07 * Math.min(1, (acc / K.sa) * 1.6)) * (0.85 + 0.15 * Math.random()) * k,
      c = hard ? WARN : INK;
    ink.add(tail, mad(tail, nose, -fl), c, 0.95, hard ? 6 : 4);
    for (const [d, m] of [
      [A, 1.6],
      [B, 1.6],
      [A, -1.6],
      [B, -1.6],
    ])
      ink.add(mad(tail, d, m * z), mad(tail, nose, -fl * 0.7), c, 0.5, 1.5);
  }
  if (!w.over && stop)
    for (const [d, m] of [
      [A, 2.5],
      [A, -2.5],
    ])
      ink.add(mul(nose, 4 * z), mad(mad([0, 0, 0], nose, 12 * z + 0.03 * stop * k), d, m * 3 * z), PALE, 0.8, 2);
  if (boom) {
    const u = clock - boom.t,
      d = Math.min(u * 0.12, 0.07 + u * 0.03) * boom.k * k,
      f = 1 - u / 3.5;
    if (f <= 0) boom = null;
    else {
      const o = rel(boom.p);
      for (let i = 0; i < 380; i++)
        dust.add(mad(o, rim[(i * 7) % 900], d * (0.5 + 0.5 * (((i * 37) % 100) / 100))), [1, 0.5, 0.37], f, 1.6);
    }
  }
  // dust clouds: a loose ball of grains you can fly into and hide behind
  let fog = 0;
  for (const m of puffs) m.visible = false;
  for (const c of w.clouds || []) {
    const h = haze(w, c);
    if (h < 0.5) continue;
    const a = w.time - c.at,
      o = rel(c.p),
      al = Math.min(1, a / 2) * Math.min(1, (DUST.life * 0.8 - a) / 30),
      hot = Math.max(0, 1 - a / DUST.flash),
      s = c.p[0] % 7;
    if (L3(o) * zoom > RAD) continue;
    for (let i = 0; i < 6 && fog < puffs.length; i++) {
      const g = rim[(i * 149 + 37) % 900],
        m = puffs[fog++],
        q = i ? h * 0.5 : 0;
      m.visible = true;
      m.position
        .set(o[0] + g[0] * q, o[1] + g[1] * q, o[2] + g[2] * q)
        .multiplyScalar(zoom)
        .applyQuaternion(tank.quaternion)
        .add(SHIP);
      const z = h * zoom * (i ? 1.9 : 2.5);
      m.scale.set(z, z, 1);
      m.material.opacity = al * (0.2 + 0.2 * hot);
      m.material.color.setRGB(0.6 + 0.4 * hot, 0.5 + 0.46 * hot, 0.44 + 0.48 * hot);
    }
  }
  nuke[0].visible = nuke[1].visible = white.visible = false;
  RU.uNuke.value.w = 0;
  if (blast) {
    const u = clock - blast.t;
    if (u > 7) blast = null;
    else {
      const o = rel(blast.p),
        at = V(o).multiplyScalar(zoom).applyQuaternion(tank.quaternion).add(SHIP),
        grow = 1 - Math.exp(-u * 14),
        glow = Math.exp(-Math.max(0, u - 0.12) / 1.7),
        snap = Math.exp(-u / 0.32);
      for (const [m, size, op] of [
        [nuke[0], 118 * (1 + 0.04 * u), glow],
        [nuke[1], 190, snap * 0.9],
      ]) {
        if (op < 0.004) continue;
        m.visible = true;
        m.position.copy(at);
        const z = size * zoom * (0.25 + 0.75 * grow);
        m.scale.set(z, z, 1);
        m.material.opacity = op;
        m.material.color.setRGB(1, 1 - 0.1 * (1 - glow), 1 - 0.22 * (1 - glow));
      }
      RU.uNuke.value.set(0, 0, 0, 0);
      ta.copy(at);
      pit.localToWorld(ta);
      RU.uNuke.value.set(ta.x, ta.y, ta.z, 2.6 * (0.35 * glow + 0.65 * Math.exp(-u / 0.5)));
      const r0 = Math.min(BLAST * 1.15, 122 * u),
        f = Math.max(0, 1 - u / 1.15) ** 1.3;
      if (f > 0)
        for (let i = 0; i < 900; i++) {
          const q = r0 * (i % 4 ? 1 - (0.05 * (i % 7)) / 7 : 0.55 + 0.4 * (((i * 37) % 100) / 100));
          dust.add(mad(o, rim[i], q), i % 4 ? [0.92, 0.95, 1] : [1, 0.93, 0.82], f * (i % 4 ? 0.75 : 0.95), i % 6 ? 1.8 : 3);
        }
      const wo = blast.white * Math.exp(-Math.max(0, u - 0.05) / 0.22);
      if (wo > 0.01 && !w.over) {
        white.visible = true;
        white.material.opacity = wo;
      }
    }
  }
  shards.start();
  for (const g of w.shrap || []) {
    const a = w.time - g.at,
      f = Math.min(1, (g.life - a) / 3),
      hot = g.hot ? Math.max(0, 1 - a / 7) : 0,
      V1 = L3(g.v);
    if (f <= 0) continue;
    const p = rel(g.p);
    shards.add(
      p,
      mad(p, g.v, -Math.min(0.16, 2.4 / V1)),
      [0.72 + 0.28 * hot, 0.62 + 0.3 * hot, 0.5 + 0.35 * hot],
      f * (0.45 + 0.55 * hot),
      1.1 + hot,
    );
  }
  shards.end();
  for (; used < pool.length; used++) pool[used].visible = false;
  // hands
  const W3 = (p) => pit.localToWorld(vt.copy(p)).toArray();
  for (const o of hands) {
    if (!o.live) continue;
    const on = o.mode ? 1 : 0.6,
      c = o.mode === 'view' ? PALE : INK;
    if (o.src.hand) {
      const j = o.h.joints;
      for (const f of ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) {
        const J = [
          'wrist',
          ...(f === 'thumb'
            ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip']
            : ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']
          ).map((n) => f + '-' + n),
        ]
          .map((n) => j[n])
          .filter((x) => x?.visible);
        for (let i = 1; i < J.length; i++) hud.add(J[i - 1].position.toArray(), J[i].position.toArray(), PALE, on * 0.8, 4);
      }
    } else {
      const r = (x, y, q) => W3(new T.Vector3(x, y, q).applyQuaternion(o.q).add(o.p)),
        P = [
          [-0.018, -0.02, 0.04],
          [0.018, -0.02, 0.04],
          [0.018, 0.02, 0.04],
          [-0.018, 0.02, 0.04],
        ],
        a = P.map((p) => r(...p)),
        b = P.map(([x, y]) => r(x * 0.7, y * 0.7, -0.06));
      for (let i = 0; i < 4; i++) {
        hud.add(a[i], a[(i + 1) % 4], c, on, 1.5);
        hud.add(b[i], b[(i + 1) % 4], c, on, 1.5);
        hud.add(a[i], b[i], c, on, 1.5);
      }
      if (!o.mode) {
        const d = o.right && neutral ? handDir : o.dir;
        for (let i = 0; i < (o.right ? 10 : 1); i++)
          hud.add(
            W3(o.from.clone().addScaledVector(d, o.right ? i * 0.06 : 0)),
            W3(o.from.clone().addScaledVector(d, o.right ? i * 0.06 + 0.045 : 0.2)),
            o.right ? INK : BLUE,
            o.right ? 0.85 * (1 - i / 11) : 0.25,
            o.right ? 1.8 : 1,
          );
      }
    }
  }
  if (viewing()) {
    hud.add(W3(hands[0].p), W3(hands[1].p), PALE, 0.5, 1.2);
  }
  ink.end();
  streak.end();
  hud.end();
  dust.end();
  flush();
  const O = w.over ? 0 : w.out,
    S = w.over ? 0 : w.strain,
    q = O > 0 ? 1 : Math.max(0, (S - 0.12) / 0.88);
  lids.material.uniforms.k.value = O > 0 ? Math.min(1, 0.6 + O / 4) : Math.min(0.995, q * 2.6);
  lids.material.uniforms.r.value = O > 0 ? Math.max(0.02, 0.35 * (1 - O / K.out)) : 1.75 * (1 - q) ** 1.7 + 0.17;
  lids.visible = q > 0;
}
// ---------- sound, all made here
let au = null;
function sound() {
  if (au) {
    au.c.resume();
    return;
  }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  const c = new C(),
    out = c.createDynamicsCompressor(),
    ear = c.createBiquadFilter(),
    vol = c.createGain();
  vol.gain.value = 0.8;
  ear.type = 'lowpass';
  ear.frequency.value = 18000;
  vol.connect(ear).connect(out).connect(c.destination);
  const n = c.sampleRate * 3,
    buf = c.createBuffer(1, n, c.sampleRate),
    d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < n; i++) {
    b = (b + 0.04 * (Math.random() * 2 - 1)) / 1.02;
    d[i] = b * 5;
  }
  for (let i = 0; i < 4000; i++) {
    const k = i / 4000;
    d[i] = d[i] * k + d[n - 4000 + i] * (1 - k);
  } // brown noise that loops cleanly
  const loop = (type, f, q) => {
    const s = c.createBufferSource(),
      l = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = buf;
    s.loop = true;
    s.loopEnd = (n - 4000) / c.sampleRate;
    l.type = type;
    l.frequency.value = f;
    l.Q.value = q;
    g.gain.value = 0;
    s.connect(l).connect(g).connect(vol);
    s.start(0, Math.random());
    return { l, g };
  };
  const pan = c.createPanner();
  pan.panningModel = 'HRTF';
  pan.distanceModel = 'inverse';
  pan.refDistance = 1.6;
  pan.rolloffFactor = 0.35;
  pan.connect(vol);
  const an = c.createAnalyser();
  an.fftSize = 2048;
  out.connect(an);
  const body = c.createGain();
  body.gain.value = 0.9;
  body.connect(out);
  au = {
    c,
    body,
    vol,
    ear,
    buf,
    pan,
    an,
    eng: loop('lowpass', 120, 0.8),
    kick: loop('lowpass', 70, 4),
    jet: loop('bandpass', 1500, 0.7),
    beepAt: 0,
    beeps: 0,
    clicks: 0,
  };
  const hf = c.createBiquadFilter(),
    hg = c.createGain();
  hf.type = 'lowpass';
  hf.Q.value = 3;
  hf.frequency.value = 260;
  hg.gain.value = 0;
  hf.connect(hg).connect(pan);
  au.howl = hg;
  au.howlF = hf;
  au.howlO = [0, 1, 2].map((i) => {
    const o = c.createOscillator(),
      q = c.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 60;
    q.gain.value = i === 2 ? 0.18 : 0.3;
    o.connect(q).connect(hf);
    o.start();
    return o;
  });
}
function tone(f, len, gain, to, type = 'sine', f2 = f) {
  const c = au.c,
    t = c.currentTime,
    o = c.createOscillator(),
    g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.setValueAtTime(gain, t + len * 0.6);
  g.gain.linearRampToValueAtTime(0, t + len);
  o.connect(g).connect(to);
  o.start(t);
  o.stop(t + len + 0.02);
}
function puff(f, len, gain, type = 'lowpass', q = 1) {
  const c = au.c,
    t = c.currentTime,
    s = c.createBufferSource(),
    l = c.createBiquadFilter(),
    g = c.createGain();
  s.buffer = au.buf;
  l.type = type;
  l.frequency.value = f;
  l.Q.value = q;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  s.connect(l).connect(g).connect(au.vol);
  s.start(t, Math.random() * 2);
  s.stop(t + len + 0.02);
}
let lastClick = 0;
function click(k, D) {
  if (!au || w.out > 0 || clock - lastClick < 0.045) return;
  lastClick = clock;
  au.clicks++;
  const c = au.c,
    t = c.currentTime,
    s = c.createBufferSource(),
    l = c.createBiquadFilter(),
    g = c.createGain(),
    n = 1 - D / 85;
  s.buffer = au.buf;
  l.type = 'bandpass';
  l.frequency.value = 1500 + 900 * n;
  l.Q.value = 2.2;
  g.gain.setValueAtTime(0.05 + 0.16 * n * n, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.022);
  s.connect(l).connect(g);
  if (c.createStereoPanner) {
    const q = c.createStereoPanner();
    vt.fromArray(sub(k.p, w.s.p)).applyQuaternion(tank.quaternion).normalize();
    q.pan.value = vt.x * 0.8;
    g.connect(q).connect(au.vol);
  } else g.connect(au.vol);
  s.start(t, Math.random() * 2);
  s.stop(t + 0.04);
}
// rock ahead: a low, woody double knock, nothing like the torpedo's high beep
function knock(n) {
  if (!au) return;
  au.knocks = (au.knocks || 0) + 1;
  const c = au.c;
  for (const d of [0, 0.075]) {
    const t = c.currentTime + d,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(210 + 70 * n, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.06);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.3 + 0.35 * n, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    o.connect(g).connect(au.vol);
    o.start(t);
    o.stop(t + 0.08);
  }
  buzz(
    0.15 + 0.25 * n,
    25,
    hands.find((h) => h.right && h.src),
  );
}
let knockAt = 0,
  warned = null,
  paintAt = 0;
// held in its targeting beam: a hard, dry chatter from its direction that tightens until it fires
function chatter(n) {
  const c = au.c,
    t = c.currentTime,
    o = c.createOscillator(),
    l = c.createBiquadFilter(),
    g = c.createGain(),
    p = c.createStereoPanner?.();
  o.type = 'square';
  o.frequency.value = n % 2 ? 930 : 740;
  l.type = 'bandpass';
  l.frequency.value = 1500;
  l.Q.value = 0.9;
  g.gain.setValueAtTime(0.2, t);
  g.gain.setValueAtTime(0.2, t + 0.032);
  g.gain.linearRampToValueAtTime(0, t + 0.042);
  o.connect(l).connect(g);
  if (p && w.spot?.u) {
    vt.fromArray(w.spot.u).applyQuaternion(tank.quaternion);
    p.pan.value = vt.x * 0.8;
    g.connect(p).connect(au.vol);
  } else g.connect(au.vol);
  o.start(t);
  o.stop(t + 0.05);
  au.paints = (au.paints || 0) + 1;
}
let chat = 0;
function ding(h) {
  const c = au?.c;
  const n = Math.min(1, h.n / 0.12);
  buzz(0.25 + 0.6 * n, 35 + 60 * n);
  if (!c) return;
  let pan = 0;
  if (h.u) {
    vt.fromArray(h.u).applyQuaternion(tank.quaternion);
    pan = Math.max(-0.9, Math.min(0.9, vt.x));
  }
  const out = c.createStereoPanner?.() || c.createGain();
  if (out.pan) out.pan.value = pan;
  out.connect(au.vol);
  for (let i = 0; i < 2 + 3 * n; i++) {
    const t = c.currentTime + (i ? 0.012 + Math.random() * 0.1 : 0),
      s = c.createBufferSource(),
      l = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = au.buf;
    l.type = 'bandpass';
    l.frequency.value = 1700 + Math.random() * 4200;
    l.Q.value = 8;
    g.gain.setValueAtTime((i ? 0.4 + Math.random() * 0.5 : 1.4) * (0.5 + 0.7 * n), t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03 + Math.random() * 0.05);
    s.connect(l).connect(g).connect(out);
    s.start(t, Math.random() * 2);
    s.stop(t + 0.1);
  }
  if (n > 0.45) {
    const t = c.currentTime,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    g.gain.setValueAtTime(0.4 * n, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.18);
  }
  au.dings = (au.dings || 0) + 1;
}
function countdown(T) {
  if (!au) return;
  au.counts = (au.counts || 0) + 1;
  const c = au.c,
    n = Math.max(3, Math.round(T / 0.13));
  for (let i = 0; i < n; i++) {
    const t = c.currentTime + (T * i) / n,
      u = i / n,
      o = c.createOscillator(),
      h = c.createOscillator(),
      g = c.createGain();
    o.type = 'square';
    h.type = 'sine';
    o.frequency.value = h.frequency.value = 1250 + 950 * u;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2 + 0.22 * u, t + 0.003);
    g.gain.setValueAtTime(0.2 + 0.22 * u, t + 0.038);
    g.gain.linearRampToValueAtTime(0, t + 0.055);
    const q = c.createGain();
    q.gain.value = 0.3;
    o.connect(q).connect(g);
    h.connect(g);
    g.connect(au.vol);
    o.start(t);
    h.start(t);
    o.stop(t + 0.06);
    h.stop(t + 0.06);
  }
  buzz(0.9, T * 1000);
}
// your own pulse going out
function ring() {
  if (!au) return;
  const c = au.c,
    t = c.currentTime;
  for (const [f, v, d] of [
    [1180, 0.16, 0.9],
    [1770, 0.05, 0.5],
  ]) {
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.94, t + d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, t + d);
    o.connect(g).connect(au.vol);
    o.start(t);
    o.stop(t + d + 0.02);
  }
  au.rings = (au.rings || 0) + 1;
}
function whoop() {
  au.whoops = (au.whoops || 0) + 1;
  const c = au.c;
  for (let i = 0; i < 3; i++) {
    const t = c.currentTime + 0.02 + i * 0.36,
      l = c.createBiquadFilter(),
      g = c.createGain();
    l.type = 'lowpass';
    l.frequency.value = 2600;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.45, t + 0.03);
    g.gain.setValueAtTime(0.45, t + 0.22);
    g.gain.linearRampToValueAtTime(0, t + 0.3);
    l.connect(g).connect(au.vol);
    for (const [type, m, v] of [
      ['triangle', 1, 1],
      ['sawtooth', 1.006, 0.22],
    ]) {
      const o = c.createOscillator(),
        q = c.createGain();
      q.gain.value = v;
      o.type = type;
      o.frequency.setValueAtTime(330 * m, t);
      o.frequency.exponentialRampToValueAtTime(1150 * m, t + 0.27);
      o.connect(q).connect(l);
      o.start(t);
      o.stop(t + 0.32);
    }
  }
  au.beepAt = clock + 1.15;
  buzz(0.5, 200);
}
function pulse(e) {
  pulseAt = clock;
  if (!au || w.out > 0) return;
  au.pulses = (au.pulses || 0) + 1;
  const c = au.c,
    t = c.currentTime,
    hit = e.R < 165,
    p = c.createPanner();
  p.panningModel = 'HRTF';
  p.refDistance = 9;
  p.connect(au.vol);
  vt.fromArray(unit3(sub(e.p, w.s.p)))
    .multiplyScalar(FAR)
    .applyQuaternion(tank.quaternion)
    .add(SHIP);
  pit.localToWorld(vt);
  if (p.positionX) {
    p.positionX.value = vt.x;
    p.positionY.value = vt.y;
    p.positionZ.value = vt.z;
  } else p.setPosition(vt.x, vt.y, vt.z);
  for (const [d, v] of [
    [0, 1],
    [0.5, 0.22],
    [0.95, 0.08],
  ])
    for (const [f, a, L] of [
      [690, 1, 1.7],
      [1385, 0.16, 0.6],
    ]) {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t + d);
      o.frequency.exponentialRampToValueAtTime(f * 0.965, t + d + L);
      g.gain.setValueAtTime(0, t + d);
      g.gain.linearRampToValueAtTime((hit ? 0.6 : 0.2 + 0.25 * Math.max(0, 1 - e.R / 760)) * v * a, t + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + d + L);
      o.connect(g).connect(p);
      o.start(t + d);
      o.stop(t + d + L + 0.03);
    }
  if (hit) buzz(0.35, 90);
}
function hear() {
  if (!au || au.c.state !== 'running') return;
  const c = au.c,
    t = c.currentTime,
    set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k),
    a = w.over ? 0 : L3(w.s.a) / K.sa,
    hard = Math.max(0, (a - 0.42) / 0.58);
  set(au.eng.g.gain, a > 0.003 ? 0.06 + 0.2 * Math.min(1, a * 1.8) : 0, 0.06);
  set(au.eng.l.frequency, 90 + 520 * Math.min(1, a * 1.6));
  set(au.kick.g.gain, hard * 0.4, 0.08);
  set(au.jet.g.gain, stop && !w.over && L3(w.s.v) > 0.1 ? 0.28 * stop : 0, 0.04);
  set(au.ear.frequency, w.over ? 1200 : w.out > 0 ? 220 : 18000 * Math.pow(0.03, Math.max(0, w.strain - 0.25) / 0.75), 0.1);
  // the listener is your head, the beep sits where the heat is
  const L = c.listener,
    p = new T.Vector3(),
    q = new T.Quaternion();
  (ren.xr.isPresenting ? ren.xr.getCamera() : cam).matrixWorld.decompose(p, q, new T.Vector3());
  const f = new T.Vector3(0, 0, -1).applyQuaternion(q),
    u = new T.Vector3(0, 1, 0).applyQuaternion(q);
  if (L.positionX) {
    for (const [n, v] of [
      ['position', p],
      ['forward', f],
      ['up', u],
    ])
      for (const x of ['X', 'Y', 'Z']) L[n + x].value = v[x.toLowerCase()];
  } else {
    L.setPosition(p.x, p.y, p.z);
    L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
  }
  const pt = (!w.over && w.foe && w.spot?.paint) || 0;
  if (pt && clock >= paintAt) {
    paintAt = clock + Math.max(0.055, 0.15 - pt * 0.011);
    chatter(chat++);
    if (chat % 3 === 0) buzz(0.25, 25);
  }
  // the torpedo's drive: a howl you hear coming, rising as it closes
  {
    const on = w.t.state === 'live' && !w.over && !w.blind && w.t.dv > 0,
      e = on ? Math.min(12, tgo(w) / 3.6) : 12,
      n = on ? 1 - Math.min(1, e / 6) : 0;
    set(au.howl.gain, on ? 0.05 + 0.75 * n * n : 0, on ? 0.12 : 0.25);
    set(au.howlF.frequency, 260 + 1500 * n * n);
    for (const [i, o] of au.howlO.entries()) set(o.frequency, (58 + i * 0.9 + 95 * n * n) * (i === 2 ? 2.01 : 1), 0.1);
  }
  if (danger && !w.over && !(w.out > 0) && clock >= knockAt) {
    const e = danger.u / 3.6,
      n = 1 - Math.min(1, e / 3);
    knockAt = clock + Math.max(0.2, Math.min(0.75, e * 0.28));
    knock(n);
  }
  if (w.t.state === 'live' && !w.over && !w.blind && !(w.out > 0) && !w.t.warned) {
    w.t.warned = true;
    whoop();
  }
  if (w.t.state === 'live' && !w.over && !w.blind) {
    const h = pit.localToWorld(heat.position.clone());
    if (au.pan.positionX) {
      au.pan.positionX.value = h.x;
      au.pan.positionY.value = h.y;
      au.pan.positionZ.value = h.z;
    } else au.pan.setPosition(h.x, h.y, h.z);
    const eta = Math.min(12, tgo(w) / 3.6),
      near = 1 - Math.min(1, eta / 7);
    if (w.t.armed === undefined && clock >= au.beepAt) {
      const gap = Math.max(0.075, Math.min(0.95, eta * 0.15));
      au.beepAt = clock + gap;
      au.beeps++;
      tone(620 + 780 * near * near, Math.min(0.075, gap * 0.6), 0.4 + 0.45 * near, au.pan, 'triangle');
    }
  }
}
// ---------- loop
let prev = 0,
  placed = false,
  rumble = 0,
  flown = false;
function frame(now) {
  if (w.over && clock - downAt > 3.2) carry();
  const dt = Math.min(0.05, (now - prev) / 1000 || 0);
  prev = now;
  clock += dt;
  const xr = ren.xr.isPresenting;
  const lay = xr && ren.xr.getBaseLayer();
  uPx.value = xr
    ? (1.75 * (lay?.framebufferHeight || lay?.textureHeight || 1760)) / 1760
    : Math.min(3, devicePixelRatio || 1) * 1.15;
  if (xr) {
    if (!placed && ren.xr.getCamera().cameras.length && clock - enterAt > 0.25) {
      recentre();
      placed = true;
    }
    track();
    twoHands();
    controls(dt);
  }
  follow(dt * Math.max(pace, 0.5), viewing() || clock - looking < 0.35 || (mouse && !mouse.burn) || fingers.size > 1);
  if (!xr) thr = mouse?.burn ? mouse.thr : keyThr;
  const busy = false,
    look = viewing() || (mouse && !mouse.burn) || fingers.size > 1;
  pace += ((!run || w.over ? 1 : busy ? 0.05 : look ? 0.35 : 1) - pace) * (1 - Math.exp(-dt * (busy || look ? 14 : 5)));
  sclock += dt * pace;
  if (run) {
    let n = dt * 3.6 * pace;
    while (n > 1e-9) {
      const h = Math.min(0.03, n);
      n -= h;
      const s = w.s;
      if (!w.over) {
        s.nose = nose;
        w.jet = w.out > 0 ? 0 : stop;
        helm(s, h, aimAt, thr, stop, mix, w.strain * 0.35, false);
        nose = s.nose;
      }
      const was = w.faints;
      step(w, h);
      hunt(w, h);
      if (w.faints > was) {
        mouse = null;
        say();
      }
      if (w.out < 0) w.out = 0;
      while (w.ev.length) event(w.ev.shift());
    }
    const l = trail.at(-1);
    if (!l || w.time - l[3] > 0.5) {
      trail.push([...w.s.p, w.time]);
      if (trail.length > 160) trail.shift();
      for (const q of w.ts || [])
        if (!q.c?.blind) {
          (q.tr ??= []).push([...q.p]);
          if (q.tr.length > 160) q.tr.shift();
        }
    }
  }
  if (clock - rumble > 0.1 && run && !w.over) {
    rumble = clock;
    const g = L3(w.s.a) / G / GAIN;
    if (g > 0.5)
      buzz(
        Math.min(0.8, g * 0.07),
        110,
        hands.find((h) => h.right && h.src),
      );
  }
  if (thr > 0.05 && !toast && !w.over && !flown) {
    flown = true;
    toast = clock + 3;
  }
  if (toast && clock > toast) say();
  scan(dt * pace);
  danger = null;
  if (!w.over && L3(w.s.v) > 0.2) {
    const A = forecast(11, 0.22);
    for (let i = 1; i < A.length && !danger; i++) {
      const p = [A[i][0] + w.s.p[0], A[i][1] + w.s.p[1], A[i][2] + w.s.p[2]],
        k = close.find((k) => k.n > 5 && L3(sub(p, k.v ? mad(k.p, k.v, i * 0.22) : k.p)) < k.r + 0.15);
      if (k) danger = { k, u: i * 0.22 };
    }
  }
  if (rate && clock - rateAt > 0.5) {
    rateAt = clock;
    say(Math.round(1000 / fms) + ' fps', 'Detail ' + Math.round(det * 100) + '%');
  }
  draw();
  hear();
  ren.render(scene, cam);
}
// ---------- flat screen: mouse or fingers, for a quick look without a headset
let mouse = null,
  keyThr = 0;
addEventListener('visibilitychange', () => {
  if (au) document.hidden ? au.c.suspend() : au.c.resume();
});
addEventListener('keydown', (e) => {
  sound();
  const k = e.key.toLowerCase();
  if (k === 't') torpedo();
  else if (k === 'f') mode();
  else if (k === 'g') dark();
  else if (k === ' ') stop = 1;
  else return;
  e.preventDefault();
});
addEventListener('keyup', (e) => {
  if (e.key === ' ') stop = 0;
});
const fingers = new Map();
let spread0 = 0,
  enterAt = 0;
const shipPx = () => {
    const v = SHIP.clone().project(cam);
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  },
  mPerPx = () => (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(SHIP)) / innerHeight,
  gap = () => {
    const [a, b] = [...fingers.values()];
    return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1]));
  };
const camV = (x, y) => new T.Vector3(x, -y, 0).applyQuaternion(cam.quaternion);
el.addEventListener('pointerdown', (e) => {
  if (ren.xr.isPresenting) return;
  sound();
  el.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) {
    mouse = null;
    spread0 = gap();
    return;
  }
  if (w.over) {
    carry();
    return;
  }
  const c = shipPx(),
    near = (x, y) => Math.hypot(e.clientX - x, e.clientY - y) < 56;
  mouse = { x: e.clientX, y: e.clientY, c, burn: near(...c), thr: 0 };
});
el.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) {
    const g = gap();
    turn(new T.Quaternion(), g / spread0);
    spread0 = g;
    return;
  }
  if (!mouse) return;
  const dx = e.clientX - mouse.x,
    dy = e.clientY - mouse.y;
  if (mouse.burn) {
    const X = e.clientX - mouse.c[0],
      Y = e.clientY - mouse.c[1],
      d = Math.hypot(X, Y);
    if (d > 14) {
      steer(camV(X, Y));
      mouse.thr = Math.min(1, (d - 14) / 130);
    } else mouse.thr = 0;
  } else {
    turn(
      new T.Quaternion()
        .setFromAxisAngle(camV(0, -1), dx * 0.007)
        .multiply(new T.Quaternion().setFromAxisAngle(camV(1, 0), dy * 0.007)),
      1,
    );
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  }
});
const up = (e) => {
  fingers.delete(e.pointerId);
  mouse = null;
};
el.addEventListener('pointerup', up);
el.addEventListener('pointercancel', up);
el.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    turn(new T.Quaternion(), Math.exp(-Math.max(-80, Math.min(80, e.deltaY)) * 0.003));
  },
  { passive: false },
);
function size() {
  if (ren.xr.isPresenting) return;
  const a = innerWidth / innerHeight;
  ren.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  ren.setSize(innerWidth, innerHeight);
  cam.aspect = a;
  cam.fov = 62;
  cam.position.set(0, 0.1, Math.max(0.25, 0.64 / (Math.tan((31 * Math.PI) / 180) * Math.min(1, a)) - 0.68));
  cam.lookAt(0, -0.16, -0.68);
  cam.updateProjectionMatrix();
}
addEventListener('resize', size);
size();
const btn = document.getElementById('vr'),
  note = document.getElementById('note');
(async () => {
  const ok = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false);
  btn.hidden = !ok;
  note.hidden = ok;
  note.textContent = !isSecureContext
    ? 'VR needs this page served over https.'
    : 'Open this page in your headset browser for VR.';
})();
btn.onclick = async () => {
  sound();
  try {
    const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
    enterAt = clock;
    placed = false;
    ren.xr.setFoveation(0);
    s.addEventListener('end', () => {
      document.body.classList.remove('xr');
      pit.position.set(0, 0, 0);
      pit.rotation.set(0, 0, 0);
      setTimeout(size, 50);
    });
    document.body.classList.add('xr');
    flown = false;
    say('Squeeze the right trigger to fly', 'X sends a scan. It can hear you');
    await ren.xr.setSession(s);
  } catch (e) {
    note.hidden = false;
    note.textContent = 'VR did not start: ' + e.message;
  }
};
async function begin() {
  try {
    await document.fonts.load('44px "Share Tech Mono"');
  } catch {}
  w = make(130 / KM);
  w.drop = drop;
  const d = mul(sub(w.t.p, w.s.p), KM / 130);
  tank.quaternion
    .setFromAxisAngle(new T.Vector3(1, 0, 0), 0.3)
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.atan2(d[0], d[2]) + Math.PI - 0.5));
  w.t.state = 'gone';
  w.loop = false;
  w.foeAt = w.time + 30;
  run = true;
  nose = [0, 0, -1];
  vt.set(0.3, 0.1, -1);
  steer(vt);
  nose = [...aimAt];
  say('Drag from the ship to fly', 'Drag space to turn, pinch or scroll to zoom');
  ren.setAnimationLoop(frame);
}
begin();
if (location.hash === '#test')
  window.G_ = {
    get au() {
      return au;
    },
    level() {
      const d = new Float32Array(2048);
      au.an.getFloatTimeDomainData(d);
      return +Math.sqrt(d.reduce((a, v) => a + v * v, 0) / 2048).toFixed(4);
    },
    get w() {
      return w;
    },
    get zoom() {
      return zoom;
    },
    get thr() {
      return thr;
    },
    get stop() {
      return stop;
    },
    get nose() {
      return nose;
    },
    get aim() {
      return aimAt;
    },
    get mix() {
      return mix;
    },
    get pace() {
      return pace;
    },
    get q() {
      return tank.quaternion.toArray();
    },
    get modes() {
      return hands.map((h) => [h.mode, h.live, h.p.toArray().map((v) => +v.toFixed(3))]);
    },
    get pit() {
      return pit.position.toArray();
    },
    info: () => ren.info.render,
    shown: () => w.rocks.filter((k) => k.s && k.n).length,
    get front() {
      return front;
    },
    get follow() {
      return heading();
    },
    get det() {
      return det;
    },
    burst,
    get mark() {
      return mark;
    },
    get fix() {
      return foeFix;
    },
    get lock() {
      return lock;
    },
    get foeVis() {
      return foeM.m.visible;
    },
    get free() {
      return free.length;
    },
    get dim() {
      return RU.uDim.value;
    },
    arrive,
    clear,
  };
