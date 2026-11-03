"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { metaFor } from "@/lib/countries-meta";

type Service = { code: string; name: string };
type Country = { id: number; name: string; prefix: string };
type PriceRow = {
  countryId: number;
  service: string;
  costUsd: number;
  count: number;
  priceIdr: number;
};
type Activation = {
  activation_id: number;
  phone: string;
  price: number;
  expires_at: string;
};

const QUICK = [
  { code: "wa", name: "WhatsApp", icon: "💬" },
  { code: "tg", name: "Telegram", icon: "✈️" },
  { code: "ig", name: "Instagram", icon: "📸" },
  { code: "fb", name: "Facebook", icon: "👤" },
  { code: "lf", name: "TikTok", icon: "🎵" },
  { code: "oi", name: "Tinder", icon: "🔥" },
  { code: "ds", name: "Discord", icon: "🎮" },
  { code: "nf", name: "Netflix", icon: "🎬" },
];

const SERVICE_ICON: Record<string, string> = {
  wa: "💬",
  tg: "✈️",
  ig: "📸",
  fb: "👤",
  lf: "🎵",
  oi: "🔥",
  ds: "🎮",
  nf: "🎬",
  go: "🔍",
  tw: "🐦",
  mm: "🪟",
  sp: "🛒",
};

async function api(action: string, params: Record<string, unknown> = {}) {
  const res = await fetch("/api/nokos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...params }),
  });
  return res.json();
}

function formatRp(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

function formatCount(n: number) {
  return n.toLocaleString("id-ID");
}

type Tab = "beli" | "riwayat" | "profil" | "otp";

export default function Home() {
  const [tab, setTab] = useState<Tab>("beli");
  const [mode, setMode] = useState<"termurah" | "negara">("termurah");
  const [balance, setBalance] = useState<number | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [service, setService] = useState<Service | null>(null);
  const [server, setServer] = useState<"s1" | "s2">("s2");
  const [priceRows, setPriceRows] = useState<PriceRow[]>([]);
  const [pricesLoading, setPricesLoading] = useState(false);
  const [svcOpen, setSvcOpen] = useState(false);
  const [svcSearch, setSvcSearch] = useState("");
  const [countrySearch, setCountrySearch] = useState("");
  const [sort, setSort] = useState<"price" | "stock">("price");
  const [activation, setActivation] = useState<Activation | null>(null);
  const [otp, setOtp] = useState<{ code?: string; sms?: string; status: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState(50000);
  const [markupPct, setMarkupPct] = useState(0);
  const [qris, setQris] = useState<{
    transaction_id: string;
    qris_url: string;
    payment_url?: string;
    credit_amount?: number;
    pay_amount?: number;
    markup_amount?: number;
    markup_pct?: number;
  } | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const payPreview = useMemo(
    () => Math.ceil(depositAmount * (1 + markupPct / 100)),
    [depositAmount, markupPct]
  );
  const feePreview = payPreview - depositAmount;

  const loadBalance = useCallback(async () => {
    const r = await api("getBalance");
    if (r.success) setBalance(r.data?.balance ?? 0);
  }, []);

  const loadCatalog = useCallback(async () => {
    const [svc, cty, cfg] = await Promise.all([
      api("getServices"),
      api("getCountries"),
      api("getDepositConfig"),
    ]);
    if (svc.success) {
      const list: Service[] = svc.data || [];
      setServices(list);
      setService((prev) => {
        if (prev) return prev;
        return (
          list.find((s) => s.code === "wa") ||
          list.find((s) => /whatsapp/i.test(s.name)) ||
          null
        );
      });
    }
    if (cty.success) setCountries(cty.data || []);
    if (cfg.success && cfg.data?.markup_pct != null) {
      setMarkupPct(Number(cfg.data.markup_pct));
    }
  }, []);

  useEffect(() => {
    loadBalance();
    loadCatalog();
  }, [loadBalance, loadCatalog]);

  useEffect(() => {
    if (!service || tab !== "beli") return;
    let cancelled = false;
    (async () => {
      setPricesLoading(true);
      const r = await api("getPrices", { service: service.code, server });
      if (!cancelled && r.success && r.data?.rows) setPriceRows(r.data.rows);
      if (!cancelled) setPricesLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [service, server, tab]);

  useEffect(() => {
    if (!activation || otp?.status === "STATUS_OK") return;
    const poll = async () => {
      const r = await api("getStatus", { id: activation.activation_id });
      if (r.success) {
        setOtp(r.data);
        if (r.data?.status === "STATUS_OK") {
          showToast("OTP diterima!");
          loadBalance();
          return;
        }
      }
      pollRef.current = setTimeout(poll, 4000);
    };
    poll();
    return () => {
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, [activation, otp?.status, loadBalance]);

  const countryName = useMemo(() => {
    const m = new Map<number, string>();
    countries.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [countries]);

  const offers = useMemo(() => {
    let rows = priceRows.filter((r) => r.service === service?.code && r.count > 0);
    const q = countrySearch.toLowerCase().trim();
    if (q) {
      rows = rows.filter((r) =>
        (countryName.get(r.countryId) || "").toLowerCase().includes(q)
      );
    }
    if (sort === "price") rows = [...rows].sort((a, b) => a.priceIdr - b.priceIdr);
    else rows = [...rows].sort((a, b) => b.count - a.count);
    return rows;
  }, [priceRows, service, countrySearch, countryName, sort]);

  const filteredServices = useMemo(() => {
    const q = svcSearch.toLowerCase().trim();
    if (!q) return services;
    return services.filter(
      (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
  }, [services, svcSearch]);

  async function handleBuy(countryId: number) {
    if (!service) return;
    setBusy(true);
    setError("");
    try {
      const r = await api("getNumber", {
        service: service.code,
        country: countryId,
        server,
        idempotencyKey: `ord-${Date.now()}`,
      });
      if (!r.success) {
        setError(r.error || "Gagal order nomor");
        return;
      }
      setActivation(r.data);
      setOtp({ status: "STATUS_WAIT_CODE" });
      setTab("otp");
      loadBalance();
      showToast(`Nomor: +${r.data.phone}`);
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    if (!activation) return;
    setBusy(true);
    const r = await api("cancelActivation", { id: activation.activation_id });
    setBusy(false);
    if (r.success) {
      showToast("Dibatalkan · saldo dikembalikan");
      setActivation(null);
      setOtp(null);
      setTab("beli");
      loadBalance();
    } else setError(r.error || "Gagal cancel");
  }

  async function handleFinish() {
    if (!activation) return;
    await api("setStatus", { id: activation.activation_id, status: 6 });
    showToast("Selesai");
    setActivation(null);
    setOtp(null);
    setTab("beli");
  }

  async function handleDeposit() {
    setBusy(true);
    setError("");
    const r = await api("createDeposit", {
      amount: depositAmount,
      idempotencyKey: `dep-${Date.now()}`,
    });
    setBusy(false);
    if (!r.success) {
      setError(r.error || "Gagal buat deposit");
      return;
    }
    setQris(r.data);
  }

  async function checkDepositStatus() {
    if (!qris) return;
    const r = await api("checkDeposit", { transaction_id: qris.transaction_id });
    if (r.success && r.data?.status === "paid") {
      showToast("Pembayaran berhasil · cek dashboard ByFast");
      setQris(null);
      setDepositOpen(false);
      loadBalance();
    } else if (r.data?.status === "expired") {
      setError("QRIS expired");
      setQris(null);
    } else showToast("Menunggu pembayaran...");
  }

  function pickQuick(code: string, name: string) {
    const found =
      services.find((s) => s.code === code) ||
      services.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (found) setService(found);
    else setSvcSearch(name);
  }

  const icon = SERVICE_ICON[service?.code || ""] || "📱";

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <div className="brand-mark">N</div>
            Nok<span>Store</span>
          </div>
          <div className="top-actions">
            <div className="balance-chip">
              {balance === null ? <span className="spinner" /> : formatRp(balance)}
              <button
                className="btn btn-primary"
                style={{ padding: "5px 10px", fontSize: 11, borderRadius: 999 }}
                onClick={() => setDepositOpen(true)}
              >
                + Top Up
              </button>
            </div>
            <div className="avatar">NS</div>
          </div>
        </div>
      </header>

      <main className="container" style={{ paddingTop: 8 }}>
        {error && <div className="error-box">{error}</div>}

        {tab === "beli" && (
          <>
            <div className="mode-tabs">
              <button
                className={`mode-tab ${mode === "negara" ? "active" : ""}`}
                onClick={() => setMode("negara")}
              >
                🌐 Per Negara
              </button>
              <button
                className={`mode-tab ${mode === "termurah" ? "active" : ""}`}
                onClick={() => setMode("termurah")}
              >
                🏷️ Cari Termurah
              </button>
            </div>

            <div className="panel">
              <button className="svc-row" onClick={() => setSvcOpen(true)}>
                <div className="svc-icon">{icon}</div>
                <div className="svc-meta">
                  <div className="svc-label">Layanan</div>
                  <div className="svc-name">{service?.name || "Pilih layanan"}</div>
                </div>
                <span className="chev">▾</span>
              </button>

              <div className="server-seg">
                <button
                  className={server === "s2" ? "active" : ""}
                  onClick={() => setServer("s2")}
                >
                  Server Plus · hemat
                </button>
                <button
                  className={server === "s1" ? "active" : ""}
                  onClick={() => setServer("s1")}
                >
                  Server Express
                </button>
              </div>

              <div className="sort-row">
                <button
                  className="sort-btn"
                  onClick={() => setSort((s) => (s === "price" ? "stock" : "price"))}
                >
                  {sort === "price" ? "Termurah dulu" : "Stok terbanyak"}
                  <span>⇅</span>
                </button>
              </div>
            </div>

            <div className="quick">
              <div className="quick-label">Cek cepat:</div>
              {QUICK.map((q) => (
                <button
                  key={q.code}
                  className={`chip ${service?.code === q.code ? "active" : ""}`}
                  onClick={() => pickQuick(q.code, q.name)}
                >
                  {q.name}
                </button>
              ))}
            </div>

            <input
              className="input"
              placeholder="Cari negara..."
              value={countrySearch}
              onChange={(e) => setCountrySearch(e.target.value)}
              style={{ marginBottom: 12 }}
            />

            {pricesLoading ? (
              <div className="empty">
                <span className="spinner" style={{ marginBottom: 8 }} />
                <div>Memuat harga & stok...</div>
              </div>
            ) : !service ? (
              <div className="empty">Pilih layanan dulu</div>
            ) : offers.length === 0 ? (
              <div className="empty">Tidak ada stok untuk layanan ini</div>
            ) : (
              offers.slice(0, 40).map((o, i) => {
                const name = countryName.get(o.countryId) || `Country ${o.countryId}`;
                const m = metaFor(o.countryId);
                const best = sort === "price" && i === 0;
                return (
                  <div key={o.countryId} className={`offer ${best ? "best" : ""}`}>
                    {best && <div className="offer-tag">TERMURAH</div>}
                    <div className="offer-top" style={{ marginTop: best ? 8 : 0 }}>
                      <div className="offer-flag">{m.flag}</div>
                      <div className="offer-info">
                        <div className="offer-name">
                          {name}
                          {m.dial && <span className="offer-dial">{m.dial}</span>}
                        </div>
                        <div className="offer-stock">{formatCount(o.count)} stok</div>
                      </div>
                    </div>
                    <div className="offer-bottom">
                      <div className="offer-price">{formatRp(o.priceIdr)}</div>
                      <div className="offer-actions">
                        <button
                          className="btn-buy"
                          disabled={busy}
                          onClick={() => handleBuy(o.countryId)}
                        >
                          {busy ? <span className="spinner" /> : "🚀 Beli"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {tab === "otp" && activation && (
          <div style={{ paddingTop: 12 }}>
            <div className="panel">
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                <h2 style={{ fontSize: 17 }}>Nomor & OTP</h2>
                <button
                  className="btn btn-ghost"
                  style={{ padding: "6px 10px", fontSize: 12 }}
                  onClick={() => {
                    setActivation(null);
                    setOtp(null);
                    setTab("beli");
                  }}
                >
                  Kembali
                </button>
              </div>

              <div className="phone-card">
                <div className="label">Nomor virtual</div>
                <div className="number">+{activation.phone}</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span className="badge badge-muted">{service?.name}</span>
                  <span className="badge badge-muted">{formatRp(activation.price)}</span>
                  <span className="badge badge-muted">ID {activation.activation_id}</span>
                </div>
              </div>

              <div className={`otp-box ${otp?.code ? "has-code" : ""}`}>
                {otp?.status === "STATUS_OK" && otp.code ? (
                  <>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Kode OTP</div>
                    <div className="otp-code">{otp.code}</div>
                    {otp.sms && (
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                        {otp.sms}
                      </div>
                    )}
                    <button
                      className="btn btn-success"
                      onClick={() => {
                        navigator.clipboard.writeText(otp.code!);
                        showToast("OTP disalin");
                      }}
                    >
                      Salin OTP
                    </button>
                  </>
                ) : (
                  <>
                    <div className="spinner" style={{ width: 24, height: 24, marginBottom: 10 }} />
                    <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
                      Menunggu OTP...
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                      Auto-refresh · biasanya 10–60 detik
                    </div>
                  </>
                )}
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                {otp?.status === "STATUS_OK" ? (
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleFinish}>
                    Selesai
                  </button>
                ) : (
                  <button
                    className="btn btn-danger"
                    style={{ flex: 1 }}
                    disabled={busy}
                    onClick={handleCancel}
                  >
                    {busy ? <span className="spinner" /> : "Cancel & Refund"}
                  </button>
                )}
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    navigator.clipboard.writeText("+" + activation.phone);
                    showToast("Nomor disalin");
                  }}
                >
                  Salin
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "riwayat" && (
          <div className="panel" style={{ marginTop: 14 }}>
            <h2 style={{ fontSize: 17, marginBottom: 8 }}>Riwayat</h2>
            <p className="empty">Riwayat order segera hadir.</p>
          </div>
        )}

        {tab === "profil" && (
          <div className="panel" style={{ marginTop: 14 }}>
            <h2 style={{ fontSize: 17, marginBottom: 8 }}>Profil</h2>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 8 }}>
              Saldo Nokos (untuk order nomor)
            </p>
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 12 }}>
              {balance === null ? "…" : formatRp(balance)}
            </div>
            <button className="btn btn-primary" onClick={() => setDepositOpen(true)}>
              Top Up via QRIS
            </button>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 12 }}>
              Top-up via ByFast. Fee mengikuti setting dashboard gateway.
              {markupPct > 0 ? ` Markup toko ${markupPct}%.` : ""}
            </p>
          </div>
        )}
      </main>

      {svcOpen && (
        <div className="modal-backdrop" onClick={() => setSvcOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Pilih Layanan</h3>
            <input
              className="input"
              placeholder="Cari layanan..."
              value={svcSearch}
              onChange={(e) => setSvcSearch(e.target.value)}
              style={{ marginBottom: 12 }}
              autoFocus
            />
            <div style={{ maxHeight: 360, overflowY: "auto" }}>
              {filteredServices.map((s) => (
                <button
                  key={s.code}
                  className="svc-row"
                  style={{ marginBottom: 6 }}
                  onClick={() => {
                    setService(s);
                    setSvcOpen(false);
                    setSvcSearch("");
                  }}
                >
                  <div className="svc-icon">{SERVICE_ICON[s.code] || "📱"}</div>
                  <div className="svc-meta">
                    <div className="svc-name">{s.name}</div>
                    <div className="svc-label">{s.code}</div>
                  </div>
                </button>
              ))}
            </div>
            <button
              className="btn btn-ghost"
              style={{ width: "100%", marginTop: 10 }}
              onClick={() => setSvcOpen(false)}
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {depositOpen && (
        <div className="modal-backdrop" onClick={() => !qris && setDepositOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Top Up Saldo</h3>
            {!qris ? (
              <>
                <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  Nominal (min Rp 10.000)
                </label>
                <input
                  className="input"
                  type="number"
                  min={10000}
                  step={10000}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  style={{ marginTop: 6, marginBottom: 10 }}
                />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                  {[20000, 50000, 100000, 200000].map((a) => (
                    <button
                      key={a}
                      className="chip"
                      style={{
                        borderColor: depositAmount === a ? "var(--accent)" : undefined,
                        background: depositAmount === a ? "var(--accent-soft)" : undefined,
                      }}
                      onClick={() => setDepositAmount(a)}
                    >
                      {formatRp(a)}
                    </button>
                  ))}
                </div>

                {markupPct > 0 && (
                  <div
                    className="panel"
                    style={{ marginBottom: 14, padding: 12, background: "var(--bg)" }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 13,
                        marginBottom: 6,
                      }}
                    >
                      <span style={{ color: "var(--text-muted)" }}>Nominal</span>
                      <span>{formatRp(depositAmount)}</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 13,
                        marginBottom: 6,
                      }}
                    >
                      <span style={{ color: "var(--text-muted)" }}>
                        Biaya layanan ({markupPct}%)
                      </span>
                      <span>{formatRp(feePreview)}</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 15,
                        fontWeight: 700,
                      }}
                    >
                      <span>Total bayar</span>
                      <span>{formatRp(payPreview)}</span>
                    </div>
                  </div>
                )}

                <button
                  className="btn btn-primary"
                  style={{ width: "100%" }}
                  disabled={busy || depositAmount < 10000}
                  onClick={handleDeposit}
                >
                  {busy ? <span className="spinner" /> : "Buat QRIS"}
                </button>
              </>
            ) : (
              <>
                <div
                  className="panel"
                  style={{ marginBottom: 12, padding: 12, background: "var(--bg)" }}
                >
                  <div style={{ fontSize: 14, marginBottom: 4 }}>
                    Total bayar:{" "}
                    <strong>{formatRp(qris.pay_amount ?? qris.credit_amount ?? 0)}</strong>
                  </div>
                  {qris.markup_pct != null && qris.markup_pct > 0 && (
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Termasuk biaya {qris.markup_pct}% (
                      {formatRp(qris.markup_amount ?? 0)})
                    </div>
                  )}
                </div>
                <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 12 }}>
                  Scan QRIS di bawah · pembayaran via ByFast
                </p>
                {qris.qris_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qris.qris_url}
                    alt="QRIS"
                    style={{
                      width: "100%",
                      maxWidth: 280,
                      margin: "0 auto",
                      display: "block",
                      borderRadius: 12,
                      background: "#fff",
                      padding: 12,
                    }}
                  />
                ) : null}
                {qris.payment_url && (
                  <a
                    href={qris.payment_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: "block",
                      textAlign: "center",
                      fontSize: 13,
                      marginTop: 10,
                      color: "var(--accent)",
                    }}
                  >
                    Buka halaman bayar
                  </a>
                )}
                <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    onClick={checkDepositStatus}
                  >
                    Cek Status
                  </button>
                  <button
                    className="btn btn-ghost"
                    onClick={() => {
                      setQris(null);
                      setDepositOpen(false);
                    }}
                  >
                    Tutup
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          <button
            className={`nav-item ${tab === "beli" ? "active" : ""}`}
            onClick={() => setTab("beli")}
          >
            <span className="nav-ico">🛒</span>
            Beli
          </button>
          <button
            className={`nav-item ${tab === "otp" ? "active" : ""}`}
            onClick={() => setTab(activation ? "otp" : "beli")}
          >
            <span className="nav-ico">📩</span>
            OTP
          </button>
          <button
            className={`nav-item ${tab === "riwayat" ? "active" : ""}`}
            onClick={() => setTab("riwayat")}
          >
            <span className="nav-ico">📋</span>
            Riwayat
          </button>
          <button
            className={`nav-item ${tab === "profil" ? "active" : ""}`}
            onClick={() => setTab("profil")}
          >
            <span className="nav-ico">👤</span>
            Profil
          </button>
        </div>
      </nav>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
