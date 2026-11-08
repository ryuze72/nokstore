"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type Check = {
  name: string;
  status: "operational" | "degraded" | "outage" | "unknown";
  latencyMs?: number;
  detail?: string;
};

export default function SystemStatusPage() {
  const [checks, setChecks] = useState<Check[]>([]);
  const [at, setAt] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const out: Check[] = [];
    const t0 = Date.now();

    try {
      const r = await fetch("/api/firebase-ping");
      const j = await r.json();
      const ms = Date.now() - t0;
      out.push({
        name: "Website / API",
        status: r.ok ? "operational" : "outage",
        latencyMs: ms,
      });
      out.push({
        name: "Redis (Upstash)",
        status: j.redis?.ok ? "operational" : j.redis?.configured ? "outage" : "unknown",
        detail: j.redis?.error || undefined,
      });
      out.push({
        name: "Firebase",
        status: j.firebase?.ok
          ? "operational"
          : j.firebase?.configured
            ? "outage"
            : "unknown",
        detail: j.firebase?.error || "tidak dipakai (Redis OK)",
      });
    } catch (e) {
      out.push({
        name: "Website / API",
        status: "outage",
        detail: e instanceof Error ? e.message : "error",
      });
    }

    try {
      const t1 = Date.now();
      const r = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "nokosBalance" }),
      });
      const j = await r.json();
      out.push({
        name: "Provider Nokos",
        status: j.success ? "operational" : "degraded",
        latencyMs: Date.now() - t1,
        detail: j.success
          ? `saldo ${j.data?.balance ?? "—"}`
          : j.error || "gagal",
      });
    } catch {
      out.push({ name: "Provider Nokos", status: "unknown" });
    }

    try {
      const t1 = Date.now();
      const r = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "byfastPaid" }),
      });
      const j = await r.json();
      out.push({
        name: "Payment ByFast",
        status: j.success ? "operational" : j.warning ? "degraded" : "outage",
        latencyMs: Date.now() - t1,
        detail: j.warning || (j.success ? `${(j.data || []).length} trx` : j.error),
      });
    } catch {
      out.push({ name: "Payment ByFast", status: "unknown" });
    }

    setChecks(out);
    setAt(new Date().toISOString());
    setBusy(false);
  }

  useEffect(() => {
    run();
  }, []);

  const badge = (s: Check["status"]) => {
    if (s === "operational") return "ok";
    if (s === "degraded") return "warn";
    if (s === "outage") return "bad";
    return "";
  };

  return (
    <AdminShell title="System Status" subtitle="Pemeriksaan live — bukan status palsu">
      <div className="ac-card">
        <div className="ac-row" style={{ justifyContent: "space-between" }}>
          <div>
            <h2 style={{ margin: 0 }}>Komponen sistem</h2>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--ac-muted)" }}>
              Last check: {at ? new Date(at).toLocaleString("id-ID") : "—"}
            </p>
          </div>
          <button type="button" className="ac-btn ac-btn-primary ac-btn-sm" disabled={busy} onClick={run}>
            {busy ? "Memeriksa…" : "Cek ulang"}
          </button>
        </div>

        <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
          {checks.map((c) => (
            <div
              key={c.name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                padding: "12px 14px",
                border: "1px solid var(--ac-border)",
                borderRadius: 12,
                background: "var(--ac-surface2)",
              }}
            >
              <div>
                <strong>{c.name}</strong>
                {c.detail && (
                  <div style={{ fontSize: 12, color: "var(--ac-muted)", marginTop: 4 }}>
                    {c.detail}
                  </div>
                )}
              </div>
              <div style={{ textAlign: "right" }}>
                <span className={`ac-badge ${badge(c.status)}`}>{c.status}</span>
                {c.latencyMs != null && (
                  <div style={{ fontSize: 11, color: "var(--ac-muted)", marginTop: 4 }}>
                    {c.latencyMs} ms
                  </div>
                )}
              </div>
            </div>
          ))}
          {checks.length === 0 && <div className="ac-empty">Belum ada data</div>}
        </div>
      </div>
    </AdminShell>
  );
}
