/* Bootstrap + maintenance force + load beli */
(function () {
  function loadBeli() {
    if (document.querySelector("script[data-nk-beli]")) return;
    var s = document.createElement("script");
    s.src = "/store-beli.js";
    s.defer = true;
    s.setAttribute("data-nk-beli", "1");
    document.head.appendChild(s);
  }
  function loadOpEvent() {
    if (document.querySelector("script[data-nk-op-event]")) return;
    var s = document.createElement("script");
    s.src = "/nk-op-event.js";
    s.defer = true;
    s.setAttribute("data-nk-op-event", "1");
    document.head.appendChild(s);
  }
  function loadBuyFix() {
    if (document.querySelector("script[data-nk-buy-fix]")) return;
    var s = document.createElement("script");
    s.src = "/buy-fix.js";
    s.defer = true;
    s.setAttribute("data-nk-buy-fix", "1");
    document.head.appendChild(s);
  }
  loadBeli();
  loadOpEvent();
  loadBuyFix();

  /** Maintenance: jangan bypass hanya karena username ryuze */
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
