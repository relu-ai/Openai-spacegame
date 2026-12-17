// Shared visual-only asteroid meshes, exact original procedural generation.
// The game and the gallery use the same geometry, LOD and face IDs.
import * as T from 'three';
import { len, L3, dot3, sub, mad, mul } from './sim.js';
const TAU = Math.PI * 2;
export function asteroidShapes() {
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
  return shapes;
}

// Identical scanned-rock mineral surface in play and in the gallery.
export const rockSurfaceGLSL = `
vec3 rockSurface(vec3 localRock,vec3 n,vec3 keyDirection){
  vec3 cell=floor(localRock*19.);
  float pix=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
  float mineral=sin(localRock.x*5.1+localRock.z*3.)+cos(localRock.y*6.4-localRock.z*4.2);
  vec3 base=mix(vec3(.12,.135,.17),vec3(.21,.16,.105),step(.55,mineral)*.65);
  float sun=.58+.42*floor(max(0.,dot(n,normalize(keyDirection)))*4.+.5)/4.;
  float tex=.68+.32*floor(pix*3.)/2.;
  return base*sun*tex;
}
`;
