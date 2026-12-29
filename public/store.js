/* Bootstrap + maintenance + QRIS fix */
(function () {
  function load(src, attr) {
    try {
      if (document.querySelector("script[" + attr + "]")) return;
      var s = document.createElement("script");
      s.src = src;
      s.defer = true;
      s.setAttribute(attr, "1");
      document.head.appendChild(s);
    } catch (e) {}
  }
  load("/store-beli.js", "data-nk-beli");
  load("/nk-op-event.js", "data-nk-op-event");
  load("/buy-fix.js", "data-nk-buy-fix");
  load("/order-status-fix.js", "data-nk-order-fix");
  load("/qris-fix.js", "data-nk-qris-fix");

  function forceMaint() {
    try {
      var S = window.state;
      if (!S) return;
      var u = S.user || {};
      var bypass = !!(
        u.maintBypass === true ||
        u.role === "maint_viewer" ||
        u.role === "admin"
      );
      if (String(u.username || "").toLowerCase() === "ryuze" && u.role !== "admin") {
        bypass = false;
      }
      S.maintBypass = bypass;
      if (S.shopMaint && !bypass) {
        document.body.classList.add("mnt-on");
        var mnt = document.getElementById("mnt");
        if (mnt) {
          mnt.hidden = false;
          mnt.style.display = "flex";
        }
      } else if (!S.shopMaint) {
        document.body.classList.remove("mnt-on");
      }
    } catch (e) {}
  }

  async function syncMaintFromSettings() {
    try {
      var r = await fetch("/api/settings", { cache: "no-store" });
      var j = await r.json();
      if (!j || !j.success || !j.data) return;
      window.state = window.state || {};
      window.state.shopMaint = !!j.data.maintenance;
      forceMaint();
    } catch (e) {}
  }

  setInterval(forceMaint, 800);
  setInterval(syncMaintFromSettings, 15000);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      forceMaint();
      syncMaintFromSettings();
    });
  } else {
    forceMaint();
    syncMaintFromSettings();
  }
  window.addEventListener("nok-app", function () {
    setTimeout(forceMaint, 100);
    setTimeout(syncMaintFromSettings, 200);
  });
})();
