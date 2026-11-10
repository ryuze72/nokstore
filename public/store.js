/* NokStore storefront — ultra features */
(function () {
  var TOKEN_KEY = "nok_token";
  var LOCAL_KEY = "nokstore_orders_v1";
  var SET_KEY = "nokstore_prefs_v1";
  var QUICK = [
    { code: "wa", name: "WhatsApp", icon: "💬" },
    { code: "tg", name: "Telegram", icon: "✈️" },
    { code: "ig", name: "Instagram", icon: "📸" },
    { code: "fb", name: "Facebook", icon: "👤" },
    { code: "lf", name: "TikTok", icon: "🎵" },
    { code: "oi", name: "Tinder", icon: "🔥" },
    { code: "ds", name: "Discord", icon: "🎮" },
    { code: "nf", name: "Netflix", icon: "🎬" }
  ];
  var SERVICE_ICON = { wa: "💬", tg: "✈️", ig: "📸", fb: "👤", lf: "🎵", oi: "🔥", ds: "🎮", nf: "🎬" };
  /* dial + flag by provider country id */
  var COUNTRY_META = {
    1:{d:"+380",f:"🇺🇦"},2:{d:"+7",f:"🇰🇿"},3:{d:"+86",f:"🇨🇳"},4:{d:"+63",f:"🇵🇭"},5:{d:"+95",f:"🇲🇲"},
    6:{d:"+62",f:"🇮🇩"},7:{d:"+60",f:"🇲🇾"},8:{d:"+254",f:"🇰🇪"},9:{d:"+255",f:"🇹🇿"},10:{d:"+84",f:"🇻🇳"},
    11:{d:"+996",f:"🇰🇬"},12:{d:"+1",f:"🇺🇸"},13:{d:"+972",f:"🇮🇱"},14:{d:"+852",f:"🇭🇰"},15:{d:"+48",f:"🇵🇱"},
    16:{d:"+44",f:"🇬🇧"},22:{d:"+91",f:"🇮🇳"},36:{d:"+1",f:"🇨🇦"},43:{d:"+49",f:"🇩🇪"},52:{d:"+66",f:"🇹🇭"},
    53:{d:"+966",f:"🇸🇦"},56:{d:"+34",f:"🇪🇸"},62:{d:"+90",f:"🇹🇷"},73:{d:"+55",f:"🇧🇷"},78:{d:"+33",f:"🇫🇷"}
  };
  var COUNTRY_NAME = {};
  var prefs = { sound: true, notif: false };
  try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem(SET_KEY) || "{}")); } catch (e) {}
  var state = {
    authMode: "login", loggedIn: false, username: null, balance: 0,
    services: [], service: { code: "wa", name: "WhatsApp" }, server: "s2",
    priceRows: [], sort: "price", countrySearch: "", activation: null, otp: null,
    history: [], presets: [1000, 5000, 10000, 20000, 50000, 100000],
    depositAmount: 10000, qris: null, tab: "beli", busy: false,
    pendingBuy: null, expiresAt: null, waCs: "6281234567890",
    bonusTiers: [], lastOtpCode: null, histSearch: "", histFilter: ""
  };
  var pollTimer = null, depositTimer = null, orderTimer = null;
  function $(id) { return document.getElementById(id); }
  function getToken() { return localStorage.getItem(TOKEN_KEY) || ""; }
  function setToken(t) { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); }
  function savePrefs() { localStorage.setItem(SET_KEY, JSON.stringify(prefs)); }
  function rp(n) {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(n) || 0);
  }
  function toast(msg) {
    var el = $("toast"); if (!el) return;
    el.textContent = msg; el.style.display = "block";
    setTimeout(function () { el.style.display = "none"; }, 2800);
  }
  function showError(msg) {
    var el = $("errorBox"); if (!el) return;
    if (!msg) { el.style.display = "none"; el.textContent = ""; return; }
    el.style.display = "flex";
    el.innerHTML = esc(msg) + '<button type="button" id="errClose">✕</button>';
    var c = $("errClose"); if (c) c.onclick = function () { showError(""); };
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function meta(cid) { return COUNTRY_META[cid] || { d: "", f: "🌍" }; }
  function countryLabel(cid, name) {
    var m = meta(cid);
    var nm = name || COUNTRY_NAME[cid] || ("Negara #" + cid);
    return (m.f ? m.f + " " : "") + nm + (m.d ? " (" + m.d + ")" : "");
  }
  function playOtpSound() {
    if (!prefs.sound) return;
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var o = ctx.createOscillator(); var g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = 880; g.gain.value = 0.08;
      o.start(); setTimeout(function () { o.stop(); ctx.close(); }, 180);
    } catch (e) {}
  }
  function notifyOtp(code) {
    if (!prefs.notif || !("Notification" in window)) return;
    if (Notification.permission === "granted") {
      try { new Notification("NokStore — OTP", { body: "Kode: " + code, tag: "otp-" + code }); } catch (e) {}
    }
  }
  async function api(action, params) {
    params = params || {};
    var res = await fetch("/api/nokos", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-auth-token": getToken() },
      body: JSON.stringify(Object.assign({ action: action, token: getToken() }, params))
    });
    return res.json();
  }
  async function authApi(action, params) {
    params = params || {};
    var res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ action: action, token: getToken() }, params))
    });
    return res.json();
  }
  function pickService(code, name) {
    var found = state.services.find(function (s) { return s.code === code; });
    state.service = found || { code: code, name: name || code };
    renderSvcButton(); loadPrices();
  }
  function renderAuth() {
    $("authPage").style.display = "flex";
    $("app").style.display = "none";
    var login = state.authMode === "login";
    $("authTitle").textContent = login ? "Masuk akun" : "Daftar akun";
    $("authDesc").textContent = login ? "Masuk untuk top up, beli nomor, dan cek OTP." : "Buat akun baru.";
    $("authSubmit").textContent = login ? "Masuk sekarang" : "Daftar sekarang";
    var sw = $("authSwitch");
    if (sw) {
      sw.innerHTML = login
        ? 'Belum punya akun? <a href="#" id="toReg">Daftar</a>'
        : 'Sudah punya akun? <a href="#" id="toLogin">Masuk</a>';
      var btn = login ? $("toReg") : $("toLogin");
      if (btn) btn.onclick = function (e) {
        e.preventDefault();
        state.authMode = login ? "register" : "login";
        renderAuth();
      };
    }
  }
  function renderApp() {
    $("authPage").style.display = "none";
    $("app").style.display = "block";
    if ($("chipUser")) $("chipUser").textContent = state.username || "";
    if ($("chipBalance")) $("chipBalance").textContent = rp(state.balance);
    if ($("wUser")) $("wUser").textContent = state.username || "";
    if ($("wBal")) $("wBal").textContent = rp(state.balance);
    if ($("profUser")) $("profUser").textContent = state.username || "—";
    if ($("refCode")) $("refCode").textContent = state.username || "—";
    if ($("setSound")) $("setSound").checked = !!prefs.sound;
    if ($("setNotif")) $("setNotif").checked = !!prefs.notif;
    renderBonus();
    setTab(state.tab || "beli");
  }
  function renderBonus() {
    var box = $("bonusBox"), list = $("bonusList");
    if (!box || !list) return;
    if (!state.bonusTiers || !state.bonusTiers.length) { box.style.display = "none"; return; }
    box.style.display = "block";
    list.innerHTML = state.bonusTiers.map(function (t) {
      return "<div>Top up ≥ " + rp(t.min) + " → bonus " + (t.bonusPct ? t.bonusPct + "%" : rp(t.bonus || 0)) + "</div>";
    }).join("");
  }
  function setTab(tab) {
    state.tab = tab;
    ["tabBeli", "tabOtp", "tabRiwayat", "tabProfil"].forEach(function (id) {
      var el = $(id); if (el) el.style.display = (id === "tab" + tab.charAt(0).toUpperCase() + tab.slice(1) || (tab === "beli" && id === "tabBeli") || (tab === "otp" && id === "tabOtp") || (tab === "riwayat" && id === "tabRiwayat") || (tab === "profil" && id === "tabProfil")) ? "block" : "none";
    });
    document.querySelectorAll(".nav-item").forEach(function (el) {
      el.classList.toggle("active", el.getAttribute("data-tab") === tab);
    });
    if (tab === "riwayat") renderHistory();
    if (tab === "otp" && state.activation) startOtpPoll();
  }
  function renderSvcButton() {
    if (!$("btnSvc")) return;
    var s = state.service || { name: "Pilih layanan", code: "" };
    $("btnSvc").innerHTML = '<span class="em">' + (SERVICE_ICON[s.code] || "📱") + '</span><span><b>' + esc(s.name) + '</b><small>' + esc(s.code) + '</small></span>';
  }
  function renderQuick() {
    if (!$("quickList")) return;
    $("quickList").innerHTML = QUICK.map(function (q) {
      var active = state.service && state.service.code === q.code ? " active" : "";
      return '<button type="button" class="quick-chip' + active + '" data-code="' + q.code + '" data-name="' + esc(q.name) + '">' + q.icon + ' ' + esc(q.name) + '</button>';
    }).join("");
    $("quickList").querySelectorAll("[data-code]").forEach(function (btn) {
      btn.onclick = function () { pickService(btn.getAttribute("data-code"), btn.getAttribute("data-name")); };
    });
  }
  async function loadPrices() {
    if (!state.service) return;
    try {
      var r = await api("getPrices", { service: state.service.code, server: state.server });
      if (r.success && r.data) {
        var rows = Array.isArray(r.data) ? r.data : (r.data.rows || []);
        state.priceRows = rows.map(function (x) {
          return {
            countryId: x.countryId || x.country_id || x.id,
            countryName: x.countryName || COUNTRY_NAME[x.countryId || x.country_id] || "",
            priceIdr: Number(x.priceIdr || x.price || 0),
            stock: Number(x.stock != null ? x.stock : (x.count != null ? x.count : 0)),
            service: x.service
          };
        });
      }
      else state.priceRows = [];
      renderOffers();
    } catch (e) { state.priceRows = []; renderOffers(); }
  }
  function renderOffers() {
    if (!$("offerList")) return;
    var q = (state.countrySearch || "").toLowerCase();
    var rows = state.priceRows || [];
    if (q) {
      rows = rows.filter(function (r) {
        var nm = r.countryName || COUNTRY_NAME[r.countryId] || "";
        var dial = meta(r.countryId).d || "";
        return String(nm).toLowerCase().indexOf(q) >= 0 || dial.indexOf(q) >= 0 || String(r.countryId).indexOf(q) >= 0;
      });
    }
    rows = rows.slice().sort(function (a, b) {
      if (state.sort === "stock") return (b.stock || 0) - (a.stock || 0);
      return (a.priceIdr || 0) - (b.priceIdr || 0);
    });
    if (!rows.length) {
      $("offerList").innerHTML = '<div class="empty"><b>Tidak ada negara</b><p>Coba ganti layanan atau server.</p></div>';
      return;
    }
    $("offerList").innerHTML = rows.slice(0, 80).map(function (r, i) {
      var label = countryLabel(r.countryId, r.countryName);
      var best = i === 0 && state.sort === "price" ? " best" : "";
      var m = meta(r.countryId);
      return '<div class="offer glass' + best + '"><div class="offer-flag">' + m.f + '</div><div><div class="offer-name">' +
        esc(label) + '</div><div class="offer-meta">Stok ' + (r.stock != null ? r.stock : "—") +
        '</div></div><button type="button" class="btn-buy" data-cid="' + r.countryId + '" data-price="' +
        r.priceIdr + '" data-cname="' + esc(r.countryName || COUNTRY_NAME[r.countryId] || "") + '">Beli</button></div></div>';
    }).join("");
    $("offerList").querySelectorAll(".btn-buy").forEach(function (btn) {
      btn.onclick = function (e) {
        e.stopPropagation();
        openConfirm(Number(btn.getAttribute("data-cid")), Number(btn.getAttribute("data-price")), btn.getAttribute("data-cname"));
      };
    });
  }
  function openConfirm(countryId, price, countryName) {
    if (!state.service) return;
    if (state.balance < price) {
      showError("Saldo tidak cukup. Top up dulu.");
      return;
    }
    state.pendingBuy = { countryId: countryId, price: price, countryName: countryName };
    var after = state.balance - price;
    var body = $("confirmBody");
    if (body) {
      body.innerHTML =
        '<div class="confirm-row"><span>Layanan</span><b>' + esc(state.service.name) + "</b></div>" +
        '<div class="confirm-row"><span>Negara</span><b>' + esc(countryLabel(countryId, countryName)) + "</b></div>" +
        '<div class="confirm-row"><span>Server</span><b>' + (state.server === "s1" ? "Express" : "Plus") + "</b></div>" +
        '<div class="confirm-row"><span>Harga</span><b>' + rp(price) + "</b></div>" +
        '<div class="confirm-row"><span>Saldo sekarang</span><b>' + rp(state.balance) + "</b></div>" +
        '<div class="confirm-row"><span>Estimasi setelah</span><b>' + rp(after) + "</b></div>";
    }
    if ($("confirmSheet")) $("confirmSheet").style.display = "flex";
  }
  function renderHistory() {
    if (!$("histList")) return;
    var list = (state.history || []).slice();
    var qs = (state.histSearch || "").toLowerCase();
    var f = state.histFilter || "";
    if (qs) {
      list = list.filter(function (h) {
        return String(h.serviceName || h.service || "").toLowerCase().indexOf(qs) >= 0 ||
          String(h.phone || "").indexOf(qs) >= 0;
      });
    }
    if (f === "ok") list = list.filter(function (h) { return h.status === "STATUS_OK" || h.code; });
    if (f === "wait") list = list.filter(function (h) { return h.status === "STATUS_WAIT_CODE" && !h.code; });
    if (!list.length) {
      $("histList").innerHTML = '<div class="empty"><b>Belum ada riwayat</b></div>';
      return;
    }
    $("histList").innerHTML = list.map(function (h) {
      var st = h.code ? "Berhasil" : (h.status === "STATUS_WAIT_CODE" ? "Menunggu" : (h.status || "—"));
      return '<div class="hist-card glass"><div class="hist-ico">📱</div><div style="flex:1"><div class="hist-title">' +
        esc(h.serviceName || h.service) + '</div><div class="hist-sub">+' + esc(h.phone) + " · " + rp(h.price) +
        " · " + esc(st) + "</div>" +
        (h.countryId ? '<div class="hist-sub">' + esc(countryLabel(h.countryId, h.countryName)) + "</div>" : "") +
        (h.code ? '<div class="hist-sub">OTP: <b>' + esc(h.code) + "</b></div>" : "") +
        '<div class="hist-actions"><button type="button" class="btn btn-ghost btn-sm" data-again-svc="' +
        esc(h.service) + '" data-again-name="' + esc(h.serviceName || h.service) +
        '" data-again-cid="' + (h.countryId || "") + '">Beli lagi</button></div></div></div>';
    }).join("");
    $("histList").querySelectorAll("[data-again-svc]").forEach(function (btn) {
      btn.onclick = function () {
        pickService(btn.getAttribute("data-again-svc"), btn.getAttribute("data-again-name"));
        var cid = Number(btn.getAttribute("data-again-cid") || 0);
        setTab("beli");
        if (cid) {
          setTimeout(function () {
            var row = (state.priceRows || []).find(function (r) { return Number(r.countryId) === cid; });
            if (row) openConfirm(cid, row.priceIdr, row.countryName);
            else toast("Pilih negara di daftar");
          }, 600);
        }
      };
    });
  }
  async function loadMe() {
    if (!getToken()) { state.loggedIn = false; renderAuth(); return; }
    try {
      var r = await authApi("me");
      if (r.success && r.data) {
        state.loggedIn = true;
        state.username = r.data.username;
        state.balance = r.data.balance || 0;
        renderApp();
        await loadCatalog();
      } else { setToken(""); state.loggedIn = false; renderAuth(); }
    } catch (e) { renderAuth(); }
  }
  async function loadCatalog() {
    try {
      var svc = await api("getServices");
      var cty = await api("getCountries");
      var cfg = await api("getDepositConfig");
      if (svc && svc.success && Array.isArray(svc.data)) state.services = svc.data;
      if (cty && cty.success && Array.isArray(cty.data)) {
        COUNTRY_NAME = {};
        cty.data.forEach(function (c) {
          COUNTRY_NAME[c.id] = c.name;
          if (c.prefix && !COUNTRY_META[c.id]) COUNTRY_META[c.id] = { d: c.prefix.indexOf("+") === 0 ? c.prefix : "+" + c.prefix, f: "🌍" };
        });
      }
      if (cfg && cfg.success && cfg.data) {
        if (Array.isArray(cfg.data.presets)) state.presets = cfg.data.presets.map(Number);
        if (cfg.data.waCs) state.waCs = String(cfg.data.waCs);
        if (Array.isArray(cfg.data.bonusTiers)) state.bonusTiers = cfg.data.bonusTiers;
      }
      var wa = state.services.find(function (s) { return s.code === "wa"; });
      if (!state.service) state.service = wa || state.services[0] || { code: "wa", name: "WhatsApp" };
      renderSvcButton(); renderQuick(); renderBonus(); await loadPrices();
    } catch (e) {}
  }
  async function doBuy() {
    if (!state.pendingBuy || state.busy) return;
    state.busy = true;
    var pb = state.pendingBuy;
    try {
      var r = await api("getNumber", {
        service: state.service.code,
        country: pb.countryId,
        server: state.server,
        price: pb.price
      });
      if (!r.success) { showError(r.error || "Gagal beli"); return; }
      state.activation = r.data;
      state.otp = null;
      state.lastOtpCode = null;
      state.expiresAt = r.data.expires_at ? new Date(r.data.expires_at).getTime() : Date.now() + 20 * 60 * 1000;
      state.history.unshift({
        activation_id: r.data.activation_id,
        phone: r.data.phone,
        service: state.service.code,
        serviceName: state.service.name,
        countryId: pb.countryId,
        countryName: pb.countryName,
        price: pb.price,
        status: "STATUS_WAIT_CODE",
        code: null,
        at: Date.now()
      });
      localStorage.setItem(LOCAL_KEY, JSON.stringify(state.history.slice(0, 50)));
      if ($("confirmSheet")) $("confirmSheet").style.display = "none";
      state.pendingBuy = null;
      var ph = String(r.data.phone || r.data.number || "").replace(/^\++/, ""); if ($("otpPhone")) $("otpPhone").textContent = ph ? ("+" + ph) : "—"; if (state.activation) state.activation.phone = ph;
      if ($("otpWait")) $("otpWait").style.display = "block";
      if ($("otpDone")) $("otpDone").style.display = "none";
      setTab("otp");
      startOrderTimer();
      startOtpPoll();
      loadMe();
      toast("Nomor siap · tunggu OTP");
    } finally { state.busy = false; }
  }
  function startOrderTimer() {
    if (orderTimer) clearInterval(orderTimer);
    function tick() {
      var el = $("otpTimer");
      if (!el || !state.expiresAt) return;
      var left = state.expiresAt - Date.now();
      if (left <= 0) {
        el.textContent = "Waktu habis";
        el.classList.add("warn");
        if (orderTimer) { clearInterval(orderTimer); orderTimer = null; }
        return;
      }
      var m = Math.floor(left / 60000);
      var s = Math.floor((left % 60000) / 1000);
      el.textContent = "Sisa waktu: " + m + ":" + (s < 10 ? "0" : "") + s;
      el.classList.toggle("warn", left > 0 && left < 120000);
      if (left <= 0 && orderTimer) { clearInterval(orderTimer); orderTimer = null; }
    }
    tick();
    orderTimer = setInterval(tick, 1000);
  }
  function startOtpPoll() {
    if (pollTimer) clearTimeout(pollTimer);
    if (!state.activation) return;
    (async function tick() {
      var r = await api("getStatus", { id: state.activation.activation_id });
      if (r.success && r.data) {
        state.otp = r.data;
        if (r.data.status === "STATUS_OK" && r.data.code) {
          if (state.lastOtpCode !== r.data.code) {
            state.lastOtpCode = r.data.code;
            playOtpSound();
            notifyOtp(r.data.code);
          }
          if ($("otpWait")) $("otpWait").style.display = "none";
          if ($("otpDone")) $("otpDone").style.display = "block";
          if ($("otpCode")) $("otpCode").textContent = r.data.code;
          toast("OTP diterima");
          state.history = state.history.map(function (h) {
            if (String(h.activation_id) === String(state.activation.activation_id)) {
              h.code = r.data.code; h.status = "STATUS_OK";
            }
            return h;
          });
          localStorage.setItem(LOCAL_KEY, JSON.stringify(state.history));
          if (orderTimer) { clearInterval(orderTimer); orderTimer = null; }
          return;
        }
      }
      pollTimer = setTimeout(tick, 4000);
    })();
  }
  async function cancelOrder() {
    if (!state.activation) return;
    var r = await api("cancelActivation", { id: state.activation.activation_id, price: state.activation.price });
    if (r.success) {
      toast("Refund"); state.activation = null; state.otp = null;
      if (orderTimer) { clearInterval(orderTimer); orderTimer = null; }
      setTab("beli"); loadMe();
    } else showError(r.error || "Gagal cancel");
  }
  function openDeposit() {
    if (!$("depositSheet")) return;
    $("depositSheet").style.display = "flex";
    if ($("qrisBox")) $("qrisBox").style.display = "none";
    state.qris = null;
    if ($("depositAmount")) $("depositAmount").value = state.depositAmount;
    if ($("amountPresets")) {
      $("amountPresets").innerHTML = state.presets.map(function (p) {
        return '<button type="button" class="amount-chip' + (p === state.depositAmount ? " active" : "") +
          '" data-amt="' + p + '">' + rp(p) + "</button>";
      }).join("");
      $("amountPresets").querySelectorAll("[data-amt]").forEach(function (b) {
        b.onclick = function () {
          state.depositAmount = Number(b.getAttribute("data-amt"));
          if ($("depositAmount")) $("depositAmount").value = state.depositAmount;
          openDeposit();
        };
      });
    }
    var bonusNote = "";
    if (state.bonusTiers && state.bonusTiers.length) {
      var t = state.bonusTiers.filter(function (x) { return state.depositAmount >= Number(x.min || 0); }).pop();
      if (t) bonusNote = " · perkiraan bonus " + (t.bonusPct ? t.bonusPct + "%" : rp(t.bonus || 0));
    }
    if ($("depositSummary")) $("depositSummary").innerHTML = "Saldo masuk: <b>" + rp(state.depositAmount) + "</b>" + bonusNote +
      "<br/><small style='color:var(--muted)'>Bonus final dihitung di server saat pembayaran lunas.</small>";
  }
  async function createQris() {
    if (state.busy) return;
    state.busy = true;
    try {
      state.depositAmount = Number($("depositAmount") && $("depositAmount").value) || 10000;
      var r = await api("createDeposit", { amount: state.depositAmount });
      if (!r.success) { var de = $("depositErr"); if (de) { de.style.display = "block"; de.textContent = r.error || "Gagal membuat QRIS"; } else toast(r.error || "Gagal membuat QRIS"); return; }
      state.qris = r.data;
      if ($("qrisBox")) $("qrisBox").style.display = "block";
      if ($("qrisImg")) $("qrisImg").src = r.data.qr_image || r.data.qris_url || "";
      if ($("qrisHint")) $("qrisHint").textContent = "Scan QRIS · menunggu…";
      startDepositPoll();
    } finally { state.busy = false; }
  }
  function startDepositPoll() {
    if (depositTimer) clearTimeout(depositTimer);
    if (!state.qris) return;
    (async function tick() {
      var r = await api("checkDeposit", {
        transaction_id: state.qris.transaction_id,
        credit_amount: state.qris.credit_amount || state.depositAmount
      });
      if (r.success && r.data && r.data.status === "paid") {
        toast(r.data.credited ? "Top up +" + rp(r.data.credited) : "Pembayaran diterima");
        if (r.data.wallet != null) state.balance = Number(r.data.wallet);
        if ($("chipBalance")) $("chipBalance").textContent = rp(state.balance);
        if ($("depositSheet")) $("depositSheet").style.display = "none";
        state.qris = null; loadMe(); return;
      }
      if (r.data && r.data.status === "expired") { showError("QRIS kedaluwarsa"); state.qris = null; return; }
      depositTimer = setTimeout(tick, 2500);
    })();
  }
  function openSvcSheet() {
    if (!$("svcSheet")) return;
    $("svcSheet").style.display = "flex";
    if ($("svcSearch")) $("svcSearch").value = "";
    drawSvcList("");
  }
  function drawSvcList(q) {
    if (!$("svcList")) return;
    q = (q || "").toLowerCase();
    var list = state.services.filter(function (s) {
      return !q || s.name.toLowerCase().indexOf(q) >= 0 || s.code.toLowerCase().indexOf(q) >= 0;
    });
    if (!list.length) list = QUICK.map(function (x) { return { code: x.code, name: x.name }; });
    $("svcList").innerHTML = list.slice(0, 100).map(function (s) {
      var active = state.service && state.service.code === s.code ? " active" : "";
      return '<button type="button" class="svc-pick' + active + '" data-code="' + s.code +
        '" data-name="' + esc(s.name) + '"><span class="em">' + (SERVICE_ICON[s.code] || "📱") +
        '</span><span><b>' + esc(s.name) + '</b><small>' + esc(s.code) + "</small></span></button>";
    }).join("");
    $("svcList").querySelectorAll("[data-code]").forEach(function (btn) {
      btn.onclick = function () {
        pickService(btn.getAttribute("data-code"), btn.getAttribute("data-name"));
        $("svcSheet").style.display = "none";
      };
    });
  }
  function copyText(t, okMsg) {
    if (!t) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { toast(okMsg || "Disalin"); }).catch(function () {
        toast("Gagal salin");
      });
    } else {
      var ta = document.createElement("textarea");
      ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); toast(okMsg || "Disalin"); } catch (e) {}
      document.body.removeChild(ta);
    }
  }
  /* events */
  if ($("authForm")) $("authForm").onsubmit = async function (e) {
    e.preventDefault();
    var user = $("authUser").value.trim();
    var pass = $("authPass").value;
    if ($("authError")) $("authError").style.display = "none";
    $("authSubmit").disabled = true;
    var r = await authApi(state.authMode, { username: user, password: pass });
    $("authSubmit").disabled = false;
    if (!r.success) {
      if ($("authError")) { $("authError").style.display = "block"; $("authError").textContent = r.error || "Gagal"; }
      return;
    }
    if (r.isAdmin) {
      toast("Masuk sebagai admin");
      window.location.href = r.redirect || "/admin";
      return;
    }
    setToken(r.token);
    state.loggedIn = true;
    state.username = r.user.username;
    state.balance = r.user.balance || 0;
    try { var raw = localStorage.getItem(LOCAL_KEY); if (raw) state.history = JSON.parse(raw); } catch (e2) {}
    toast(state.authMode === "login" ? "Berhasil masuk" : "Akun dibuat");
    renderApp();
    await loadCatalog();
  };
  if ($("btnLogout")) $("btnLogout").onclick = async function () {
    await authApi("logout", { token: getToken() });
    setToken(""); state.loggedIn = false; state.username = null; renderAuth();
  };
  if ($("btnTopup")) $("btnTopup").onclick = openDeposit;
  if ($("btnTopup2")) $("btnTopup2").onclick = openDeposit;
  if ($("btnCloseDeposit")) $("btnCloseDeposit").onclick = function () {
    if ($("depositSheet")) $("depositSheet").style.display = "none";
    if (depositTimer) clearTimeout(depositTimer);
  };
  if ($("btnCreateQris")) $("btnCreateQris").onclick = createQris;
  if ($("btnSvc")) $("btnSvc").onclick = openSvcSheet;
  if ($("svcSheet")) $("svcSheet").onclick = function (e) { if (e.target === $("svcSheet")) $("svcSheet").style.display = "none"; };
  if ($("depositSheet")) $("depositSheet").onclick = function (e) { if (e.target === $("depositSheet")) $("depositSheet").style.display = "none"; };
  if ($("confirmSheet")) $("confirmSheet").onclick = function (e) {
    if (e.target === $("confirmSheet")) { $("confirmSheet").style.display = "none"; state.pendingBuy = null; }
  };
  if ($("btnCancelConfirm")) $("btnCancelConfirm").onclick = function () {
    if ($("confirmSheet")) $("confirmSheet").style.display = "none";
    state.pendingBuy = null;
  };
  if ($("btnConfirmBuy")) $("btnConfirmBuy").onclick = doBuy;
  if ($("svcSearch")) $("svcSearch").oninput = function () { drawSvcList($("svcSearch").value); };
  if ($("countrySearch")) $("countrySearch").oninput = function () {
    state.countrySearch = $("countrySearch").value; renderOffers();
  };
  if ($("histSearch")) $("histSearch").oninput = function () {
    state.histSearch = $("histSearch").value; renderHistory();
  };
  if ($("histFilter")) $("histFilter").onchange = function () {
    state.histFilter = $("histFilter").value; renderHistory();
  };
  if ($("btnSort")) $("btnSort").onclick = function () {
    state.sort = state.sort === "price" ? "stock" : "price";
    $("btnSort").textContent = state.sort === "price" ? "Urut: harga" : "Urut: stok";
    renderOffers();
  };
  if ($("btnCancel")) $("btnCancel").onclick = cancelOrder;
  if ($("btnCopyOtp")) $("btnCopyOtp").onclick = function () {
    copyText(($("otpCode") && $("otpCode").textContent) || "", "OTP disalin");
  };
  if ($("btnCopyPhone")) $("btnCopyPhone").onclick = function () {
    var p = ($("otpPhone") && $("otpPhone").textContent) || "";
    copyText(p.replace(/^\+/, ""), "Nomor disalin");
  };
  if ($("btnCopyRef")) $("btnCopyRef").onclick = function () {
    copyText(state.username || "", "Kode referral disalin");
  };
  if ($("btnCopyAmt")) $("btnCopyAmt").onclick = function () {
    var amt = state.qris && (state.qris.pay_amount || state.qris.amount);
    copyText(String(amt || state.depositAmount), "Nominal disalin");
  };
  if ($("setSound")) $("setSound").onchange = function () {
    prefs.sound = $("setSound").checked; savePrefs();
  };
  if ($("setNotif")) $("setNotif").onchange = function () {
    prefs.notif = $("setNotif").checked; savePrefs();
    if (prefs.notif && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  };
  document.querySelectorAll("[data-server]").forEach(function (btn) {
    btn.onclick = function () {
      state.server = btn.getAttribute("data-server");
      document.querySelectorAll("[data-server]").forEach(function (b) {
        b.classList.toggle("active", b === btn);
      });
      loadPrices();
    };
  });
  document.querySelectorAll(".nav-item").forEach(function (el) {
    el.onclick = function () { setTab(el.getAttribute("data-tab")); };
  });
  if ($("btnWaCs")) $("btnWaCs").onclick = function () {
    var msg = encodeURIComponent("Halo Admin, saya membutuhkan bantuan terkait layanan NOKOS.");
    window.open("https://wa.me/" + state.waCs + "?text=" + msg, "_blank");
  };
  if ($("wTopup")) $("wTopup").onclick = openDeposit;
  try { var raw = localStorage.getItem(LOCAL_KEY); if (raw) state.history = JSON.parse(raw); } catch (e) {}
  loadMe();
})();
