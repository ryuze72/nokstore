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

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [s, setS] = useState<Settings | null>(null);
  const [presetsText, setPresetsText] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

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
    (async () => {
      const r = await fetch("/api/settings", { cache: "no-store" });
      const j = await r.json();
      if (j.success) {
        setS(j.data);
        setPresetsText((j.data.presets || []).join(", "));
      }
    })();
  }, [authed]);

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

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setBusy(true);
    setMsg("");
    setErr("");
    const pw = password || sessionStorage.getItem("nok_admin_pw") || "";
    const presets = presetsText
      .split(/[,\s]+/)
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const r = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw, ...s, presets }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal simpan");
      if (r.status === 401) {
        sessionStorage.removeItem("nok_admin_pw");
        setAuthed(false);
      }
      return;
    }
    setS(j.data);
    setPresetsText((j.data.presets || []).join(", "));
    setMsg("Tersimpan. Refresh toko untuk melihat perubahan.");
  }

  function logout() {
    sessionStorage.removeItem("nok_admin_pw");
    setAuthed(false);
    setPassword("");
  }

  if (!authed) {
    return (
      <div className="admin-wrap">
        <form className="admin-card" onSubmit={login}>
          <div className="admin-brand">
            <div className="brand-mark">N</div>
            <div>
              <h1>Admin</h1>
              <p>NokStore panel</p>
            </div>
          </div>
          <label className="field-label">Password</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan password"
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

  if (!s) {
    return (
      <div className="admin-wrap">
        <div className="admin-card" style={{ textAlign: "center" }}>
          <span className="spinner" style={{ width: 24, height: 24 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="admin-wrap">
      <form className="admin-card admin-card-wide" onSubmit={save}>
        <div className="admin-head">
          <div>
            <h1>Pengaturan</h1>
            <p className="admin-sub">Toko · deposit · tampilan</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>
            Keluar
          </button>
        </div>

        <section className="admin-section">
          <h2>Umum</h2>
          <div className="admin-grid">
            <div>
              <label className="field-label">Nama toko</label>
              <input
                className="input"
                value={s.siteName}
                onChange={(e) => setS({ ...s, siteName: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Server default</label>
              <select
                className="input"
                value={s.defaultServer}
                onChange={(e) =>
                  setS({ ...s, defaultServer: e.target.value === "s1" ? "s1" : "s2" })
                }
              >
                <option value="s2">s2 · Plus (hemat)</option>
                <option value="s1">s1 · Express</option>
              </select>
            </div>
          </div>
          <label className="field-label">Pengumuman banner</label>
          <input
            className="input"
            value={s.announcement}
            onChange={(e) => setS({ ...s, announcement: e.target.value })}
            placeholder="Opsional — tampil di beranda"
          />
        </section>

        <section className="admin-section">
          <h2>Deposit & markup</h2>
          <div className="admin-grid">
            <div>
              <label className="field-label">Markup (%)</label>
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
                min={1000}
                step={1000}
                value={s.minDeposit}
                onChange={(e) => setS({ ...s, minDeposit: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="field-label">Max deposit</label>
              <input
                className="input"
                type="number"
                min={1000}
                step={1000}
                value={s.maxDeposit}
                onChange={(e) => setS({ ...s, maxDeposit: Number(e.target.value) })}
              />
            </div>
          </div>
          <label className="field-label">Nominal cepat (pisah koma)</label>
          <input
            className="input"
            value={presetsText}
            onChange={(e) => setPresetsText(e.target.value)}
            placeholder="1000, 5000, 10000, 50000"
          />
          <label className="field-label">Catatan top-up</label>
          <input
            className="input"
            value={s.depositNote}
            onChange={(e) => setS({ ...s, depositNote: e.target.value })}
          />
          <p className="hint">Fee gateway diatur di dashboard ByFast. Markup toko opsional (0 = mati).</p>
        </section>

        <div className="switch-row">
          <div>
            <b>Mode maintenance</b>
            <small>Nonaktifkan tombol beli sementara</small>
          </div>
          <button
            type="button"
            className={`switch ${s.maintenance ? "on" : ""}`}
            onClick={() => setS({ ...s, maintenance: !s.maintenance })}
            aria-label="Toggle maintenance"
          >
            <i />
          </button>
        </div>

        {err && <div className="error-box">{err}</div>}
        {msg && <div className="admin-ok">{msg}</div>}

        <div className="admin-actions">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? <span className="spinner" /> : "Simpan perubahan"}
          </button>
          <a className="btn btn-ghost" href="/">
            Lihat toko
          </a>
        </div>
      </form>
    </div>
  );
}
