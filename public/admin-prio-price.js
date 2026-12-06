/** Admin pricing: Provider Prioritas (s3/Nomerin) + harga asli semua provider */
(function () {
  if (window.__nok_prio_price_patch) return;
  window.__nok_prio_price_patch = true;

  function $(id) { return document.getElementById(id); }

  function waitFor(fn, tries) {
    tries = tries || 40;
    return new Promise(function (resolve) {
      (function tick(n) {
        if (fn()) return resolve(true);
        if (n <= 0) return resolve(false);
        setTimeout(function () { tick(n - 1); }, 250);
      })(tries);
    });
  }

  function ensurePrioBtn() {
    var express = $("provExpress");
    if (!express || $("provPrio")) return !!$("provPrio");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn s";
    btn.id = "provPrio";
    btn.textContent = "Provider Prioritas";
    express.parentNode.insertBefore(btn, express.nextSibling);
    return true;
  }

  function patch() {
    if (!ensurePrioBtn()) return false;
    var hemat = $("provHemat");
    var express = $("provExpress");
    var prio = $("provPrio");
    if (!hemat || !express || !prio) return false;

    // Simpan currentProv di window agar stabil
    if (typeof window.currentProv === "undefined") window.currentProv = "s1";
    if (!window.priceCache) window.priceCache = { s1: {}, s2: {}, s3: {} };
    if (!window.priceCache.s3) window.priceCache.s3 = {};

    async function loadPrices(prov) {
      try {
        var r = await fetch("/api/nokos", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "getPrices", server: prov, service: "wa" }),
        });
        var jj = await r.json();
        var rows =
          (jj && jj.success && jj.data &&
            (Array.isArray(jj.data.rows)
              ? jj.data.rows
              : Array.isArray(jj.data)
                ? jj.data
                : [])) ||
          [];
        var m = {};
        rows.forEach(function (row) {
          var id = String(row.countryId != null ? row.countryId : row.country);
          if (!id || id === "undefined") return;
          var asli = Number(row.costIdr || row.cost || 0) || 0;
          var normal = Number(row.priceIdr || row.price || asli) || 0;
          if (!m[id] || normal < (m[id].normal || 1e15))
            m[id] = { asli: asli, normal: normal };
        });
        if (!window.priceCache) window.priceCache = {};
        window.priceCache[prov] = m;
        // juga isi var global page jika ada
        try {
          if (typeof priceCache !== "undefined") priceCache[prov] = m;
        } catch (e) {}
        return m;
      } catch (e) {
        console.warn("[prio-price] loadPrices", e);
        return {};
      }
    }

    function styleProv(p) {
      hemat.classList.toggle("on", p === "s1");
      express.classList.toggle("on", p === "s2");
      prio.classList.toggle("on", p === "s3");
      hemat.style.background = p === "s1" ? "var(--soft2)" : "";
      express.style.background = p === "s2" ? "var(--soft2)" : "";
      prio.style.background = p === "s3" ? "var(--soft2)" : "";
    }

    async function onPrio() {
      window.currentProv = "s3";
      try {
        if (typeof currentProv !== "undefined") currentProv = "s3";
      } catch (e) {}
      styleProv("s3");
      // Klik Muat negara agar ID negara Nomerin ikut
      var loadBtn = $("btnLoadCty");
      if (loadBtn) loadBtn.click();
      else await loadPrices("s3");
    }

    prio.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      onPrio();
    };

    // Hook tombol Hemat / Express agar currentProv sinkron
    var prevH = hemat.onclick;
    hemat.onclick = function (e) {
      window.currentProv = "s1";
      try {
        if (typeof currentProv !== "undefined") currentProv = "s1";
      } catch (err) {}
      styleProv("s1");
      if (typeof prevH === "function") return prevH.call(this, e);
    };
    var prevE = express.onclick;
    express.onclick = function (e) {
      window.currentProv = "s2";
      try {
        if (typeof currentProv !== "undefined") currentProv = "s2";
      } catch (err) {}
      styleProv("s2");
      if (typeof prevE === "function") return prevE.call(this, e);
    };

    // Intercept fetch getCountries / getPrices agar s3 ikut server
    var _fetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.indexOf("/api/nokos") >= 0 && init && init.body && typeof init.body === "string") {
          var body = JSON.parse(init.body);
          if (body && (body.action === "getCountries" || body.action === "getPrices")) {
            var prov = window.currentProv || "s1";
            try {
              if (typeof currentProv !== "undefined") prov = currentProv;
            } catch (e) {}
            if (!body.server) body.server = prov;
            if (!body.service) body.service = "wa";
            init = Object.assign({}, init, { body: JSON.stringify(body) });
          }
        }
      } catch (e) {}
      return _fetch.call(this, input, init);
    };

    // Preload harga asli s1/s2/s3 di background
    loadPrices("s1");
    loadPrices("s2");
    loadPrices("s3");

    console.info("[prio-price] Provider Prioritas siap di Harga Nokos");
    return true;
  }

  waitFor(function () {
    return !!document.getElementById("provExpress");
  }).then(function (ok) {
    if (!ok) return;
    // admin SPA render section async
    var tries = 0;
    (function retry() {
      if (patch() || tries++ > 20) return;
      setTimeout(retry, 400);
    })();
  });
})();
