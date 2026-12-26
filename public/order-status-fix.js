/** Order status fix: WAIT/ACTIVE tetap dianggap menunggu OTP setelah relog */
(function () {
  function normOne(o) {
    if (!o || typeof o !== "object") return o;
    var raw = String(o.status || "").toUpperCase();
    var code = o.code || o.otp || "";
    if (code) {
      o.status = "STATUS_OK";
      o.code = code;
      return o;
    }
    if (
      raw === "CANCEL" ||
      raw === "CANCELLED" ||
      raw === "CANCELED" ||
      raw === "STATUS_CANCEL" ||
      raw === "REFUNDED"
    ) {
      o.status = "STATUS_CANCEL";
      return o;
    }
    if (raw.indexOf("EXPIRE") >= 0 || raw === "TIMEOUT") {
      o.status = "STATUS_CANCEL";
      return o;
    }
    if (
      !raw ||
      raw === "WAIT" ||
      raw === "WAIT_CODE" ||
      raw === "ACTIVE" ||
      raw === "PENDING" ||
      raw === "STATUS_WAIT" ||
      raw === "STATUS_WAIT_CODE"
    ) {
      o.status = "STATUS_WAIT_CODE";
      return o;
    }
    return o;
  }

  function normList(list) {
    if (!Array.isArray(list)) return list;
    list.forEach(normOne);
    return list;
  }

  function fixLocalStorage() {
    try {
      var key = "nokstore_orders_v1";
      var raw = localStorage.getItem(key);
      if (!raw) return;
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return;
      normList(list);
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) {}
  }

  function fixState() {
    try {
      if (window.state && Array.isArray(window.state.hist)) {
        normList(window.state.hist);
      }
    } catch (e) {}
  }

  var ofetch = window.fetch;
  if (ofetch && !window.__nkOrderStatusFix) {
    window.__nkOrderStatusFix = 1;
    window.fetch = function () {
      var args = arguments;
      return ofetch.apply(this, args).then(function (res) {
        try {
          var url = String(args[0] || "");
          if (url.indexOf("/api/nokos") === -1) return res;
          setTimeout(fixState, 50);
          setTimeout(fixState, 300);
          setTimeout(fixState, 1000);
          return res;
        } catch (e) {
          return res;
        }
      });
    };
  }

  function boot() {
    fixLocalStorage();
    fixState();
    var n = 0;
    var t = setInterval(function () {
      fixState();
      n++;
      if (n > 90) clearInterval(t);
    }, 1000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
