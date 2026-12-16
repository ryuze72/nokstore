/**
 * Admin login helper: Email whitelist + OTP 6 digit
 * Load this on admin console login form.
 */
(function () {
  var ADMIN_EMAIL = "akunwarnet62@gmail.com";

  function $(id) {
    return document.getElementById(id);
  }

  function showErr(msg) {
    var el = $("loginErr");
    if (!el) {
      alert(msg);
      return;
    }
    el.textContent = msg;
    el.hidden = false;
    el.style.display = "block";
  }

  function hideErr() {
    var el = $("loginErr");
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

  function patchForm() {
    var form = document.querySelector(".lcard form, #loginForm, form");
    if (!form || form.dataset.otpPatched) return;
    form.dataset.otpPatched = "1";

    var userInput =
      form.querySelector('input[name="username"], #username, input[type="text"]') ||
      null;
    var passInput =
      form.querySelector('input[name="password"], #password, input[type="password"]') ||
      null;
    var btn = form.querySelector('button[type="submit"], .btn.p, button');

    if (userInput) {
      userInput.placeholder = "Email admin";
      userInput.type = "email";
      userInput.autocomplete = "username";
      var lab = form.querySelector('label[for="username"], .l');
      if (lab && /username/i.test(lab.textContent || "")) {
        lab.textContent = "Email admin";
      }
    }
    if (passInput) {
      passInput.placeholder = "Kode 6 digit dari email";
      passInput.type = "text";
      passInput.inputMode = "numeric";
      passInput.autocomplete = "one-time-code";
      passInput.maxLength = 6;
      var lab2 = form.querySelector('label[for="password"]');
      if (lab2) lab2.textContent = "Kode verifikasi";
    }

    var step = 1; // 1 = request OTP, 2 = verify

    form.addEventListener(
      "submit",
      async function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        hideErr();

        var email = (userInput && userInput.value ? userInput.value : "")
          .trim()
          .toLowerCase();
        var code = (passInput && passInput.value ? passInput.value : "").trim();

        if (!email) {
          showErr("Masukkan email admin");
          return;
        }

        if (btn) btn.disabled = true;

        try {
          if (step === 1 || !code || code.length < 6) {
            // Request OTP
            var req = await requestOtp(email);
            if (!req.success) {
              showErr(req.error || "Gagal kirim kode");
              return;
            }
            step = 2;
            if (passInput) {
              passInput.focus();
              passInput.placeholder = "Masukkan 6 digit dari email";
            }
            showErr("Kode dikirim ke email. Cek inbox / spam, lalu masukkan 6 digit.");
            var errEl = $("loginErr");
            if (errEl) {
              errEl.style.color = "var(--ok,#0f7d56)";
              errEl.style.background = "var(--okbg,rgba(16,168,112,.13))";
            }
            return;
          }

          // Verify OTP
          var ver = await verifyOtp(email, code);
          if (!ver.success) {
            showErr(ver.error || "Kode salah");
            return;
          }

          if (ver.token) {
            try {
              localStorage.setItem("nx_admin_token", ver.token);
              sessionStorage.setItem("nx_admin_token", ver.token);
            } catch (err) {}
          }

          var dest =
            ver.redirect ||
            "/nkr-k9m2x7q1p4a8f3.html";
          location.href = dest;
        } catch (err) {
          showErr("Gagal jaringan. Coba lagi.");
        } finally {
          if (btn) btn.disabled = false;
        }
      },
      true
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", patchForm);
  } else {
    patchForm();
  }
  // retry in case form loads late
  setTimeout(patchForm, 800);
  setTimeout(patchForm, 2000);
})();
