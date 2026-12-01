(function(){
  function uid(){ try{ return String((window.S&& (S.uid||S.user))||'').toLowerCase(); }catch(e){ return ''; } }
  function depKey(){ var u=uid(); return u ? ('nokstore_deposits_v1:'+u) : null; }
  function ordKey(){ var u=uid(); return u ? ('nokstore_orders_v1:'+u) : null; }
  function clearGlobal(){
    try{
      localStorage.removeItem('nokstore_deposits_v1');
      localStorage.removeItem('nokstore_orders_v1');
    }catch(e){}
  }
  function loadLocal(){
    if(!window.S) return;
    var dk=depKey(), ok=ordKey();
    try{ S.dep = dk ? (JSON.parse(localStorage.getItem(dk)||'[]')||[]) : []; }catch(e){ S.dep=[]; }
    try{ S.hist = ok ? (JSON.parse(localStorage.getItem(ok)||'[]')||[]) : []; }catch(e){ S.hist=[]; }
    clearGlobal();
  }
  window.saveDep = function(){
    if(!window.S || !uid()){ if(typeof depDot==='function') depDot(); return; }
    S.dep = (S.dep||[]).slice(0,50);
    try{ localStorage.setItem(depKey(), JSON.stringify(S.dep)); clearGlobal(); }catch(e){}
    if(typeof depDot==='function') depDot();
  };
  window.syncDepsFromServer = async function(){
    try{
      if(typeof tok!=='function' || !tok() || !uid()) return;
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
          uid: uid()
        });
      });
      S.dep = next.slice(0,50);
      try{ localStorage.setItem(depKey(), JSON.stringify(S.dep)); clearGlobal(); }catch(e){}
      if(typeof depDot==='function') depDot();
      if(S.tab==='riw' && S.hs==='dep' && typeof renderHist==='function') renderHist();
    }catch(e){}
  };
  var tries=0;
  function patchSetUser(){
    if(typeof window.setUser!=='function'){ if(++tries<50) return setTimeout(patchSetUser, 100); return; }
    var orig = window.setUser;
    window.setUser = function(u){
      var prev = uid();
      orig(u);
      var now = uid();
      if(prev !== now){
        S.dep = [];
        S.hist = [];
        S.prioServer = 0;
        loadLocal();
      }
      try{ syncDepsFromServer(); }catch(e){}
      try{ if(typeof syncOrders==='function') syncOrders(); }catch(e){}
    };
    clearGlobal();
    if(uid()){ loadLocal(); try{ syncDepsFromServer(); }catch(e){} }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', patchSetUser);
  else patchSetUser();
})();
