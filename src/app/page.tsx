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
  service?: string;
  serviceName?: string;
};
type HistoryItem = {
  id: string;
  activation_id: number;
  phone: string;
  price: number;
  service: string;
  serviceName: string;
  status: string;
  code?: string;
  createdAt: number;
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
};

const TOKEN_KEY = "nok_token";
const LOCAL_KEY = "nokstore_orders_v1";

function getToken() {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(TOKEN_KEY) || "";
}

function setToken(t: string) {
  if (typeof window === "undefined") return;
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

async function api(action: string, params: Record<string, unknown> = {}) {
  const res = await fetch("/api/nokos", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-auth-token": getToken(),
    },
    body: JSON.stringify({ action, token: getToken(), ...params }),
  });
  return res.json();
}

async function authApi(action: string, params: Record<string, unknown> = {}) {
  const res = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, token: getToken(), ...params }),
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
  const [username, setUsername] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authUser, setAuthUser] = useState("");
  const [authPass, setAuthPass] = useState("");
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
  const [depositAmount, setDepositAmount] = useState(10000);
  const [presets, setPresets] = useState<number[]>([1000, 5000, 10000, 20000, 50000, 100000]);
  const [minDeposit, setMinDeposit] = useState(1000);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [qris, setQris] = useState<{
    transaction_id: string;
    qris_url: string;
    qr_image?: string;
    credit_amount?: number;
    pay_amount?: number;
  } | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const depositPollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadMe = useCallback(async () => {
    const t = getToken();
    if (!t) {
      setLoggedIn(false);
      setUsername(null);
      setBalance(0);
      return;
    }
    const r = await authApi("me");
    if (r.success && r.data) {
      setLoggedIn(true);
      setUsername(r.data.username);
      setBalance(r.data.balance ?? 0);
    } else {
      setToken("");
      setLoggedIn(false);
      setUsername(null);
      setBalance(0);
    }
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
      setService((prev) => prev || list.find((s) => s.code === "wa") || list[0] || null);
    }
    if (cty.success) setCountries(cty.data || []);
    if (cfg.success && cfg.data) {
      if (Array.isArray(cfg.data.presets) && cfg.data.presets.length)
        setPresets(cfg.data.presets.map(Number));
      const min = Number(cfg.data.min_amount ?? cfg.data.minDeposit ?? 1000);
      if (min > 0) setMinDeposit(min);
    }
  }, []);

  useEffect(() => {
    loadMe();
    loadCatalog();
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      if (raw) setHistory(JSON.parse(raw));
    } catch {
      /* ignore */
    }
  }, [loadMe, loadCatalog]);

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
          return;
        }
      }
      pollRef.current = setTimeout(poll, 4000);
    };
    poll();
    return () => {
      if (pollRef.current) clearTimeout(pollRef.current);
    };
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

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await authApi(authMode, { username: authUser, password: authPass });
    setBusy(false);
    if (!r.success) {
      setError(r.error || "Gagal");
      return;
    }
    setToken(r.token);
    setLoggedIn(true);
    setUsername(r.user.username);
    setBalance(r.user.balance);
    setAuthOpen(false);
    setAuthPass("");
    showToast(authMode === "login" ? "Berhasil masuk" : "Akun dibuat");
  }

  async function handleLogout() {
    await authApi("logout", { token: getToken() });
    setToken("");
    setLoggedIn(false);
    setUsername(null);
    setBalance(0);
    showToast("Keluar");
  }

  function needLogin() {
    if (loggedIn) return false;
    setAuthOpen(true);
    setAuthMode("login");
    return true;
  }

  async function handleBuy(countryId: number, price: number) {
    if (needLogin()) return;
    setBusy(true);
    setError("");
    const r = await api("getNumber", {
      service: service!.code,
      country: countryId,
      server,
      estimate_price: price,
      idempotencyKey: `ord-${Date.now()}`,
    });
    setBusy(false);
    if (!r.success) {
      setError(r.error || "Gagal order");
      return;
    }
    const act = {
      ...r.data,
      service: service!.code,
      serviceName: service!.name,
    };
    setActivation(act);
    setOtp({ status: "STATUS_WAIT_CODE" });
    setTab("otp");
    const item: HistoryItem = {
      id: String(act.activation_id),
      activation_id: act.activation_id,
      phone: act.phone,
      price: act.price,
      service: service!.code,
      serviceName: service!.name,
      status: "STATUS_WAIT_CODE",
      createdAt: Date.now(),
    };
    setHistory((prev) => {
      const next = [item, ...prev].slice(0, 50);
      localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
      return next;
    });
    if (r.data.wallet_balance != null) setBalance(r.data.wallet_balance);
    else loadMe();
    showToast(`Nomor +${r.data.phone}`);
  }

  async function handleCancel() {
    if (!activation) return;
    setBusy(true);
    const r = await api("cancelActivation", {
      id: activation.activation_id,
      price: activation.price,
    });
    setBusy(false);
    if (r.success) {
      showToast("Refund");
      setActivation(null);
      setOtp(null);
      setTab("beli");
      loadMe();
    } else setError(r.error || "Gagal cancel");
  }

  async function handleDeposit() {
    if (needLogin()) return;
    setBusy(true);
    setError("");
    const r = await api("createDeposit", { amount: depositAmount });
    setBusy(false);
    if (!r.success) {
      setError(r.error || "Gagal QRIS");
      return;
    }
    setQris(r.data);
  }

  async function checkDepositStatus(silent = false) {
    if (!qris) return;
    const r = await api("checkDeposit", {
      transaction_id: qris.transaction_id,
      credit_amount: qris.credit_amount ?? depositAmount,
    });
    if (r.success && r.data?.status === "paid") {
      if (depositPollRef.current) clearTimeout(depositPollRef.current);
      showToast(
        r.data.credited
          ? `Top up +${formatRp(Number(r.data.credited))}`
          : "Pembayaran diterima"
      );
      if (r.data.wallet != null) setBalance(Number(r.data.wallet));
      else loadMe();
      setQris(null);
      setDepositOpen(false);
    } else if (r.data?.status === "expired") {
      setError("QRIS kedaluwarsa");
      setQris(null);
    } else if (!silent) showToast("Menunggu pembayaran...");
  }

  useEffect(() => {
    if (!qris?.transaction_id) return;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      await checkDepositStatus(true);
      if (!stopped) depositPollRef.current = setTimeout(tick, 3000);
    };
    depositPollRef.current = setTimeout(tick, 2500);
    return () => {
      stopped = true;
      if (depositPollRef.current) clearTimeout(depositPollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qris?.transaction_id]);

  const icon = SERVICE_ICON[service?.code || ""] || "📱";

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <div className="brand-mark">N</div>
            Nok<span>Store</span>
          </div>
          <div className="balance-chip">
            {loggedIn ? (
              <>
                <span style={{ opacity: 0.7, fontWeight: 600, fontSize: 11 }}>
                  {username}
                </span>
                {balance === null ? <span className="spinner" /> : formatRp(balance)}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setDepositOpen(true)}
                >
                  Top up
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setAuthMode("login");
                  setAuthOpen(true);
                }}
              >
                Login
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="container">
        {error && (
          <div className="error-box">
            {error}
            <button type="button" onClick={() => setError("")}>
              ✕
            </button>
          </div>
        )}

        {tab === "beli" && (
          <>
            <section className="hero">
              <h1>Nomor virtual & OTP</h1>
              <p>
                {loggedIn
                  ? "Pilih layanan dan negara, lalu beli."
                  : "Login / daftar dulu untuk top up dan beli nomor."}
              </p>
            </section>

            {!loggedIn && (
              <div className="banner">
                Belum masuk —{" "}
                <button
                  type="button"
                  style={{ textDecoration: "underline", fontWeight: 800 }}
                  onClick={() => setAuthOpen(true)}
                >
                  Login / Daftar
                </button>
              </div>
            )}

            <div className="mode-tabs" data-active={mode}>
              <button
                type="button"
                className={`mode-tab ${mode === "negara" ? "active" : ""}`}
                onClick={() => setMode("negara")}
              >
                🌐 Per negara
              </button>
              <button
                type="button"
                className={`mode-tab ${mode === "termurah" ? "active" : ""}`}
                onClick={() => setMode("termurah")}
              >
                🏷️ Termurah
              </button>
            </div>

            <div className="panel">
              <button type="button" className="svc-row" onClick={() => setSvcOpen(true)}>
                <div className="svc-icon">{icon}</div>
                <div className="svc-meta">
                  <div className="svc-label">Layanan</div>
                  <div className="svc-name">{service?.name || "Pilih"}</div>
                </div>
                <span className="chev">Ganti ▾</span>
              </button>
              <div className="server-seg">
                <button
                  type="button"
                  className={`server-opt ${server === "s2" ? "active" : ""}`}
                  onClick={() => setServer("s2")}
                >
                  <b>Server Plus</b>
                  <small>Hemat</small>
                </button>
                <button
                  type="button"
                  className={`server-opt ${server === "s1" ? "active" : ""}`}
                  onClick={() => setServer("s1")}
                >
                  <b>Server Express</b>
                  <small>Cepat</small>
                </button>
              </div>
            </div>

            <div className="quick">
              {QUICK.map((q) => (
                <button
                  key={q.code}
                  type="button"
                  className={`chip ${service?.code === q.code ? "active" : ""}`}
                  onClick={() => {
                    const f = services.find((s) => s.code === q.code);
                    if (f) setService(f);
                  }}
                >
                  {q.icon} {q.name}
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
              <button
                type="button"
                className="sort-btn"
                onClick={() => setSort((s) => (s === "price" ? "stock" : "price"))}
              >
                {sort === "price" ? "Harga" : "Stok"}
              </button>
            </div>

            {pricesLoading ? (
              <div className="skeleton" />
            ) : (
              offers.slice(0, 40).map((o, i) => {
                const name = countryName.get(o.countryId) || `Negara ${o.countryId}`;
                const m = metaFor(o.countryId);
                const best = sort === "price" && i === 0;
                return (
                  <div key={o.countryId} className={`offer ${best ? "best" : ""}`}>
                    <div className="offer-flag">{m.flag}</div>
                    <div>
                      <div className="offer-name">
                        {name}
                        {best && <span className="offer-badge">Termurah</span>}
                      </div>
                      <div className="stock">{formatCount(o.count)} stok</div>
                    </div>
                    <div className="offer-buy">
                      <div className="offer-price">{formatRp(o.priceIdr)}</div>
                      <button
                        type="button"
                        className="btn-buy"
                        disabled={busy}
                        onClick={() => handleBuy(o.countryId, o.priceIdr)}
                      >
                        Beli
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {tab === "otp" && (
          <>
            {!activation ? (
              <div className="panel" style={{ marginTop: 16 }}>
                <div className="empty">
                  <b>Belum ada OTP</b>
                  Beli nomor di tab Beli.
                </div>
              </div>
            ) : (
              <div className="ticket" style={{ marginTop: 16 }}>
                <div className="ticket-top">
                  <div className="ticket-label">Nomor</div>
                  <div className="ticket-number">+{activation.phone}</div>
                </div>
                <div className="ticket-cut" />
                <div className="ticket-bottom">
                  {otp?.code ? (
                    <>
                      <div className="otp-code">{otp.code}</div>
                      <button
                        type="button"
                        className="btn btn-success btn-block"
                        onClick={() => {
                          navigator.clipboard.writeText(otp.code!);
                          showToast("Disalin");
                        }}
                      >
                        Salin OTP
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="pulse" />
                      <div className="wait-title">Menunggu OTP</div>
                    </>
                  )}
                </div>
                <div className="row" style={{ padding: 12 }}>
                  {otp?.code ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-block"
                      onClick={() => {
                        setActivation(null);
                        setOtp(null);
                        setTab("beli");
                      }}
                    >
                      Selesai
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-danger btn-block"
                      onClick={handleCancel}
                      disabled={busy}
                    >
                      Cancel & refund
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {tab === "riwayat" && (
          <>
            <div className="page-head">
              <h2>Riwayat</h2>
            </div>
            {history.length === 0 ? (
              <div className="panel">
                <div className="empty">Belum ada order</div>
              </div>
            ) : (
              history.map((h) => (
                <div key={h.id} className="hist-card">
                  <div className="hist-ico">{SERVICE_ICON[h.service] || "📱"}</div>
                  <div className="hist-body">
                    <div className="hist-title">{h.serviceName}</div>
                    <div className="hist-sub">+{h.phone}</div>
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {tab === "profil" && (
          <>
            <div className="page-head">
              <h2>Profil</h2>
            </div>
            <div className="panel">
              {loggedIn ? (
                <>
                  <div className="ticket-label">@{username}</div>
                  <div
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 28,
                      fontWeight: 800,
                      margin: "6px 0 14px",
                    }}
                  >
                    {formatRp(balance || 0)}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    onClick={() => setDepositOpen(true)}
                  >
                    Top up
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-block"
                    style={{ marginTop: 8 }}
                    onClick={handleLogout}
                  >
                    Keluar
                  </button>
                </>
              ) : (
                <div className="empty">
                  <b>Belum login</b>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ marginTop: 12 }}
                    onClick={() => setAuthOpen(true)}
                  >
                    Login / Daftar
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* Auth sheet */}
      {authOpen && (
        <div className="sheet-backdrop" onClick={() => setAuthOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h3>{authMode === "login" ? "Masuk" : "Daftar"}</h3>
            <form onSubmit={handleAuth}>
              <label className="field-label">Username</label>
              <input
                className="input"
                value={authUser}
                onChange={(e) => setAuthUser(e.target.value)}
                placeholder="contoh: budi01"
                autoFocus
              />
              <label className="field-label">Password</label>
              <input
                className="input"
                type="password"
                value={authPass}
                onChange={(e) => setAuthPass(e.target.value)}
                placeholder="min 4 karakter"
              />
              <button
                type="submit"
                className="btn btn-primary btn-block"
                style={{ marginTop: 14 }}
                disabled={busy}
              >
                {busy ? <span className="spinner" /> : authMode === "login" ? "Masuk" : "Buat akun"}
              </button>
            </form>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              style={{ marginTop: 8 }}
              onClick={() =>
                setAuthMode((m) => (m === "login" ? "register" : "login"))
              }
            >
              {authMode === "login" ? "Belum punya akun? Daftar" : "Sudah punya akun? Login"}
            </button>
          </div>
        </div>
      )}

      {svcOpen && (
        <div className="sheet-backdrop" onClick={() => setSvcOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h3>Layanan</h3>
            <input
              className="input"
              placeholder="Cari"
              value={svcSearch}
              onChange={(e) => setSvcSearch(e.target.value)}
            />
            <div className="svc-list">
              {filteredServices.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  className="svc-pick"
                  onClick={() => {
                    setService(s);
                    setSvcOpen(false);
                  }}
                >
                  <span className="em">{SERVICE_ICON[s.code] || "📱"}</span>
                  <span>
                    <b>{s.name}</b>
                    <small>{s.code}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {depositOpen && (
        <div className="sheet-backdrop" onClick={() => !qris && setDepositOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h3>Top up</h3>
            {!qris ? (
              <>
                <label className="field-label">Nominal</label>
                <input
                  className="input"
                  type="number"
                  min={minDeposit}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                />
                <div className="amounts">
                  {presets.map((a) => (
                    <button
                      key={a}
                      type="button"
                      className={`amount-chip ${depositAmount === a ? "active" : ""}`}
                      onClick={() => setDepositAmount(a)}
                    >
                      {formatRp(a)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  disabled={busy}
                  onClick={handleDeposit}
                >
                  Buat QRIS
                </button>
              </>
            ) : (
              <>
                <div className="summary">
                  <div className="summary-row total">
                    <span>Bayar</span>
                    <span>{formatRp(qris.pay_amount || 0)}</span>
                  </div>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="qris-img"
                  src={qris.qr_image || qris.qris_url}
                  alt="QRIS"
                />
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => checkDepositStatus(false)}
                >
                  Cek status
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          {(
            [
              ["beli", "🛒", "Beli"],
              ["otp", "📩", "OTP"],
              ["riwayat", "📋", "Riwayat"],
              ["profil", "👤", "Profil"],
            ] as const
          ).map(([id, ico, label]) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${tab === id ? "active" : ""}`}
              onClick={() => setTab(id)}
            >
              <span className="ni">{ico}</span>
              {label}
            </button>
          ))}
        </div>
      </nav>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
