/**
 * Admin login: Email whitelist + OTP 6 digit (no username/password)
 */
(function () {
  var ADMIN_EMAIL = "akunwarnet62@gmail.com";

  function $(sel) {
    return document.querySelector(sel);
  }

  function showMsg(msg, ok) {
    var el = document.getElementById("loginErr");
    if (!el) {
      el = document.createElement("div");
      el.id = "loginErr";
      el.className = "err";
      var form = $(".lcard form") || $("form");
      if (form) form.insertBefore(el, form.querySelector("button") || null);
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

  async function requestOtp(email) {
    var r = await fetch("/api/auth", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "adminRequestOtp", email: email }),
    });
    return r.json();
  }

  async function verifyOtp(email, code) {
    var r = await fetch("/api/auth", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "adminVerifyOtp",
        email: email,
        code: code,
      }),
    });
    return r.json();
  }

  function relabelForm(form) {
    // Labels
    form.querySelectorAll("label").forEach(function (lab) {
      var t = (lab.textContent || "").trim().toLowerCase();
      if (t === "username" || t.indexOf("username") !== -1) {
        lab.textContent = "Email admin";
      }
      if (t === "password" || t.indexOf("password") !== -1) {
        lab.textContent = "Kode verifikasi";
      }
    });

    // First text-like input = email
    var inputs = form.querySelectorAll("input");
    var emailInput = null;
    var codeInput = null;
    inputs.forEach(function (inp) {
      var ty = (inp.type || "").toLowerCase();
      var name = (inp.name || inp.id || "").toLowerCase();
      var ph = (inp.placeholder || "").toLowerCase();
      if (
        !emailInput &&
        (ty === "text" || ty === "email" || name.indexOf("user") !== -1 || ph.indexOf("username") !== -1)
      ) {
        emailInput = inp;
      }
      if (
        !codeInput &&
        (ty === "password" || name.indexOf("pass") !== -1 || ph.indexOf("kode") !== -1 || ph.indexOf("password") !== -1)
      ) {
        codeInput = inp;
      }
    });
    if (!emailInput && inputs[0]) emailInput = inputs[0];
    if (!codeInput && inputs[1]) codeInput = inputs[1];

    if (emailInput) {
      emailInput.type = "email";
      emailInput.name = "email";
      emailInput.id = emailInput.id || "adminEmail";
      emailInput.placeholder = "akunwarnet62@gmail.com";
      emailInput.autocomplete = "username";
      emailInput.inputMode = "email";
      // prefill whitelist email for convenience (still must match server)
      if (!emailInput.value) emailInput.value = ADMIN_EMAIL;
    }
    if (codeInput) {
      codeInput.type = "text";
      codeInput.name = "code";
      codeInput.id = codeInput.id || "adminCode";
      codeInput.placeholder = "Kode 6 digit dari email";
      codeInput.autocomplete = "one-time-code";
      codeInput.inputMode = "numeric";
      codeInput.maxLength = 6;
      codeInput.pattern = "[0-9]{6}";
    }

    // Subtitle under title
    var sub = form.closest(".lcard") && form.closest(".lcard").querySelector(".sub");
    if (sub) {
      sub.textContent = "Masukkan email admin, lalu kode 6 digit dari email";
    }

    return { emailInput: emailInput, codeInput: codeInput };
  }

  function patchForm() {
    var form =
      document.querySelector(".lcard form") ||
      document.querySelector("#loginForm") ||
      document.querySelector("form");
    if (!form || form.dataset.otpPatched === "2") return;
    form.dataset.otpPatched = "2";

    var fields = relabelForm(form);
    var step = 1;
    var btn = form.querySelector('button[type="submit"], .btn.p, button');

    form.addEventListener(
      "submit",
      async function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        hideMsg();

        var email = (fields.emailInput && fields.emailInput.value
          ? fields.emailInput.value
          : ""
        )
          .trim()
          .toLowerCase();
        var code = (fields.codeInput && fields.codeInput.value
          ? fields.codeInput.value
          : ""
        ).trim();

        if (!email) {
          showMsg("Masukkan email admin", false);
          return;
        }
        if (email !== ADMIN_EMAIL.toLowerCase()) {
          showMsg("Email tidak terdaftar sebagai admin", false);
          return;
        }

        if (btn) btn.disabled = true;
        try {
          if (step === 1 || !/^\d{6}$/.test(code)) {
            var req = await requestOtp(email);
            if (!req.success) {
              showMsg(req.error || "Gagal kirim kode. Cek RESEND_API_KEY di Vercel.", false);
              return;
            }
            step = 2;
            if (fields.codeInput) {
              fields.codeInput.value = "";
              fields.codeInput.focus();
            }
            if (btn) btn.textContent = "Verifikasi kode";
            showMsg("Kode 6 digit sudah dikirim. Cek inbox/spam email admin.", true);
            return;
          }

          var ver = await verifyOtp(email, code);
          if (!ver.success) {
            showMsg(ver.error || "Kode salah atau kadaluarsa", false);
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
        } finally {
          if (btn) btn.disabled = false;
        }
      },
      true
    );
  }

  function run() {
    patchForm();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
  setTimeout(run, 500);
  setTimeout(run, 1500);
  setTimeout(run, 3000);
})();
