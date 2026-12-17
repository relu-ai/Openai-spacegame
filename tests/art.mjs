import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { salvageGeometry, patrolGeometry, shipMaterial } from '../src/ship-art.js';
import { asteroidShapes } from '../src/asteroid-art.js';

function validate(build, limits, drives) {
  const {g,e}=build(), {g:again,e:againEdges}=build();
  const p=g.attributes.position, n=g.attributes.normal, uv=g.attributes.uv;
  assert.deepEqual(p.array,again.attributes.position.array,'models are deterministic');
  assert.equal(p.count%3,0);
  assert(p.count/3 < 2600,'one low-poly, batched mesh per hull');
  assert.equal(p.count,n.count);
  assert.equal(p.count,uv.count);
  for (const attr of ['position','normal','uv','tint','style'])
    assert(g.attributes[attr].array.every(Number.isFinite),attr+' contains nonfinite data');
  const [min,max]=[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()];
  for(let axis=0;axis<3;axis++) {
    assert(min[axis]>=limits[0][axis] && max[axis]<=limits[1][axis], 'original display envelope');
  }
  // Real surfaces (no degenerate triangles); UVs stay in their atlas tile.
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<p.count;i+=3) {
    a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);
    assert(b.cross(c).length()>1e-8,'triangle has zero area');
  }
  assert(uv.array.every(v=>v>=-1e-6&&v<=1.000001));
  assert(g.attributes.style.array.every(v=>v>=0&&v<=7));
  assert(e.attributes.position.count>0);
  assert.equal(g.userData.driveCount,drives,'drive cluster count');
  assert(!g.attributes.style.array.includes(4),'no window material on either spacecraft');
  // Every part envelope must belong to one continuous assembly. This catches
  // detached decorative hardware/struts while retaining the merged mesh.
  const parts=g.userData.partBounds,connected=new Set([0]);
  const intersects=(a,b)=>a.min.every((x,i)=>x<=b.max[i]+.005 && a.max[i]>=b.min[i]-.005);
  let changed=true;
  while(changed){changed=false;for(const i of [...connected])for(let j=0;j<parts.length;j++)
    if(!connected.has(j)&&intersects(parts[i],parts[j])){connected.add(j);changed=true;}}
  assert.equal(connected.size,parts.length,'no disconnected part envelopes');
  const length=max[0]-min[0];
  console.log(build.name+': '+p.count/3+' triangles; '+e.attributes.position.count/2+' outline segments');
  [g,e,again,againEdges].forEach(m=>m.dispose());
  return length;
}
const tugLength=validate(salvageGeometry,[[-5.5,-2.4,-1.4],[5.2,3.3,1.3]],1);
const hunterLength=validate(patrolGeometry,[[-10.2,-5.3,-5.3],[12.2,5.3,5.3]],4);
assert(tugLength/hunterLength < .5,'player tug is less than half the hunter length');
const nuke={value:new T.Vector4()};
const a=shipMaterial(nuke,true),b=shipMaterial(nuke,false);
assert.equal(a.U.uAtlas.value,b.U.uAtlas.value,'shared atlas');
assert.equal(a.U.uAtlas.value.magFilter,T.NearestFilter);
assert.deepEqual([a.U.uAtlas.value.image.width,a.U.uAtlas.value.image.height],[256,32]);
assert.equal(a.U.uNuke,b.U.uNuke,'shared blast light');
// This visual pass intentionally leaves the play-tested simulation untouched.
for(const [path,sha] of [
 ['src/sim.js','0ceb5605e0f808a0abae243ad8769954a4db0c67'],
 ['src/enemy.js','d916f266045e7bb2865a9ce6964806d5fa3bb5b2']
]) {
 const data=readFileSync(path);
 const blob=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
 assert.equal(blob,sha,path+' must match the original play-tested baseline for this art pass');
}
const rocks=asteroidShapes();
assert.equal(rocks.length,9);
for(const rock of rocks){
  assert.equal(rock.g.attributes.position.count/3,2000);
  assert.equal(rock.coarse.attributes.position.count/3,500);
  const ids=rock.g.attributes.f.array;
  const counts=new Uint16Array(500);
  for(const id of ids){assert(id>=0&&id<500&&Number.isInteger(id));counts[id]++;}
  assert(counts.every(n=>n===12),'four close-shell triangles per original scan cell');
  const c=rock.L.attributes.c.array;
  for(let i=0;i<c.length;i+=3)assert(Math.max(c[i],c[i+1],c[i+2])-Math.min(c[i],c[i+1],c[i+2])<.06,'neutral scan flecks');
  assert.equal(rock.far.attributes.position.count/3,180);
  assert.equal(rock.faces.length,500);
  assert(rock.L.attributes.position.count>0);
}
console.log('Pixel atlas, scale, attached part envelopes, drive count, all nine cratered asteroid LODs and gameplay source integrity: passed.');
