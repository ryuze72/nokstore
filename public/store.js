/* Bootstrap + maintenance sync + helper loaders */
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
      var role = String(S.role || (S.user && S.user.role) || "").toLowerCase();
      var uname = String(
        typeof S.user === "string" ? S.user : (S.user && S.user.username) || ""
      ).toLowerCase();
      var bypass = !!(S.maintBypass === true || role === "maint_viewer" || role === "admin");
      if (uname === "ryuze" && role !== "admin" && role !== "maint_viewer") {
        bypass = false;
      }
      S.maintBypass = bypass;
      var mnt = document.getElementById("mnt");
      if (S.shopMaint && !bypass) {
        document.body.classList.add("mnt-on");
        if (mnt) {
          mnt.hidden = false;
          mnt.classList.add("on");
          mnt.style.display = "";
        }
      } else {
        document.body.classList.remove("mnt-on");
        if (mnt) {
          mnt.classList.remove("on");
          mnt.style.display = "";
        }
      }
    } catch (e) {}
  }

  async function syncMaintFromSettings() {
    try {
      var r = await fetch("/api/settings", { cache: "no-store" });
      var j = await r.json();
      if (!j || !j.success || !j.data) return;
      if (!window.state) window.state = {};
      window.state.shopMaint = !!j.data.maintenance;
      forceMaint();
    } catch (e) {}
  }

  setInterval(forceMaint, 1000);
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
