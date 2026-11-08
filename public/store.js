(function(){
fetch('/store.gz.b64?v=3').then(function(r){return r.text()}).then(function(t){
  var bin=Uint8Array.from(atob(t.trim()),function(c){return c.charCodeAt(0)});
  if (typeof DecompressionStream !== 'undefined') {
    var ds=new DecompressionStream('gzip');
    return new Response(bin).body.pipeThrough(ds);
  }
  throw new Error('no gzip');
}).then(function(stream){
  return new Response(stream).text();
}).then(function(text){
  var s=document.createElement('script'); s.text=text; document.head.appendChild(s);
}).catch(function(e){console.error('store load',e);});
})();
