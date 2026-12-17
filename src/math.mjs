// Shared deterministic vector math.
export const V = {
  add:(a,b)=>a.map((v,i)=>v+b[i]), sub:(a,b)=>a.map((v,i)=>v-b[i]),
  mul:(a,s)=>a.map(v=>v*s), dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),
  len:a=>Math.hypot(...a), norm:a=>{const l=Math.hypot(...a);return l>1e-9?a.map(v=>v/l):[0,0,0]},
  dist:(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),
};
export const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x));
export function rng(seed=91287){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
export function forward(yaw,pitch=0){return [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];}
export function lineClear(a,b,rocks,margin=0){
  const ab=V.sub(b,a), d2=V.dot(ab,ab);
  if(d2<1e-8)return true;
  for(const rock of rocks){
    const t=clamp(V.dot(V.sub(rock.p,a),ab)/d2);
    if(t>0.005&&t<.995&&V.dist(V.add(a,V.mul(ab,t)),rock.p)<rock.r+margin)return false;
  }
  return true;
}

export function approach(a,b,max){const d=V.sub(b,a),l=V.len(d);return l<=max?b:V.add(a,V.mul(d,max/l));}
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
