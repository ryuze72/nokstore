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
type Qris = {
  transaction_id: string;
  qris_url: string;
  credit_amount?: number;
  pay_amount?: number;
  markup_amount?: number;
  markup_pct?: number;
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

type PublicSettings = {
  markupPct: number;
  minDeposit: number;
  maxDeposit: number;
  depositStep: number;
  presets: number[];
  defaultServer: "s1" | "s2";
  announcement: string;
  maintenance: boolean;
};

const DEFAULT_SETTINGS: PublicSettings = {
  markupPct: 20,
  minDeposit: 10000,
  maxDeposit: 2000000,
  depositStep: 1000,
  presets: [20000, 50000, 100000, 200000],
  defaultServer: "s2",
  announcement: "",
  maintenance: false,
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

function formatClock(totalSec: number) {
  const s = Math.max(0, totalSec);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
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
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [otp, setOtp] = useState<{ code?: string; sms?: string; status: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [buyingId, setBuyingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState(50000);
  const [settings, setSettings] = useState<PublicSettings>(DEFAULT_SETTINGS);
  const markupPct = settings.markupPct;
  const depositInvalid =
    !Number.isFinite(depositAmount) ||
    depositAmount < settings.minDeposit ||
    depositAmount > settings.maxDeposit;
  const [qris, setQris] = useState<Qris | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast(""), 2600);
  };

  const copy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    showToast(`${label} disalin`);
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
      fetch("/api/settings", { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null),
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
    if (cfg?.success && cfg.data) {
      const next: PublicSettings = { ...DEFAULT_SETTINGS, ...cfg.data };
      setSettings(next);
      setServer(next.defaultServer === "s1" ? "s1" : "s2");
      setDepositAmount((prev) => Math.min(Math.max(prev, next.minDeposit), next.maxDeposit));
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
          showToast("OTP diterima");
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

  // Hitung mundur untuk batas waktu OTP
  useEffect(() => {
    if (!activation || otp?.status === "STATUS_OK") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [activation, otp?.status]);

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
    if (mode === "negara") {
      rows = [...rows].sort((a, b) =>
        (countryName.get(a.countryId) || "").localeCompare(countryName.get(b.countryId) || "")
      );
    } else if (sort === "price") rows = [...rows].sort((a, b) => a.priceIdr - b.priceIdr);
    else rows = [...rows].sort((a, b) => b.count - a.count);
    return rows;
  }, [priceRows, service, countrySearch, countryName, sort, mode]);

  const maxStock = useMemo(() => Math.max(1, ...offers.map((o) => o.count)), [offers]);

  const filteredServices = useMemo(() => {
    const q = svcSearch.toLowerCase().trim();
    if (!q) return services;
    return services.filter(
      (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
  }, [services, svcSearch]);

  // Sisa waktu aktivasi
  const timer = useMemo(() => {
    if (!activation) return null;
    const end = Date.parse(activation.expires_at);
    if (Number.isNaN(end) || !startedAt) return null;
    const total = Math.max(1, Math.round((end - startedAt) / 1000));
    const left = Math.max(0, Math.round((end - now) / 1000));
    return { left, pct: Math.min(100, (left / total) * 100) };
  }, [activation, now, startedAt]);

  function resetActivation(toTab: Tab = "beli") {
    setActivation(null);
    setOtp(null);
    setTab(toTab);
  }

  async function handleBuy(countryId: number) {
    if (!service || settings.maintenance) return;
    setBusy(true);
    setBuyingId(countryId);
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
      setStartedAt(Date.now());
      setNow(Date.now());
      setOtp({ status: "STATUS_WAIT_CODE" });
      setTab("otp");
      loadBalance();
      showToast(`Nomor +${r.data.phone} siap dipakai`);
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
    } finally {
      setBusy(false);
      setBuyingId(null);
    }
  }

  async function handleCancel() {
    if (!activation) return;
    setBusy(true);
    const r = await api("cancelActivation", { id: activation.activation_id });
    setBusy(false);
    if (r.success) {
      showToast("Dibatalkan, saldo dikembalikan");
      resetActivation();
      loadBalance();
    } else setError(r.error || "Gagal membatalkan");
  }

  async function handleFinish() {
    if (!activation) return;
    await api("setStatus", { id: activation.activation_id, status: 6 });
    showToast("Pesanan selesai");
    resetActivation();
  }

  async function handleDeposit() {
    if (depositInvalid) {
      setError(
        `Nominal harus antara ${formatRp(settings.minDeposit)} dan ${formatRp(settings.maxDeposit)}`
      );
      return;
    }
    setBusy(true);
    setError("");
    // amount = nominal "kredit" yang dipilih user; server naikkan jadi pay_amount + markup
    const r = await api("createDeposit", {
      amount: depositAmount,
      idempotencyKey: `dep-${Date.now()}`,
    });
    setBusy(false);
    if (!r.success) {
      setError(r.error || "Gagal membuat deposit");
      return;
    }
    setQris(r.data);
  }

  async function checkDepositStatus() {
    if (!qris) return;
    const r = await api("checkDeposit", { transaction_id: qris.transaction_id });
    if (r.success && r.data?.status === "paid") {
      showToast("Top up berhasil, saldo sudah masuk");
      setQris(null);
      setDepositOpen(false);
      loadBalance();
    } else if (r.data?.status === "expired") {
      setError("QRIS kedaluwarsa. Buat top up baru.");
      setQris(null);
    } else showToast("Menunggu pembayaran...");
  }

  function pickQuick(code: string, name: string) {
    const found =
      services.find((s) => s.code === code) ||
      services.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (found) setService(found);
    else {
      setSvcSearch(name);
      setSvcOpen(true);
    }
  }

  function closeDeposit() {
    setQris(null);
    setDepositOpen(false);
  }

  const icon = SERVICE_ICON[service?.code || ""] || "📱";
  const otpReady = otp?.status === "STATUS_OK" && !!otp.code;

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <div className="brand-mark">N</div>
            <div>
              Nok<span>Store</span>
            </div>
          </div>
          <div className="balance-chip">
            {balance === null ? <span className="spinner" /> : formatRp(balance)}
            <button className="btn btn-primary btn-sm" onClick={() => setDepositOpen(true)}>
              Top up
            </button>
          </div>
        </div>
      </header>

      <main className="container">
        {error && (
          <div className="error-box" role="alert">
            <span>{error}</span>
            <button onClick={() => setError("")} aria-label="Tutup pesan">
              ✕
            </button>
          </div>
        )}

        {/* ───────── BELI ───────── */}
        {tab === "beli" && (
          <>
            {settings.maintenance && (
              <div className="banner danger" role="status">
                Pembelian sedang dinonaktifkan sementara. Coba lagi sebentar lagi.
              </div>
            )}
            {settings.announcement && !settings.maintenance && (
              <div className="banner" role="status">
                {settings.announcement}
              </div>
            )}
            <section className="hero">
              <h1>Nomor untuk terima OTP</h1>
              <p>Pilih layanan, bandingkan harga antar negara, lalu kode masuk dalam hitungan detik.</p>
            </section>

            <div className="mode-tabs" data-active={mode}>
              <button
                className={`mode-tab ${mode === "negara" ? "active" : ""}`}
                onClick={() => setMode("negara")}
              >
                🌐 Per negara
              </button>
              <button
                className={`mode-tab ${mode === "termurah" ? "active" : ""}`}
                onClick={() => setMode("termurah")}
              >
                🏷️ Termurah
              </button>
            </div>

            <div className="panel">
              <button className="svc-row" onClick={() => setSvcOpen(true)}>
                <div className="svc-icon">{icon}</div>
                <div className="svc-meta">
                  <div className="svc-label">Layanan</div>
                  <div className="svc-name">{service?.name || "Pilih layanan"}</div>
                </div>
                <span className="chev">Ganti ▾</span>
              </button>

              <div className="server-seg">
                <button
                  className={`server-opt ${server === "s2" ? "active" : ""}`}
                  onClick={() => setServer("s2")}
                >
                  <b>Server Plus</b>
                  <small>Harga hemat</small>
                </button>
                <button
                  className={`server-opt ${server === "s1" ? "active" : ""}`}
                  onClick={() => setServer("s1")}
                >
                  <b>Server Express</b>
                  <small>Kode lebih cepat</small>
                </button>
              </div>
            </div>

            <div className="quick">
              {QUICK.map((q) => (
                <button
                  key={q.code}
                  className={`chip ${service?.code === q.code ? "active" : ""}`}
                  onClick={() => pickQuick(q.code, q.name)}
                >
                  <span>{q.icon}</span>
                  {q.name}
                </button>
              ))}
            </div>

            <div className="toolbar">
              <input
                className="input"
                placeholder="Cari negara"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
              />
              {mode === "termurah" && (
                <button
                  className="sort-btn"
                  onClick={() => setSort((s) => (s === "price" ? "stock" : "price"))}
                >
                  {sort === "price" ? "Harga ⇅" : "Stok ⇅"}
                </button>
              )}
            </div>

            {pricesLoading ? (
              <>
                <div className="skeleton" />
                <div className="skeleton" />
                <div className="skeleton" />
                <div className="skeleton" />
              </>
            ) : !service ? (
              <div className="empty">
                <b>Belum ada layanan</b>
                Pilih layanan dulu untuk melihat harga.
              </div>
            ) : offers.length === 0 ? (
              <div className="empty">
                <b>Stok kosong</b>
                Coba ganti server atau layanan lain.
              </div>
            ) : (
              <>
                <div className="list-meta">
                  {offers.length} negara tersedia
                  {offers.length > 40 ? ", menampilkan 40 teratas" : ""}
                </div>
                {offers.slice(0, 40).map((o, i) => {
                  const name = countryName.get(o.countryId) || `Negara ${o.countryId}`;
                  const m = metaFor(o.countryId);
                  const best = mode === "termurah" && sort === "price" && i === 0;
                  return (
                    <div key={o.countryId} className={`offer ${best ? "best" : ""}`}>
                      <div className="offer-flag">{m.flag}</div>
                      <div>
                        <div className="offer-name">
                          {name}
                          {m.dial && <span className="offer-dial">{m.dial}</span>}
                          {best && <span className="offer-badge">Termurah</span>}
                        </div>
                        <div className="stock">
                          <div className="stock-bar">
                            <i style={{ width: `${Math.max(6, (o.count / maxStock) * 100)}%` }} />
                          </div>
                          {formatCount(o.count)} stok
                        </div>
                      </div>
                      <div className="offer-buy">
                        <div className="offer-price">{formatRp(o.priceIdr)}</div>
                        <button
                          className="btn-buy"
                          disabled={busy || settings.maintenance}
                          onClick={() => handleBuy(o.countryId)}
                        >
                          {buyingId === o.countryId ? <span className="spinner" /> : "Beli"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </>
        )}

        {/* ───────── OTP ───────── */}
        {tab === "otp" && activation && (
          <>
            <div className="page-head">
              <h2>Pesanan aktif</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => resetActivation()}>
                ← Kembali
              </button>
            </div>

            <div className="ticket">
              <div className="ticket-top">
                <div className="ticket-label">Nomor virtual</div>
                <div className="ticket-number">+{activation.phone}</div>
                <div className="tags">
                  <span className="tag">{service?.name}</span>
                  <span className="tag">{formatRp(activation.price)}</span>
                  <span className="tag">ID {activation.activation_id}</span>
                </div>
              </div>

              <div className="ticket-cut" />

              <div className="ticket-bottom">
                {otpReady ? (
                  <>
                    <div className="ticket-label">Kode OTP</div>
                    <div className="otp-code">{otp!.code}</div>
                    {otp!.sms && <div className="otp-sms">{otp!.sms}</div>}
                    <button
                      className="btn btn-success btn-block"
                      onClick={() => copy(otp!.code!, "OTP")}
                    >
                      Salin kode OTP
                    </button>
                  </>
                ) : (
                  <>
                    <div className="pulse" />
                    <div className="wait-title">Menunggu SMS masuk</div>
                    <div className="wait-sub">
                      Halaman ini diperbarui otomatis. Biasanya 10 sampai 60 detik.
                    </div>
                    {timer && (
                      <div className="timer">
                        <div className="timer-row">
                          <span>Batas waktu</span>
                          <span>{formatClock(timer.left)}</span>
                        </div>
                        <div className={`timer-bar ${timer.pct < 25 ? "low" : ""}`}>
                          <i style={{ width: `${timer.pct}%` }} />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="row">
              {otpReady ? (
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
                  {busy ? <span className="spinner" /> : "Batalkan dan refund"}
                </button>
              )}
              <button
                className="btn btn-ghost"
                onClick={() => copy("+" + activation.phone, "Nomor")}
              >
                Salin nomor
              </button>
            </div>
          </>
        )}

        {/* ───────── RIWAYAT ───────── */}
        {tab === "riwayat" && (
          <>
            <div className="page-head">
              <h2>Riwayat</h2>
            </div>
            <div className="panel">
              <div className="empty">
                <b>Belum ada riwayat</b>
                Pesanan yang sudah kamu buat akan muncul di sini.
              </div>
            </div>
          </>
        )}

        {/* ───────── PROFIL ───────── */}
        {tab === "profil" && (
          <>
            <div className="page-head">
              <h2>Profil</h2>
            </div>
            <div className="panel">
              <div className="stat">
                Saldo Nokos
                <strong>{formatRp(balance ?? 0)}</strong>
              </div>
              <div className="stat">
                Biaya layanan top up
                <strong>{markupPct}%</strong>
              </div>
              <button
                className="btn btn-primary btn-block"
                style={{ marginTop: 10 }}
                onClick={() => setDepositOpen(true)}
              >
                Top up lewat QRIS
              </button>
            </div>
          </>
        )}
      </main>

      {/* ───────── Sheet: pilih layanan ───────── */}
      {svcOpen && (
        <div className="sheet-backdrop" onClick={() => setSvcOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h3>Pilih layanan</h3>
            <input
              className="input"
              placeholder="Cari WhatsApp, Telegram..."
              value={svcSearch}
              onChange={(e) => setSvcSearch(e.target.value)}
              autoFocus
            />
            <div className="svc-list">
              {filteredServices.length === 0 && (
                <div className="empty">Layanan tidak ditemukan.</div>
              )}
              {filteredServices.slice(0, 100).map((s) => (
                <button
                  key={s.code}
                  className={`svc-pick ${service?.code === s.code ? "active" : ""}`}
                  onClick={() => {
                    setService(s);
                    setSvcOpen(false);
                    setSvcSearch("");
                  }}
                >
                  <span className="em">{SERVICE_ICON[s.code] || "📱"}</span>
                  <div>
                    <b>{s.name}</b>
                    <small>{s.code}</small>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ───────── Sheet: top up ───────── */}
      {depositOpen && (
        <div className="sheet-backdrop" onClick={() => !qris && closeDeposit()}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h3>Top up saldo</h3>
            {!qris ? (
              <>
                <label className="field-label">
                  Nominal ({formatRp(settings.minDeposit)} sampai {formatRp(settings.maxDeposit)})
                </label>
                <input
                  className="input"
                  type="number"
                  min={settings.minDeposit}
                  max={settings.maxDeposit}
                  step={settings.depositStep}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  style={{ marginTop: 6 }}
                />
                <div
                  className="amounts"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, settings.presets.length))}, 1fr)`,
                  }}
                >
                  {settings.presets.map((a) => (
                    <button
                      key={a}
                      className={`amount-chip ${depositAmount === a ? "active" : ""}`}
                      onClick={() => setDepositAmount(a)}
                    >
                      {a >= 1000 ? `${a / 1000}rb` : a}
                    </button>
                  ))}
                </div>

                <div className="summary">
                  <div className="summary-row">
                    <span>Saldo yang didapat</span>
                    <span>{formatRp(depositAmount)}</span>
                  </div>
                  <div className="summary-row">
                    <span>Biaya layanan ({markupPct}%)</span>
                    <span>{formatRp(feePreview)}</span>
                  </div>
                  <div className="summary-row total">
                    <span>Total bayar</span>
                    <span>{formatRp(payPreview)}</span>
                  </div>
                  <p className="summary-note">
                    Setelah pembayaran, {formatRp(payPreview)} masuk ke saldo akun Nokos
                    (API key toko).
                  </p>
                </div>

                <button
                  className="btn btn-primary btn-block"
                  disabled={busy || depositInvalid}
                  onClick={handleDeposit}
                >
                  {busy ? <span className="spinner" /> : `Bayar ${formatRp(payPreview)}`}
                </button>
              </>
            ) : (
              <>
                <div className="summary">
                  <div className="summary-row total" style={{ borderTop: 0, paddingTop: 0 }}>
                    <span>Total bayar</span>
                    <span>{formatRp(qris.pay_amount ?? payPreview)}</span>
                  </div>
                  {qris.markup_pct != null && (
                    <p className="summary-note">
                      Sudah termasuk biaya {qris.markup_pct}% ({formatRp(qris.markup_amount ?? 0)})
                    </p>
                  )}
                </div>
                <p className="field-label" style={{ marginBottom: 10 }}>
                  Scan QRIS dengan aplikasi bank atau e-wallet. Saldo masuk otomatis.
                </p>
                {qris.qris_url?.startsWith("data:") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qris.qris_url} alt="Kode QRIS" className="qris-img" />
                ) : (
                  <p style={{ fontSize: 12, wordBreak: "break-all" }}>{qris.qris_url}</p>
                )}
                <div className="row" style={{ marginTop: 14 }}>
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={checkDepositStatus}>
                    Cek status
                  </button>
                  <button className="btn btn-ghost" onClick={closeDeposit}>
                    Tutup
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ───────── Bottom nav ───────── */}
      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          <button
            className={`nav-item ${tab === "beli" ? "active" : ""}`}
            onClick={() => setTab("beli")}
          >
            <span className="ni">📞</span>
            Beli
          </button>
          <button
            className={`nav-item ${tab === "riwayat" || tab === "otp" ? "active" : ""} ${
              activation && tab !== "otp" ? "nav-dot" : ""
            }`}
            onClick={() => setTab(activation ? "otp" : "riwayat")}
          >
            <span className="ni">🕐</span>
            {activation ? "Pesanan" : "Riwayat"}
          </button>
          <button className="nav-item" onClick={() => setDepositOpen(true)} aria-label="Top up">
            <span className="nav-fab">+</span>
          </button>
          <button
            className={`nav-item ${tab === "profil" ? "active" : ""}`}
            onClick={() => setTab("profil")}
          >
            <span className="ni">👤</span>
            Profil
          </button>
        </div>
      </nav>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
