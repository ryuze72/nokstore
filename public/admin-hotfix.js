/* Admin hotfix + redesign + session restore + loaders */
(function () {
  function load(src, attrs) {
    if (document.querySelector('[data-nx-src="' + src + '"]') || document.querySelector('script[src="' + src + '"], link[href="' + src + '"]')) return;
    attrs = attrs || {};
    var el;
    if (attrs.rel === "stylesheet" || /\.css($|\?)/.test(src)) {
      el = document.createElement("link");
      el.rel = "stylesheet";
      el.href = src;
    } else {
      el = document.createElement("script");
      el.src = src;
      el.defer = true;
    }
    el.setAttribute("data-nx-src", src);
    document.head.appendChild(el);
  }

  load("/admin-console-redesign.css", { rel: "stylesheet" });
  load("/admin-faceid.js");
  load("/admin-prio-price.js");
  load("/admin-otp-login.js");

  async function restoreSessionFromCookie() {
    try {
      var r = await fetch("/api/admin/session", {
        credentials: "include",
        cache: "no-store",
      });
      var j = await r.json().catch(function () {
        return null;
      });
      if (!j || !j.authenticated) return false;

      window.__adminLoggedIn = true;
      var login = document.getElementById("loginView");
      var app = document.getElementById("appView");
      if (login) login.style.display = "none";
      if (app) app.style.display = "flex";

      try {
        if (!localStorage.getItem("nx_admin_token")) {
          localStorage.setItem("nx_admin_token", "cookie-session");
          sessionStorage.setItem("nx_admin_token", "cookie-session");
        }
      } catch (e) {}

      try {
        if (typeof window.boot === "function") window.boot();
      } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  restoreSessionFromCookie();
  setTimeout(restoreSessionFromCookie, 400);
  setTimeout(restoreSessionFromCookie, 1200);

  function esc(s) {
    var amp = String.fromCharCode(38);
    return String(s == null ? "" : s)
      .split("&").join(amp + "amp;")
      .split("<").join(amp + "lt;")
      .split(">").join(amp + "gt;")
      .split('"').join(amp + "quot;");
  }
  function tokHeaders() {
    var h = { "Content-Type": "application/json" };
    try {
      var t =
        localStorage.getItem("nx_admin_token") ||
        sessionStorage.getItem("nx_admin_token") ||
        "";
      if (t && t !== "cookie-session") h["x-admin-token"] = t;
    } catch (e) {}
    return h;
  }
  function injectStore(sx) {
    var c = document.getElementById("content");
    if (!c) return;
    sx = sx || {};
    c.style.opacity = "1";
    c.innerHTML =
      '<div data-sec="store" class="card" style="margin:0">' +
      '<div class="ch"><div><h2>Toko</h2><p class="cs">Form darurat - Pengaturan penuh gagal dimuat</p></div></div>' +
      '<form id="hfStoreForm">' +
      '<label class="sw2"><input type="checkbox" id="hfMaint" ' +
      (sx.maintenance ? "checked" : "") +
      '/><span class="trk"></span><span class="tx"><b>Mode maintenance</b><small>Tutup toko sementara</small></span></label>' +
      '<div class="fgrid" style="margin-top:16px">' +
      '<div class="fld"><label class="l" for="hfName">Nama situs</label><input id="hfName" value="' +
      esc(sx.siteName || "NokosReceh") +
      '"/></div>' +
      '<div class="fld"><label class="l" for="hfWa">WA CS</label><input id="hfWa" value="' +
      esc(sx.waCs || "") +
      '"/></div></div>' +
      '<div class="fld" style="margin-top:14px"><label class="l" for="hfAnn">Pengumuman</label>' +
      '<textarea id="hfAnn" rows="3">' +
      esc(sx.announcement || "") +
      '</textarea></div>' +
      '<div class="fact" style="margin-top:16px"><button class="btn p" type="submit">Simpan toko</button> ' +
      '<button class="btn s" type="button" id="hfReload">Muat ulang penuh</button></div></form>' +
      '<p class="hint" style="margin-top:12px">Kalau form penuh tetap tidak muncul, klik Muat ulang atau login ulang admin.</p></div>';
    var f = document.getElementById("hfStoreForm");
    if (f)
      f.onsubmit = async function (e) {
        e.preventDefault();
        try {
          var r = await fetch("/api/admin/settings", {
            method: "POST",
            credentials: "include",
            headers: tokHeaders(),
            body: JSON.stringify({
              maintenance: !!(document.getElementById("hfMaint") && document.getElementById("hfMaint").checked),
              siteName: (document.getElementById("hfName") && document.getElementById("hfName").value) || "",
              waCs: (document.getElementById("hfWa") && document.getElementById("hfWa").value) || "",
              announcement: (document.getElementById("hfAnn") && document.getElementById("hfAnn").value) || "",
            }),
          }).then(function (x) {
            return x.json();
          });
          if (!r.success) {
            alert(r.error || "Gagal simpan - coba login ulang");
            return;
          }
          alert("Tersimpan");
        } catch (err) {
          alert("Gagal jaringan");
        }
      };
    var rel = document.getElementById("hfReload");
    if (rel)
      rel.onclick = function () {
        location.reload();
      };
  }
  async function trySettingsFallback() {
    var sx = {};
    try {
      var r = await fetch("/api/admin/settings", {
        credentials: "include",
        cache: "no-store",
        headers: tokHeaders(),
      });
      var j = await r.json();
      if (j && j.success) sx = (j.data && j.data.settings) || j.data || {};
    } catch (e) {}
    if (!Object.keys(sx).length) {
      try {
        var pub = await fetch("/api/settings", { cache: "no-store" }).then(function (r) {
          return r.json();
        });
        if (pub && pub.success && pub.data) sx = pub.data;
      } catch (e) {}
    }
    if (Object.keys(sx).length) {
      injectStore(sx);
      return true;
    }
    return false;
  }
  function isSettingsView() {
    var hash = (location.hash || "").toLowerCase();
    if (hash.indexOf("settings") !== -1 || hash.indexOf("pengaturan") !== -1) return true;
    try {
      if (window.page === "settings") return true;
    } catch (e) {}
    var t = document.querySelector(".topbar h1, .tbrow h1, #pageTitle");
    if (t && /pengaturan|settings/i.test(t.textContent || "")) return true;
    return false;
  }
  function patch() {
    try {
      if (window.__adminHotfix) return;
      window.__adminHotfix = 1;
      var lastSk = 0;
      setInterval(async function () {
        try {
          var app = document.getElementById("appView");
          if (app && app.style.display === "none") {
            lastSk = 0;
            return;
          }
          var c = document.getElementById("content");
          if (!c) return;
          if (
            c.querySelector("#hfStoreForm") ||
            c.querySelector("#storeForm") ||
            c.querySelector("#refForm") ||
            c.querySelector("#priceForm")
          ) {
            lastSk = 0;
            return;
          }
          var sk = c.querySelector(".sk");
          var stuckMsg = c.textContent && c.textContent.indexOf("stuck saat memuat") !== -1;
          var hasUi =
            c.querySelector("form") ||
            c.querySelector("table") ||
            (c.querySelector(".card") && !stuckMsg) ||
            c.querySelector(".stat");
          if (sk || stuckMsg || (!hasUi && c.innerHTML && c.innerHTML.length < 120)) {
            lastSk++;
            if (lastSk >= 2) {
              lastSk = 0;
              if (isSettingsView()) {
                var ok = await trySettingsFallback();
                if (ok) return;
              }
              c.style.opacity = "1";
              c.innerHTML =
                '<div class="alert bad"><div>Halaman admin stuck saat memuat (<b>' +
                ((location.hash || "").replace(/^#/, "") || "?") +
                '</b>). Coba lagi atau login ulang.</div></div>' +
                '<button type="button" class="btn p" id="hfRetry">Coba lagi</button> ' +
                '<button type="button" class="btn s" id="hfLogin">Login ulang</button>';
              var r = document.getElementById("hfRetry");
              var l = document.getElementById("hfLogin");
              if (r)
                r.onclick = function () {
                  location.reload();
                };
              if (l)
                l.onclick = function () {
                  try {
                    localStorage.removeItem("nx_admin_token");
                    sessionStorage.removeItem("nx_admin_token");
                  } catch (e) {}
                  location.href = "/nkr-x7f3k9m2/login";
                };
            }
          } else {
            lastSk = 0;
          }
        } catch (e) {}
      }, 1500);
    } catch (e) {}
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", patch);
  else patch();
})();
