/*! qris-fix v5 — official KiPay: payload first, then /api/qris-image proxy */
(function () {
  function pickSrc(q) {
    q = q || {};
    var payload = String(q.qr_payload || "").trim();
    var trx = String(q.transaction_id || q.trx_id || q.id || "").trim();
    if (payload) {
      return "https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=" + encodeURIComponent(payload);
    }
    if (q.qr_image && String(q.qr_image).indexOf("data:image") === 0) return q.qr_image;
    if (trx) return "/api/qris-image?trx=" + encodeURIComponent(trx) + "&t=" + Date.now();
    return q.qr_image || q.qris_url || q.qr_url || "";
  }
  function apply(q) {
    var img = document.getElementById("qImg");
    if (!img) return;
    var src = pickSrc(q);
    if (!src) return;
    img.style.opacity = "1";
    img.onerror = function () {
      if (img.dataset.qf === "1") return;
      img.dataset.qf = "1";
      var trx = String((q && (q.transaction_id || q.trx_id)) || "").trim();
      if (trx) img.src = "/api/qris-image?trx=" + encodeURIComponent(trx) + "&t=" + Date.now();
    };
    img.dataset.qf = "";
    img.src = src;
  }
  function boot() {
    try {
      if (window.activeQris) apply(window.activeQris);
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  setInterval(boot, 1500);
})();
