// The hunter. It flies with your helm and senses with your sensors: it is only ever told a bearing it could really have.
import {
  KM,
  K,
  L3,
  dot3,
  sub,
  mad,
  mul,
  push,
  near,
  clear,
  glow,
  seenFrom,
  helm,
  bounce,
  fireFrom,
  dusty,
  dazzled,
} from './sim.js';
const unit = (a) => {
    const l = L3(a);
    return l > 1e-6 ? mul(a, 1 / l) : [0, 0, -1];
  },
  flat = (a, u) => mad(a, u, -dot3(a, u)),
  any = (r) => {
    let v;
    do v = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1];
    while (L3(v) > 1 || L3(v) < 0.1);
    return unit(v);
  };
const FOE = {
  bold: true, // never hides or goes dark. Set false for the stealthy hunter
  salvo: 2, // torpedoes allowed in the air at once
  beat: 27, // sim seconds between its search pulses
  cold2: 235, // its pulse finds a cold, silent ship this close
  start: 340, // arrives about this far away
  far: 1100, // gives up beyond this once the trail is cold
  cold: 520, // sim seconds without contact before it gives up
  gain: 13,
  lose: 90,
  shoot: 0.66,
  ears: 1000, // hears your pulse this far
  heat: 1.5, // how much better than yours its heat sensor is
  eye: 80, // sees a cold ship this close
  scan: 520, // range of its targeting beam
  tubes: 1e9,
};
function arrive(w, D = FOE.start + (w.rnd() - 0.5) * 70) {
  const r = w.rnd;
  let p;
  for (let i = 0; i < 40; i++) {
    p = mad(w.s.p, any(r), D);
    if (near(w, p, 1).every((k) => L3(sub(k.p, p)) > k.r + 6)) break;
  }
  // it has a rough tip-off, nothing more
  return (w.foe = {
    p,
    v: mul(any(r), 1.5),
    a: [0, 0, 0],
    nose: [0, 0, -1],
    aim: [0, 0, -1],
    thr: 0,
    stop: 0,
    glow: 0,
    sig: 0,
    state: 'listen',
    until: w.time + 8 + r() * 8,
    q: 0,
    bias: r() * 2 - 1,
    est: { p: mad(w.s.p, any(r), 150), v: [0, 0, 0] },
    seen: -1e9,
    sees: false,
    pinged: -1e9,
    cool: 0,
    tubes: FOE.tubes,
    wish: null,
    burning: false,
    gone: 0,
    log: {},
    born: w.time,
    heard1: w.pulsed,
  });
}
// bearings only. Distance has to be earned by moving across, and slips away when the target turns or goes quiet
function track(w, e, dt) {
  const s = w.s,
    d = sub(s.p, e.p),
    R = L3(d) || 1,
    u = mul(d, 1 / R),
    open = clear(w, e.p, s.p) && !dusty(w, e.p, s.p),
    blind = dazzled(w, e.p, s.p);
  const lit = w.time - (e.beam ?? -9) < 0.3 && R < FOE.scan;
  e.sees =
    open &&
    !w.over &&
    ((!blind && R < K.eye + (seenFrom(s.sig || 0) - K.eye) * FOE.heat) || (w.lidar && R < FOE.ears) || R < FOE.eye || lit);
  if (lit && e.sees) {
    e.q = Math.max(e.q, 0.97);
    e.est = { p: [...s.p], v: [...s.v] };
  }
  e.open = open;
  e.R = R;
  const acc = e.pv ? mul(sub(s.v, e.pv), 1 / dt) : [0, 0, 0];
  e.pv = [...s.v];
  if (e.sees) {
    if (w.time - e.seen > 60) {
      e.bias = w.rnd() * 2 - 1;
      e.slip = any(w.rnd);
    }
    e.seen = w.time;
    const cross = L3(flat(sub(s.v, e.v), u)) / R,
      jink = Math.min(1.5, L3(flat(acc, unit(s.v))) / K.sa);
    if (R < 260) e.q += dt / (R < 130 ? 4 : 9);
    e.q += ((dt / FOE.gain) * (0.2 + 0.8 * Math.min(1, cross / 0.013))) / (1 + 5 * jink) - (dt * jink) / 9;
    e.q = Math.max(0.02, Math.min(1, e.q));
    const k = 1 - Math.exp(-dt / (3 + 9 * (1 - e.q)));
    e.est.p = mad(e.p, u, R * (1 + 0.65 * e.bias * (1 - e.q)));
    const off = (L3(s.v) * 0.7 + 1) * (1 - e.q);
    e.est.v = e.est.v.map((v, i) => v + (s.v[i] + (e.slip?.[i] || 0) * off - v) * k);
  } else {
    e.q = Math.max(0, e.q - dt / FOE.lose);
    push(e.est.p, e.est.v, dt);
    if (w.rnd() < dt / 6) push(e.est.v, any(w.rnd), 0.3);
    e.est.v = mul(e.est.v, Math.exp(-0.012 * dt));
  }
}
function shaken(w, e) {
  const c = w.clouds?.at(-1);
  if (!c || c.told) return;
  c.told = true;
  if (L3(sub(c.p, w.s.p)) > 75) return;
  e.q = Math.min(e.q, 0.2);
  e.paint = 0;
  e.slip = any(w.rnd);
  push(e.est.v, any(w.rnd), 1.6);
  push(e.est.p, any(w.rnd), 10);
  e.cool = Math.max(e.cool, w.time + 12);
  e.pinged = Math.max(e.pinged, w.time + (FOE.bold ? 9 : -95));
  e.seen = Math.min(e.seen, w.time - 4);
  e.state = 'listen';
  e.until = w.time + 15 + w.rnd() * 8;
  e.log.dust = (e.log.dust || 0) + 1;
}
function ping(w, e) {
  e.pinged = w.time;
  e.from = [...e.p];
  e.log.ping = (e.log.ping || 0) + 1;
  w.ev.push('foeping');
  if (
    !w.over &&
    ((e.open && e.R < (!FOE.bold || w.lidar || (w.s.sig || 0) > 0.08 ? FOE.scan : FOE.cold2)) ||
      (w.time - (w.pulsed ?? -99) < 25 && e.R < FOE.scan))
  ) {
    e.q = Math.max(e.q, 0.9);
    e.est = { p: [...w.s.p], v: [...w.s.v] };
    e.seen = w.time;
  }
}
const go = (w, e, state, len) => {
  e.state = state;
  e.until = w.time + len;
  e.log[state] = (e.log[state] || 0) + 1;
  e.leg = 0;
};
// a spot with a rock between it and where you are believed to be
function hide(w, e) {
  const ok = near(w, e.p, 3, e)
    .filter((k) => k.r > 3.5)
    .map((k) => {
      const a = unit(sub(k.p, e.est.p)),
        p = mad(k.p, a, k.r + 4.5);
      return { p, d: L3(sub(p, e.p)) };
    })
    .filter((o) => o.d < 85)
    .sort((a, b) => a.d - b.d);
  return ok[0]?.p;
}
const toward = (e, p, V) => {
  const d = sub(p, e.p),
    D = L3(d);
  return mul(d, Math.min(V, Math.sqrt(D * 0.5)) / (D || 1));
};
// in close it does not run: it matches your speed, slides round you and keeps shooting
function tail(w, e, dt, u, R) {
  const r = w.rnd;
  if (!e.side || w.time > e.leg) {
    e.leg = w.time + 18 + r() * 12;
    e.side = unit(e.side ? mad(flat(any(r), u), e.side, 0.8) : flat(any(r), u));
  }
  e.side = unit(flat(e.side, u));
  e.wish = mad(mad(mul(e.side, 6.5), u, R < 45 ? -5 : R > 75 ? 3 : 0), e.est.v, 0.95);
  const m = L3(e.wish);
  if (m > 12.5) e.wish = mul(e.wish, 12.5 / m);
  shoot(w, e, u, R, 0.4, 14, 4.5);
}
// before it fires it has to hold you in its targeting beam. You hear that. Break the line and it starts again
const flying = (w) =>
  (w.ts || []).filter((t) => t.state === 'live').length + (w.t.state === 'live' && !(w.ts || []).includes(w.t) ? 1 : 0);
function shoot(w, e, u, R, q, min, hold = 5.5) {
  const ok =
    w.time - e.seen < 1 &&
    (FOE.bold ? R < FOE.scan || e.q > q : e.q > q) &&
    R > (FOE.bold ? 6 : min) &&
    R < 620 &&
    flying(w) < FOE.salvo &&
    w.time > e.cool &&
    !w.over &&
    e.open &&
    (FOE.bold || clear(w, e.p, e.est.p));
  e.aimedAt = w.time;
  if (ok) {
    e.beam = w.time;
    if (!(e.paint > 0)) w.ev.push('paint');
    e.paint = (e.paint || 0) + e.dt;
    if (e.paint > hold) {
      fireFrom(w, e, e.est);
      e.paint = 0;
      e.cool = w.time + 12 + w.rnd() * 6;
      e.log.fire = (e.log.fire || 0) + 1;
      return true;
    }
  } else {
    e.paint = Math.max(0, (e.paint || 0) - e.dt * 0.45);
    const gone = w.time - e.seen;
    if (
      !e.open &&
      e.q > 0.45 &&
      gone > 3 &&
      gone < 30 &&
      R > 55 &&
      R < 340 &&
      flying(w) < FOE.salvo &&
      w.time > e.cool &&
      !w.over &&
      w.rnd() < e.dt / 16
    ) {
      const d2 = sub(e.est.p, e.p),
        L2 = dot3(d2, d2) || 1;
      let hid = null;
      for (const k of near(w, e.est.p, 1)) {
        const c = sub(k.p, e.p),
          a = dot3(c, d2) / L2;
        if (a > 0 && a < 1 && L3(mad(c, d2, -a)) < k.r + 1.5 && (!hid || a > hid.a)) hid = { k, a };
      }
      fireFrom(w, e, e.est, w.rnd() < 0.65 ? hid?.k : null);
      e.paint = 0;
      e.cool = w.time + 18 + w.rnd() * 14;
      e.log.flush = (e.log.flush || 0) + 1;
      return true;
    }
  }
}
function decide(w, e, dt) {
  const r = w.rnd,
    d = sub(e.est.p, e.p),
    R = L3(d) || 1,
    u = mul(d, 1 / R),
    fresh = w.time - e.seen;
  let hard = 0.8;
  e.dt = dt;
  if (e.aimedAt !== undefined && w.time - e.aimedAt > 0.2) e.paint = Math.max(0, e.paint - dt * 0.45);
  if (fresh < 3 && R < (e.state === 'tail' ? 110 : 75)) {
    if (e.state !== 'tail') go(w, e, 'tail', 1e9);
    hard = 0.95;
    tail(w, e, dt, u, R);
  } else if (e.state === 'tail') go(w, e, 'stalk', 1e9);
  else if (e.state === 'listen') {
    e.wish = null;
    if (fresh < 2) go(w, e, 'stalk', 1e9);
    else if (w.time > e.until) {
      go(w, e, 'search', 70 + r() * 30);
      const a = any(r);
      e.est.p = mad(e.est.p, a, 25 + r() * 45);
      e.goal = mad(mad(e.est.p, u, -Math.min(R * 0.3, 70)), flat(any(r), u), 60);
    }
  } else if (e.state === 'search') {
    push(e.goal, e.est.v, dt);
    e.wish = mad(toward(e, e.goal, 10), e.est.v, 0.9);
    if (fresh < 2) go(w, e, 'stalk', 1e9);
    else if (w.time > e.until || L3(sub(e.goal, e.p)) < 22) go(w, e, 'listen', 9 + r() * 10);
    else if (
      R < FOE.scan * 0.85 &&
      w.time - e.pinged > (FOE.bold ? 1e9 : 150) &&
      w.time - e.born > (FOE.bold ? 90 : 170) &&
      r() < dt / (FOE.bold ? 20 : 40)
    )
      ping(w, e);
  } else if (e.state === 'stalk') {
    if (!e.side || w.time > e.leg) {
      e.leg = w.time + 45 + r() * 35;
      let a = flat(any(r), u);
      if (e.side) a = mad(a, e.side, 1.2);
      e.side = unit(a);
    }
    e.side = unit(flat(e.side, u));
    {
      const run = e.est.v,
        away = dot3(run, u);
      const round = !e.open && R < 330;
      e.wish = mad(
        mad(mul(e.side, round ? 9.5 : 4.5), u, round ? (R > 75 ? 3.5 : 0) : R > 300 ? 8 : R > 190 ? 5 : R < 110 ? -1.5 : 1),
        run,
        away > 0 || R > 190 ? 1 : 0.5,
      );
      const m = L3(e.wish);
      if (m > 12.5) e.wish = mul(e.wish, 12.5 / m);
      if (R > 230 && away > 3) hard = 1;
    }
    if (shoot(w, e, u, R, FOE.shoot, FOE.bold ? 6 : 50)) {
      e.side = unit(flat(any(r), u));
      if (FOE.bold) e.leg = w.time + 30;
      else {
        e.cove = r() < 0.3 ? hide(w, e) : null;
        go(w, e, 'relocate', 12 + r() * 8);
      }
    } else if (e.q > 0.42 && R < FOE.scan * 0.9 && !FOE.bold && w.time - e.pinged > 110 && fresh > 14 && r() < dt / 25)
      ping(w, e);
    else if (fresh > 30) {
      const p = e.est.p;
      go(w, e, 'search', 80);
      e.goal = mad(p, u, -Math.min(R * 0.2, 45));
    }
  } else if (e.state === 'relocate') {
    hard = 0.95;
    e.wish = e.cove ? toward(e, e.cove, 7.5) : mul(e.side, 7);
    if (w.time > e.until) go(w, e, fresh < 20 ? 'stalk' : 'listen', fresh < 20 ? 1e9 : 14);
  }
  // rocks ahead come first
  const V = L3(e.v);
  if (e.wish) e.soft = e.soft ? mad(e.soft, sub(e.wish, e.soft), 1 - Math.exp(-dt / (e.state === 'tail' ? 3 : 5))) : e.wish;
  else e.soft = null;
  let w2 = e.soft;
  if (V > 0.4) {
    const f = mul(e.v, 1 / V);
    let best = null;
    for (const k of near(w, e.p, 3, e)) {
      const c = sub(k.p, e.p),
        al = dot3(c, f);
      if (al < -k.r || al > V * 9 + 6) continue;
      const off = mad(c, f, -al),
        m = L3(off);
      if (m < k.r + 2.2 && (!best || al < best.al)) best = { al, off, m, k };
    }
    if (best) e.dodgeAt = w.time;
    e.dodge = w.time - (e.dodgeAt ?? -9) < 2;
    if (best) w2 = mad(mul(f, Math.min(V, best.al * 0.12)), best.m > 0.05 ? mul(best.off, -1 / best.m) : any(r), 3.2);
  }
  // burn in short legs, then coast cold
  if (!w2) {
    e.thr = 0;
    e.stop = 0;
    e.burning = false;
    return;
  }
  const dv = sub(w2, e.v),
    m = L3(dv);
  const far = R > 230;
  if (!e.burning && (e.dodge ? m > 1.2 : w.time > (e.drift || 0) && m > 2.4)) {
    e.burning = true;
    e.lightAt = w.time;
  }
  if (e.burning && !e.dodge && (m < 1 || w.time - e.lightAt > (far ? 24 : 11))) {
    e.burning = false;
    e.drift = w.time + (far ? 6 : 10) + w.rnd() * (far ? 4 : 9);
  }
  const goal = e.burning ? mul(dv, 1 / m) : w.time - e.seen < 60 || e.q > 0.05 ? u : L3(e.v) > 1 ? unit(e.v) : e.nose,
    c = Math.max(-1, Math.min(1, dot3(e.aim, goal))),
    g = Math.acos(c),
    rate = (e.burning ? (e.dodge ? 0.45 : 0.32) : 0.26) * dt;
  e.aim = g <= rate || g < 1e-3 ? goal : unit(mad(e.aim, unit(g > 3.1 ? any(r) : flat(goal, e.aim)), Math.tan(rate)));
  const al = dot3(e.nose, goal);
  e.lit = e.burning && (e.lit ? al > 0.55 : al > 0.93);
  const to = e.lit ? Math.min(hard, 0.3 + m * 0.16) : 0;
  e.thr += (to - e.thr) * (1 - Math.exp(-dt / 0.8));
  if (e.thr < 0.03) e.thr = 0;
}
function hunt(w, dt) {
  let e = w.foe;
  if (!e) {
    if (w.foeAt != null && w.time > w.foeAt) {
      w.foeAt = null;
      arrive(w);
    }
    return;
  }
  track(w, e, dt);
  if (w.pulsed !== e.heard1) {
    e.heard1 = w.pulsed;
    if (w.pulsed !== undefined && !e.open && e.R < FOE.ears && !w.over) {
      const d = sub(w.s.p, e.p);
      e.est = { p: [...w.s.p], v: [...w.s.v] };
      e.q = Math.max(e.q, 0.7);
      e.seen = Math.max(e.seen, w.time - 12);
      if (e.state !== 'tail') go(w, e, 'stalk', 1e9);
    }
  }
  shaken(w, e);
  if (!w.over) decide(w, e, dt);
  else e.thr = 0;
  helm(e, dt, e.aim, e.thr, e.stop, 'Mixed');
  glow(e, e.stop, dt);
  if (FOE.bold && !w.over && w.time - e.pinged > FOE.beat && w.time - (e.beam ?? -9) > 2) ping(w, e);
  push(e.p, e.v, dt);
  push(e.v, e.a, dt);
  if (bounce(w, e)) e.log.bump = (e.log.bump || 0) + 1;
  // shaken off for good
  const quiet = w.time - Math.max(e.seen, e.born);
  if ((e.R > FOE.far && quiet > 60) || quiet > FOE.cold) {
    e.gone += dt;
    if (e.gone > 20) {
      w.foe = null;
      w.foeAt = w.time + 60;
      w.ev.push('lost');
    }
  } else e.gone = 0;
  // what you get of it, by the same rules
  const c = (w.spot ??= { q: 0, seen: -1e9, heat: 0 });
  c.paint = w.time - (e.beam ?? -9) < 0.3 ? Math.max(0.1, e.paint) : 0;
  c.see = e.open && !w.out && (e.R < seenFrom(e.sig) || (w.time - e.pinged < 4 && e.R < K.heard) || e.R < K.eye);
  c.q = c.see ? Math.min(1, c.q + dt / 30) : Math.max(0, c.q - dt / 60);
  if (c.see) {
    const u = mul(sub(e.p, w.s.p), 1 / e.R);
    c.u = c.u && c.q > 0.05 ? unit(mad(c.u, sub(u, c.u), 1 - Math.exp(-dt * 3))) : u;
    c.seen = w.time;
    c.heat += (Math.min(1, Math.sqrt(e.sig) * 1.3) - c.heat) * (1 - Math.exp(-dt * 4));
    c.R = e.R;
  } else c.heat *= Math.exp(-dt / 4);
}
export { arrive, hunt, FOE };
