/* Bootstrap: admin notify + sync order history PER USER dari server + deposit isolate */
(function () {
  if (!document.querySelector('script[src="/admin-notify.js"]')) {
    var s = document.createElement("script");
    s.src = "/admin-notify.js";
    s.defer = true;
    document.head.appendChild(s);
  }
  if (!document.querySelector('script[src="/dep-isolate.js"]')) {
    var d = document.createElement("script");
    d.src = "/dep-isolate.js";
    d.defer = true;
    document.head.appendChild(d);
  }

  var TOKEN_KEY = "nok_token";
  var LOCAL_KEY = "nokstore_orders_v1";

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function mapServerOrder(o) {
    return {
      id: o.activationId || o.id,
      store_order_id: o.id,
      activation_id: o.activationId,
      phone: o.phone || "",
      service: o.service || "",
      serviceName: o.serviceName || o.service || "",
      price: Number(o.price || 0),
      status: o.status || "",
      otp: o.otp || "",
      code: o.otp || "",
      userId: o.userId || "",
      createdAt: o.createdAt || Date.now(),
      at: o.createdAt || Date.now(),
    };
  }

  async function syncOrders() {
    var token = getToken();
    if (!token) return;
    try {
      var res = await fetch("/api/nokos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-auth-token": token,
        },
        body: JSON.stringify({ action: "listMyOrders", token: token, limit: 50 }),
      });
      var json = await res.json();
      if (!json || !json.success || !Array.isArray(json.data)) return;

      var server = json.data.map(mapServerOrder);
      server.sort(function (a, b) {
        return String(b.createdAt || b.at || "").localeCompare(String(a.createdAt || a.at || ""));
      });

      // jangan pakai key global — hanya kalau S.uid sudah ada, simpan per user
      try {
        var uid = (window.S && (S.uid || S.user)) ? String(S.uid || S.user).toLowerCase() : "";
        if (uid) {
          localStorage.setItem("nokstore_orders_v1:" + uid, JSON.stringify(server.slice(0, 100)));
          localStorage.removeItem(LOCAL_KEY);
        } else {
          localStorage.setItem(LOCAL_KEY, JSON.stringify(server.slice(0, 100)));
        }
      } catch (e) {}

      try {
        window.dispatchEvent(
          new CustomEvent("nok-orders-synced", { detail: { total: server.length } })
        );
      } catch (e) {}
    } catch (e) {
      console.warn("[order-sync]", e);
    }
  }

  // Bersihkan cache riwayat global lama sekali (penyebab bocor antar akun)
  try {
    if (!localStorage.getItem("nok_orders_isolated_v2")) {
      localStorage.removeItem(LOCAL_KEY);
      localStorage.removeItem("nokstore_deposits_v1");
      localStorage.setItem("nok_orders_isolated_v2", "1");
    }
  } catch (e) {}

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(syncOrders, 800);
    });
  } else {
    setTimeout(syncOrders, 800);
  }
  window.addEventListener("focus", function () {
    setTimeout(syncOrders, 400);
  });
})();
