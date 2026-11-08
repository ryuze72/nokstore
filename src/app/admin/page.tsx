"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type Dash = {
  stats: {
    ordersToday: number;
    orders7: number;
    revenueToday: number;
    revenue7: number;
    profitToday: number;
    depositsToday: number;
    depositsPaidToday: number;
    usersToday: number;
    users7: number;
    usersTotal: number;
    topServices: { service: string; count: number }[];
    chart: { date: string; orders: number; revenue: number }[];
  };
  nokosBalance: number | null;
  byfastPaidSum: number | null;
  lowNokos: boolean;
  db: boolean;
  store?: string;
  usersTotal: number;
};

function rp(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function AdminDashboard() {
  const [data, setData] = useState<Dash | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let cancelled = false;
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 12000);

    (async () => {
      try {
        const r = await fetch("/api/admin/dashboard", { signal: ac.signal });
        const j = await r.json();
        if (cancelled) return;
        if (!j.success) setErr(j.error || "Gagal muat");
        else setData(j.data);
      } catch (e) {
        if (cancelled) return;
        setErr(e instanceof Error ? e.message : "Gagal muat dashboard");
        // tetap tampilkan skeleton kosong
        setData({
          stats: {
            ordersToday: 0,
            orders7: 0,
            revenueToday: 0,
            revenue7: 0,
            profitToday: 0,
            depositsToday: 0,
            depositsPaidToday: 0,
            usersToday: 0,
            users7: 0,
            usersTotal: 0,
            topServices: [],
            chart: [],
          },
          nokosBalance: null,
          byfastPaidSum: null,
          lowNokos: false,
          db: false,
          usersTotal: 0,
        });
      } finally {
        clearTimeout(t);
      }
    })();

    return () => {
      cancelled = true;
      ac.abort();
      clearTimeout(t);
    };
  }, []);

  return (
    <AdminShell title="Dashboard" subtitle="Ringkasan toko hari ini">
      {err && <div className="ac-error">{err}</div>}
      {!data ? (
        <div className="ac-empty">Memuat…</div>
      ) : (
        <>
          {!data.db && (
            <div className="ac-card" style={{ borderColor: "rgba(251,191,36,.4)" }}>
              <strong>Storage: {data.store || "memory"}</strong>
              <p style={{ color: "var(--ac-muted)", fontSize: 13, marginTop: 6 }}>
                User permanen lewat Redis (Upstash). Order/deposit permanen butuh Firestore DB yang
                valid — saat ini env Firebase mengarah ke project yang NOT_FOUND.
              </p>
            </div>
          )}

          <div className="ac-grid">
            <div className="ac-stat">
              <div className="lbl">Order hari ini</div>
              <div className="val">{data.stats.ordersToday}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">Omzet hari ini</div>
              <div className="val">{rp(data.stats.revenueToday)}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">Profit hari ini</div>
              <div className="val">{rp(data.stats.profitToday)}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">User total</div>
              <div className="val">{data.usersTotal}</div>
            </div>
            <div className={`ac-stat ${data.lowNokos ? "warn" : ""}`}>
              <div className="lbl">Saldo Nokos</div>
              <div className="val">
                {data.nokosBalance == null ? "—" : rp(data.nokosBalance)}
              </div>
            </div>
            <div className="ac-stat">
              <div className="lbl">ByFast (paid sum)</div>
              <div className="val">
                {data.byfastPaidSum == null ? "—" : rp(data.byfastPaidSum)}
              </div>
            </div>
            <div className="ac-stat">
              <div className="lbl">Deposit paid hari ini</div>
              <div className="val">{data.stats.depositsPaidToday}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">User baru 7 hari</div>
              <div className="val">{data.stats.users7}</div>
            </div>
          </div>

          <div className="ac-card">
            <h2>7 hari terakhir</h2>
            {data.stats.chart.length === 0 ? (
              <div className="ac-empty">Belum ada data chart</div>
            ) : (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end", height: 120 }}>
                {data.stats.chart.map((c) => {
                  const max = Math.max(1, ...data.stats.chart.map((x) => x.orders));
                  const h = Math.max(4, (c.orders / max) * 100);
                  return (
                    <div key={c.date} style={{ flex: 1, textAlign: "center" }}>
                      <div
                        style={{
                          height: h,
                          background: "linear-gradient(180deg, var(--ac-brand), var(--ac-brand2))",
                          borderRadius: 6,
                          marginBottom: 6,
                        }}
                        title={`${c.orders} order · ${rp(c.revenue)}`}
                      />
                      <div style={{ fontSize: 10, color: "var(--ac-muted)" }}>{c.date.slice(5)}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="ac-card">
            <h2>Layanan terlaris</h2>
            {data.stats.topServices.length === 0 ? (
              <div className="ac-empty">Belum ada order</div>
            ) : (
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {data.stats.topServices.map((s) => (
                    <tr key={s.service}>
                      <td>{s.service}</td>
                      <td>{s.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </AdminShell>
  );
}
