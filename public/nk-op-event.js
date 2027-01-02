/* Event Bonus Nokos Gratis banner (preserves #bAutoPick button; no fake non-functional operator chips) */
(function () {
  var EVENT_END_MS = Date.parse("2027-01-03T16:59:59.000Z");

  function injectStyle() {
    if (document.getElementById("nk-event-op-css")) return;
    var s = document.createElement("style");
    s.id = "nk-event-op-css";
    s.textContent =
      ".nk-event-banner{display:flex;gap:10px;align-items:flex-start;margin:0 0 12px;padding:12px 14px;border-radius:16px;background:linear-gradient(135deg,#eef2ff,#f5f3ff);border:1px solid #c7d2fe;color:#1e1b4b}" +
      "html.dark .nk-event-banner{background:linear-gradient(135deg,rgba(79,70,229,.22),rgba(124,58,237,.18));border-color:rgba(129,140,248,.35);color:#e0e7ff}" +
      ".nk-event-badge{flex:none;font-size:10px;font-weight:800;letter-spacing:.04em;padding:4px 8px;border-radius:999px;background:#4f46e5;color:#fff}" +
      ".nk-event-body{display:flex;flex-direction:column;gap:2px;font-size:12.5px;line-height:1.35}";
    document.head.appendChild(s);
  }

  function injectBanner() {
    if (Date.now() > EVENT_END_MS) return;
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

  function boot() {
    injectStyle();
    injectBanner();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
  setTimeout(boot, 800);
})();
