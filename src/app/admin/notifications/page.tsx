"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type Broadcast = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  by: string;
};

function when(iso: string) {
  try {
    return new Date(iso).toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function AdminNotificationsPage() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [list, setList] = useState<Broadcast[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/notifications", { credentials: "include" });
      const j = await r.json();
      if (j.success) setList(j.data || []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setOk("");
    try {
      const r = await fetch("/api/admin/notifications", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body }),
      });
      const j = await r.json();
      if (!j.success) {
        setErr(j.error || "Gagal kirim");
        setBusy(false);
        return;
      }
      setOk("Terkirim. User dengan notifikasi browser aktif akan melihatnya.");
      setTitle("");
      setBody("");
      await load();
    } catch {
      setErr("Koneksi gagal");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell
      title="Kirim notifikasi"
      subtitle="Broadcast ke semua user · sinkron dengan notifikasi browser di toko"
    >
      <div className="ac-card" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, marginBottom: 8 }}>Cara kerja</h2>
        <ol style={{ margin: 0, paddingLeft: 18, color: "var(--ac-muted)", fontSize: 13, lineHeight: 1.6 }}>
          <li>User di toko mengaktifkan <b>Notifikasi browser</b> (profil / pengaturan).</li>
          <li>Saat toko terbuka, client mengecek notifikasi admin setiap beberapa detik.</li>
          <li>Notifikasi baru langsung muncul sebagai notifikasi browser + toast di toko.</li>
        </ol>
      </div>

      {err && <div className="ac-error">{err}</div>}
      {ok && (
        <div className="ac-card" style={{ color: "var(--ac-ok)", marginBottom: 12 }}>
          {ok}
        </div>
      )}

      <form className="ac-card" onSubmit={send}>
        <h2 style={{ fontSize: 16, marginBottom: 12 }}>Tulis pesan</h2>
        <label className="ac-label">Judul</label>
        <input
          className="ac-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Contoh: Promo top-up"
          maxLength={80}
          required
        />
        <label className="ac-label">Isi</label>
        <textarea
          className="ac-input"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Tulis pesan singkat untuk semua user…"
          maxLength={280}
          required
          rows={4}
        />
        <p style={{ fontSize: 12, color: "var(--ac-muted)", marginTop: 8 }}>
          {body.length}/280 karakter
        </p>
        <button className="ac-btn ac-btn-primary" type="submit" disabled={busy} style={{ marginTop: 12 }}>
          {busy ? "Mengirim…" : "Kirim ke semua user"}
        </button>
      </form>

      <div className="ac-card" style={{ marginTop: 16 }}>
        <div className="ac-row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>Riwayat kiriman</h2>
          <button type="button" className="ac-btn ac-btn-ghost ac-btn-sm" onClick={load}>
            Muat ulang
          </button>
        </div>
        {list.length === 0 ? (
          <div className="ac-empty">Belum ada notifikasi</div>
        ) : (
          <table className="ac-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Judul</th>
                <th>Isi</th>
              </tr>
            </thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{when(b.createdAt)}</td>
                  <td>
                    <strong>{b.title}</strong>
                  </td>
                  <td style={{ color: "var(--ac-muted)", fontSize: 13 }}>{b.body}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminShell>
  );
}
