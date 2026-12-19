"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import "../admin.css";

const ADMIN_EMAIL = "akunwarnet62@gmail.com";
const SITE_KEY = "0x4AAAAAAG1vn0l5RUrw-YoX";

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: Record<string, unknown>
      ) => string | number;
      reset: (id: string | number) => void;
    };
  }
}

function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [token, setToken] = useState("");
  const widgetId = useRef<string | number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () => {
      if (!boxRef.current || !window.turnstile || widgetId.current != null) return;
      widgetId.current = window.turnstile.render(boxRef.current, {
        sitekey: SITE_KEY,
        theme: "auto",
        callback: (t: string) => setToken(t || ""),
        "expired-callback": () => setToken(""),
        "error-callback": () => setToken(""),
      });
    };
    if (window.turnstile) {
      load();
      return;
    }
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = load;
    document.head.appendChild(s);
  }, []);

  function resetCaptcha() {
    setToken("");
    try {
      if (window.turnstile && widgetId.current != null) {
        window.turnstile.reset(widgetId.current);
      }
    } catch {
      /* ignore */
    }
  }

  async function sendOtp() {
    setErr("");
    setOkMsg("");
    const e = email.trim().toLowerCase();
    if (!e) {
      setErr("Masukkan email admin");
      return;
    }
    if (e !== ADMIN_EMAIL.toLowerCase()) {
      setErr("Email tidak terdaftar sebagai admin");
      return;
    }
    if (!token) {
      setErr("Selesaikan CAPTCHA dulu");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "adminRequestOtp",
          email: e,
          turnstileToken: token,
        }),
      });
      const j = await r.json();
      if (!j.success) {
        setErr(j.error || "Gagal kirim kode");
        resetCaptcha();
        return;
      }
      setOtpSent(true);
      setOkMsg("Kode terkirim. Cek inbox/spam email admin.");
      resetCaptcha();
    } catch {
      setErr("Gagal jaringan");
      resetCaptcha();
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setErr("");
    setOkMsg("");
    const e = email.trim().toLowerCase();
    const c = code.trim();
    if (!e || e !== ADMIN_EMAIL.toLowerCase()) {
      setErr("Email tidak terdaftar sebagai admin");
      return;
    }
    if (!/^\d{6}$/.test(c)) {
      setErr("Isi kode 6 digit dari email");
      return;
    }
    if (!otpSent) {
      setErr("Kirim kode OTP dulu");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "adminVerifyOtp",
          email: e,
          code: c,
        }),
      });
      const j = await r.json();
      if (!j.success) {
        setErr(j.error || "Kode salah atau kadaluarsa");
        resetCaptcha();
        setBusy(false);
        return;
      }
      const next = sp.get("next") || "/nkr-x7f3k9m2";
      router.replace(next);
      router.refresh();
    } catch {
      setErr("Gagal jaringan");
      setBusy(false);
    }
  }

  return (
    <form
      className="ac-login-card"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (otpSent) void verify();
        else void sendOtp();
      }}
    >
      <h1>Masuk Admin</h1>
      <p>CAPTCHA → OTP email · akses terbatas</p>

      <label className="ac-label">Email admin</label>
      <input
        className="ac-input"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Masukkan email admin"
        autoComplete="off"
        autoFocus
      />

      <label className="ac-label">Kode verifikasi</label>
      <input
        className="ac-input"
        type="text"
        inputMode="numeric"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        placeholder="6 digit dari email"
        autoComplete="one-time-code"
      />

      <div ref={boxRef} style={{ margin: "14px 0 8px", minHeight: 65 }} />

      {err && <div className="ac-error">{err}</div>}
      {okMsg && (
        <div
          className="ac-error"
          style={{
            color: "#0f7d56",
            background: "rgba(16,168,112,.13)",
            borderColor: "rgba(16,168,112,.28)",
          }}
        >
          {okMsg}
        </div>
      )}

      <button
        className="ac-btn ac-btn-primary ac-btn-block"
        type="button"
        disabled={busy}
        onClick={() => void sendOtp()}
        style={{ marginTop: 8 }}
      >
        {busy && !otpSent ? "Mengirim…" : otpSent ? "Kirim ulang kode" : "Kirim kode OTP"}
      </button>

      <button
        className="ac-btn ac-btn-primary ac-btn-block"
        type="button"
        disabled={busy || !otpSent}
        onClick={() => void verify()}
        style={{ marginTop: 10, opacity: otpSent ? 1 : 0.55 }}
      >
        {busy && otpSent ? "Memverifikasi…" : "Masuk dengan kode"}
      </button>

      <p className="ac-login-back">
        <a href="/">← Kembali ke toko</a>
      </p>
    </form>
  );
}

export default function AdminLoginPage() {
  return (
    <div className="ac-root">
      <div className="ac-login-wrap">
        <Suspense fallback={<div className="ac-login-card">Memuat…</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
