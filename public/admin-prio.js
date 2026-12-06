/*! Prioritas open/close controls for admin settings + stuck recovery + Harga Nokos s3 */
(function(){
  function $(id){ return document.getElementById(id); }
  function sw(id, on, t, sm){
    return '<label class="sw2"><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'/><span class="trk"></span><span class="tx"><b>'+t+'</b><small>'+sm+'</small></span></label>';
  }
  async function post(url, body){
    var headers = {'Content-Type':'application/json'};
    try {
      var tok = localStorage.getItem('nx_admin_token') || sessionStorage.getItem('nx_admin_token') || '';
      if (tok) headers['x-admin-token'] = tok;
    } catch(e){}
    var r = await fetch(url, { method:'POST', credentials:'include', headers: headers, body: JSON.stringify(body||{}) });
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

  function esc(s){
    return String(s == null ? '' : s)
      .replace(/&/g,'&').replace(/</g,'<').replace(/>/g,'>').replace(/"/g,'"');
  }

  function injectStoreFallback(sx){
    var c = $('content');
    if (!c || c.querySelector('#storeForm') || c.querySelector('[data-sec="store"]')) return false;
    sx = sx || {};
    c.style.opacity = '1';
    c.innerHTML =
      '<div data-sec="store"><div class="card">' +
      '<div class="ch"><div><h2>Toko</h2><p class="cs">Status, nama, pengumuman, dan kontak CS</p></div></div>' +
      '<form id="storeForm">' +
      sw('stMaint', !!sx.maintenance, 'Mode maintenance', 'Toko ditutup sementara untuk user') +
      '<div class="fgrid" style="margin-top:16px">' +
      '<div class="fld"><label class="l" for="stName">Nama situs</label><input id="stName" value="'+esc(sx.siteName||'NokosReceh')+'"/></div>' +
      '<div class="fld"><label class="l" for="stWa">WA CS</label><input id="stWa" value="'+esc(sx.waCs||'')+'"/></div></div>' +
      '<div class="fld" style="margin-top:14px"><label class="l" for="stAnn">Pengumuman (banner toko)</label>' +
      '<textarea id="stAnn" rows="3">'+esc(sx.announcement||'')+'</textarea></div>' +
      '<div class="fact"><button class="btn p" type="submit">Simpan toko</button></div></form></div></div>' +
      '<p class="hint" style="margin-top:12px">Mode darurat: form diisi dari /api/settings karena admin settings gagal dimuat.</p>';
    var f = $('storeForm');
    if (f) f.onsubmit = async function(e){
      e.preventDefault();
      var r = await post('/api/admin/settings', {
        maintenance: !!($('stMaint') && $('stMaint').checked),
        siteName: ($('stName') && $('stName').value || '').trim(),
        waCs: ($('stWa') && $('stWa').value || '').trim(),
        announcement: ($('stAnn') && $('stAnn').value || '').trim()
      });
      if (!r.success){ alert(r.error || 'Gagal simpan — login admin dulu'); return; }
      alert('Tersimpan');
    };
    return true;
  }

  async function recoverIfStuck(){
    var c = $('content');
    if (!c) return;
    var sk = c.querySelector('.sk');
    var empty = !c.querySelector('form') && !c.querySelector('.alert') && !c.querySelector('table');
    if (!sk && !empty) return;
    var hash = (location.hash || '').toLowerCase();
    if (hash.indexOf('settings') === -1 && !(window.page === 'settings')) return;

    var sx = {};
    try {
      var r = await fetch('/api/admin/settings', { credentials:'include', cache:'no-store' });
      var j = await r.json();
      if (j && j.success) sx = (j.data && j.data.settings) || j.data || {};
    } catch(e){}
    if (!Object.keys(sx).length) {
      try {
        var pub = await fetch('/api/settings', { cache:'no-store' }).then(function(r){ return r.json(); });
        if (pub && pub.success && pub.data) sx = pub.data;
      } catch(e){}
    }
    if (Object.keys(sx).length) injectStoreFallback(sx);
    else {
      c.style.opacity = '1';
      c.innerHTML = '<div class="alert bad"><div>Gagal memuat pengaturan. Sesi admin mungkin habis.</div></div>' +
        '<button type="button" class="btn p" id="prioRelogin">Login ulang</button>';
      var b = $('prioRelogin');
      if (b) b.onclick = function(){
        try { localStorage.removeItem('nx_admin_token'); sessionStorage.removeItem('nx_admin_token'); } catch(e){}
        location.reload();
      };
    }
  }

  /* ===== Harga Nokos: tombol Provider Prioritas + harga asli s3 ===== */
  function patchPricing(){
    if (window.__nok_pricing_s3) return true;
    var express = $('provExpress');
    if (!express) return false;
    window.__nok_pricing_s3 = true;

    if (!$('provPrio')) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn s';
      btn.id = 'provPrio';
      btn.textContent = 'Provider Prioritas';
      express.parentNode.insertBefore(btn, express.nextSibling);
    }
    var hemat = $('provHemat');
    var prio = $('provPrio');

    function styleProv(p){
      if (hemat) { hemat.classList.toggle('on', p==='s1'); hemat.style.background = p==='s1' ? 'var(--soft2)' : ''; }
      if (express) { express.classList.toggle('on', p==='s2'); express.style.background = p==='s2' ? 'var(--soft2)' : ''; }
      if (prio) { prio.classList.toggle('on', p==='s3'); prio.style.background = p==='s3' ? 'var(--soft2)' : ''; }
    }

    // Override keyFor agar s3 pakai id:s3
    try {
      if (typeof keyFor === 'function') {
        window.keyFor = function(id){ return String(id) + ':' + (typeof currentProv !== 'undefined' ? currentProv : 's1'); };
      }
    } catch(e){}

    // Hook setProv jika ada
    try {
      if (typeof setProv === 'function') {
        var _setProv = setProv;
        window.setProv = function(p){
          var r = _setProv(p);
          styleProv(p);
          return r;
        };
      }
    } catch(e){}

    if (prio) prio.onclick = function(){
      try {
        if (typeof setProv === 'function') setProv('s3');
        else if (typeof currentProv !== 'undefined') currentProv = 's3';
      } catch(e){ try { currentProv = 's3'; } catch(err){} }
      styleProv('s3');
      var loadBtn = $('btnLoadCty');
      if (loadBtn) loadBtn.click();
    };

    // Pastikan getCountries/getPrices mengirim server + service
    if (!window.__nok_fetch_price_hook) {
      window.__nok_fetch_price_hook = true;
      var _fetch = window.fetch;
      window.fetch = function(input, init){
        try {
          var url = typeof input === 'string' ? input : (input && input.url) || '';
          if (url.indexOf('/api/nokos') >= 0 && init && init.body && typeof init.body === 'string') {
            var body = JSON.parse(init.body);
            if (body && (body.action === 'getCountries' || body.action === 'getPrices')) {
              var prov = 's1';
              try { if (typeof currentProv !== 'undefined' && currentProv) prov = currentProv; } catch(e){}
              if (!body.server) body.server = prov;
              if (!body.service) body.service = 'wa';
              init = Object.assign({}, init, { body: JSON.stringify(body) });
            }
          }
        } catch(e){}
        return _fetch.call(this, input, init);
      };
    }

    // Preload harga asli s1/s2/s3
    ['s1','s2','s3'].forEach(function(prov){
      _fetchPrices(prov);
    });

    console.info('[admin-prio] Harga Nokos: Provider Prioritas aktif');
    return true;
  }

  async function _fetchPrices(prov){
    try {
      var r = await fetch('/api/nokos', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'getPrices', server: prov, service: 'wa' })
      });
      var jj = await r.json();
      var rows = (jj && jj.success && jj.data && (Array.isArray(jj.data.rows) ? jj.data.rows : Array.isArray(jj.data) ? jj.data : [])) || [];
      var m = {};
      rows.forEach(function(row){
        var id = String(row.countryId != null ? row.countryId : row.country);
        if (!id || id === 'undefined') return;
        var asli = Number(row.costIdr || row.cost || 0) || 0;
        var normal = Number(row.priceIdr || row.price || asli) || 0;
        if (!m[id] || normal < (m[id].normal || 1e15)) m[id] = { asli: asli, normal: normal };
      });
      try {
        if (typeof priceCache !== 'undefined') {
          priceCache[prov] = m;
        }
      } catch(e){}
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
        // pricing section appears when user opens Harga Nokos
        if (document.getElementById('provExpress')) patchPricing();
      }).observe(document.body, { childList:true, subtree:true });
    } catch(e){}

    // pricing: coba inject berkala
    var pn = 0;
    var piv = setInterval(function(){
      pn++;
      if (patchPricing() || pn > 40) clearInterval(piv);
    }, 500);

    var n = 0;
    var iv = setInterval(function(){
      n++;
      recoverIfStuck();
      if (n > 15) clearInterval(iv);
    }, 2000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
