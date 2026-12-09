/*! Reseller Noko controls + Harga Nokos s3 — light, no DOM loop */
(function () {
  function $(id) {
    return document.getElementById(id);
  }
  function sw(id, on, t, sm) {
    return (
      '<label class="sw2"><input type="checkbox" id="' +
      id +
      '" ' +
      (on ? "checked" : "") +
      '/><span class="trk"></span><span class="tx"><b>' +
      t +
      "</b><small>" +
      sm +
      "</small></span></label>"
    );
  }
  function esc(s) {
    var amp = String.fromCharCode(38);
    return String(s == null ? "" : s)
      .split("&")
      .join(amp + "amp;")
      .split("<")
      .join(amp + "lt;")
      .split(">")
      .join(amp + "gt;")
      .split('"')
      .join(amp + "quot;");
  }
  function rp(n) {
    n = Math.round(Number(n) || 0);
    return "Rp" + n.toLocaleString("id-ID");
  }
  async function post(url, body) {
    var headers = { "Content-Type": "application/json" };
    try {
      var tok =
        localStorage.getItem("nx_admin_token") ||
        sessionStorage.getItem("nx_admin_token") ||
        "";
      if (tok) headers["x-admin-token"] = tok;
    } catch (e) {}
    var r = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: headers,
      body: JSON.stringify(body || {}),
    });
    return r.json();
  }

  function injectCard(sx) {
    if (document.getElementById("prioForm")) return true;
    var storeSec = document.querySelector('[data-sec="store"]');
    if (!storeSec || !storeSec.parentNode) return false;
    var card = document.createElement("div");
    card.setAttribute("data-sec", "prio");
    card.className = "card";
    var status = sx.prioForceClose
      ? "Ditutup paksa"
      : sx.prioForceOpen
        ? "Dibuka paksa"
        : sx.prioFridayOpen !== false
          ? "Auto Jumat + deposit Rp100.000"
          : "Hanya lewat deposit";
    card.innerHTML =
      '<div class="ch"><span class="cic"><svg class="i" aria-hidden="true"><use href="#i-flag"/></svg></span><div><h2>Provider Reseller Noko</h2><p class="cs">Buka/tutup provider s3 (Nomerin · Indonesia)</p></div></div>' +
      '<form id="prioForm">' +
      sw("prioForceOpen", !!sx.prioForceOpen, "Paksa buka sekarang", "Semua user bisa pakai Reseller Noko (s3)") +
      sw("prioForceClose", !!sx.prioForceClose, "Paksa tutup", "Kunci total, termasuk hari Jumat") +
      sw(
        "prioFridayOpen",
        sx.prioFridayOpen !== false,
        "Buka otomatis setiap Jumat (WIB)",
        "Tanpa deposit, terbuka khusus hari Jumat"
      ) +
      '<p class="hint" style="margin:12px 0 0">Status: <b id="prioStatusHint">' +
      status +
      "</b></p>" +
      '<div class="fact"><button class="btn p" type="submit"><svg class="i" aria-hidden="true"><use href="#i-check"/></svg> Simpan Reseller Noko</button></div></form>';
    storeSec.parentNode.insertBefore(card, storeSec.nextSibling);
    var form = $("prioForm");
    if (!form) return true;
    form.onsubmit = async function (e) {
      e.preventDefault();
      var fo = $("prioForceOpen").checked,
        fc = $("prioForceClose").checked;
      if (fo && fc) fc = false;
      var r = await post("/api/admin/settings", {
        prioForceOpen: fo,
        prioForceClose: fc,
        prioFridayOpen: $("prioFridayOpen").checked,
      });
      if (!r.success) {
        alert(r.error || "Gagal simpan");
        return;
      }
      var st = $("prioStatusHint");
      if (st)
        st.textContent = fc
          ? "Ditutup paksa"
          : fo
            ? "Dibuka paksa"
            : $("prioFridayOpen").checked
              ? "Auto Jumat + deposit Rp100.000"
              : "Hanya lewat deposit";
      try {
        if (typeof toast === "function") toast("Reseller Noko tersimpan");
      } catch (e) {}
    };
    try {
      $("prioForceOpen").onchange = function () {
        if (this.checked) $("prioForceClose").checked = false;
      };
      $("prioForceClose").onchange = function () {
        if (this.checked) $("prioForceOpen").checked = false;
      };
    } catch (e) {}
    return true;
  }

  function styleProv(p) {
    window.__nok_prov = p;
    var hemat = $("provHemat"),
      express = $("provExpress"),
      prio = $("provPrio");
    if (hemat) {
      hemat.classList.toggle("on", p === "s2");
      hemat.style.background = p === "s2" ? "var(--soft2)" : "";
    }
    if (express) {
      express.classList.toggle("on", p === "s1");
      express.style.background = p === "s1" ? "var(--soft2)" : "";
    }
    if (prio) {
      prio.classList.toggle("on", p === "s3");
      prio.style.background = p === "s3" ? "var(--soft2)" : "";
    }
  }

  async function loadPrioCountries() {
    var box = $("ctyListBox");
    if (!box) return;
    box.innerHTML = '<div class="empty">Memuat Indonesia dari Nomerin…</div>';
    try {
      var cj = await post("/api/nokos", {
        action: "getCountries",
        server: "s3",
        service: "wa",
      });
      var arr = (cj && cj.success && cj.data) || [];
      if (!Array.isArray(arr) || !arr.length) throw new Error((cj && cj.error) || "Negara kosong");
      arr = arr.filter(function (c) {
        var n = String(c.name || "").toLowerCase();
        var pfx = String(c.prefix || c.code || "").replace(/\D/g, "");
        return pfx === "62" || /indonesia|indo/.test(n) || Number(c.id) === 1;
      });
      if (!arr.length) arr = [{ id: 1, name: "Indonesia", prefix: "62" }];
      var pj = await post("/api/nokos", { action: "getPrices", server: "s3", service: "wa" });
      var rows =
        (pj &&
          pj.success &&
          pj.data &&
          (Array.isArray(pj.data.rows) ? pj.data.rows : Array.isArray(pj.data) ? pj.data : [])) ||
        [];
      var priceMap = {};
      rows.forEach(function (row) {
        var id = String(row.countryId != null ? row.countryId : row.country);
        var asli = Number(row.costIdr || row.cost || 0) || 0;
        var normal = Number(row.priceIdr || row.price || asli) || 0;
        if (id && id !== "undefined") priceMap[id] = { asli: asli, normal: normal };
      });
      var cadj = {};
      try {
        var sx = await fetch("/api/settings", { cache: "no-store" }).then(function (r) {
          return r.json();
        });
        if (sx && sx.success && sx.data && sx.data.countryPriceAdjust) cadj = sx.data.countryPriceAdjust;
      } catch (e) {}

      var html =
        "<table><thead><tr><th>Negara</th><th>ID</th><th>Harga Asli</th><th>Harga Normal</th><th>Harga Baru</th><th></th></tr></thead><tbody>";
      arr.forEach(function (c) {
        var id = String(c.id);
        var pc = priceMap[id] || {};
        var asli = pc.asli ? rp(pc.asli) : "-";
        var normal = pc.normal ? rp(pc.normal) : "-";
        var ov = cadj[id + ":s3"] || cadj[id] || "";
        html +=
          "<tr><td><b>" +
          esc(c.name || "Indonesia") +
          "</b> " +
          esc(c.prefix || "62") +
          '</td><td class="mono">' +
          esc(id) +
          '</td><td class="num muted">' +
          asli +
          '</td><td class="num"><b>' +
          normal +
          "</b></td>" +
          '<td><input type="text" inputmode="numeric" data-prio-adj="' +
          esc(id) +
          '" value="' +
          (ov || "") +
          '" placeholder="0" style="width:110px;min-height:38px;padding:6px 10px"/></td>' +
          '<td><button type="button" class="btn s p" data-prio-set="' +
          esc(id) +
          '">Set</button></td></tr>';
      });
      html += "</tbody></table>";
      box.innerHTML = html;

      box.querySelectorAll("[data-prio-set]").forEach(function (btn) {
        btn.onclick = async function () {
          var id = btn.getAttribute("data-prio-set");
          var inp = box.querySelector('[data-prio-adj="' + id + '"]');
          var val = Math.round(Number((inp && inp.value) || 0)) || 0;
          var body = { countryPriceAdjust: {} };
          body.countryPriceAdjust[id + ":s3"] = val;
          var r = await post("/api/admin/settings", body);
          if (!r.success) {
            alert(r.error || "Gagal set harga");
            return;
          }
          try {
            if (typeof toast === "function") toast("Override Reseller Noko disimpan");
          } catch (e) {
            alert("Tersimpan");
          }
        };
      });
    } catch (e) {
      box.innerHTML =
        '<div class="empty" style="color:var(--bad)">Gagal muat Reseller Noko: ' +
        esc(e.message || e) +
        "</div>";
    }
  }

  function patchPricing() {
    var express = $("provExpress");
    if (!express) return false;
    if (!$("provPrio")) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn s";
      btn.id = "provPrio";
      btn.textContent = "Provider Reseller";
      express.parentNode.insertBefore(btn, express.nextSibling);
    } else {
      $("provPrio").textContent = "Provider Reseller";
    }
    var hemat = $("provHemat");
    var prio = $("provPrio");
    if (!prio) return false;

    if (!prio.__nokBound) {
      prio.__nokBound = true;
      prio.addEventListener(
        "click",
        function (e) {
          e.preventDefault();
          e.stopPropagation();
          styleProv("s3");
          loadPrioCountries();
        },
        true
      );
    }
    if (hemat && !hemat.__nokBound) {
      hemat.__nokBound = true;
      hemat.addEventListener(
        "click",
        function () {
          styleProv("s2");
        },
        true
      );
    }
    if (express && !express.__nokBound) {
      express.__nokBound = true;
      express.addEventListener(
        "click",
        function () {
          styleProv("s1");
        },
        true
      );
    }

    var loadBtn = $("btnLoadCty");
    if (loadBtn && !loadBtn.__nokBound) {
      loadBtn.__nokBound = true;
      loadBtn.addEventListener(
        "click",
        function (e) {
          if (window.__nok_prov === "s3" || (prio && prio.classList.contains("on"))) {
            e.preventDefault();
            e.stopPropagation();
            loadPrioCountries();
          }
        },
        true
      );
    }
    return true;
  }

  async function boot() {
    var sx = {};
    try {
      var r = await fetch("/api/admin/settings", {
        credentials: "include",
        cache: "no-store",
      });
      var j = await r.json();
      sx = (j.data && j.data.settings) || j.data || {};
    } catch (e) {}

    // Poll ringan — TANPA MutationObserver (itu yang bikin freeze di HP)
    var n = 0;
    var iv = setInterval(function () {
      n++;
      try {
        if (document.querySelector('[data-sec="store"]') || document.getElementById("storeForm")) {
          injectCard(sx);
        }
        if (document.getElementById("provExpress")) {
          patchPricing();
        }
      } catch (e) {}
      if (n > 30) clearInterval(iv);
    }, 400);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
