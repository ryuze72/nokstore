"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type User = {
  id: string;
  username: string;
  balance: number;
  role: string;
  status: string;
  createdAt?: string;
};

type RedisSnap = {
  success: boolean;
  configured?: boolean;
  connected?: boolean;
  latencyMs?: number;
  url?: string | null;
  userCount?: number;
  totalBalance?: number;
  users?: User[];
  index?: string[];
  keys?: { key: string; type: string }[];
  error?: string;
  at?: string;
};

function rp(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function AdminRedisPage() {
  const [data, setData] = useState<RedisSnap | null>(null);
  const [live, setLive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/redis", { cache: "no-store" });
      const j = (await r.json()) as RedisSnap;
      setData(j);
      setErr(j.success ? "" : j.error || "Gagal baca Redis");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "network error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!live) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [live, load]);

  const users = data?.users || [];
  const keys = data?.keys || [];
  const connected = Boolean(data?.connected);

  return (
    <AdminShell
      title="Redis Live"
      subtitle="Data user sinkron langsung ke Upstash Redis"
    >
      {/* Toolbar */}
      <div className="ac-card redis-toolbar">
        <div className="redis-toolbar-left">
          <span className={`redis-dot ${connected ? "on" : "off"}`} />
          <div>
            <div className="redis-status-title">
              {connected ? "Terhubung" : data?.configured ? "Error" : "Belum di-set"}
            </div>
            <div className="redis-status-sub">
              {data?.at
                ? `Update ${new Date(data.at).toLocaleTimeString("id-ID")}`
                : loading
                  ? "Memuat…"
                  : "—"}
              {typeof data?.latencyMs === "number" ? ` · ${data.latencyMs} ms` : ""}
            </div>
          </div>
        </div>
        <div className="redis-toolbar-actions">
          <button type="button" className="ac-btn ac-btn-sm" onClick={load} disabled={loading}>
            Refresh
          </button>
          <button
            type="button"
            className={`ac-btn ac-btn-sm ${live ? "ac-btn-primary" : ""}`}
            onClick={() => setLive((v) => !v)}
          >
            {live ? "Live 3s" : "Live off"}
          </button>
        </div>
      </div>

      {err && <div className="ac-error">{err}</div>}

      {/* Stats */}
      <div className="redis-stats">
        <div className="ac-card redis-stat">
          <div className="redis-stat-label">Status</div>
          <div className={`redis-stat-value ${connected ? "ok" : "bad"}`}>
            {connected ? "Online" : "Offline"}
          </div>
        </div>
        <div className="ac-card redis-stat">
          <div className="redis-stat-label">Jumlah user</div>
          <div className="redis-stat-value">{data?.userCount ?? "—"}</div>
        </div>
        <div className="ac-card redis-stat">
          <div className="redis-stat-label">Total saldo</div>
          <div className="redis-stat-value">
            {typeof data?.totalBalance === "number" ? rp(data.totalBalance) : "—"}
          </div>
        </div>
        <div className="ac-card redis-stat">
          <div className="redis-stat-label">Endpoint</div>
          <div className="redis-stat-endpoint">
            {data?.url ? data.url.replace(/^https?:\/\//, "") : "—"}
          </div>
        </div>
      </div>

      {/* Users table */}
      <div className="ac-card">
        <div className="redis-section-head">
          <h2>User di Redis</h2>
          <span className="ac-badge ok">{users.length} akun</span>
        </div>
        {users.length === 0 ? (
          <div className="ac-empty">
            Belum ada user. Daftar di toko — data muncul di sini otomatis.
          </div>
        ) : (
          <div className="ac-table-wrap">
            <table className="ac-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Saldo</th>
                  <th>Status</th>
                  <th>Role</th>
                  <th>Dibuat</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="redis-user-cell">
                        <strong>{u.username}</strong>
                        <span>user:{u.id}</span>
                      </div>
                    </td>
                    <td className="redis-balance">{rp(u.balance)}</td>
                    <td>
                      <span
                        className={`ac-badge ${
                          u.status === "ACTIVE"
                            ? "ok"
                            : u.status === "SUSPENDED"
                              ? "warn"
                              : "bad"
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td>{u.role}</td>
                    <td className="redis-muted">
                      {u.createdAt
                        ? new Date(u.createdAt).toLocaleString("id-ID")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Keys */}
      <div className="ac-card">
        <div className="redis-section-head">
          <h2>Keys Redis</h2>
          <span className="ac-badge">{keys.length}</span>
        </div>
        {keys.length === 0 ? (
          <div className="ac-empty">Belum ada key</div>
        ) : (
          <div className="redis-keys">
            {keys.map((k) => (
              <div key={k.key} className="redis-key-row">
                <code>{k.key}</code>
                <span className="ac-badge">{k.type}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
