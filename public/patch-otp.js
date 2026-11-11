/* NokStore client patch — OTP / phone / auth + notif untuk user terdaftar */
(function () {
  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/nokos") === -1) return p;

    return p.then(function (res) {
      var clone = res.clone();
      clone.json().then(function (json) {
        try {
          if (res.status === 401 || (json && /login dulu/i.test(String(json.error || "")))) {
            try { localStorage.removeItem("nok_token"); } catch (e) {}
            var auth = document.getElementById("authPage");
            var app = document.getElementById("app");
            if (auth) auth.style.display = "flex";
            if (app) app.style.display = "none";
          }

          if (json && json.success && json.data && json.data.code) {
            var code = String(json.data.code);
            var oc = document.getElementById("otpCode");
            if (oc) oc.textContent = code;
            var ow = document.getElementById("otpWait");
            if (ow) ow.style.display = "none";
            var od = document.getElementById("otpDone");
            if (od) od.style.display = "block";
            var pill = document.getElementById("otpPill");
            if (pill) { pill.className = "pill"; pill.textContent = "Kode diterima"; }
          }

          if (json && json.success && json.data && json.data.phone) {
            var ph = String(json.data.phone).replace(/^\+/, "");
            var op = document.getElementById("otpPhone");
            if (ph && op) {
              var cur = (op.textContent || "").replace(/\D/g, "");
              if (!cur) op.textContent = "+" + ph;
            }
          }
        } catch (e) {}
      }).catch(function () {});
      return res;
    });
  };

  // Load dedicated notify script (login-only broadcast)
  if (!document.querySelector('script[src="/admin-notify.js"]')) {
    var s = document.createElement("script");
    s.src = "/admin-notify.js";
    s.defer = true;
    document.head.appendChild(s);
  }

  console.log("[nokstore-patch] OTP + registered-user notify");
})();
