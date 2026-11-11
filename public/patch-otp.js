/* NokStore client patch — OTP / phone / auth + admin broadcast poll */
(function () {
  // ---- fetch interceptor: OTP display, phone, 401 ----
  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/nokos") === -1) return p;

    return p.then(function (res) {
      var clone = res.clone();
      clone.json().then(function (json) {
        try {
          if (res.status === 401 || (json && /login dulu/i.test(String(json.error || "")))) {
            try { localStorage.removeItem("nok_token"); } catch (e) {}
            var auth = document.getElementById("authPage");
            var app = document.getElementById("app");
            if (auth) auth.style.display = "flex";
            if (app) app.style.display = "none";
          }

          if (json && json.success && json.data && json.data.code) {
            var code = String(json.data.code);
            var oc = document.getElementById("otpCode");
            if (oc) oc.textContent = code;
            var ow = document.getElementById("otpWait");
            if (ow) ow.style.display = "none";
            var od = document.getElementById("otpDone");
            if (od) od.style.display = "block";
            var pill = document.getElementById("otpPill");
            if (pill) { pill.className = "pill"; pill.textContent = "Kode diterima"; }
          }

          if (json && json.success && json.data && json.data.phone) {
            var ph = String(json.data.phone).replace(/^\+/, "");
            var op = document.getElementById("otpPhone");
            if (ph && op) {
              var cur = (op.textContent || "").replace(/\D/g, "");
              if (!cur) op.textContent = "+" + ph;
            }
          }
        } catch (e) {}
      }).catch(function () {});
      return res;
    });
  };

  // ---- admin broadcast poll → browser notification ----
  var SEEN_KEY = "nok_broadcast_seen";
  function prefs() {
    try {
      return Object.assign({ notif: false, sound: true }, JSON.parse(localStorage.getItem("nokstore_prefs_v1") || "{}"));
    } catch (e) { return { notif: false, sound: true }; }
  }
  function seenId() {
    try { return localStorage.getItem(SEEN_KEY) || ""; } catch (e) { return ""; }
  }
  function markSeen(id) {
    try { localStorage.setItem(SEEN_KEY, id || ""); } catch (e) {}
  }
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.display = "block";
    setTimeout(function () { el.style.display = "none"; }, 4200);
  }
  function browserNotif(title, body) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try {
      new Notification(title || "NokStore", { body: body || "", tag: "admin-broadcast", icon: "/icon-192.png" });
    } catch (e) {}
  }
  async function pollBroadcast() {
    try {
      var r = await origFetch("/api/notifications?latest=1", { cache: "no-store" });
      var j = await r.json();
      if (!j || !j.success || !j.data || !j.data.id) return;
      var item = j.data;
      if (item.id === seenId()) return;
      if (!seenId()) { markSeen(item.id); return; }
      markSeen(item.id);
      toast((item.title || "Info") + " — " + (item.body || ""));
      if (prefs().notif) browserNotif(item.title, item.body);
    } catch (e) {}
  }
  setTimeout(function () {
    pollBroadcast();
    setInterval(pollBroadcast, 12000);
  }, 2500);

  console.log("[nokstore-patch] OTP + admin notify active");
})();
