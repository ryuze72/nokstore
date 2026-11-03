"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type User = {
  id: string;
  username: string;
  balance: number;
  role: string;
  status: string;
  createdAt?: string;
};

function rp(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState("");
  const [amount, setAmount] = useState(10000);
  const [reason, setReason] = useState("kredit deposit");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await fetch("/api/admin/users");
    const j = await r.json();
    if (j.success) {
      setUsers(j.data || []);
      if (!selected && j.data?.[0]) setSelected(j.data[0].id);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function credit() {
    setBusy(true);
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "creditUser",
        userId: selected,
        amount,
        reason,
        trx_id: `admin-${Date.now()}`,
      }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal");
      return;
    }
    setMsg(`Kredit ${rp(amount)} berhasil`);
    setUsers(j.data.users || []);
  }

  async function setStatus(userId: string, status: string) {
    const r = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "setStatus", userId, status }),
    });
    const j = await r.json();
    if (j.success) setUsers(j.users || []);
  }

  const filtered = users.filter((u) =>
    !q ? true : u.username.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <AdminShell title="User" subtitle="Kelola akun & saldo manual setelah deposit ByFast">
      {err && <div className="ac-error">{err}</div>}
      {msg && (
        <div className="ac-card" style={{ borderColor: "rgba(52,211,153,.4)", color: "var(--ac-ok)" }}>
          {msg}
        </div>
      )}

      <div className="ac-card">
        <h2>Kredit manual</h2>
        <p style={{ fontSize: 13, color: "var(--ac-muted)", marginBottom: 12 }}>
          Setelah user bayar di ByFast, pilih akun lalu tambah saldo di sini.
        </p>
        <div className="ac-row">
          <select
            className="ac-input"
            style={{ maxWidth: 220 }}
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.username} · {rp(u.balance)}
              </option>
            ))}
          </select>
          <input
            className="ac-input"
            style={{ maxWidth: 140 }}
            type="number"
            min={1000}
            step={1000}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
          <input
            className="ac-input"
            style={{ maxWidth: 200 }}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Alasan"
          />
          <button type="button" className="ac-btn ac-btn-primary" style={{ width: "auto", marginTop: 0 }} disabled={busy || !selected} onClick={credit}>
            + Kredit
          </button>
        </div>
      </div>

      <div className="ac-card">
        <div className="ac-row" style={{ marginBottom: 12, justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Daftar user</h2>
          <input
            className="ac-input"
            style={{ maxWidth: 220 }}
            placeholder="Cari username"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {filtered.length === 0 ? (
          <div className="ac-empty">Belum ada user</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ac-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Saldo</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.username}</strong>
                      <div style={{ fontSize: 11, color: "var(--ac-muted)" }}>{u.id}</div>
                    </td>
                    <td>{rp(u.balance)}</td>
                    <td>
                      <span
                        className={`ac-badge ${
                          u.status === "ACTIVE" ? "ok" : u.status === "SUSPENDED" ? "warn" : "bad"
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td>
                      <div className="ac-row">
                        <button type="button" className="ac-btn ac-btn-sm" onClick={() => setSelected(u.id)}>
                          Pilih
                        </button>
                        {u.status === "ACTIVE" ? (
                          <button
                            type="button"
                            className="ac-btn ac-btn-sm ac-btn-danger"
                            onClick={() => setStatus(u.id, "SUSPENDED")}
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="ac-btn ac-btn-sm"
                            onClick={() => setStatus(u.id, "ACTIVE")}
                          >
                            Aktifkan
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
