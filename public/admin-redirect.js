/* Face ID gate: faceid/faceid langsung scan; login admin wajib Face ID */
(function () {
  var SECRET = "/x7f3k9m2-console.html";

  function b64url(buf) {
    var bytes = new Uint8Array(buf);
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromB64url(s) {
    s = String(s || "");
    var pad = s.length % 4 === 0 ? "" : "====".slice(s.length % 4);
    var b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function friendlyErr(e) {
    var m = (e && e.message) || String(e || "");
    if (/not allowed|denied|NotAllowed/i.test(m)) {
      return "iOS menolak. Face ID mungkin didaftar di perangkat lain, atau izin ditolak. Hapus lalu daftar ulang di perangkat ini.";
    }
    if (/not supported|NotSupported/i.test(m)) return "Browser ini tidak mendukung Face ID. Pakai Safari.";
    return m || "Gagal";
  }

  async function scanFace() {
    if (!window.PublicKeyCredential) throw new Error("Browser tidak mendukung Face ID. Pakai Safari.");
    var r = await fetch("/api/faceid/verify", { credentials: "include" });
    var j = await r.json();
    if (!j.success) {
      if (j.needRegister) throw new Error("Belum ada Face ID. Daftar di /faceluid.html");
      throw new Error(j.error || "Gagal mulai Face ID");
    }

    var credId = fromB64url(j.credentialId);
    var assertion;
    try {
      assertion = await navigator.credentials.get({
        publicKey: {
          challenge: fromB64url(j.challenge),
          rpId: j.rpId || location.hostname,
          allowCredentials: [{ type: "public-key", id: credId }],
          userVerification: "required",
          timeout: 60000,
        },
      });
    } catch (e1) {
      // Coba tanpa allowCredentials (discoverable)
      try {
        assertion = await navigator.credentials.get({
          publicKey: {
            challenge: fromB64url(j.challenge),
            rpId: j.rpId || location.hostname,
            userVerification: "required",
            timeout: 60000,
          },
        });
      } catch (e2) {
        throw e1;
      }
    }
    if (!assertion) throw new Error("Dibatalkan");

    var v = await fetch("/api/faceid/verify", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: b64url(assertion.rawId),
        authenticatorData: b64url(assertion.response.authenticatorData),
        clientDataJSON: b64url(assertion.response.clientDataJSON),
        signature: b64url(assertion.response.signature),
      }),
    });
    var vj = await v.json();
    if (!vj.success) throw new Error(vj.error || "Face ID tidak cocok");
    return vj;
  }

  function showScan(msg) {
    return new Promise(function (resolve) {
      var old = document.getElementById("faceGate");
      if (old) old.remove();
      var d = document.createElement("div");
      d.id = "faceGate";
      d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0b0919;color:#f2f0ff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:system-ui,sans-serif";
      d.innerHTML = '<div style="max-width:360px"><div style="font-size:48px;margin-bottom:12px">👤</div><h2 style="margin:0 0 8px">Face ID</h2><p style="opacity:.8;margin:0 0 20px">' + (msg || "Scan wajah untuk masuk admin") + '</p><button id="faceBtn" style="background:#6a3df0;color:#fff;border:0;border-radius:12px;padding:14px 28px;font-size:16px;font-weight:600;cursor:pointer;width:100%">Scan Face ID</button><button id="faceReset" style="margin-top:10px;background:transparent;color:#aaa5cc;border:1px solid #2b2650;border-radius:12px;padding:10px;font-size:13px;width:100%">Hapus & daftar ulang</button><p id="faceErr" style="color:#ff7080;margin-top:12px;min-height:20px;font-size:13px"></p></div>';
      document.body.appendChild(d);

      document.getElementById("faceBtn").onclick = async function () {
        var err = document.getElementById("faceErr");
        err.textContent = "";
        try {
          await scanFace();
          d.remove();
          resolve(true);
        } catch (e) {
          err.textContent = friendlyErr(e);
        }
      };

      document.getElementById("faceReset").onclick = async function () {
        var err = document.getElementById("faceErr");
        err.textContent = "Menghapus…";
        try {
          await fetch("/api/faceid/reset", { method: "POST" });
          location.href = "/faceluid.html";
        } catch (e) {
          err.textContent = "Gagal hapus";
        }
      };
    });
  }

  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/auth") === -1) return p;
    return p.then(function (res) {
      return res.clone().json().then(function (j) {
        if (j && j.success && j.needFaceId) {
          setTimeout(function () {
            var msg = j.mode === "faceid_direct"
              ? "Scan Face ID untuk masuk admin."
              : "Password benar. Scan Face ID untuk lanjut.";
            showScan(msg).then(function () {
              location.href = SECRET;
            });
          }, 150);
        } else if (j && j.success && (j.isAdmin || (j.user && j.user.role === "admin"))) {
          setTimeout(function () { location.href = SECRET; }, 200);
        }
        return res;
      }).catch(function () { return res; });
    });
  };
})();
