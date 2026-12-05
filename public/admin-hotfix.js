/* Admin hotfix: recover stuck skeleton on ANY page within ~8s */
(function () {
  function patch() {
    try {
      if (window.__adminHotfix) return;
      window.__adminHotfix = 1;

      var lastSk = 0;
      setInterval(function () {
        try {
          var app = document.getElementById("appView");
          if (app && app.style.display === "none") {
            lastSk = 0;
            return;
          }
          var c = document.getElementById("content");
          if (!c) return;
          var sk = c.querySelector(".sk");
          var hasUi =
            c.querySelector("form") ||
            c.querySelector("table") ||
            c.querySelector(".alert") ||
            c.querySelector(".card") ||
            c.querySelector(".stat");
          if (sk || (!hasUi && c.innerHTML && c.innerHTML.length < 80)) {
            lastSk++;
            if (lastSk >= 4) {
              lastSk = 0;
              c.style.opacity = "1";
              var hash = (location.hash || "#dashboard").replace(/^#/, "") || "dashboard";
              c.innerHTML =
                '<div class="alert bad"><div>Halaman admin stuck saat memuat (<b>' +
                hash +
                "</b>). Biasanya karena API lambat — coba lagi atau login ulang.</div></div>" +
                '<button type="button" class="btn p" id="hfRetry">Coba lagi</button> ' +
                '<button type="button" class="btn s" id="hfLogin">Login ulang</button>';
              var r = document.getElementById("hfRetry");
              var l = document.getElementById("hfLogin");
              if (r)
                r.onclick = function () {
                  try {
                    location.reload();
                  } catch (e) {}
                };
              if (l)
                l.onclick = function () {
                  try {
                    localStorage.removeItem("nx_admin_token");
                    sessionStorage.removeItem("nx_admin_token");
                  } catch (e) {}
                  location.href = "/admin.html";
                };
            }
          } else {
            lastSk = 0;
          }
        } catch (e) {}
      }, 2000);
    } catch (e) {}
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", patch);
  else patch();
})();
