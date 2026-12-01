"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type BonusTier = { min: number; bonusPct?: number; bonus?: number };

type Settings = {
  siteName: string;
  markupPct: number;
  minDeposit: number;
  maxDeposit: number;
  presets: number[];
  announcement: string;
  maintenance: boolean;
  depositNote: string;
  waCs: string;
  bonusTiers: BonusTier[];
  referralEnabled: boolean;
  referralBonusPct: number;
  defaultServer: "s1" | "s2";
  prioForceOpen?: boolean;
  prioForceClose?: boolean;
  prioFridayOpen?: boolean;
};

function tiersToText(tiers: BonusTier[]): string {
  return (tiers || [])
    .map((t) =>
      t.bonusPct != null && t.bonusPct > 0
        ? `${t.min},${t.bonusPct}%`
        : `${t.min},Rp${t.bonus || 0}`
    )
    .join("\n");
}

export default function AdminSettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [presetsText, setPresetsText] = useState("");
  const [tiersText, setTiersText] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/settings");
      const j = await r.json();
      if (j.success) {
        setS({
          ...j.data,
          prioForceOpen: !!j.data.prioForceOpen,
          prioForceClose: !!j.data.prioForceClose,
          prioFridayOpen: j.data.prioFridayOpen !== false,
        });
        setPresetsText((j.data.presets || []).join(", "));
        setTiersText(tiersToText(j.data.bonusTiers || []));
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

    const r = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        ...s,
        presets,
        bonusTiersText: tiersText,
        prioForceOpen: !!s.prioForceOpen,
        prioForceClose: !!s.prioForceClose,
        prioFridayOpen: s.prioFridayOpen !== false,
      }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal simpan");
      return;
    }
    setS({
      ...j.data,
      prioForceOpen: !!j.data.prioForceOpen,
      prioForceClose: !!j.data.prioForceClose,
      prioFridayOpen: j.data.prioFridayOpen !== false,
    });
    setTiersText(tiersToText(j.data.bonusTiers || []));
    setMsg("Tersimpan");
  }

  if (!s)
    return (
      <AdminShell title="Pengaturan">
        <div className="ac-empty">Memuat…</div>
      </AdminShell>
    );

  return (
    <AdminShell title="Pengaturan" subtitle="Toko, deposit, bonus, CS, referral, Prioritas">
      {err && <div className="ac-error">{err}</div>}
      {msg && (
        <div className="ac-card" style={{ color: "var(--ac-ok)" }}>
          {msg}
        </div>
      )}

      <form className="ac-card" onSubmit={save}>
        <h2 style={{ marginBottom: 12, fontSize: 16 }}>Umum</h2>
        <label className="ac-label">Nama toko</label>
        <input
          className="ac-input"
          value={s.siteName}
          onChange={(e) => setS({ ...s, siteName: e.target.value })}
        />
        <label className="ac-label">Markup % (fee QRIS / harga)</label>
        <input
          className="ac-input"
          type="number"
          value={s.markupPct}
          onChange={(e) => setS({ ...s, markupPct: Number(e.target.value) })}
        />
        <label className="ac-label">Server default</label>
        <select
          className="ac-input"
          value={s.defaultServer || "s2"}
          onChange={(e) =>
            setS({ ...s, defaultServer: e.target.value as "s1" | "s2" })
          }
        >
          <option value="s2">Plus (s2)</option>
          <option value="s1">Express (s1)</option>
        </select>
        <label className="ac-label">Pengumuman (banner toko)</label>
        <input
          className="ac-input"
          value={s.announcement}
          onChange={(e) => setS({ ...s, announcement: e.target.value })}
          placeholder="Opsional"
        />
        <label
          className="ac-label"
          style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 16 }}
        >
          <input
            type="checkbox"
            checked={s.maintenance}
            onChange={(e) => setS({ ...s, maintenance: e.target.checked })}
          />
          Mode maintenance
        </label>
      </form>

      <form className="ac-card" onSubmit={save} style={{ marginTop: 16 }}>
        <h2 style={{ marginBottom: 12, fontSize: 16 }}>Provider Prioritas Noko</h2>
        <p style={{ fontSize: 13, color: "var(--ac-muted)", marginBottom: 12 }}>
          Kontrol buka/tutup provider s3. <b>Paksa tutup</b> menang atas semuanya.
          Tanpa paksa, bisa dibuka lewat deposit Rp100.000 atau otomatis setiap Jumat (WIB).
        </p>

        <label
          className="ac-label"
          style={{ display: "flex", gap: 8, alignItems: "center" }}
        >
          <input
            type="checkbox"
            checked={!!s.prioForceOpen}
            onChange={(e) =>
              setS({
                ...s,
                prioForceOpen: e.target.checked,
                prioForceClose: e.target.checked ? false : s.prioForceClose,
              })
            }
          />
          Paksa buka sekarang (semua user)
        </label>

        <label
          className="ac-label"
          style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}
        >
          <input
            type="checkbox"
            checked={!!s.prioForceClose}
            onChange={(e) =>
              setS({
                ...s,
                prioForceClose: e.target.checked,
                prioForceOpen: e.target.checked ? false : s.prioForceOpen,
              })
            }
          />
          Paksa tutup (kunci semua, termasuk Jumat)
        </label>

        <label
          className="ac-label"
          style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}
        >
          <input
            type="checkbox"
            checked={s.prioFridayOpen !== false}
            onChange={(e) => setS({ ...s, prioFridayOpen: e.target.checked })}
          />
          Buka otomatis setiap hari Jumat (WIB)
        </label>

        <p style={{ fontSize: 12, color: "var(--ac-muted)", marginTop: 10 }}>
          Status saat ini:{" "}
          {s.prioForceClose
            ? "🔒 Ditutup paksa"
            : s.prioForceOpen
              ? "🟢 Dibuka paksa"
              : s.prioFridayOpen !== false
                ? "📅 Auto Jumat + deposit"
                : "💰 Hanya lewat deposit"}
        </p>
      </form>

      <form className="ac-card" onSubmit={save} style={{ marginTop: 16 }}>
        <h2 style={{ marginBottom: 12, fontSize: 16 }}>Deposit & QRIS</h2>
        <label className="ac-label">Min deposit</label>
        <input
          className="ac-input"
          type="number"
          value={s.minDeposit}
          onChange={(e) => setS({ ...s, minDeposit: Number(e.target.value) })}
        />
        <label className="ac-label">Max deposit</label>
        <input
          className="ac-input"
          type="number"
          value={s.maxDeposit}
          onChange={(e) => setS({ ...s, maxDeposit: Number(e.target.value) })}
        />
        <label className="ac-label">Preset nominal (pisah koma)</label>
        <input
          className="ac-input"
          value={presetsText}
          onChange={(e) => setPresetsText(e.target.value)}
        />
        <label className="ac-label">Catatan deposit</label>
        <input
          className="ac-input"
          value={s.depositNote}
          onChange={(e) => setS({ ...s, depositNote: e.target.value })}
        />
      </form>

      <form className="ac-card" onSubmit={save} style={{ marginTop: 16 }}>
        <h2 style={{ marginBottom: 12, fontSize: 16 }}>Bonus top-up</h2>
        <p style={{ fontSize: 13, color: "var(--ac-muted)", marginBottom: 10 }}>
          Satu baris per tier: <code>min,persen%</code> atau <code>min,Rpnominal</code>.
          Contoh: <code>50000,2%</code> · <code>100000,3%</code> · <code>200000,Rp10000</code>
        </p>
        <label className="ac-label">Tier bonus</label>
        <textarea
          className="ac-input"
          rows={5}
          value={tiersText}
          onChange={(e) => setTiersText(e.target.value)}
          style={{ fontFamily: "ui-monospace, monospace", minHeight: 110 }}
        />
        <p style={{ fontSize: 12, color: "var(--ac-muted)", marginTop: 8 }}>
          Saat QRIS lunas, saldo user = nominal + bonus tier tertinggi yang lolos.
        </p>
      </form>

      <form className="ac-card" onSubmit={save} style={{ marginTop: 16 }}>
        <h2 style={{ marginBottom: 12, fontSize: 16 }}>Customer service & referral</h2>
        <label className="ac-label">Nomor WA CS (62…)</label>
        <input
          className="ac-input"
          value={s.waCs || ""}
          onChange={(e) => setS({ ...s, waCs: e.target.value })}
          placeholder="62812xxxxxxxx"
        />
        <p style={{ fontSize: 12, color: "var(--ac-muted)", margin: "6px 0 12px" }}>
          Tombol CS di toko membuka WhatsApp ke nomor ini.
        </p>
        <label
          className="ac-label"
          style={{ display: "flex", gap: 8, alignItems: "center" }}
        >
          <input
            type="checkbox"
            checked={!!s.referralEnabled}
            onChange={(e) => setS({ ...s, referralEnabled: e.target.checked })}
          />
          Aktifkan kode referral (tampil di profil user)
        </label>
        <label className="ac-label">Bonus referral % (ke referrer saat top-up)</label>
        <input
          className="ac-input"
          type="number"
          min={0}
          max={50}
          value={s.referralBonusPct ?? 0}
          onChange={(e) =>
            setS({ ...s, referralBonusPct: Number(e.target.value) })
          }
        />
        <p style={{ fontSize: 12, color: "var(--ac-muted)", marginTop: 6 }}>
          Saat ini kode referral = username. Bonus otomatis referrer bisa diaktifkan
          bertahap (data referred_by di user store).
        </p>
      </form>

      <div className="ac-card" style={{ marginTop: 16 }}>
        <button
          className="ac-btn ac-btn-primary"
          type="button"
          disabled={busy}
          onClick={(e) => save(e as unknown as React.FormEvent)}
        >
          {busy ? "Menyimpan…" : "Simpan semua pengaturan"}
        </button>
      </div>

      <div className="ac-card" style={{ marginTop: 16 }}>
        <h2>Secrets (env only)</h2>
        <p style={{ fontSize: 13, color: "var(--ac-muted)" }}>
          API key Nokos, token ByFast, ADMIN_PASSWORD, ADMIN_SESSION_SECRET, Redis
          hanya di Vercel Environment Variables — tidak ditampilkan di UI.
        </p>
      </div>
    </AdminShell>
  );
}
