/* NokStore storefront — pure JS */
(function () {
  var TOKEN_KEY = "nok_token";
  var LOCAL_KEY = "nokstore_orders_v1";
  var QUICK = [
    { code: "wa", name: "WhatsApp", icon: "💬" },
    { code: "tg", name: "Telegram", icon: "✈️" },
    { code: "ig", name: "Instagram", icon: "📸" },
    { code: "fb", name: "Facebook", icon: "👤" },
    { code: "lf", name: "TikTok", icon: "🎵" },
    { code: "oi", name: "Tinder", icon: "🔥" },
    { code: "ds", name: "Discord", icon: "🎮" },
    { code: "nf", name: "Netflix", icon: "🎬" },
  ];
  var SERVICE_ICON = { wa: "💬", tg: "✈️", ig: "📸", fb: "👤", lf: "🎵", oi: "🔥", ds: "🎮", nf: "🎬" };
  var COUNTRY_NAME = {};

  var state = {
    authMode: "login",
    loggedIn: false,
    username: null,
    balance: 0,
    services: [],
    service: null,
    server: "s2",
    priceRows: [],
    sort: "price",
    countrySearch: "",
    activation: null,
    otp: null,
    history: [],
    presets: [1000, 5000, 10000, 20000, 50000, 100000],
    depositAmount: 10000,
    qris: null,
    tab: "beli",
  };

  var pollTimer = null;
  var depositTimer = null;

  function $(id) { return document.getElementById(id); }
  function getToken() { return localStorage.getItem(TOKEN_KEY) || ""; }
  function setToken(t) {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  }
  function rp(n) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(Number(n) || 0);
  }
  function toast(msg) {
    var el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.display = "block";
    setTimeout(function () { el.style.display = "none"; }, 2800);
  }
  function showError(msg) {
    var el = $("errorBox");
    if (!el) return;
    if (!msg) {
      el.style.display = "none";
      el.textContent = "";
      return;
    }
    el.style.display = "flex";
    el.innerHTML = msg + '<button type="button" id="errClose">✕</button>';
    var c = $("errClose");
    if (c) c.onclick = function () { showError(""); };
  }
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function api(action, params) {
    params = params || {};
    var res = await fetch("/api/nokos", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-auth-token": getToken(),
      },
      body: JSON.stringify(
        Object.assign({ action: action, token: getToken() }, params)
      ),
    });
    return res.json();
  }
  async function authApi(action, params) {
    params = params || {};
    var res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        Object.assign({ action: action, token: getToken() }, params)
      ),
    });
    return res.json();
  }

  function pickService(code, name) {
    var found = state.services.find(function (s) {
      return s.code === code;
    });
    state.service = found || { code: code, name: name || code };
    renderSvcButton();
    renderQuick();
    loadPrices();
  }

  function renderAuth() {
    $("authPage").style.display = "flex";
    $("app").style.display = "none";
    var login = state.authMode === "login";
    $("authTitle").textContent = login ? "Masuk akun" : "Daftar akun";
    $("authDesc").textContent = login
      ? "Masuk untuk top up, beli nomor, dan cek OTP."
      : "Buat akun baru untuk mulai memakai NokStore.";
    $("authSubmit").textContent = login ? "Masuk sekarang" : "Daftar sekarang";
    $("authSwitch").innerHTML = login
      ? 'Belum punya akun? <button type="button" id="toReg">Daftar</button>'
      : 'Sudah punya akun? <button type="button" id="toLogin">Masuk</button>';
    var btn = login ? $("toReg") : $("toLogin");
    if (btn)
      btn.onclick = function () {
        state.authMode = login ? "register" : "login";
        $("authError").style.display = "none";
        renderAuth();
      };
  }

  function renderApp() {
    $("authPage").style.display = "none";
    $("app").style.display = "block";
    $("chipUser").textContent = state.username || "";
    $("chipBalance").textContent = rp(state.balance);
    $("profUser").textContent = state.username || "—";
    $("profBalance").textContent = rp(state.balance);
    setTab(state.tab);
    renderQuick();
    renderSvcButton();
    renderOffers();
    renderHistory();
  }

  function setTab(tab) {
    state.tab = tab;
    $("tabBeli").style.display = tab === "beli" ? "block" : "none";
    $("tabOtp").style.display = tab === "otp" ? "block" : "none";
    $("tabRiwayat").style.display = tab === "riwayat" ? "block" : "none";
    $("tabProfil").style.display = tab === "profil" ? "block" : "none";
    document.querySelectorAll(".nav-item").forEach(function (el) {
      el.classList.toggle("active", el.getAttribute("data-tab") === tab);
    });
  }

  function renderSvcButton() {
    var s = state.service;
    $("svcIcon").textContent = s ? SERVICE_ICON[s.code] || "📱" : "📱";
    $("svcName").textContent = s ? s.name : "Pilih";
  }

  function renderQuick() {
    $("quickList").innerHTML = QUICK.map(function (q) {
      var active = state.service && state.service.code === q.code ? " active" : "";
      return (
        '<button type="button" class="chip' +
        active +
        '" data-code="' +
        q.code +
        '" data-name="' +
        q.name +
        '">' +
        q.icon +
        " " +
        q.name +
        "</button>"
      );
    }).join("");
    $("quickList").querySelectorAll("[data-code]").forEach(function (btn) {
      btn.onclick = function () {
        pickService(btn.getAttribute("data-code"), btn.getAttribute("data-name"));
      };
    });
  }

  function renderOffers() {
    if (!state.service) {
      $("listMeta").textContent = "Pilih layanan dulu";
      $("offerList").innerHTML =
        '<div class="empty"><b>Pilih layanan</b><br/>Tap WhatsApp / Telegram di atas, atau Ganti</div>';
      return;
    }
    var rows = (state.priceRows || []).filter(function (r) {
      var svcOk = !r.service || r.service === state.service.code;
      return svcOk && Number(r.count) > 0;
    });
    var q = (state.countrySearch || "").toLowerCase().trim();
    if (q) {
      rows = rows.filter(function (r) {
        var nm =
          r.countryName ||
          COUNTRY_NAME[r.countryId] ||
          "Negara #" +
            r.countryId;
        return String(nm).toLowerCase().indexOf(q) >= 0 || String(r.countryId).indexOf(q) >= 0;
      });
    }
    if (state.sort === "price")
      rows = rows.slice().sort(function (a, b) {
        return a.priceIdr - b.priceIdr;
      });
    else
      rows = rows.slice().sort(function (a, b) {
        return b.count - a.count;
      });

    $("listMeta").textContent = rows.length
      ? rows.length + " negara · " + (state.service.name || state.service.code)
      : "Tidak ada stok untuk " + (state.service.name || state.service.code);

    if (!rows.length) {
      $("offerList").innerHTML =
        '<div class="empty"><b>Kosong</b><br/>Coba layanan atau server lain</div>';
      return;
    }

    $("offerList").innerHTML = rows
      .slice(0, 100)
      .map(function (r, i) {
        var name =
          r.countryName ||
          COUNTRY_NAME[r.countryId] ||
          "Negara #" + r.countryId;
        var best = i === 0 && state.sort === "price" ? " best" : "";
        var badge =
          i === 0 && state.sort === "price"
            ? '<span class="offer-badge">Termurah</span>'
            : "";
        return (
          '<div class="offer' +
          best +
          '">' +
          '<div class="offer-flag">🌍</div>' +
          "<div><div class=\"offer-name\">" +
          escapeHtml(name) +
          badge +
          "</div>" +
          '<div class="stock">Stok ' +
          Number(r.count).toLocaleString("id-ID") +
          "</div></div>" +
          '<div class="offer-buy"><div class="offer-price">' +
          rp(r.priceIdr) +
          "</div>" +
          '<button type="button" class="btn-buy" data-cid="' +
          r.countryId +
          '" data-price="' +
          r.priceIdr +
          '">Beli</button></div></div>'
        );
      })
      .join("");

    $("offerList").querySelectorAll(".btn-buy").forEach(function (btn) {
      btn.onclick = function (e) {
        e.stopPropagation();
        buy(Number(btn.getAttribute("data-cid")), Number(btn.getAttribute("data-price")));
      };
    });
  }

  function renderHistory() {
    var list = state.history || [];
    if (!list.length) {
      $("histList").innerHTML = '<div class="empty"><b>Belum ada riwayat</b></div>';
      return;
    }
    $("histList").innerHTML = list
      .map(function (h) {
        return (
          '<div class="hist-card"><div class="hist-ico">📱</div><div class="hist-body">' +
          '<div class="hist-title">' +
          escapeHtml(h.serviceName || h.service) +
          "</div>" +
          '<div class="hist-sub">+' +
          escapeHtml(h.phone) +
          " · " +
          rp(h.price) +
          "</div>" +
          (h.code
            ? '<div class="hist-sub">OTP: <b>' + escapeHtml(h.code) + "</b></div>"
            : "") +
          "</div></div>"
        );
      })
      .join("");
  }

  async function loadMe() {
    var t = getToken();
    if (!t) {
      state.loggedIn = false;
      renderAuth();
      return;
    }
    try {
      var r = await authApi("me");
      if (r.success && r.data) {
        state.loggedIn = true;
        state.username = r.data.username;
        state.balance = r.data.balance || 0;
        renderApp();
        await loadCatalog();
      } else {
        setToken("");
        state.loggedIn = false;
        renderAuth();
      }
    } catch (e) {
      console.error(e);
      renderAuth();
    }
  }

  async function loadCatalog() {
    try {
      var svc = await api("getServices");
      var cty = await api("getCountries");
      var cfg = await api("getDepositConfig");

      if (svc && svc.success && Array.isArray(svc.data)) {
        state.services = svc.data;
      }
      if (cty && cty.success && Array.isArray(cty.data)) {
        COUNTRY_NAME = {};
        cty.data.forEach(function (c) {
          COUNTRY_NAME[c.id] = c.name;
        });
      }
      if (cfg && cfg.success && cfg.data && Array.isArray(cfg.data.presets)) {
        state.presets = cfg.data.presets.map(Number);
      }

      if (!state.service) {
        var wa = state.services.find(function (s) {
          return s.code === "wa";
        });
        state.service = wa || state.services[0] || { code: "wa", name: "WhatsApp" };
      } else {
        var match = state.services.find(function (s) {
          return s.code === state.service.code;
        });
        if (match) state.service = match;
      }

      renderSvcButton();
      renderQuick();
      await loadPrices();
    } catch (e) {
      console.error("loadCatalog", e);
      showError("Gagal muat katalog: " + (e.message || e));
      // fallback: tetap coba WhatsApp
      if (!state.service) state.service = { code: "wa", name: "WhatsApp" };
      renderSvcButton();
      await loadPrices();
    }
  }

  async function loadPrices() {
    if (!state.service) return;
    $("listMeta").textContent = "Memuat harga…";
    try {
      var r = await api("getPrices", {
        service: state.service.code,
        server: state.server,
      });
      if (r && r.success && r.data && Array.isArray(r.data.rows)) {
        state.priceRows = r.data.rows.map(function (row) {
          if (!row.countryName && row.name) row.countryName = row.name;
          if (!row.countryName && COUNTRY_NAME[row.countryId]) {
            row.countryName = COUNTRY_NAME[row.countryId];
          }
          return row;
        });
      } else {
        state.priceRows = [];
        if (r && r.error) showError(r.error);
      }
    } catch (e) {
      state.priceRows = [];
      showError("Gagal muat harga");
    }
    renderOffers();
  }

  async function buy(countryId, price) {
    if (!state.service) return;
    showError("");
    var r = await api("getNumber", {
      service: state.service.code,
      country: countryId,
      server: state.server,
      estimate_price: price,
      idempotencyKey: "ord-" + Date.now(),
    });
    if (!r.success) {
      showError(r.error || "Gagal order");
      return;
    }
    state.activation = Object.assign({}, r.data, {
      service: state.service.code,
      serviceName: state.service.name,
    });
    state.otp = { status: "STATUS_WAIT_CODE" };
    $("otpPhone").textContent = "+" + (r.data.phone || "");
    $("otpServiceLabel").textContent = state.service.name;
    $("otpWait").style.display = "block";
    $("otpDone").style.display = "none";
    setTab("otp");
    var item = {
      id: String(r.data.activation_id),
      activation_id: r.data.activation_id,
      phone: r.data.phone,
      price: r.data.price,
      service: state.service.code,
      serviceName: state.service.name,
      status: "STATUS_WAIT_CODE",
      createdAt: Date.now(),
    };
    state.history = [item].concat(state.history).slice(0, 50);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(state.history));
    if (r.data.wallet_balance != null) state.balance = r.data.wallet_balance;
    $("chipBalance").textContent = rp(state.balance);
    toast("Nomor +" + r.data.phone);
    startOtpPoll();
  }

  function startOtpPoll() {
    if (pollTimer) clearTimeout(pollTimer);
    if (!state.activation) return;
    (async function tick() {
      var r = await api("getStatus", { id: state.activation.activation_id });
      if (r.success && r.data) {
        state.otp = r.data;
        if (r.data.status === "STATUS_OK" && r.data.code) {
          $("otpWait").style.display = "none";
          $("otpDone").style.display = "block";
          $("otpCode").textContent = r.data.code;
          toast("OTP diterima");
          state.history = state.history.map(function (h) {
            if (String(h.activation_id) === String(state.activation.activation_id)) {
              h.code = r.data.code;
              h.status = "STATUS_OK";
            }
            return h;
          });
          localStorage.setItem(LOCAL_KEY, JSON.stringify(state.history));
          return;
        }
      }
      pollTimer = setTimeout(tick, 4000);
    })();
  }

  async function cancelOrder() {
    if (!state.activation) return;
    var r = await api("cancelActivation", {
      id: state.activation.activation_id,
      price: state.activation.price,
    });
    if (r.success) {
      toast("Refund");
      state.activation = null;
      state.otp = null;
      setTab("beli");
      loadMe();
    } else showError(r.error || "Gagal cancel");
  }

  function openDeposit() {
    $("depositSheet").style.display = "flex";
    $("qrisBox").style.display = "none";
    state.qris = null;
    $("depositAmount").value = state.depositAmount;
    $("amountPresets").innerHTML = state.presets
      .map(function (p) {
        var active = p === state.depositAmount ? " active" : "";
        return (
          '<button type="button" class="amount-chip' +
          active +
          '" data-amt="' +
          p +
          '">' +
          rp(p) +
          "</button>"
        );
      })
      .join("");
    $("amountPresets").querySelectorAll("[data-amt]").forEach(function (b) {
      b.onclick = function () {
        state.depositAmount = Number(b.getAttribute("data-amt"));
        $("depositAmount").value = state.depositAmount;
        openDeposit();
      };
    });
    $("depositSummary").innerHTML =
      "Saldo masuk: <b>" + rp(state.depositAmount) + "</b>";
  }

  async function createQris() {
    state.depositAmount = Number($("depositAmount").value) || 10000;
    var r = await api("createDeposit", { amount: state.depositAmount });
    if (!r.success) {
      showError(r.error || "Gagal QRIS");
      return;
    }
    state.qris = r.data;
    $("qrisBox").style.display = "block";
    $("qrisImg").src = r.data.qr_image || r.data.qris_url || "";
    $("qrisHint").textContent = "Scan QRIS · menunggu pembayaran…";
    startDepositPoll();
  }

  function startDepositPoll() {
    if (depositTimer) clearTimeout(depositTimer);
    if (!state.qris) return;
    (async function tick() {
      var r = await api("checkDeposit", {
        transaction_id: state.qris.transaction_id,
        credit_amount: state.qris.credit_amount || state.depositAmount,
      });
      if (r.success && r.data && r.data.status === "paid") {
        toast(
          r.data.credited
            ? "Top up +" + rp(r.data.credited)
            : "Pembayaran diterima"
        );
        if (r.data.wallet != null) state.balance = Number(r.data.wallet);
        $("chipBalance").textContent = rp(state.balance);
        $("depositSheet").style.display = "none";
        state.qris = null;
        loadMe();
        return;
      }
      if (r.data && r.data.status === "expired") {
        showError("QRIS kedaluwarsa");
        state.qris = null;
        return;
      }
      depositTimer = setTimeout(tick, 3000);
    })();
  }

  function openSvcSheet() {
    $("svcSheet").style.display = "flex";
    $("svcSearch").value = "";
    drawSvcList("");
  }
  function drawSvcList(q) {
    q = (q || "").toLowerCase();
    var list = state.services.filter(function (s) {
      return (
        !q ||
        s.name.toLowerCase().indexOf(q) >= 0 ||
        s.code.toLowerCase().indexOf(q) >= 0
      );
    });
    if (!list.length && QUICK.length) {
      list = QUICK.map(function (q2) {
        return { code: q2.code, name: q2.name };
      });
    }
    $("svcList").innerHTML = list
      .slice(0, 120)
      .map(function (s) {
        var active =
          state.service && state.service.code === s.code ? " active" : "";
        var icon = SERVICE_ICON[s.code] || "📱";
        return (
          '<button type="button" class="svc-pick' +
          active +
          '" data-code="' +
          s.code +
          '" data-name="' +
          escapeHtml(s.name) +
          '">' +
          '<span class="em">' +
          icon +
          "</span><span><b>" +
          escapeHtml(s.name) +
          "</b><small>" +
          escapeHtml(s.code) +
          "</small></span></button>"
        );
      })
      .join("");
    $("svcList").querySelectorAll("[data-code]").forEach(function (btn) {
      btn.onclick = function () {
        pickService(btn.getAttribute("data-code"), btn.getAttribute("data-name"));
        $("svcSheet").style.display = "none";
      };
    });
  }

  // events
  $("authForm").onsubmit = async function (e) {
    e.preventDefault();
    var user = $("authUser").value.trim();
    var pass = $("authPass").value;
    $("authError").style.display = "none";
    $("authSubmit").disabled = true;
    var r = await authApi(state.authMode, { username: user, password: pass });
    $("authSubmit").disabled = false;
    if (!r.success) {
      $("authError").style.display = "block";
      $("authError").textContent = r.error || "Gagal";
      return;
    }
    setToken(r.token);
    state.loggedIn = true;
    state.username = r.user.username;
    state.balance = r.user.balance || 0;
    try {
      var raw = localStorage.getItem(LOCAL_KEY);
      if (raw) state.history = JSON.parse(raw);
    } catch (e2) {}
    toast(state.authMode === "login" ? "Berhasil masuk" : "Akun dibuat");
    renderApp();
    await loadCatalog();
  };

  $("btnLogout").onclick = async function () {
    await authApi("logout", { token: getToken() });
    setToken("");
    state.loggedIn = false;
    state.username = null;
    renderAuth();
  };
  $("btnTopup").onclick = openDeposit;
  $("btnCloseDeposit").onclick = function () {
    $("depositSheet").style.display = "none";
    if (depositTimer) clearTimeout(depositTimer);
  };
  $("btnCreateQris").onclick = createQris;
  $("btnSvc").onclick = openSvcSheet;
  $("svcSheet").onclick = function (e) {
    if (e.target === $("svcSheet")) $("svcSheet").style.display = "none";
  };
  $("depositSheet").onclick = function (e) {
    if (e.target === $("depositSheet")) $("depositSheet").style.display = "none";
  };
  $("svcSearch").oninput = function () {
    drawSvcList($("svcSearch").value);
  };
  $("countrySearch").oninput = function () {
    state.countrySearch = $("countrySearch").value;
    renderOffers();
  };
  $("btnSort").onclick = function () {
    state.sort = state.sort === "price" ? "stock" : "price";
    $("btnSort").textContent =
      state.sort === "price" ? "Sort: harga" : "Sort: stok";
    renderOffers();
  };
  $("btnCancel").onclick = cancelOrder;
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
    el.onclick = function () {
      setTab(el.getAttribute("data-tab"));
    };
  });

  try {
    var raw = localStorage.getItem(LOCAL_KEY);
    if (raw) state.history = JSON.parse(raw);
  } catch (e) {}

  // default service supaya langsung bisa load harga
  state.service = { code: "wa", name: "WhatsApp" };
  loadMe();
})();
