// Static-host contract checks: catch missing assets/imports and mismatched DOM
// IDs without needing a graphics driver or the external Three.js CDN.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
const root=new URL('../',import.meta.url),virtualRoot=new URL('https://example.invalid/Openai-spacegame/');
const file=(p)=>new URL(p,root);
test('Pages entry point and all local module imports resolve beneath a project subpath',async()=>{
 const html=await readFile(file('index.html'),'utf8');
 assert.ok((await stat(file('.nojekyll'))).isFile());
 const local=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(local.includes('./src/main.mjs'));assert.ok(local.includes('./style.css'));
 const checked=new Set();
 async function visit(path,parent=virtualRoot){
  const url=new URL(path,parent);
  assert.ok(url.href.startsWith(virtualRoot.href),'non-project URL: '+path);
  const rel=url.href.slice(virtualRoot.href.length);
  if(checked.has(rel))return;checked.add(rel);
  assert.ok((await stat(file(rel))).isFile());
  if(!rel.endsWith('.mjs'))return;
  const source=await readFile(file(rel),'utf8');
  const imports=[...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)].map(m=>m[1]);
  for(const spec of imports){
   if(spec.startsWith('https:'))assert.equal(spec,'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
   else {assert.ok(spec.startsWith('./')||spec.startsWith('../'),'unresolved import: '+spec);await visit(spec,url);}
  }
 }
 for(const p of local)await visit(p);
 assert.ok(checked.has('src/flight-deck.mjs'));assert.ok(checked.has('src/missions.mjs'));assert.ok(checked.has('src/sim.mjs'));
});
test('all static IDs referenced by the runtime exist uniquely in the HTML',async()=>{
 const html=await readFile(file('index.html'),'utf8'),main=await readFile(file('src/main.mjs'),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 for(const [,id] of main.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),'missing ID: '+id);
});
