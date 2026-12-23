(function(){
  function norm(s){
    s=String(s||"").toLowerCase();
    if(!s||s==="any")return"any";
    if(/axis|xl/.test(s))return"axis";
    if(/indosat|ooredoo/.test(s))return"indosat";
    if(/telkomsel|tsel/.test(s))return"telkomsel";
    if(/three|^3$|\btri\b/.test(s))return"three";
    if(/smartfren/.test(s))return"smartfren";
    return s;
  }
  window.__nkGlobalOp=function(){return window.__nk_op||"any"};
  document.addEventListener("click",function(ev){
    var chip=ev.target.closest&&ev.target.closest("#nkOpChips .nk-op-chip");
    if(!chip)return;
    var key=norm(chip.getAttribute("data-op")||chip.textContent);
    window.__nk_op=key;
    document.querySelectorAll("#nkOpChips .nk-op-chip").forEach(function(c){
      c.classList.toggle("on",norm(c.getAttribute("data-op"))===key);
    });
    var panel=document.querySelector("[data-tier-panel]");
    if(!panel)return;
    var buttons=panel.querySelectorAll("[data-op-key]");
    var hit=null;
    buttons.forEach(function(b){
      var k=String(b.getAttribute("data-op-key")||"");
      var label=String(b.textContent||"").toLowerCase();
      if(key==="any"&&(k==="any"||label==="any"))hit=b;
      else if(key!=="any"&&(label.indexOf(key)>=0||k.indexOf(key)>=0))hit=b;
    });
    if(hit)hit.click();
  },true);
})();
