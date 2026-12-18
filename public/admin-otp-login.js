/**
 * Admin login: Email whitelist + Turnstile CAPTCHA + OTP 6 digit
 * - No auto-fill email
 * - CAPTCHA before send OTP
 * - Explicit Kirim kode then Masuk
 */
(function () {
  var ADMIN_EMAIL = "akunwarnet62@gmail.com";
  var siteKey = "0x4AAAAAAG1vn0l5RUrw-YoX";
  var turnstileWidgetId = null;
  var lastToken = "";

  function showMsg(msg, ok) {
    var el = document.getElementById("loginErr");
    if (!el) {
      el = document.createElement("div");
      el.id = "loginErr";
      el.className = "err";
      var form = document.querySelector(".lcard form") || document.querySelector("form");
      if (form) {
        var btn = form.querySelector("button");
        form.insertBefore(el, btn || null);
      }
    }
    el.hidden = false;
    el.style.display = "block";
    el.textContent = msg;
    if (ok) {
      el.style.color = "#0f7d56";
      el.style.background = "rgba(16,168,112,.13)";
      el.style.borderColor = "rgba(16,168,112,.28)";
    } else {
      el.style.color = "";
      el.style.background = "";
      el.style.borderColor = "";
    }
  }

  function hideMsg() {
    var el = document.getElementById("loginErr");
    if (el) {
      el.hidden = true;
      el.style.display = "none";
      el.textContent = "";
    }
  }

  function loadTurnstileScript(cb) {
    if (window.turnstile) {
      cb();
      return;
    }
    var s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = function () {
      cb();
    };
    document.head.appendChild(s);
  }

  function renderTurnstile(container) {
    if (!container || !window.turnstile) return;
    if (turnstileWidgetId !== null) return;
    turnstileWidgetId = window.turnstile.render(container, {
      sitekey: siteKey,
      theme: "auto",
      callback: function (token) {
        lastToken = token || "";
      },
      "expired-callback": function () {
        lastToken = "";
      },
      "error-callback": function () {
        lastToken = "";
      },
    });
  }

  function resetTurnstile() {
    lastToken = "";
    try {
      if (window.turnstile && turnstileWidgetId !== null) {
        window.turnstile.reset(turnstileWidgetId);
      }
    } catch (e) {}
  }

  async function requestOtp(email, captchaToken) {
    var r = await fetch("/api/auth", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "adminRequestOtp",
        email: email,
        turnstileToken: captchaToken,
      }),
    });
    return r.json();
  }

  async function verifyOtp(email, code, captchaToken) {
    var r = await fetch("/api/auth", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "adminVerifyOtp",
        email: email,
        code: code,
        turnstileToken: captchaToken,
      }),
    });
    return r.json();
  }

  function findForm() {
    return (
      document.querySelector(".lcard form") ||
      document.querySelector("#loginForm") ||
      document.querySelector("form")
    );
  }

  function setupUI(form) {
    if (form.dataset.otpUi === "4") return null;
    form.dataset.otpUi = "4";

    form.querySelectorAll("label").forEach(function (lab) {
      var t = (lab.textContent || "").trim().toLowerCase();
      if (t.indexOf("username") !== -1 || t.indexOf("email") !== -1) {
        lab.textContent = "Email admin";
      }
      if (
        t.indexOf("password") !== -1 ||
        t.indexOf("kode") !== -1 ||
        t.indexOf("verifikasi") !== -1
      ) {
        lab.textContent = "Kode verifikasi";
      }
    });

    var inputs = form.querySelectorAll("input");
    var emailInput = null;
    var codeInput = null;
    inputs.forEach(function (inp) {
      var ty = (inp.type || "").toLowerCase();
      var name = (inp.name || inp.id || "").toLowerCase();
      var ph = (inp.placeholder || "").toLowerCase();
      if (
        !emailInput &&
        (ty === "email" ||
          ty === "text" ||
          name.indexOf("user") !== -1 ||
          name.indexOf("email") !== -1 ||
          ph.indexOf("username") !== -1 ||
          ph.indexOf("email") !== -1)
      ) {
        emailInput = inp;
      }
      if (
        !codeInput &&
        (ty === "password" ||
          name.indexOf("pass") !== -1 ||
          name.indexOf("code") !== -1 ||
          ph.indexOf("kode") !== -1 ||
          ph.indexOf("password") !== -1 ||
          ph.indexOf("digit") !== -1)
      ) {
        codeInput = inp;
      }
    });
    if (!emailInput && inputs[0]) emailInput = inputs[0];
    if (!codeInput && inputs[1]) codeInput = inputs[1];

    if (emailInput) {
      emailInput.type = "email";
      emailInput.name = "email";
      emailInput.placeholder = "Masukkan email admin";
      emailInput.autocomplete = "off";
      emailInput.value = "";
    }
    if (codeInput) {
      codeInput.type = "text";
      codeInput.name = "code";
      codeInput.placeholder = "6 digit dari email";
      codeInput.autocomplete = "one-time-code";
      codeInput.inputMode = "numeric";
      codeInput.maxLength = 6;
      codeInput.value = "";
    }

    var sub = form.closest(".lcard") && form.closest(".lcard").querySelector(".sub");
    if (sub) {
      sub.textContent = "CAPTCHA → Kirim OTP → Masukkan kode 6 digit";
    }

    // Turnstile container
    var captchaBox = document.createElement("div");
    captchaBox.id = "cf-turnstile-admin";
    captchaBox.style.cssText = "margin:14px 0 8px;min-height:65px";

    var oldBtn = form.querySelector('button[type="submit"], .btn.p, button');
    if (oldBtn) {
      oldBtn.parentNode.insertBefore(captchaBox, oldBtn);
    } else {
      form.appendChild(captchaBox);
    }

    loadTurnstileScript(function () {
      renderTurnstile(captchaBox);
    });

    var btnWrap = document.createElement("div");
    btnWrap.style.cssText = "display:grid;gap:10px;margin-top:4px";

    var sendBtn = document.createElement("button");
    sendBtn.type = "button";
    sendBtn.className = "btn p blk";
    sendBtn.textContent = "Kirim kode OTP";
    sendBtn.style.width = "100%";

    var loginBtn = document.createElement("button");
    loginBtn.type = "button";
    loginBtn.className = "btn p blk";
    loginBtn.textContent = "Masuk dengan kode";
    loginBtn.style.width = "100%";
    loginBtn.disabled = true;
    loginBtn.style.opacity = "0.55";

    btnWrap.appendChild(sendBtn);
    btnWrap.appendChild(loginBtn);

    if (oldBtn) {
      oldBtn.style.display = "none";
      oldBtn.disabled = true;
      oldBtn.parentNode.insertBefore(btnWrap, oldBtn);
    } else {
      form.appendChild(btnWrap);
    }

    form.addEventListener(
      "submit",
      function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true
    );

    var otpSent = false;

    sendBtn.onclick = async function () {
      hideMsg();
      var email = (emailInput && emailInput.value ? emailInput.value : "")
        .trim()
        .toLowerCase();
      if (!email) {
        showMsg("Masukkan email admin dulu", false);
        return;
      }
      if (email !== ADMIN_EMAIL.toLowerCase()) {
        showMsg("Email tidak terdaftar sebagai admin", false);
        return;
      }
      if (!lastToken) {
        showMsg("Selesaikan CAPTCHA dulu", false);
        return;
      }

      sendBtn.disabled = true;
      sendBtn.textContent = "Mengirim...";
      try {
        var req = await requestOtp(email, lastToken);
        if (!req.success) {
          showMsg(req.error || "Gagal kirim kode", false);
          resetTurnstile();
          return;
        }
        otpSent = true;
        loginBtn.disabled = false;
        loginBtn.style.opacity = "1";
        if (codeInput) {
          codeInput.focus();
          codeInput.value = "";
        }
        showMsg("Kode terkirim. Cek inbox/spam, isi 6 digit, lalu Masuk.", true);
        sendBtn.textContent = "Kirim ulang kode";
        resetTurnstile();
      } catch (err) {
        showMsg("Gagal jaringan. Coba lagi.", false);
        resetTurnstile();
      } finally {
        sendBtn.disabled = false;
      }
    };

    loginBtn.onclick = async function () {
      hideMsg();
      var email = (emailInput && emailInput.value ? emailInput.value : "")
        .trim()
        .toLowerCase();
      var code = (codeInput && codeInput.value ? codeInput.value : "").trim();

      if (!email) {
        showMsg("Masukkan email admin", false);
        return;
      }
      if (email !== ADMIN_EMAIL.toLowerCase()) {
        showMsg("Email tidak terdaftar sebagai admin", false);
        return;
      }
      if (!/^\d{6}$/.test(code)) {
        showMsg("Isi kode 6 digit dari email dulu", false);
        return;
      }
      if (!otpSent) {
        showMsg("Kirim kode OTP dulu sebelum masuk", false);
        return;
      }

      loginBtn.disabled = true;
      loginBtn.textContent = "Memverifikasi...";
      try {
        var ver = await verifyOtp(email, code, lastToken || "");
        if (!ver.success) {
          showMsg(ver.error || "Kode salah atau kadaluarsa", false);
          loginBtn.disabled = false;
          loginBtn.textContent = "Masuk dengan kode";
          resetTurnstile();
          return;
        }
        if (ver.token) {
          try {
            localStorage.setItem("nx_admin_token", ver.token);
            sessionStorage.setItem("nx_admin_token", ver.token);
          } catch (err) {}
        }
        location.href = ver.redirect || "/nkr-k9m2x7q1p4a8f3.html";
      } catch (err) {
        showMsg("Gagal jaringan. Coba lagi.", false);
        loginBtn.disabled = false;
        loginBtn.textContent = "Masuk dengan kode";
        resetTurnstile();
      }
    };

    return true;
  }

  function run() {
    var form = findForm();
    if (form) setupUI(form);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
  setTimeout(run, 400);
  setTimeout(run, 1200);
  setTimeout(run, 2500);
})();
