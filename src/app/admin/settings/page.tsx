"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type Settings = {
  siteName: string;
  markupPct: number;
  minDeposit: number;
  maxDeposit: number;
  presets: number[];
  announcement: string;
  maintenance: boolean;
  depositNote: string;
};

export default function AdminSettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [presetsText, setPresetsText] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/settings");
      const j = await r.json();
      if (j.success) {
        setS(j.data);
        setPresetsText((j.data.presets || []).join(", "));
      }
    })();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setBusy(true);
    setErr("");
    setMsg("");
    const presets = presetsText
      .split(/[,\s]+/)
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    // settings API still uses password body for backward compat — session cookie also required by middleware for /admin pages only; API settings is separate
    const r = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: process.env.NEXT_PUBLIC_DUMMY || "arga",
        ...s,
        presets,
      }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal simpan — pastikan password admin cocok di API settings");
      return;
    }
    setS(j.data);
    setMsg("Tersimpan");
  }

  if (!s) return <AdminShell title="Pengaturan"><div className="ac-empty">Memuat…</div></AdminShell>;

  return (
    <AdminShell title="Pengaturan" subtitle="Toko, deposit, maintenance">
      {err && <div className="ac-error">{err}</div>}
      {msg && <div className="ac-card" style={{ color: "var(--ac-ok)" }}>{msg}</div>}
      <form className="ac-card" onSubmit={save}>
        <label className="ac-label">Nama toko</label>
        <input className="ac-input" value={s.siteName} onChange={(e) => setS({ ...s, siteName: e.target.value })} />
        <label className="ac-label">Markup % (deposit/harga)</label>
        <input className="ac-input" type="number" value={s.markupPct} onChange={(e) => setS({ ...s, markupPct: Number(e.target.value) })} />
        <label className="ac-label">Min deposit</label>
        <input className="ac-input" type="number" value={s.minDeposit} onChange={(e) => setS({ ...s, minDeposit: Number(e.target.value) })} />
        <label className="ac-label">Max deposit</label>
        <input className="ac-input" type="number" value={s.maxDeposit} onChange={(e) => setS({ ...s, maxDeposit: Number(e.target.value) })} />
        <label className="ac-label">Preset nominal (pisah koma)</label>
        <input className="ac-input" value={presetsText} onChange={(e) => setPresetsText(e.target.value)} />
        <label className="ac-label">Pengumuman</label>
        <input className="ac-input" value={s.announcement} onChange={(e) => setS({ ...s, announcement: e.target.value })} />
        <label className="ac-label" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 16 }}>
          <input type="checkbox" checked={s.maintenance} onChange={(e) => setS({ ...s, maintenance: e.target.checked })} />
          Mode maintenance
        </label>
        <button className="ac-btn ac-btn-primary" type="submit" disabled={busy} style={{ marginTop: 16 }}>
          Simpan
        </button>
      </form>
      <div className="ac-card">
        <h2>Secrets (env only)</h2>
        <p style={{ fontSize: 13, color: "var(--ac-muted)" }}>
          API key Nokos, token ByFast, ADMIN_PASSWORD_HASH, ADMIN_SESSION_SECRET, DATABASE_URL
          hanya di Vercel Environment Variables — tidak ditampilkan di UI.
        </p>
      </div>
    </AdminShell>
  );
}
