/* Admin hotfix: jangan biarkan skeleton stuck di Pengaturan/Toko */
(function () {
  function patch() {
    try {
      if (window.__adminHotfix) return;
      window.__adminHotfix = 1;

      // After content shows skeleton for >8s on settings, force recover
      var lastSk = 0;
      setInterval(function () {
        try {
          var c = document.getElementById("content");
          if (!c) return;
          var sk = c.querySelector(".sk");
          if (sk) {
            lastSk++;
            if (lastSk >= 4) {
              lastSk = 0;
              c.style.opacity = "1";
              if (!c.querySelector(".alert") && !c.querySelector("form")) {
                c.innerHTML =
                  '<div class="alert bad"><div>Halaman stuck saat memuat. Coba login ulang atau tekan Coba lagi.</div></div>' +
                  '<button type="button" class="btn p" id="hfRetry">Coba lagi</button> ' +
                  '<button type="button" class="btn s" id="hfLogin">Login ulang</button>';
                var r = document.getElementById("hfRetry");
                var l = document.getElementById("hfLogin");
                if (r)
                  r.onclick = function () {
                    location.hash = "#settings/store";
                    location.reload();
                  };
                if (l)
                  l.onclick = function () {
                    try {
                      localStorage.removeItem("nx_admin_token");
                      sessionStorage.removeItem("nx_admin_token");
                    } catch (e) {}
                    location.reload();
                  };
              }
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
