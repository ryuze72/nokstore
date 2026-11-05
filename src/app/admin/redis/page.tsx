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

  return (
    <AdminShell
      title="Redis Live"
      subtitle="Sinkron langsung ke Upstash — data user permanen"
    >
      <div className="ac-row" style={{ marginBottom: 16, gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="ac-btn ac-btn-sm" onClick={load} disabled={loading}>
          ↻ Refresh
        </button>
        <button
          type="button"
          className={`ac-btn ac-btn-sm ${live ? "ac-btn-primary" : ""}`}
          onClick={() => setLive((v) => !v)}
        >
          {live ? "● Live ON (3s)" : "○ Live OFF"}
        </button>
        {data?.at && (
          <span style={{ fontSize: 12, color: "var(--ac-muted)" }}>
            Update: {new Date(data.at).toLocaleTimeString("id-ID")}
            {typeof data.latencyMs === "number" ? ` · ${data.latencyMs} ms` : ""}
          </span>
        )}
      </div>

      {err && <div className="ac-error">{err}</div>}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div className="ac-card" style={{ margin: 0 }}>
          <div style={{ fontSize: 12, color: "var(--ac-muted)" }}>Status</div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
            {data?.connected ? (
              <span style={{ color: "var(--ac-ok)" }}>Connected</span>
            ) : data?.configured ? (
              <span style={{ color: "var(--ac-bad)" }}>Error</span>
            ) : (
              <span style={{ color: "var(--ac-warn)" }}>Belum di-set</span>
            )}
          </div>
        </div>
        <div className="ac-card" style={{ margin: 0 }}>
          <div style={{ fontSize: 12, color: "var(--ac-muted)" }}>Jumlah user</div>
          <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
            {data?.userCount ?? "—"}
          </div>
        </div>
        <div className="ac-card" style={{ margin: 0 }}>
          <div style={{ fontSize: 12, color: "var(--ac-muted)" }}>Total saldo</div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
            {typeof data?.totalBalance === "number" ? rp(data.totalBalance) : "—"}
          </div>
        </div>
        <div className="ac-card" style={{ margin: 0 }}>
          <div style={{ fontSize: 12, color: "var(--ac-muted)" }}>Endpoint</div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              marginTop: 6,
              wordBreak: "break-all",
              color: "var(--ac-muted)",
            }}
          >
            {data?.url ? data.url.replace(/^https?:\/\//, "") : "—"}
          </div>
        </div>
      </div>

      <div className="ac-card">
        <h2 style={{ marginTop: 0 }}>User di Redis</h2>
        {users.length === 0 ? (
          <div className="ac-empty">
            Belum ada user. Coba daftar di toko — data akan muncul di sini otomatis.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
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
                      <strong>{u.username}</strong>
                      <div style={{ fontSize: 11, color: "var(--ac-muted)" }}>
                        key: user:{u.id}
                      </div>
                    </td>
                    <td>{rp(u.balance)}</td>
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
                    <td style={{ fontSize: 12, color: "var(--ac-muted)" }}>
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

      <div className="ac-card">
        <h2 style={{ marginTop: 0 }}>Keys Redis</h2>
        {(data?.keys || []).length === 0 ? (
          <div className="ac-empty">Belum ada key</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ac-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Tipe</th>
                </tr>
              </thead>
              <tbody>
                {(data?.keys || []).map((k) => (
                  <tr key={k.key}>
                    <td>
                      <code style={{ fontSize: 13 }}>{k.key}</code>
                    </td>
                    <td>{k.type}</td>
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
