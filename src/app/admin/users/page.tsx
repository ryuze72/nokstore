"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type User = {
  id: string;
  username: string;
  balance: number;
  role: string;
  status: string;
  createdAt?: string;
};

type LedgerEntry = {
  at: string;
  type: "credit" | "debit";
  amount: number;
  balanceAfter: number;
  reason: string;
  ref?: string;
};

type Stats = {
  total: number;
  active: number;
  suspended: number;
  newToday: number;
  new7: number;
  totalBalance: number;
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
  const [stats, setStats] = useState<Stats | null>(null);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [sort, setSort] = useState("created_desc");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [detail, setDetail] = useState<User | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [tab, setTab] = useState<"overview" | "balance" | "security">("overview");

  const [amount, setAmount] = useState(10000);
  const [reason, setReason] = useState("kredit deposit");
  const [newPw, setNewPw] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await fetch("/api/admin/users");
    const j = await r.json();
    if (j.success) {
      setUsers(j.data || []);
      setStats(j.stats || null);
    }
  }

  async function openDetail(u: User) {
    setDetail(u);
    setTab("overview");
    setMsg("");
    setErr("");
    const r = await fetch(`/api/admin/users?id=${encodeURIComponent(u.id)}`);
    const j = await r.json();
    if (j.success) {
      setDetail(j.data.user);
      setLedger(j.data.ledger || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    let list = [...users];
    if (q) {
      const qq = q.toLowerCase();
      list = list.filter(
        (u) => u.username.toLowerCase().includes(qq) || u.id.toLowerCase().includes(qq)
      );
    }
    if (statusFilter) list = list.filter((u) => u.status === statusFilter);
    if (roleFilter) list = list.filter((u) => u.role === roleFilter);
    list.sort((a, b) => {
      if (sort === "balance_desc") return b.balance - a.balance;
      if (sort === "balance_asc") return a.balance - b.balance;
      if (sort === "name") return a.username.localeCompare(b.username);
      // created_desc default
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
    return list;
  }, [users, q, statusFilter, roleFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  async function postAction(body: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    setMsg("");
    const r = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal");
      return null;
    }
    if (j.users) setUsers(j.users);
    else if (j.data?.users) setUsers(j.data.users);
    else await load();
    return j;
  }

  async function credit() {
    if (!detail) return;
    if (!confirm(`Kredit ${rp(amount)} ke ${detail.username}?`)) return;
    const j = await postAction({
      action: "creditUser",
      userId: detail.id,
      amount,
      reason,
      trx_id: `admin-${Date.now()}`,
    });
    if (j) {
      setMsg(`Kredit ${rp(amount)} berhasil`);
      openDetail({ ...detail, balance: j.data?.balance ?? detail.balance });
    }
  }

  async function debit() {
    if (!detail) return;
    if (!confirm(`Debit ${rp(amount)} dari ${detail.username}?`)) return;
    const j = await postAction({
      action: "debitUser",
      userId: detail.id,
      amount,
      reason: reason || "admin_debit",
    });
    if (j) {
      setMsg(`Debit ${rp(amount)} berhasil`);
      openDetail({ ...detail, balance: j.data?.balance ?? detail.balance });
    }
  }

  async function setStatus(userId: string, status: string) {
    if (!confirm(`Ubah status menjadi ${status}?`)) return;
    const j = await postAction({ action: "setStatus", userId, status });
    if (j) {
      setMsg(`Status → ${status}`);
      if (detail?.id === userId) openDetail({ ...detail, status });
    }
  }

  async function resetPw() {
    if (!detail) return;
    if (newPw.length < 4) {
      setErr("Password baru min 4 karakter");
      return;
    }
    if (!confirm(`Reset password ${detail.username}? Sesi user akan di-revoke.`)) return;
    const j = await postAction({
      action: "resetPassword",
      userId: detail.id,
      newPassword: newPw,
    });
    if (j) {
      setMsg("Password di-reset (hash). Sesi lama di-revoke.");
      setNewPw("");
    }
  }

  async function changeRole(role: string) {
    if (!detail) return;
    if (!confirm(`Ubah role ${detail.username} → ${role}?`)) return;
    const j = await postAction({ action: "setRole", userId: detail.id, role });
    if (j) {
      setMsg(`Role → ${role}`);
      openDetail({ ...detail, role });
    }
  }

  async function removeUser() {
    if (!detail) return;
    if (!confirm(`HAPUS permanen user ${detail.username}? Tidak bisa dibatalkan.`)) return;
    const j = await postAction({ action: "deleteUser", userId: detail.id });
    if (j) {
      setMsg("User dihapus");
      setDetail(null);
    }
  }

  function exportCsv() {
    fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "exportCsv" }),
    }).then(async (r) => {
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "users.csv";
      a.click();
    });
  }

  return (
    <AdminShell title="Kelola User" subtitle="Manajemen akun, saldo, status & keamanan">
      {err && <div className="ac-error">{err}</div>}
      {msg && (
        <div className="ac-card" style={{ borderColor: "rgba(52,211,153,.4)", color: "var(--ac-ok)" }}>
          {msg}
        </div>
      )}

      {stats && (
        <div className="ac-grid">
          <div className="ac-stat">
            <div className="lbl">Total user</div>
            <div className="val">{stats.total}</div>
          </div>
          <div className="ac-stat">
            <div className="lbl">Aktif</div>
            <div className="val">{stats.active}</div>
          </div>
          <div className="ac-stat">
            <div className="lbl">Suspended</div>
            <div className="val">{stats.suspended}</div>
          </div>
          <div className="ac-stat">
            <div className="lbl">Baru 7 hari</div>
            <div className="val">{stats.new7}</div>
          </div>
          <div className="ac-stat">
            <div className="lbl">Total saldo user</div>
            <div className="val" style={{ fontSize: 20 }}>
              {rp(stats.totalBalance)}
            </div>
          </div>
          <div className="ac-stat">
            <div className="lbl">Baru hari ini</div>
            <div className="val">{stats.newToday}</div>
          </div>
        </div>
      )}

      <div className="ac-card">
        <div className="ac-row" style={{ marginBottom: 12, justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Daftar user</h2>
          <div className="ac-row">
            <button type="button" className="ac-btn ac-btn-ghost ac-btn-sm" onClick={load}>
              Refresh
            </button>
            <button type="button" className="ac-btn ac-btn-ghost ac-btn-sm" onClick={exportCsv}>
              Export CSV
            </button>
          </div>
        </div>

        <div className="ac-row" style={{ marginBottom: 14 }}>
          <input
            className="ac-input"
            style={{ maxWidth: 200 }}
            placeholder="Cari ID / username"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <select
            className="ac-input"
            style={{ maxWidth: 140 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua status</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="BANNED">BANNED</option>
          </select>
          <select
            className="ac-input"
            style={{ maxWidth: 140 }}
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua role</option>
            <option value="user">user</option>
            <option value="support">support</option>
            <option value="finance">finance</option>
            <option value="admin">admin</option>
          </select>
          <select
            className="ac-input"
            style={{ maxWidth: 160 }}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="created_desc">Terbaru</option>
            <option value="balance_desc">Saldo ↓</option>
            <option value="balance_asc">Saldo ↑</option>
            <option value="name">Nama A–Z</option>
          </select>
        </div>

        {pageRows.length === 0 ? (
          <div className="ac-empty">Belum ada user</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ac-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Saldo</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Registrasi</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.username}</strong>
                      <div style={{ fontSize: 11, color: "var(--ac-muted)" }}>{u.id}</div>
                    </td>
                    <td>{rp(u.balance)}</td>
                    <td>
                      <span className="ac-badge">{u.role}</span>
                    </td>
                    <td>
                      <span
                        className={`ac-badge ${
                          u.status === "ACTIVE" ? "ok" : u.status === "SUSPENDED" ? "warn" : "bad"
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 12, color: "var(--ac-muted)" }}>
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString("id-ID") : "—"}
                    </td>
                    <td>
                      <div className="ac-row">
                        <button
                          type="button"
                          className="ac-btn ac-btn-sm ac-btn-primary"
                          onClick={() => openDetail(u)}
                        >
                          Detail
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

        <div className="ac-row" style={{ marginTop: 14, justifyContent: "space-between" }}>
          <span style={{ fontSize: 12, color: "var(--ac-muted)" }}>
            {filtered.length} user · halaman {page}/{totalPages}
          </span>
          <div className="ac-row">
            <button
              type="button"
              className="ac-btn ac-btn-sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              ‹ Prev
            </button>
            <button
              type="button"
              className="ac-btn ac-btn-sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next ›
            </button>
          </div>
        </div>
      </div>

      {detail && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(15,23,42,.45)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            padding: 12,
          }}
          onClick={() => setDetail(null)}
        >
          <div
            className="ac-card"
            style={{ maxWidth: 520, width: "100%", maxHeight: "90vh", overflow: "auto", margin: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ac-row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
              <div>
                <h2 style={{ margin: 0 }}>{detail.username}</h2>
                <div style={{ fontSize: 12, color: "var(--ac-muted)" }}>{detail.id}</div>
              </div>
              <button type="button" className="ac-btn ac-btn-sm" onClick={() => setDetail(null)}>
                Tutup
              </button>
            </div>

            <div className="ac-row" style={{ marginBottom: 14 }}>
              {(["overview", "balance", "security"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`ac-btn ac-btn-sm ${tab === t ? "ac-btn-primary" : ""}`}
                  onClick={() => setTab(t)}
                >
                  {t === "overview" ? "Overview" : t === "balance" ? "Saldo" : "Keamanan"}
                </button>
              ))}
            </div>

            {tab === "overview" && (
              <div style={{ display: "grid", gap: 10, fontSize: 14 }}>
                <div>
                  <strong>Saldo:</strong> {rp(detail.balance)}
                </div>
                <div>
                  <strong>Status:</strong> {detail.status}
                </div>
                <div>
                  <strong>Role:</strong> {detail.role}
                </div>
                <div>
                  <strong>Registrasi:</strong>{" "}
                  {detail.createdAt
                    ? new Date(detail.createdAt).toLocaleString("id-ID")
                    : "—"}
                </div>
                <div className="ac-row" style={{ marginTop: 8 }}>
                  {detail.status === "ACTIVE" ? (
                    <button
                      type="button"
                      className="ac-btn ac-btn-sm ac-btn-danger"
                      onClick={() => setStatus(detail.id, "SUSPENDED")}
                    >
                      Suspend
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ac-btn ac-btn-sm"
                      onClick={() => setStatus(detail.id, "ACTIVE")}
                    >
                      Aktifkan
                    </button>
                  )}
                  <button
                    type="button"
                    className="ac-btn ac-btn-sm ac-btn-danger"
                    onClick={removeUser}
                  >
                    Hapus user
                  </button>
                </div>
              </div>
            )}

            {tab === "balance" && (
              <div>
                <p style={{ fontSize: 13, color: "var(--ac-muted)" }}>
                  Saldo saat ini: <strong>{rp(detail.balance)}</strong>
                </p>
                <label className="ac-label">Nominal</label>
                <input
                  className="ac-input"
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                />
                <label className="ac-label">Alasan</label>
                <input
                  className="ac-input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <div className="ac-row" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="ac-btn ac-btn-primary"
                    disabled={busy}
                    onClick={credit}
                  >
                    + Kredit
                  </button>
                  <button type="button" className="ac-btn" disabled={busy} onClick={debit}>
                    − Debit
                  </button>
                </div>
                <h2 style={{ marginTop: 20 }}>Ledger</h2>
                {ledger.length === 0 ? (
                  <div className="ac-empty">Belum ada riwayat saldo</div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table className="ac-table">
                      <thead>
                        <tr>
                          <th>Waktu</th>
                          <th>Tipe</th>
                          <th>Amount</th>
                          <th>Setelah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledger.map((l, i) => (
                          <tr key={i}>
                            <td style={{ fontSize: 11 }}>
                              {new Date(l.at).toLocaleString("id-ID")}
                            </td>
                            <td>
                              <span className={`ac-badge ${l.type === "credit" ? "ok" : "warn"}`}>
                                {l.type}
                              </span>
                            </td>
                            <td>{rp(l.amount)}</td>
                            <td>{rp(l.balanceAfter)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === "security" && (
              <div>
                <p style={{ fontSize: 13, color: "var(--ac-muted)" }}>
                  Password disimpan hash. Admin hanya bisa reset — tidak melihat password lama.
                </p>
                <label className="ac-label">Password baru</label>
                <input
                  className="ac-input"
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="min 4 karakter"
                />
                <button
                  type="button"
                  className="ac-btn ac-btn-primary"
                  style={{ marginTop: 12 }}
                  disabled={busy}
                  onClick={resetPw}
                >
                  Reset password
                </button>
                <h2 style={{ marginTop: 20 }}>Role</h2>
                <div className="ac-row">
                  {["user", "support", "finance", "admin"].map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`ac-btn ac-btn-sm ${detail.role === r ? "ac-btn-primary" : ""}`}
                      onClick={() => changeRole(r)}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
