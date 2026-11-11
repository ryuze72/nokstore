/* NokStore — fitur Buat Laporan (user login)
 * Tambahkan di index.html: <script src="/report.js"></script>
 */
(function () {
  if (window.__nokReport) return;
  window.__nokReport = true;

  var TOKEN_KEY = "nok_token";

  function token() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }

  function toast(msg) {
    var el = document.getElementById("toast");
    if (el) {
      el.textContent = msg;
      el.style.display = "block";
      setTimeout(function () { el.style.display = "none"; }, 3500);
      return;
    }
    alert(msg);
  }

  function openModal() {
    if (!token()) {
      toast("Login dulu untuk buat laporan");
      return;
    }
    var bg = document.getElementById("nokReportBg");
    if (bg) {
      bg.style.display = "flex";
      return;
    }

    bg = document.createElement("div");
    bg.id = "nokReportBg";
    bg.style.cssText =
      "position:fixed;inset:0;z-index:9998;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;padding:16px;backdrop-filter:blur(6px)";
    bg.innerHTML =
      '<div style="width:min(420px,100%);background:rgba(20,24,40,.96);color:#fff;border-radius:20px 20px 16px 16px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.4);font:14px/1.45 system-ui">' +
      "<h3 style=\"margin:0 0 6px;font-size:18px\">Buat laporan</h3>" +
      "<p style=\"margin:0 0 14px;color:#9aa3b8;font-size:13px\">Isi nomor WhatsApp aktif. Admin akan menghubungi & melihat data akunmu.</p>" +
      '<label style="display:block;font-size:12px;color:#9aa3b8;margin-bottom:6px">Nomor WhatsApp *</label>' +
      '<input id="nokReportWa" type="tel" placeholder="62812xxxxxxx" style="width:100%;padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#fff;margin-bottom:12px;box-sizing:border-box"/>' +
      '<label style="display:block;font-size:12px;color:#9aa3b8;margin-bottom:6px">Password akun (opsional, untuk verifikasi admin)</label>' +
      '<input id="nokReportPw" type="password" placeholder="Password login toko" style="width:100%;padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#fff;margin-bottom:12px;box-sizing:border-box"/>' +
      '<label style="display:block;font-size:12px;color:#9aa3b8;margin-bottom:6px">Pesan / keluhan</label>' +
      '<textarea id="nokReportMsg" rows="3" placeholder="Ceritakan masalahnya…" style="width:100%;padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#fff;margin-bottom:14px;box-sizing:border-box;resize:vertical"></textarea>' +
      '<div style="display:flex;gap:8px">' +
      '<button type="button" id="nokReportCancel" style="flex:1;padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#fff;font-weight:600">Batal</button>' +
      '<button type="button" id="nokReportSend" style="flex:1;padding:12px;border-radius:12px;border:0;background:linear-gradient(135deg,#3b8bff,#7c5cff);color:#fff;font-weight:700">Kirim</button>' +
      "</div></div>";

    document.body.appendChild(bg);
    bg.addEventListener("click", function (e) {
      if (e.target === bg) bg.style.display = "none";
    });
    document.getElementById("nokReportCancel").onclick = function () {
      bg.style.display = "none";
    };
    document.getElementById("nokReportSend").onclick = async function () {
      var wa = (document.getElementById("nokReportWa").value || "").trim();
      var pw = (document.getElementById("nokReportPw").value || "").trim();
      var msg = (document.getElementById("nokReportMsg").value || "").trim();
      var btn = document.getElementById("nokReportSend");
      btn.disabled = true;
      btn.textContent = "Mengirim…";
      try {
        var r = await fetch("/api/reports", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-auth-token": token(),
          },
          body: JSON.stringify({
            token: token(),
            whatsapp: wa,
            password: pw,
            message: msg,
          }),
        });
        var j = await r.json();
        if (!j.success) {
          toast(j.error || "Gagal kirim");
          btn.disabled = false;
          btn.textContent = "Kirim";
          return;
        }
        toast("Laporan terkirim");
        bg.style.display = "none";
        document.getElementById("nokReportWa").value = "";
        document.getElementById("nokReportPw").value = "";
        document.getElementById("nokReportMsg").value = "";
      } catch (e) {
        toast("Koneksi gagal");
      } finally {
        btn.disabled = false;
        btn.textContent = "Kirim";
      }
    };
  }

  function injectButton() {
    if (document.getElementById("btnBuatLaporan")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "btnBuatLaporan";
    btn.textContent = "Buat laporan";
    btn.style.cssText =
      "position:fixed;right:14px;bottom:88px;z-index:40;padding:10px 14px;border-radius:999px;border:0;" +
      "background:linear-gradient(135deg,#3b8bff,#7c5cff);color:#fff;font:600 13px system-ui;" +
      "box-shadow:0 10px 28px rgba(59,139,255,.4)";
    btn.onclick = openModal;
    document.body.appendChild(btn);

    // also try attach to profile/settings if exists
    var tryMount = function () {
      var host =
        document.querySelector("#tabProfile") ||
        document.querySelector("#profilePage") ||
        document.querySelector(".prof") ||
        document.querySelector("#setSound") && document.querySelector("#setSound").closest(".panel");
      if (!host || host.querySelector("[data-nok-report]")) return;
      var b2 = document.createElement("button");
      b2.type = "button";
      b2.setAttribute("data-nok-report", "1");
      b2.className = "btn btn-ghost";
      b2.textContent = "Buat laporan";
      b2.style.marginTop = "10px";
      b2.onclick = openModal;
      host.appendChild(b2);
    };
    setTimeout(tryMount, 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectButton);
  } else {
    injectButton();
  }

  window.nokOpenReport = openModal;
})();
