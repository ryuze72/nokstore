(function(){
  // Override deposit isolation — per-account only
  function uidKey(){ return (window.S && S.uid) ? ('nokstore_deposits_v1_' + S.uid) : null; }
  window.syncDepsFromServer = async function syncDepsFromServer(){
    try{
      if(typeof tok!=='function' || !tok() || !S || !S.uid) return;
      var r = await fetch('/api/deposits',{headers:{'x-auth-token':tok()},cache:'no-store'});
      var j = await r.json();
      if(!j.success || !Array.isArray(j.data)) return;
      var next=[], seen={};
      j.data.forEach(function(x){
        var id = x.trxId || x.id;
        if(!id || seen[id]) return;
        seen[id]=1;
        var st = String(x.status||'').toUpperCase();
        next.push({
          id:id,
          amount:Number(x.amount)||0,
          credited:Number(x.amount)||0,
          at:new Date(x.createdAt||0).getTime(),
          status: (st==='PAID'||st==='SUCCESS') ? 'paid' : (st==='PENDING'?'pending':'expired'),
          exp: x.expiresAt ? new Date(x.expiresAt).getTime() : Date.now()+155*60000,
          uid: S.uid
        });
      });
      S.dep = next.slice(0,50);
      try{
        var k = uidKey();
        if(k) localStorage.setItem(k, JSON.stringify(S.dep));
        localStorage.removeItem('nokstore_deposits_v1');
      }catch(e){}
      if(typeof depDot==='function') depDot();
      if(S.tab==='riw' && S.hs==='dep' && typeof renderHist==='function') renderHist();
    }catch(e){}
  };
  // Patch saveDep
  window.saveDep = function(){
    if(!S || !S.uid){ if(typeof depDot==='function') depDot(); return; }
    S.dep = (S.dep||[]).slice(0,50);
    try{
      localStorage.setItem('nokstore_deposits_v1_'+S.uid, JSON.stringify(S.dep));
      localStorage.removeItem('nokstore_deposits_v1');
    }catch(e){}
    if(typeof depDot==='function') depDot();
  };
  // Wrap setUser
  var tries=0;
  function patchSetUser(){
    if(typeof window.setUser!=='function'){ if(++tries<40) return setTimeout(patchSetUser, 100); return; }
    var orig = window.setUser;
    window.setUser = function(u){
      var prev = S && S.uid;
      orig(u);
      if(prev !== (S && S.uid)){
        S.dep = [];
        try{
          localStorage.removeItem('nokstore_deposits_v1');
          if(prev) localStorage.removeItem('nokstore_deposits_v1_'+prev);
          if(S.uid) localStorage.removeItem('nokstore_deposits_v1_'+S.uid);
        }catch(e){}
      }
      try{ syncDepsFromServer(); }catch(e){}
    };
    // Clear shared dump once
    try{ localStorage.removeItem('nokstore_deposits_v1'); }catch(e){}
    // If already logged in, sync
    try{ if(typeof tok==='function' && tok() && S && S.uid) syncDepsFromServer(); }catch(e){}
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', patchSetUser);
  else patchSetUser();
})();
