/* Sinkron toko dengan pengaturan admin: maintenance beneran mengunci toko */
(function () {
  if (window.__storeSync) return;
  window.__storeSync = 1;

  function isBypass() {
    try {
      var u = String(localStorage.getItem("nok_user") || "").toLowerCase();
      if (u === "ryuze" || u === "arga") return true;
      var raw = localStorage.getItem("nok_me");
      if (raw) {
        var me = JSON.parse(raw);
        if (me && (me.maintBypass || me.role === "maint_viewer" || me.role === "admin")) return true;
        if (String(me.username || "").toLowerCase() === "ryuze") return true;
      }
    } catch (e) {}
    return false;
  }

  function lockUI(on, note) {
    var mnt = document.getElementById("mnt");
    if (mnt) {
      mnt.classList.toggle("on", !!on);
      mnt.removeAttribute("data-dismissed");
      var n = document.getElementById("mntNote");
      if (n && note) n.textContent = note;
      var x = document.getElementById("mntClose");
      if (x) x.style.display = on ? "none" : "";
    }
    // blok tombol beli / deposit
    var sels = ["#btnBuy", "#bBuy", "[data-buy]", "#btnDep", "#depSubmit", "button.buy"];
    sels.forEach(function (s) {
      document.querySelectorAll(s).forEach(function (el) {
        if (on) {
          el.setAttribute("data-mnt-lock", "1");
          el.style.pointerEvents = "none";
          el.style.opacity = "0.45";
        } else if (el.getAttribute("data-mnt-lock")) {
          el.style.pointerEvents = "";
          el.style.opacity = "";
          el.removeAttribute("data-mnt-lock");
        }
      });
    });
  }

  async function apply() {
    if (isBypass()) {
      lockUI(false);
      return;
    }
    try {
      var r = await fetch("/api/settings", { cache: "no-store" });
      var j = await r.json();
      var sx = (j && j.data) || {};
      if (sx.maintenance) {
        lockUI(true, sx.announcement || "Toko sedang maintenance. Coba lagi nanti.");
      } else {
        lockUI(false);
      }
    } catch (e) {}
  }

  apply();
  setInterval(apply, 20000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) apply();
  });
})();
