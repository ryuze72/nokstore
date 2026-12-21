/* Bootstrap + load beli UI */
(function () {
  function fixServerMapping() {
    try {
      var S = window.state;
      if (!S) return;
      var btns = document.querySelectorAll("[data-sv]");
      if (!btns.length) return;
      btns.forEach(function (b) {
        var t = (b.textContent || "").toLowerCase();
        var sv = b.getAttribute("data-sv");
        if (/hemat/.test(t) && sv !== "s2") b.setAttribute("data-sv", "s2");
        else if (/express/.test(t) && sv !== "s1") b.setAttribute("data-sv", "s1");
      });
    } catch (e) {}
  }
  function bootUi() {
    fixServerMapping();
    var n = 0;
    var iv = setInterval(function () {
      n++;
      fixServerMapping();
      if (n > 20) clearInterval(iv);
    }, 300);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootUi);
  else bootUi();

  /* maintenance: no username auto-bypass */
  setInterval(function () {
    try {
      if (!window.state) return;
      var u = window.state.user || {};
      if (u && (u.maintBypass || u.role === "maint_viewer" || u.role === "admin")) {
        window.state.maintBypass = true;
      } else if (window.state.user) {
        window.state.maintBypass = false;
      }
    } catch (e) {}
  }, 1200);
})();

/* load grouped Beli UI */
(function () {
  var s = document.createElement("script");
  s.src = "/store-beli.js";
  s.defer = true;
  document.head.appendChild(s);
})();
