// Classic-script bootstrap on purpose: if an ES module is unavailable or a
// static host serves an incorrect MIME type, the menu still reports failure.
(() => {
  const status=document.getElementById('loading'),play=document.getElementById('play'),vr=document.getElementById('vr');
  const fail=message=>{
    status.textContent=message;play.disabled=true;vr.disabled=true;vr.textContent='VR UNAVAILABLE';
  };
  status.textContent='Loading flight modules…';
  const watchdog=setTimeout(()=>{
    if(status.textContent==='Loading flight modules…')fail('Flight modules did not load. Refresh, or check the static server and JavaScript MIME types.');
  },15000);
  import('./main.js?v=0.6.1').catch(error=>{
    fail('Flight modules could not load: '+(error?.message??'unknown error')+'. Refresh to retry.');
    console.error(error);
  }).finally(()=>clearTimeout(watchdog));
})();
