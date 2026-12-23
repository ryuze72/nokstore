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
      var r = await fetch("/api/admin/session", { credentials: "include", cache: "no-store" });
      var j = await r.json().catch(function () { return null; });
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
      try { if (typeof window.boot === "function") window.boot(); } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  restoreSessionFromCookie();
  setTimeout(restoreSessionFromCookie, 400);
  setTimeout(restoreSessionFromCookie, 1200);

  function tokHeaders() {
    var h = { "Content-Type": "application/json" };
    try {
      var t = localStorage.getItem("nx_admin_token") || sessionStorage.getItem("nx_admin_token") || "";
      if (t && t !== "cookie-session") h["x-admin-token"] = t;
    } catch (e) {}
    return h;
  }

  /* signed balance: + credit, - debit */
  function rp(n) {
    try {
      return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(n) || 0);
    } catch (e) {
      return "Rp " + String(n);
    }
  }
  function toast(m) {
    var el = document.getElementById("toast");
    if (el) {
      el.textContent = m;
      el.style.display = "block";
      clearTimeout(toast._t);
      toast._t = setTimeout(function () { el.style.display = "none"; }, 2800);
      return;
    }
    try { alert(m); } catch (e) {}
  }
  async function adminPost(url, body) {
    var headers = tokHeaders();
    var r = await fetch(url, { method: "POST", credentials: "include", headers: headers, body: JSON.stringify(body) });
    try { return await r.json(); } catch (e) { return { success: false, error: "Respons tidak valid" }; }
  }
  async function adjustBalance(userId) {
    var amt = prompt("Ubah saldo (Rp):\nAngka positif = tambah · angka negatif (-) = kurangi\nContoh: 10000 atau -5000", "10000");
    if (amt == null || !String(amt).trim()) return;
    var raw = String(amt).trim().replace(/[^0-9\-]/g, "");
    var n = Math.round(Number(raw));
    if (!n || n === 0 || isNaN(n)) return toast("Nominal tidak valid");
    var r;
    if (n > 0) {
      r = await adminPost("/api/admin/users", { action: "creditUser", userId: userId, amount: n, reason: "admin_credit" });
      if (!r.success) return toast(r.error || "Gagal tambah saldo");
      toast("Saldo +" + rp(n) + " · total " + rp((r.data && r.data.balance) || 0));
    } else {
      var abs = Math.abs(n);
      r = await adminPost("/api/admin/users", { action: "debitUser", userId: userId, amount: abs, reason: "admin_debit" });
      if (!r.success) return toast(r.error || "Gagal kurangi saldo");
      toast("Saldo −" + rp(abs) + " · total " + rp((r.data && r.data.balance) || 0));
    }
    try { setTimeout(function () { location.reload(); }, 400); } catch (e) {}
  }
  document.addEventListener("click", function (ev) {
    var btn = ev.target && ev.target.closest && ev.target.closest('button[data-act="credit"]');
    if (!btn) return;
    var tr = btn.closest("tr[data-id]");
    if (!tr) return;
    var id = tr.getAttribute("data-id");
    if (!id) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    adjustBalance(id);
  }, true);
})();
