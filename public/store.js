/** NokStore store bootstrap */
(function () {
  function load(src, attr) {
    try {
      if (document.querySelector("script[" + attr + "]")) return;
      var s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.setAttribute(attr, "1");
      (document.head || document.documentElement).appendChild(s);
    } catch (e) {}
  }
  load("/store-beli.js", "data-nk-store-beli");
  load("/buy-fix.js", "data-nk-buy-fix");
  load("/order-status-fix.js", "data-nk-order-fix");
  load("/qris-fix.js", "data-nk-qris-fix");
})();
