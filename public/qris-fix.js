/** Pastikan gambar QRIS selalu tampil via proxy /api/qris-image */
(function () {
  function trxOf(q) {
    if (!q) return "";
    return String(q.transaction_id || q.trx_id || q.id || "");
  }
  function qrSrc(q) {
    var t = trxOf(q);
    if (!t) return (q && (q.qr_image || q.qris_url || q.qr_url)) || "";
    return "/api/qris-image?trx=" + encodeURIComponent(t) + "&t=" + Date.now();
  }
  function applyImg(q) {
    var img = document.getElementById("qImg");
    if (!img || !q) return;
    var src = qrSrc(q);
    if (!src) return;
    img.style.display = "block";
    img.style.background = "#fff";
    img.onerror = function () {
      if (img.dataset.nkRetry) return;
      img.dataset.nkRetry = "1";
      var t = trxOf(q);
      if (t) img.src = "/api/qris-image?trx=" + encodeURIComponent(t) + "&t=" + Date.now();
    };
    img.src = src;
  }
  var n = 0;
  var timer = setInterval(function () {
    n++;
    try {
      if (window.activeQris) applyImg(window.activeQris);
      var box = document.getElementById("qBox");
      var img = document.getElementById("qImg");
      if (box && !box.hidden && img && (!img.getAttribute("src") || img.naturalWidth === 0)) {
        var rec = null;
        try {
          if (window.state && Array.isArray(window.state.dep) && window.state.dep[0]) rec = window.state.dep[0];
        } catch (e) {}
        if (rec && (rec.id || rec.trxId)) {
          img.src =
            "/api/qris-image?trx=" +
            encodeURIComponent(String(rec.id || rec.trxId)) +
            "&t=" +
            Date.now();
        }
      }
    } catch (e) {}
    if (n > 120) clearInterval(timer);
  }, 1000);

  var ofetch = window.fetch;
  if (ofetch && !window.__nkQrisFix) {
    window.__nkQrisFix = 1;
    window.fetch = function () {
      var args = arguments;
      return ofetch.apply(this, args).then(function (res) {
        try {
          var url = String(args[0] || "");
          if (url.indexOf("/api/nokos") === -1) return res;
          return res
            .clone()
            .json()
            .then(function (body) {
              if (
                body &&
                body.success &&
                body.data &&
                (body.data.transaction_id || body.data.trx_id)
              ) {
                var id = String(body.data.transaction_id || body.data.trx_id);
                if (!body.data.qr_image)
                  body.data.qr_image = "/api/qris-image?trx=" + encodeURIComponent(id);
                if (!body.data.qris_url) body.data.qris_url = body.data.qr_image;
                setTimeout(function () {
                  try {
                    if (window.activeQris) applyImg(window.activeQris);
                    else applyImg(body.data);
                  } catch (e) {}
                }, 100);
                setTimeout(function () {
                  applyImg(body.data);
                }, 500);
              }
              return res;
            })
            .catch(function () {
              return res;
            });
        } catch (e) {
          return res;
        }
      });
    };
  }
})();
