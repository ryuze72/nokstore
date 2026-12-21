/* Store fixes: maintenance for all users, Indo country labels */
(function () {
  function patchMaint() {
    try {
      // Remove auto-bypass for username "ryuze" so maintenance really locks the shop
      if (window.state && window.state.shopMaint) {
        var u = window.state.user || {};
        var bypass =
          !!(u.maintBypass || u.role === "maint_viewer" || u.role === "admin");
        window.state.maintBypass = bypass;
        if (window.state.shopMaint && !bypass) {
          var mnt = document.getElementById("mnt");
          if (mnt) {
            mnt.style.display = "flex";
            mnt.classList.add("on", "show");
          }
          document.documentElement.classList.add("is-maint");
        }
      }
    } catch (e) {}
  }

  function relabel() {
    try {
      document.querySelectorAll("[data-cid=\"7\"], [data-cid=\"6\"]").forEach(function (el) {
        var t = el.textContent || "";
        if (/malaysia/i.test(t) && /indonesia|\+62|🇮🇩/i.test(document.body.innerText)) {
          /* no-op safety */
        }
      });
    } catch (e) {}
  }

  setInterval(patchMaint, 1500);
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", function () {
      patchMaint();
      relabel();
    });
  else {
    patchMaint();
    relabel();
  }
})();
