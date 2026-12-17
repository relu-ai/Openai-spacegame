import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { salvageGeometry, patrolGeometry, shipMaterial } from '../src/ship-art.js';
import { asteroidShapes } from '../src/asteroid-art.js';

function validate(build, limits) {
  const {g,e}=build(), {g:again,e:againEdges}=build();
  const p=g.attributes.position, n=g.attributes.normal, uv=g.attributes.uv;
  assert.deepEqual(p.array,again.attributes.position.array,'models are deterministic');
  assert.equal(p.count%3,0);
  assert(p.count/3 < 2000,'one low-poly, batched mesh per hull');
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
  console.log(build.name+': '+p.count/3+' triangles; '+e.attributes.position.count/2+' outline segments');
  [g,e,again,againEdges].forEach(m=>m.dispose());
}
validate(salvageGeometry,[[-7.4,-5,-3.5],[11.3,5,3.5]]);
validate(patrolGeometry,[[-10.2,-5.3,-5.3],[12.2,5.3,5.3]]);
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
  assert.equal(rock.g.attributes.position.count/3,500);
  assert.equal(rock.far.attributes.position.count/3,180);
  assert.equal(rock.faces.length,500);
  assert(rock.L.attributes.position.count>0);
}
console.log('Pixel atlas, bounded geometry, all nine asteroid LODs and gameplay source integrity: passed.');
