/* NokStore client patch — OTP / phone / auth
 * Load after main storefront script.
 */
(function () {
  function $(id) { return document.getElementById(id); }

  // Wait until storefront state exists
  function ready(fn) {
    if (window.__nokPatched) return;
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      // Hook after first api call path exists in closure — use MutationObserver on otp area
      if ($("otpPhone") || tries > 40) {
        clearInterval(t);
        fn();
      }
    }, 250);
  }

  // Intercept fetch to /api/nokos for getStatus + 401 handling
  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/nokos") === -1) return p;

    return p.then(function (res) {
      // clone for us
      var clone = res.clone();
      clone.json().then(function (json) {
        try {
          // 401 / login dulu → clear token & show auth
          if (res.status === 401 || (json && /login dulu/i.test(String(json.error || "")))) {
            try { localStorage.removeItem("nok_token"); } catch (e) {}
            var auth = $("authPage"), app = $("app");
            if (auth) auth.style.display = "flex";
            if (app) app.style.display = "none";
          }

          // getStatus success with code → force show OTP UI
          if (json && json.success && json.data && json.data.code) {
            var code = String(json.data.code);
            if ($("otpCode")) $("otpCode").textContent = code;
            if ($("otpWait")) $("otpWait").style.display = "none";
            if ($("otpDone")) $("otpDone").style.display = "block";
            var pill = $("otpPill");
            if (pill) { pill.className = "pill"; pill.textContent = "Kode diterima"; }
          }

          // phone backfill
          if (json && json.success && json.data && json.data.phone) {
            var ph = String(json.data.phone).replace(/^\+/, "");
            if (ph && $("otpPhone")) {
              var cur = ($("otpPhone").textContent || "").replace(/\D/g, "");
              if (!cur || cur === "") $("otpPhone").textContent = "+" + ph;
            }
          }

          // getNumber phone
          if (json && json.success && json.data && json.data.phone && $("otpPhone")) {
            var ph2 = String(json.data.phone).replace(/^\+/, "");
            if (ph2) $("otpPhone").textContent = "+" + ph2;
          }
        } catch (e) {}
      }).catch(function () {});
      return res;
    });
  };

  console.log("[nokstore-patch] OTP/phone/auth patch active");
})();
