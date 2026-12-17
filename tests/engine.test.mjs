import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadEngine,ENGINE_SOURCES} from '../src/engine.js';
const engine={REVISION:'170',WebGLRenderer:class{}};
test('engine loader uses the pinned first source when available',async()=>{
 const attempts=[];const result=await loadEngine({importer:async(url)=>{attempts.push(url);return engine;}});
 assert.equal(result,engine);assert.deepEqual(attempts,[ENGINE_SOURCES[0]]);
});
test('failed or mismatched primary source falls back to the same pinned version',async()=>{
 const attempts=[],progress=[];
 const result=await loadEngine({importer:async(url)=>{attempts.push(url);if(url===ENGINE_SOURCES[0])return {...engine,REVISION:'171'};return engine;},onAttempt:(...args)=>progress.push(args)});
 assert.equal(result,engine);assert.deepEqual(attempts,ENGINE_SOURCES);assert.deepEqual(progress,[[1,2],[2,2]]);
 assert.ok(ENGINE_SOURCES.every(x=>x.includes('three@0.170.0/build/three.module.js')));
});
test('a stalled mirror times out rather than leaving startup hung',async()=>{
 const attempts=[];
 const result=await loadEngine({timeoutMs:5,importer:url=>{attempts.push(url);return url===ENGINE_SOURCES[0]?new Promise(()=>{}):Promise.resolve(engine);}});
 assert.equal(result,engine);assert.deepEqual(attempts,ENGINE_SOURCES);
});
test('both mirrors failing yields an actionable aggregate error',async()=>{
 await assert.rejects(loadEngine({importer:async()=>{throw new Error('offline');}}),e=>e instanceof AggregateError&&e.errors.length===2&&e.message.includes('either mirror'));
});
