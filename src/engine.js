// The same pinned npm package through two public mirrors. A failed or stalled
// import must never strand the pilot at an unexplained loading screen.
export const ENGINE_SOURCES=Object.freeze([
  'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
  'https://unpkg.com/three@0.170.0/build/three.module.js'
]);
export async function loadEngine({importer=(url)=>import(url),timeoutMs=15000,onAttempt=()=>{}}={}){
  const errors=[];
  for(const [index,url] of ENGINE_SOURCES.entries()){
    onAttempt(index+1,ENGINE_SOURCES.length);let timer;
    try{
      const engine=await Promise.race([
        Promise.resolve().then(()=>importer(url)),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Engine download timed out')),timeoutMs);})
      ]);
      if(String(engine.REVISION)!=='170'||typeof engine.WebGLRenderer!=='function')throw new Error('Unexpected engine version or incomplete module');
      return engine;
    }catch(error){errors.push(error);}
    finally{clearTimeout(timer);}
  }
  throw new AggregateError(errors,'Three.js 0.170.0 could not load from either mirror.');
}
