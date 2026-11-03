"use client";

import { useEffect, useState } from "react";

type Settings = {
  markupPct: number;
  minDeposit: number;
  maxDeposit: number;
  depositStep: number;
  presets: number[];
  defaultServer: "s1" | "s2";
  announcement: string;
  maintenance: boolean;
  siteName: string;
  depositNote: string;
};

type UserRow = {
  id: string;
  username: string;
  balance: number;
  role: string;
};

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [s, setS] = useState<Settings | null>(null);
  const [presetsText, setPresetsText] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"settings" | "users" | "nokos">("users");
  const [userList, setUserList] = useState<UserRow[]>([]);
  const [creditUserId, setCreditUserId] = useState("");
  const [creditAmt, setCreditAmt] = useState(10000);
  const [nokosBal, setNokosBal] = useState<number | null>(null);
  const [nokosAmount, setNokosAmount] = useState(20000);
  const [nokosQris, setNokosQris] = useState<{
    transaction_id: string;
    qris_url: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = sessionStorage.getItem("nok_admin_pw");
    if (saved) {
      setPassword(saved);
      setAuthed(true);
    }
  }, []);

  useEffect(() => {
    if (!authed) return;
    loadSettings();
    loadUsers();
    loadNokos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  async function loadSettings() {
    const r = await fetch("/api/settings", { cache: "no-store" });
    const j = await r.json();
    if (j.success) {
      setS(j.data);
      setPresetsText((j.data.presets || []).join(", "));
    }
  }

  async function adminApi(action: string, extra: Record<string, unknown> = {}) {
    const r = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, password, ...extra }),
    });
    return r.json();
  }

  async function loadUsers() {
    const j = await adminApi("listUsers");
    if (j.success) {
      setUserList(j.data || []);
      if (!creditUserId && j.data?.[0]) setCreditUserId(j.data[0].id);
    }
  }

  async function loadNokos() {
    const j = await adminApi("nokosBalance");
    if (j.success) setNokosBal(Number(j.data?.balance ?? 0));
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const r = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Password salah");
      return;
    }
    sessionStorage.setItem("nok_admin_pw", password);
    setAuthed(true);
    setS(j.data);
    setPresetsText((j.data.presets || []).join(", "));
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setBusy(true);
    setMsg("");
    setErr("");
    const presets = presetsText
      .split(/[,\s]+/)
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    const r = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, ...s, presets }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal simpan");
      return;
    }
    setS(j.data);
    setMsg("Pengaturan tersimpan");
  }

  async function doCredit() {
    setBusy(true);
    setErr("");
    setMsg("");
    const j = await adminApi("assignDeposit", {
      userId: creditUserId,
      amount: creditAmt,
      trx_id: `admin-${Date.now()}`,
    });
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal kredit");
      return;
    }
    setUserList(j.data.users || []);
    setMsg(`Kredit Rp${creditAmt.toLocaleString("id-ID")} berhasil`);
  }

  async function createNokosQris() {
    setBusy(true);
    setErr("");
    setMsg("");
    const j = await adminApi("createNokosDeposit", { amount: nokosAmount });
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal buat deposit Nokos");
      return;
    }
    setNokosQris({
      transaction_id: j.data.transaction_id,
      qris_url: j.data.qris_url,
    });
    setMsg("Scan QRIS untuk isi saldo Nokos (provider)");
  }

  async function checkNokosQris() {
    if (!nokosQris) return;
    setBusy(true);
    const j = await adminApi("checkNokosDeposit", {
      transaction_id: nokosQris.transaction_id,
    });
    setBusy(false);
    if (j.success && j.data?.status === "paid") {
      setMsg("Nokos top-up berhasil");
      setNokosQris(null);
      loadNokos();
    } else {
      setMsg(`Status: ${j.data?.status || j.error || "pending"}`);
    }
  }

  function logout() {
    sessionStorage.removeItem("nok_admin_pw");
    setAuthed(false);
    setPassword("");
  }

  function formatRp(n: number) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(n);
  }

  if (!authed) {
    return (
      <div className="admin-wrap">
        <form className="admin-card" onSubmit={login}>
          <div className="admin-brand">
            <div className="brand-mark">N</div>
            <div>
              <h1>Admin</h1>
              <p>NokStore console</p>
            </div>
          </div>
          <label className="field-label">Password</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password admin"
            autoFocus
          />
          {err && <div className="error-box">{err}</div>}
          <button className="btn btn-primary btn-block" disabled={busy} type="submit">
            {busy ? <span className="spinner" /> : "Masuk"}
          </button>
          <a className="admin-back" href="/">
            ← Kembali ke toko
          </a>
        </form>
      </div>
    );
  }

  return (
    <div className="admin-wrap">
      <div className="admin-card admin-card-wide">
        <div className="admin-head">
          <div>
            <h1>Admin console</h1>
            <p className="admin-sub">User · Nokos · Setting</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>
            Keluar
          </button>
        </div>

        <div className="mode-tabs" data-active={tab === "nokos" ? "termurah" : "negara"} style={{ marginTop: 12 }}>
          <button
            type="button"
            className={`mode-tab ${tab === "users" ? "active" : ""}`}
            onClick={() => setTab("users")}
          >
            👥 User
          </button>
          <button
            type="button"
            className={`mode-tab ${tab === "nokos" ? "active" : ""}`}
            onClick={() => setTab("nokos")}
          >
            ⚡ Nokos
          </button>
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            className={`chip ${tab === "settings" ? "active" : ""}`}
            onClick={() => setTab("settings")}
          >
            ⚙️ Setting toko
          </button>
        </div>

        {err && <div className="error-box">{err}</div>}
        {msg && <div className="admin-ok">{msg}</div>}

        {tab === "users" && (
          <section className="admin-section" style={{ borderTop: 0, marginTop: 0, paddingTop: 0 }}>
            <h2>Akun user</h2>
            <p className="hint" style={{ marginBottom: 12 }}>
              Deposit user masuk ByFast. Setelah paid, saldo akun naik otomatis. Atau kredit manual di bawah.
            </p>

            {userList.length === 0 ? (
              <div className="empty">Belum ada user. Suruh daftar di toko dulu.</div>
            ) : (
              <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
                {userList.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className={`hist-card ${creditUserId === u.id ? "active" : ""}`}
                    style={{
                      borderColor: creditUserId === u.id ? "var(--brand)" : undefined,
                    }}
                    onClick={() => setCreditUserId(u.id)}
                  >
                    <div className="hist-ico">👤</div>
                    <div className="hist-body">
                      <div className="hist-title">{u.username}</div>
                      <div className="hist-sub">{formatRp(u.balance)}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <label className="field-label">Kredit manual ke akun terpilih</label>
            <div className="admin-grid">
              <input
                className="input"
                type="number"
                min={1000}
                step={1000}
                value={creditAmt}
                onChange={(e) => setCreditAmt(Number(e.target.value))}
              />
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !creditUserId}
                onClick={doCredit}
              >
                + Kredit
              </button>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              style={{ marginTop: 10 }}
              onClick={loadUsers}
            >
              Refresh daftar
            </button>
          </section>
        )}

        {tab === "nokos" && (
          <section className="admin-section" style={{ borderTop: 0, marginTop: 0, paddingTop: 0 }}>
            <h2>Provider Nokos</h2>
            <div className="panel" style={{ marginBottom: 12 }}>
              <div className="ticket-label">Saldo Nokos</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 800 }}>
                {nokosBal === null ? "…" : formatRp(nokosBal)}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={loadNokos}>
                Refresh
              </button>
            </div>

            <p className="hint">
              Uang ByFast tidak otomatis ke Nokos. Buat QRIS deposit Nokos, bayar dari withdraw ByFast / e-wallet.
            </p>

            {!nokosQris ? (
              <>
                <label className="field-label">Nominal top up Nokos</label>
                <input
                  className="input"
                  type="number"
                  min={10000}
                  step={5000}
                  value={nokosAmount}
                  onChange={(e) => setNokosAmount(Number(e.target.value))}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  style={{ marginTop: 10 }}
                  disabled={busy}
                  onClick={createNokosQris}
                >
                  {busy ? <span className="spinner" /> : "Buat QRIS Nokos"}
                </button>
              </>
            ) : (
              <>
                <p style={{ textAlign: "center", fontSize: 13, color: "var(--ink-3)" }}>
                  Scan untuk isi Nokos · {nokosQris.transaction_id}
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="qris-img"
                  src={nokosQris.qris_url}
                  alt="QRIS Nokos"
                />
                <div className="row" style={{ marginTop: 10 }}>
                  <button type="button" className="btn btn-primary btn-block" onClick={checkNokosQris}>
                    Cek status
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setNokosQris(null)}>
                    Tutup
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {tab === "settings" && s && (
          <form onSubmit={saveSettings}>
            <section className="admin-section" style={{ borderTop: 0, marginTop: 0, paddingTop: 0 }}>
              <h2>Pengaturan toko</h2>
              <label className="field-label">Nama toko</label>
              <input
                className="input"
                value={s.siteName}
                onChange={(e) => setS({ ...s, siteName: e.target.value })}
              />
              <div className="admin-grid">
                <div>
                  <label className="field-label">Markup %</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={100}
                    value={s.markupPct}
                    onChange={(e) => setS({ ...s, markupPct: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="field-label">Min deposit</label>
                  <input
                    className="input"
                    type="number"
                    value={s.minDeposit}
                    onChange={(e) => setS({ ...s, minDeposit: Number(e.target.value) })}
                  />
                </div>
              </div>
              <label className="field-label">Nominal cepat</label>
              <input
                className="input"
                value={presetsText}
                onChange={(e) => setPresetsText(e.target.value)}
              />
              <label className="field-label">Pengumuman</label>
              <input
                className="input"
                value={s.announcement}
                onChange={(e) => setS({ ...s, announcement: e.target.value })}
              />
              <div className="switch-row">
                <div>
                  <b>Maintenance</b>
                  <small>Nonaktifkan beli</small>
                </div>
                <button
                  type="button"
                  className={`switch ${s.maintenance ? "on" : ""}`}
                  onClick={() => setS({ ...s, maintenance: !s.maintenance })}
                >
                  <i />
                </button>
              </div>
              <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 14 }} disabled={busy}>
                Simpan setting
              </button>
            </section>
          </form>
        )}

        <a className="admin-back" href="/">
          ← Lihat toko
        </a>
      </div>
    </div>
  );
}
