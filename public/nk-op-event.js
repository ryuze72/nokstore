(function () {
  function norm(s) {
    s = String(s || "").toLowerCase();
    if (!s || s === "any") return "any";
    if (/axis|xl/.test(s)) return "axis";
    if (/indosat|ooredoo/.test(s)) return "indosat";
    if (/telkomsel|tsel/.test(s)) return "telkomsel";
    if (/three|^3$|\btri\b/.test(s)) return "three";
    if (/smartfren/.test(s)) return "smartfren";
    return s;
  }

  window.__nkGlobalOp = function () {
    return window.__nk_op || "any";
  };

  function injectStyle() {
    if (document.getElementById("nk-event-op-css")) return;
    var s = document.createElement("style");
    s.id = "nk-event-op-css";
    s.textContent =
      ".nk-event-banner{display:flex;gap:10px;align-items:flex-start;margin:0 0 12px;padding:12px 14px;border-radius:16px;background:linear-gradient(135deg,#eef2ff,#f5f3ff);border:1px solid #c7d2fe;color:#1e1b4b}" +
      ".nk-event-badge{flex:none;font-size:10px;font-weight:800;letter-spacing:.04em;padding:4px 8px;border-radius:999px;background:#4f46e5;color:#fff}" +
      ".nk-event-body{display:flex;flex-direction:column;gap:2px;font-size:12.5px;line-height:1.35}" +
      ".nk-op-bar{display:flex;flex-direction:column;gap:8px;margin:8px 0 10px;padding:10px 12px;border-radius:14px;background:rgba(37,99,235,.06);border:1px dashed #93c5fd}" +
      ".nk-op-label{font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.04em}" +
      ".nk-op-chips{display:flex;flex-wrap:wrap;gap:6px}" +
      ".nk-op-chip{border:1px solid #e2e8f0;background:#fff;color:#334155;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer}" +
      ".nk-op-chip.on{background:#2563eb;border-color:#2563eb;color:#fff}";
    document.head.appendChild(s);
  }

  function injectBanner() {
    if (document.getElementById("eventBanner10k")) return;
    var host = document.getElementById("annBar") || document.getElementById("tHome");
    if (!host) return;
    var el = document.createElement("div");
    el.className = "nk-event-banner";
    el.id = "eventBanner10k";
    el.setAttribute("role", "status");
    el.innerHTML =
      '<div class="nk-event-badge">EVENT</div><div class="nk-event-body"><b>Bonus Nokos Gratis 1×</b><span>Deposit minimal <b>Rp10.000</b> → dapat <b>1 nokos gratis</b> (1× per akun). Berlaku s.d. <b>3 Jan 2027</b>.</span></div>';
    if (host.id === "annBar") host.insertAdjacentElement("afterend", el);
    else host.insertAdjacentElement("afterbegin", el);
  }

  function replaceAutopick() {
    var bar = document.querySelector(".nk-smart-bar");
    var btn = document.getElementById("bAutoPick");
    if (document.getElementById("nkOpBar")) return;
    var target = bar || (btn && btn.parentElement);
    if (!target) return;
    var wrap = document.createElement("div");
    wrap.className = "nk-op-bar";
    wrap.id = "nkOpBar";
    wrap.setAttribute("aria-label", "Filter operator");
    wrap.innerHTML =
      '<span class="nk-op-label">Operator</span><div class="nk-op-chips" id="nkOpChips">' +
      '<button type="button" class="nk-op-chip on" data-op="any">Any</button>' +
      '<button type="button" class="nk-op-chip" data-op="axis">AXIS</button>' +
      '<button type="button" class="nk-op-chip" data-op="indosat">Indosat</button>' +
      '<button type="button" class="nk-op-chip" data-op="telkomsel">Telkomsel</button>' +
      '<button type="button" class="nk-op-chip" data-op="three">Three</button>' +
      '<button type="button" class="nk-op-chip" data-op="smartfren">smartfren</button>' +
      "</div>";
    target.replaceWith(wrap);
  }

  document.addEventListener(
    "click",
    function (ev) {
      var chip = ev.target.closest && ev.target.closest("#nkOpChips .nk-op-chip");
      if (!chip) return;
      var key = norm(chip.getAttribute("data-op") || chip.textContent);
      window.__nk_op = key;
      document.querySelectorAll("#nkOpChips .nk-op-chip").forEach(function (c) {
        c.classList.toggle("on", norm(c.getAttribute("data-op")) === key);
      });
      var panel = document.querySelector("[data-tier-panel]");
      if (!panel) return;
      var hit = null;
      panel.querySelectorAll("[data-op-key]").forEach(function (b) {
        var k = String(b.getAttribute("data-op-key") || "");
        var label = String(b.textContent || "").toLowerCase();
        if (key === "any" && (k === "any" || label === "any")) hit = b;
        else if (key !== "any" && (label.indexOf(key) >= 0 || k.indexOf(key) >= 0)) hit = b;
      });
      if (hit) hit.click();
    },
    true
  );

  function boot() {
    injectStyle();
    injectBanner();
    replaceAutopick();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  setTimeout(boot, 800);
  setTimeout(boot, 2000);
})();
