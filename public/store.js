/* Bootstrap: admin notify + sync order history dari server */
(function () {
  if (document.querySelector('script[src="/admin-notify.js"]')) {
    /* already */
  } else {
    var s = document.createElement("script");
    s.src = "/admin-notify.js";
    s.defer = true;
    document.head.appendChild(s);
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
      var local = [];
      try {
        local = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]") || [];
      } catch (e) {
        local = [];
      }
      if (!Array.isArray(local)) local = [];

      var byId = {};
      local.forEach(function (x) {
        if (x && (x.id || x.activation_id)) byId[String(x.activation_id || x.id)] = x;
      });
      server.forEach(function (x) {
        var k = String(x.activation_id || x.id);
        byId[k] = Object.assign({}, byId[k] || {}, x);
      });

      var merged = Object.keys(byId).map(function (k) {
        return byId[k];
      });
      merged.sort(function (a, b) {
        return String(b.createdAt || b.at || "").localeCompare(String(a.createdAt || a.at || ""));
      });

      localStorage.setItem(LOCAL_KEY, JSON.stringify(merged.slice(0, 100)));
      try {
        window.dispatchEvent(new CustomEvent("nok-orders-synced", { detail: { total: merged.length } }));
      } catch (e) {}
    } catch (e) {
      console.warn("[order-sync]", e);
    }
  }

  // jalankan setelah load + saat tab fokusus (ganti device / login ulang)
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
