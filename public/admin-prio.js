/*! Prioritas open/close controls for admin settings */
(function(){
  function $(id){ return document.getElementById(id); }
  function sw(id, on, t, sm){
    return '<label class="sw2"><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'/><span class="trk"></span><span class="tx"><b>'+t+'</b><small>'+sm+'</small></span></label>';
  }
  async function post(url, body){
    var r = await fetch(url, { method:'POST', credentials:'include', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body||{}) });
    return r.json();
  }
  function injectCard(sx){
    if (document.getElementById('prioForm')) return;
    var storeSec = document.querySelector('[data-sec="store"]');
    if (!storeSec) return;
    var card = document.createElement('div');
    card.setAttribute('data-sec','prio');
    card.className = 'card';
    var status = sx.prioForceClose ? 'Ditutup paksa' : sx.prioForceOpen ? 'Dibuka paksa' : (sx.prioFridayOpen !== false ? 'Auto Jumat + deposit Rp100.000' : 'Hanya lewat deposit');
    card.innerHTML =
      '<div class="ch"><span class="cic"><svg class="i" aria-hidden="true"><use href="#i-flag"/></svg></span><div><h2>Provider Prioritas Noko</h2><p class="cs">Buka/tutup provider s3 — langsung tersinkron ke toko</p></div></div>' +
      '<form id="prioForm">' +
      sw('prioForceOpen', !!sx.prioForceOpen, 'Paksa buka sekarang', 'Semua user bisa pakai Prioritas (s3)') +
      sw('prioForceClose', !!sx.prioForceClose, 'Paksa tutup', 'Kunci total, termasuk hari Jumat') +
      sw('prioFridayOpen', sx.prioFridayOpen !== false, 'Buka otomatis setiap Jumat (WIB)', 'Tanpa deposit, terbuka khusus hari Jumat') +
      '<p class="hint" style="margin:12px 0 0">Status: <b id="prioStatusHint">'+status+'</b></p>' +
      '<div class="fact"><button class="btn p" type="submit"><svg class="i" aria-hidden="true"><use href="#i-check"/></svg> Simpan Prioritas</button></div></form>';
    storeSec.parentNode.insertBefore(card, storeSec.nextSibling);

    var form = $('prioForm');
    form.onsubmit = async function(e){
      e.preventDefault();
      var fo = $('prioForceOpen').checked, fc = $('prioForceClose').checked;
      if (fo && fc) fc = false;
      var r = await post('/api/admin/settings', {
        prioForceOpen: fo,
        prioForceClose: fc,
        prioFridayOpen: $('prioFridayOpen').checked
      });
      if (!r.success){ alert(r.error || 'Gagal simpan'); return; }
      var st = $('prioStatusHint');
      if (st) st.textContent = fc ? 'Ditutup paksa' : fo ? 'Dibuka paksa' : ($('prioFridayOpen').checked ? 'Auto Jumat + deposit Rp100.000' : 'Hanya lewat deposit');
      try { if (typeof toast === 'function') toast('Prioritas tersimpan — sinkron ke toko'); } catch(e){}
    };
    try {
      $('prioForceOpen').onchange = function(){ if (this.checked) $('prioForceClose').checked = false; };
      $('prioForceClose').onchange = function(){ if (this.checked) $('prioForceOpen').checked = false; };
    } catch(e){}
  }

  async function boot(){
    try {
      var r = await fetch('/api/admin/settings', { credentials:'include', cache:'no-store' });
      var j = await r.json();
      var sx = (j.data && j.data.settings) || j.data || {};
      var tries = 0;
      (function wait(){
        if (document.querySelector('[data-sec="store"]') || document.getElementById('storeForm')) {
          injectCard(sx);
        } else if (++tries < 80) {
          setTimeout(wait, 200);
        }
      })();
      new MutationObserver(function(){
        if (!document.getElementById('prioForm') && (document.querySelector('[data-sec="store"]') || document.getElementById('storeForm'))) {
          injectCard(sx);
        }
      }).observe(document.body, { childList:true, subtree:true });
    } catch(e){}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
