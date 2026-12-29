/** QRIS display fix — paksa QR tampil dari proxy / payload / qrserver */
(function () {
  function payloadOf(q) {
    if (!q) return "";
    return String(q.qr_payload || q.qr_string || q.qris_payload || "").trim();
  }
  function trxOf(q) {
    if (!q) return "";
    return String(q.transaction_id || q.trx_id || q.id || "").trim();
  }
  function srcOf(q) {
    if (!q) return "";
    var direct = q.qr_image || q.qris_url || q.qr_url || "";
    if (direct) return String(direct);
    var payload = payloadOf(q);
    if (payload) {
      return (
        "https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=" +
        encodeURIComponent(payload)
      );
    }
    var trx = trxOf(q);
    if (trx) return "/api/qris-image?trx=" + encodeURIComponent(trx) + "&t=" + Date.now();
    return "";
  }
  function apply(q) {
    var img = document.getElementById("qImg");
    if (!img) return;
    var src = srcOf(q);
    if (!src) return;
    img.style.display = "block";
    img.style.opacity = "1";
    img.style.background = "#fff";
    img.onerror = function () {
      if (img.dataset.nkQ2) return;
      img.dataset.nkQ2 = "1";
      var payload = payloadOf(q);
      var trx = trxOf(q);
      if (payload) {
        img.src =
          "https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=" +
          encodeURIComponent(payload);
      } else if (trx) {
        img.src = "/api/qris-image?trx=" + encodeURIComponent(trx) + "&t=" + Date.now();
      }
    };
    if (img.getAttribute("src") !== src) img.src = src;
  }
  var n = 0;
  setInterval(function () {
    n++;
    try {
      if (window.activeQris) apply(window.activeQris);
      else if (window.state && window.state.dep && window.state.dep[0]) {
        var d = window.state.dep[0];
        if (d.status === "pending" || !d.status) {
          apply({
            transaction_id: d.id || d.trxId,
            qr_payload: d.qr_payload,
            qr_image: d.qr,
          });
        }
      }
    } catch (e) {}
  }, 800);
})();
