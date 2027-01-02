/*! qris-fix v6 — only intercept createDeposit (never overwrite on getDepositConfig or paid checkDeposit) */
(function () {
  function setImgFromData(d) {
    if (!d) return;
    var img = document.getElementById("qImg");
    if (!img) return;
    var payload = String(d.qr_payload || "").trim();
    var trx = String(d.transaction_id || d.trx_id || "").trim();
    var src = "";
    if (payload) {
      src =
        "https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=" +
        encodeURIComponent(payload);
    } else if (d.qr_image && String(d.qr_image).indexOf("data:image") === 0) {
      src = d.qr_image;
    } else if (trx) {
      src = "/api/qris-image?trx=" + encodeURIComponent(trx) + "&t=" + Date.now();
    } else if (d.qr_image) {
      src = d.qr_image;
    }
    if (!src) return;
    img.style.opacity = "1";
    img.onerror = function () {
      if (img.dataset.qf === "1") return;
      img.dataset.qf = "1";
      if (trx) {
        img.src = "/api/qris-image?trx=" + encodeURIComponent(trx) + "&t=" + Date.now();
      }
    };
    img.dataset.qf = "";
    img.src = src;
  }

  if (typeof window.fetch === "function" && !window.__qrisFetchPatched) {
    window.__qrisFetchPatched = true;
    var _fetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var isCreateDeposit = false;
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        var method = ((init && init.method) || "GET").toUpperCase();
        if (method === "POST" && /\/api\/nokos/.test(String(url)) && init && typeof init.body === "string") {
          var parsed = JSON.parse(init.body);
          isCreateDeposit = parsed && parsed.action === "createDeposit";
        }
      } catch (e) {}

      return _fetch(input, init).then(function (res) {
        if (!isCreateDeposit) return res;
        try {
          res
            .clone()
            .json()
            .then(function (body) {
              if (!body || !body.success || !body.data) return;
              var d = body.data;
              if (d.qr_payload || d.transaction_id || d.qr_image) {
                window.__lastQris = d;
                setTimeout(function () {
                  setImgFromData(d);
                }, 150);
              }
            })
            .catch(function () {});
        } catch (e) {}
        return res;
      });
    };
  }

  setInterval(function () {
    var box = document.getElementById("qBox");
    var img = document.getElementById("qImg");
    if (!box || box.hidden || !img) return;
    if (img.naturalWidth > 0) return;
    if (window.__lastQris) setImgFromData(window.__lastQris);
  }, 1500);
})();
