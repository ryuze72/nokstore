/* Face ID + Email OTP 2FA for admin */
(function () {
  function $(id) { return document.getElementById(id); }

  function b64url(buf) {
    var bytes = new Uint8Array(buf);
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromB64url(s) {
    var pad = s.length % 4 === 0 ? "" : "====".slice(s.length % 4);
    var b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function hasCred() {
    try {
      var r = await fetch("/api/admin/webauthn/register", { credentials: "include" });
      var j = await r.json();
      return !!(j && j.success && j.registered);
    } catch (e) { return false; }
  }

  async function registerFace() {
    if (!window.PublicKeyCredential) {
      alert("Browser ini tidak mendukung Face ID. Pakai Safari atau Chrome terbaru.");
      return false;
    }
    var r = await fetch("/api/admin/webauthn/register", { credentials: "include" });
    var j = await r.json();
    if (!j.success) throw new Error(j.error || "Gagal mulai registrasi");
    if (j.registered) throw new Error("Face ID sudah terdaftar. Hanya 1 yang diizinkan.");

    var challenge = fromB64url(j.challenge);
    var userId = new TextEncoder().encode(j.userId || "admin");

    var cred = await navigator.credentials.create({
      publicKey: {
        challenge: challenge,
        rp: { name: "NokosReceh Admin", id: j.rpId },
        user: { id: userId, name: "admin", displayName: "Admin NokosReceh" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
        timeout: 60000,
        attestation: "none",
      },
    });
    if (!cred) throw new Error("Registrasi dibatalkan");

    var resp = cred.response;
    var id = b64url(cred.rawId);
    var pub = b64url(resp.getPublicKey ? resp.getPublicKey() : new ArrayBuffer(0));

    var save = await fetch("/api/admin/webauthn/register", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id, publicKey: pub }),
    });
    var sj = await save.json();
    if (!sj.success) throw new Error(sj.error || "Gagal simpan Face ID");
    return true;
  }

  async function verifyFace() {
    if (!window.PublicKeyCredential) {
      alert("Browser tidak mendukung Face ID.");
      return false;
    }
    var r = await fetch("/api/admin/webauthn/verify", { credentials: "include" });
    var j = await r.json();
    if (!j.success) {
      if (j.needRegister) return await registerFace();
      throw new Error(j.error || "Gagal mulai verifikasi");
    }

    var challenge = fromB64url(j.challenge);
    var allow = [{
      type: "public-key",
      id: fromB64url(j.credentialId),
    }];

    var assertion = await navigator.credentials.get({
      publicKey: {
        challenge: challenge,
        allowCredentials: allow,
        userVerification: "required",
        timeout: 60000,
      },
    });
    if (!assertion) throw new Error("Verifikasi dibatalkan");

    var id = b64url(assertion.rawId);
    var authData = b64url(assertion.response.authenticatorData);
    var clientData = b64url(assertion.response.clientDataJSON);
    var sig = b64url(assertion.response.signature);

    var v = await fetch("/api/admin/webauthn/verify", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id, authenticatorData: authData, clientDataJSON: clientData, signature: sig }),
    });
    var vj = await v.json();
    if (!vj.success) throw new Error(vj.error || "Face ID tidak cocok");
    return true;
  }

  async function sendOtp() {
    var r = await fetch("/api/admin/otp/send", { method: "POST", credentials: "include" });
    var j = await r.json();
    if (!j.success) throw new Error(j.error || "Gagal kirim kode");
    return j.email || "akunwarnet62@gmail.com";
  }

  async function verifyOtp(code) {
    var r = await fetch("/api/admin/otp/verify", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code }),
    });
    var j = await r.json();
    if (!j.success) throw new Error(j.error || "Kode salah");
    return true;
  }

  function showGate(msg) {
    var existing = document.getElementById("faceGate");
    if (existing) existing.remove();
    var d = document.createElement("div");
    d.id = "faceGate";
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0b0919;color:#f2f0ff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:system-ui,sans-serif";
    d.innerHTML = '<div style="max-width:380px"><div style="font-size:48px;margin-bottom:12px">🔐</div><h2 style="margin:0 0 8px">Verifikasi 2 Langkah</h2><p id="gateMsg" style="opacity:.8;margin:0 0 16px">' + (msg || "Face ID + kode email") + '</p><button id="faceBtn" style="background:#6a3df0;color:#fff;border:0;border-radius:12px;padding:14px 28px;font-size:16px;font-weight:600;cursor:pointer;width:100%">1. Verifikasi Face ID</button><div id="otpBox" style="display:none;margin-top:16px"><input id="otpInput" type="text" inputmode="numeric" maxlength="6" placeholder="Kode 6 digit dari email" style="width:100%;padding:12px;border-radius:10px;border:1px solid #333;background:#15122b;color:#fff;font-size:18px;text-align:center;letter-spacing:4px"/><button id="otpBtn" style="margin-top:10px;background:#0f7d56;color:#fff;border:0;border-radius:12px;padding:12px;font-size:15px;font-weight:600;width:100%">2. Masukkan Kode</button></div><p id="faceErr" style="color:#ff7080;margin-top:12px;min-height:20px"></p></div>';
    document.body.appendChild(d);

    document.getElementById("faceBtn").onclick = async function () {
      var err = document.getElementById("faceErr");
      err.textContent = "";
      try {
        var ok = await (await hasCred() ? verifyFace() : registerFace());
        if (ok) {
          document.getElementById("faceBtn").style.display = "none";
          document.getElementById("otpBox").style.display = "block";
          document.getElementById("gateMsg").textContent = "Face ID OK. Mengirim kode ke email…";
          var email = await sendOtp();
          document.getElementById("gateMsg").textContent = "Kode dikirim ke " + email + ". Masukkan di bawah.";
        }
      } catch (e) {
        err.textContent = e.message || "Gagal";
      }
    };

    document.getElementById("otpBtn").onclick = async function () {
      var err = document.getElementById("faceErr");
      var code = (document.getElementById("otpInput").value || "").trim();
      err.textContent = "";
      try {
        await verifyOtp(code);
        d.remove();
        window.__adminLoggedIn = true;
        if (typeof showApp === "function") showApp(true);
        if (typeof go === "function") go("dashboard");
      } catch (e) {
        err.textContent = e.message || "Kode salah";
      }
    };
  }

  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/admin/auth/login") === -1) return p;
    return p.then(function (res) {
      return res.clone().json().then(function (j) {
        if (j && j.success) {
          setTimeout(function () {
            showGate("Password benar. Sekarang Face ID + kode email.");
          }, 200);
        }
        return res;
      }).catch(function () { return res; });
    });
  };

  document.addEventListener("DOMContentLoaded", function () {
    setTimeout(async function () {
      if (window.__adminLoggedIn || (typeof showApp === "function" && document.getElementById("appView") && document.getElementById("appView").style.display !== "none")) {
        try {
          var ok = await hasCred();
          if (!ok) showGate("Daftarkan Face ID (hanya 1x) lalu verifikasi email.");
          else showGate("Verifikasi Face ID + kode email untuk masuk.");
        } catch (e) {}
      }
    }, 800);
  });
})();
