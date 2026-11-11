/* NokStore — poll admin broadcasts & show browser notifications
 * Works with storefront prefs.notif (localStorage nokstore_prefs_v1).
 * Load after main storefront script: <script src="/admin-notify.js"></script>
 */
(function () {
  if (window.__nokAdminNotify) return;
  window.__nokAdminNotify = true;

  var SEEN_KEY = "nok_broadcast_seen";
  var POLL_MS = 12000;

  function prefs() {
    try {
      return Object.assign({ notif: false, sound: true }, JSON.parse(localStorage.getItem("nokstore_prefs_v1") || "{}"));
    } catch (e) {
      return { notif: false, sound: true };
    }
  }

  function seenId() {
    try {
      return localStorage.getItem(SEEN_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function markSeen(id) {
    try {
      localStorage.setItem(SEEN_KEY, id || "");
    } catch (e) {}
  }

  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.style.cssText =
        "position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:9999;background:rgba(20,20,30,.92);color:#fff;padding:12px 18px;border-radius:14px;font:600 14px/1.4 system-ui;max-width:90vw;display:none;box-shadow:0 10px 30px rgba(0,0,0,.35)";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = "block";
    setTimeout(function () {
      el.style.display = "none";
    }, 4200);
  }

  function browserNotif(title, body) {
    if (!("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    try {
      new Notification(title || "NokStore", {
        body: body || "",
        tag: "admin-broadcast",
        icon: "/icon-192.png",
      });
    } catch (e) {}
  }

  function playPing() {
    if (!prefs().sound) return;
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.frequency.value = 880;
      g.gain.value = 0.06;
      o.start();
      setTimeout(function () {
        o.stop();
        ctx.close();
      }, 160);
    } catch (e) {}
  }

  async function tick() {
    try {
      var r = await fetch("/api/notifications?latest=1", { cache: "no-store" });
      var j = await r.json();
      if (!j || !j.success || !j.data) return;
      var item = j.data;
      if (!item.id || item.id === seenId()) return;

      // first visit: seed seen without notifying (avoid spam of old messages)
      if (!seenId()) {
        markSeen(item.id);
        return;
      }

      markSeen(item.id);
      toast((item.title || "Info") + " — " + (item.body || ""));
      playPing();

      var p = prefs();
      if (p.notif) {
        if (Notification.permission === "granted") {
          browserNotif(item.title, item.body);
        } else if (Notification.permission === "default") {
          try {
            Notification.requestPermission().then(function (perm) {
              if (perm === "granted") browserNotif(item.title, item.body);
            });
          } catch (e) {}
        }
      }
    } catch (e) {}
  }

  // start after short delay so storefront prefs load
  setTimeout(function () {
    tick();
    setInterval(tick, POLL_MS);
  }, 2500);
})();
