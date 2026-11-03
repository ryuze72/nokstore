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
  countryId?: number;
  createdAt?: number;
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
  countryId?: number;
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

const FAQ = [
  {
    q: "Bagaimana cara top up?",
    a: "Tekan Top up → pilih nominal → scan QRIS. Setelah bayar, saldo masuk otomatis.",
  },
  {
    q: "OTP tidak masuk?",
    a: "Tunggu 1–2 menit. Jika masih kosong, cancel & refund, lalu coba negara/server lain.",
  },
  {
    q: "Bisa refund?",
    a: "Ya, selama OTP belum diterima. Tekan Cancel & refund di halaman OTP.",
  },
  {
    q: "Bedanya Server Plus & Express?",
    a: "Plus lebih hemat. Express biasanya stok/kecepatan lebih baik untuk layanan tertentu.",
  },
];

const LOCAL_KEY = "nokstore_orders_v1";

function loadLocalHistory(): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as HistoryItem[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveLocalHistory(items: HistoryItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LOCAL_KEY, JSON.stringify(items.slice(0, 50)));
}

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

function formatTime(ts: number) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return "";
  }
}

function statusLabel(s: string) {
  const u = (s || "").toUpperCase();
  if (u.includes("OK") || u === "COMPLETED" || u === "DONE") return { text: "Selesai", cls: "ok" };
  if (u.includes("CANCEL") || u.includes("REFUND")) return { text: "Refund", cls: "bad" };
  if (u.includes("WAIT") || u.includes("PENDING")) return { text: "Menunggu OTP", cls: "wait" };
  return { text: s || "—", cls: "" };
}

type Tab = "beli" | "riwayat" | "profil" | "otp";

export default function Home() {
  const [tab, setTab] = useState<Tab>("beli");
  const [mode, setMode] = useState<"termurah" | "negara">("termurah");
  const [balance, setBalance] = useState<number | null>(null);
  const [nokosBalance, setNokosBalance] = useState<number | null>(null);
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
  const [markupPct, setMarkupPct] = useState(0);
  const [presets, setPresets] = useState<number[]>([1000, 5000, 10000, 20000, 50000, 100000]);
  const [minDeposit, setMinDeposit] = useState(1000);
  const [announcement, setAnnouncement] = useState("");
  const [maintenance, setMaintenance] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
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

  const pushHistory = useCallback((item: HistoryItem) => {
    setHistory((prev) => {
      const next = [item, ...prev.filter((x) => x.activation_id !== item.activation_id)].slice(
        0,
        50
      );
      saveLocalHistory(next);
      return next;
    });
  }, []);

  const updateHistoryStatus = useCallback(
    (activationId: number, status: string, code?: string) => {
      setHistory((prev) => {
        const next = prev.map((h) =>
          h.activation_id === activationId
            ? { ...h, status, code: code || h.code }
            : h
        );
        saveLocalHistory(next);
        return next;
      });
    },
    []
  );

  const loadBalance = useCallback(async () => {
    const r = await api("getBalance");
    if (r.success) {
      setBalance(r.data?.balance ?? 0);
      setNokosBalance(r.data?.nokos_balance ?? null);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    const local = loadLocalHistory();
    setHistory(local);

    try {
      const r = await api("getHistory", { limit: 30 });
      if (r.success && Array.isArray(r.data) && r.data.length > 0) {
        const mapped: HistoryItem[] = r.data.map(
          (row: Record<string, unknown>, i: number) => ({
            id: String(row.id ?? row.activation_id ?? i),
            activation_id: Number(row.activation_id ?? row.id ?? 0),
            phone: String(row.phone ?? row.number ?? ""),
            price: Number(row.price ?? row.cost ?? 0),
            service: String(row.service ?? ""),
            serviceName: String(row.service_name ?? row.service ?? ""),
            status: String(row.status ?? ""),
            code: row.code ? String(row.code) : undefined,
            createdAt: row.created_at
              ? Date.parse(String(row.created_at))
              : Date.now(),
            countryId: row.country ? Number(row.country) : undefined,
          })
        );
        // merge: API first, then local missing
        const ids = new Set(mapped.map((m) => m.activation_id));
        const merged = [
          ...mapped,
          ...local.filter((l) => !ids.has(l.activation_id)),
        ].slice(0, 50);
        setHistory(merged);
        saveLocalHistory(merged);
      }
    } catch {
      /* keep local */
    }
    setHistoryLoading(false);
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
        return list.find((s) => s.code === "wa") || list[0] || null;
      });
    }
    if (cty.success) setCountries(cty.data || []);
    if (cfg.success && cfg.data) {
      if (cfg.data.markupPct != null) setMarkupPct(Number(cfg.data.markupPct));
      if (cfg.data.markup_pct != null) setMarkupPct(Number(cfg.data.markup_pct));
      if (Array.isArray(cfg.data.presets) && cfg.data.presets.length)
        setPresets(cfg.data.presets.map(Number));
      const min = Number(cfg.data.min_amount ?? cfg.data.minDeposit ?? 1000);
      if (min > 0) setMinDeposit(min);
      if (cfg.data.announcement) setAnnouncement(String(cfg.data.announcement));
      if (cfg.data.maintenance != null) setMaintenance(Boolean(cfg.data.maintenance));
      if (cfg.data.defaultServer === "s1" || cfg.data.defaultServer === "s2")
        setServer(cfg.data.defaultServer);
    }
  }, []);

  useEffect(() => {
    loadBalance();
    loadCatalog();
    setHistory(loadLocalHistory());
  }, [loadBalance, loadCatalog]);

  useEffect(() => {
    if (tab === "riwayat") loadHistory();
  }, [tab, loadHistory]);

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
          updateHistoryStatus(activation.activation_id, "STATUS_OK", r.data.code);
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
  }, [activation, otp?.status, loadBalance, updateHistoryStatus]);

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
        (countryName.get(a.countryId) || "").localeCompare(
          countryName.get(b.countryId) || ""
        )
      );
    } else if (sort === "price") {
      rows = [...rows].sort((a, b) => a.priceIdr - b.priceIdr);
    } else {
      rows = [...rows].sort((a, b) => b.count - a.count);
    }
    return rows;
  }, [priceRows, service, countrySearch, countryName, sort, mode]);

  const maxStock = useMemo(
    () => Math.max(1, ...offers.map((o) => o.count), 1),
    [offers]
  );

  const filteredServices = useMemo(() => {
    const q = svcSearch.toLowerCase().trim();
    if (!q) return services;
    return services.filter(
      (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
  }, [services, svcSearch]);

  async function handleBuy(countryId: number) {
    if (!service || maintenance) return;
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
        setError(r.error || "Gagal order");
        return;
      }
      const act: Activation = {
        ...r.data,
        service: service.code,
        serviceName: service.name,
        countryId,
        createdAt: Date.now(),
      };
      setActivation(act);
      setOtp({ status: "STATUS_WAIT_CODE" });
      setTab("otp");
      pushHistory({
        id: String(act.activation_id),
        activation_id: act.activation_id,
        phone: act.phone,
        price: act.price,
        service: service.code,
        serviceName: service.name,
        status: "STATUS_WAIT_CODE",
        createdAt: Date.now(),
        countryId,
      });
      loadBalance();
      showToast(`Nomor +${r.data.phone}`);
    } catch {
      setError("Koneksi gagal");
    } finally {
      setBusy(false);
    }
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
      showToast("Dibatalkan · refund");
      updateHistoryStatus(activation.activation_id, "CANCELLED");
      setActivation(null);
      setOtp(null);
      setTab("beli");
      loadBalance();
    } else setError(r.error || "Gagal cancel");
  }

  async function handleFinish() {
    if (!activation) return;
    await api("setStatus", { id: activation.activation_id, status: 6 });
    updateHistoryStatus(activation.activation_id, "STATUS_OK", otp?.code);
    showToast("Selesai");
    setActivation(null);
    setOtp(null);
    setTab("beli");
  }

  async function handleDeposit() {
    setBusy(true);
    setError("");
    const r = await api("createDeposit", { amount: depositAmount });
    setBusy(false);
    if (!r.success) {
      setError(r.error || "Gagal buat QRIS");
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
        r.data.already_credited
          ? "Sudah tercatat"
          : `Top up +${formatRp(Number(r.data.credited || qris.credit_amount || 0))}`
      );
      if (r.data.wallet != null) setBalance(Number(r.data.wallet));
      else loadBalance();
      setQris(null);
      setDepositOpen(false);
    } else if (r.data?.status === "expired" || r.data?.status === "canceled") {
      if (depositPollRef.current) clearTimeout(depositPollRef.current);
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

  function openHistoryItem(h: HistoryItem) {
    if (h.status === "STATUS_WAIT_CODE" || (h.status || "").includes("WAIT")) {
      setActivation({
        activation_id: h.activation_id,
        phone: h.phone,
        price: h.price,
        expires_at: "",
        service: h.service,
        serviceName: h.serviceName,
        countryId: h.countryId,
      });
      setOtp({ status: "STATUS_WAIT_CODE", code: h.code });
      setTab("otp");
      return;
    }
    if (h.code) {
      navigator.clipboard?.writeText(h.code);
      showToast("OTP disalin");
    } else if (h.phone) {
      navigator.clipboard?.writeText("+" + h.phone.replace(/^\+/, ""));
      showToast("Nomor disalin");
    }
  }

  const icon = SERVICE_ICON[service?.code || ""] || "📱";
  const waitingCount = history.filter(
    (h) => (h.status || "").includes("WAIT") || h.status === "STATUS_WAIT_CODE"
  ).length;

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <div className="brand-mark">N</div>
            Nok<span>Store</span>
          </div>
          <div className="balance-chip">
            {balance === null ? <span className="spinner" /> : formatRp(balance)}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setDepositOpen(true)}
            >
              Top up
            </button>
          </div>
        </div>
      </header>

      <main className="container">
        {error && (
          <div className="error-box" role="alert">
            {error}
            <button
              type="button"
              style={{ marginLeft: 8, opacity: 0.8 }}
              onClick={() => setError("")}
            >
              ✕
            </button>
          </div>
        )}

        {/* ───── BELI ───── */}
        {tab === "beli" && (
          <>
            {maintenance && (
              <div className="banner danger">Pembelian sementara nonaktif.</div>
            )}
            {announcement && !maintenance && (
              <div className="banner">{announcement}</div>
            )}

            <section className="hero">
              <h1>Nomor virtual & OTP</h1>
              <p>Pilih layanan, bandingkan harga, kode masuk dalam hitungan detik.</p>
            </section>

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
                  <div className="svc-name">{service?.name || "Pilih layanan"}</div>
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
                  <small>Harga hemat</small>
                </button>
                <button
                  type="button"
                  className={`server-opt ${server === "s1" ? "active" : ""}`}
                  onClick={() => setServer("s1")}
                >
                  <b>Server Express</b>
                  <small>Lebih cepat</small>
                </button>
              </div>
            </div>

            <div className="quick">
              {QUICK.map((q) => (
                <button
                  key={q.code}
                  type="button"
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
                  type="button"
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
              </>
            ) : !service ? (
              <div className="empty">
                <b>Pilih layanan</b>
                Mulai dari WhatsApp atau Telegram.
              </div>
            ) : offers.length === 0 ? (
              <div className="empty">
                <b>Stok kosong</b>
                Coba ganti server atau layanan.
              </div>
            ) : (
              <>
                <div className="list-meta">{offers.length} negara tersedia</div>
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
                            <i
                              style={{
                                width: `${Math.max(8, (o.count / maxStock) * 100)}%`,
                              }}
                            />
                          </div>
                          {formatCount(o.count)} stok
                        </div>
                      </div>
                      <div className="offer-buy">
                        <div className="offer-price">{formatRp(o.priceIdr)}</div>
                        <button
                          type="button"
                          className="btn-buy"
                          disabled={busy || maintenance}
                          onClick={() => handleBuy(o.countryId)}
                        >
                          {busy ? <span className="spinner" /> : "Beli"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </>
        )}

        {/* ───── OTP ───── */}
        {tab === "otp" && (
          <>
            {!activation ? (
              <div className="panel" style={{ marginTop: 16 }}>
                <div className="empty">
                  <b>Belum ada OTP aktif</b>
                  Beli nomor dulu di tab Beli.
                  <div style={{ marginTop: 14 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setTab("beli")}
                    >
                      Ke tab Beli
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="page-head">
                  <h2>Nomor & OTP</h2>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setTab("beli")}
                  >
                    Kembali
                  </button>
                </div>
                <div className="ticket">
                  <div className="ticket-top">
                    <div className="ticket-label">Nomor virtual</div>
                    <div className="ticket-number">+{activation.phone}</div>
                    <div className="tags">
                      <span className="tag">
                        {activation.serviceName || service?.name || "Layanan"}
                      </span>
                      <span className="tag">{formatRp(activation.price)}</span>
                      <button
                        type="button"
                        className="tag"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            "+" + String(activation.phone).replace(/^\+/, "")
                          );
                          showToast("Nomor disalin");
                        }}
                      >
                        Salin nomor
                      </button>
                    </div>
                  </div>
                  <div className="ticket-cut" />
                  <div className="ticket-bottom">
                    {otp?.status === "STATUS_OK" && otp.code ? (
                      <>
                        <div className="ticket-label">Kode OTP</div>
                        <div className="otp-code">{otp.code}</div>
                        {otp.sms && (
                          <p style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 10 }}>
                            {otp.sms}
                          </p>
                        )}
                        <button
                          type="button"
                          className="btn btn-success btn-block"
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
                        <div className="pulse" />
                        <div className="wait-title">Menunggu OTP</div>
                        <div className="wait-sub">Auto-refresh · biasanya 10–60 detik</div>
                      </>
                    )}
                  </div>
                </div>
                <div className="row">
                  {otp?.status === "STATUS_OK" ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-block"
                      onClick={handleFinish}
                    >
                      Selesai
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-danger btn-block"
                      disabled={busy}
                      onClick={handleCancel}
                    >
                      Cancel & refund
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* ───── RIWAYAT ───── */}
        {tab === "riwayat" && (
          <>
            <div className="page-head">
              <h2>Riwayat</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => loadHistory()}
                disabled={historyLoading}
              >
                {historyLoading ? <span className="spinner" /> : "Refresh"}
              </button>
            </div>

            {historyLoading && history.length === 0 ? (
              <div className="skeleton" />
            ) : history.length === 0 ? (
              <div className="panel">
                <div className="empty">
                  <b>Belum ada order</b>
                  Riwayat muncul setelah kamu beli nomor.
                </div>
              </div>
            ) : (
              history.map((h) => {
                const st = statusLabel(h.status);
                return (
                  <button
                    key={h.id + String(h.activation_id)}
                    type="button"
                    className="hist-card"
                    onClick={() => openHistoryItem(h)}
                  >
                    <div className="hist-ico">
                      {SERVICE_ICON[h.service] || "📱"}
                    </div>
                    <div className="hist-body">
                      <div className="hist-title">
                        {h.serviceName || h.service || "Order"}
                        <span className={`hist-st ${st.cls}`}>{st.text}</span>
                      </div>
                      <div className="hist-sub">
                        +{h.phone}
                        {h.code ? ` · OTP ${h.code}` : ""}
                      </div>
                      <div className="hist-meta">
                        {formatTime(h.createdAt)}
                        {h.price ? ` · ${formatRp(h.price)}` : ""}
                      </div>
                    </div>
                    <span className="chev">›</span>
                  </button>
                );
              })
            )}
          </>
        )}

        {/* ───── PROFIL ───── */}
        {tab === "profil" && (
          <>
            <div className="page-head">
              <h2>Profil</h2>
            </div>

            <div className="panel">
              <div className="ticket-label">Saldo toko</div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 28,
                  fontWeight: 800,
                  margin: "4px 0 14px",
                }}
              >
                {balance === null ? "…" : formatRp(balance)}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={() => setDepositOpen(true)}
              >
                Top up QRIS
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                style={{ marginTop: 8 }}
                onClick={() => loadBalance()}
              >
                Refresh saldo
              </button>
            </div>

            <div className="panel">
              <div className="stat">
                <span>Saldo toko (ByFast)</span>
                <strong>{balance === null ? "—" : formatRp(balance)}</strong>
              </div>
              <div className="stat">
                <span>Saldo provider (Nokos)</span>
                <strong>
                  {nokosBalance === null ? "—" : formatRp(nokosBalance)}
                </strong>
              </div>
              <div className="stat">
                <span>Order tersimpan</span>
                <strong>{history.length}</strong>
              </div>
              <div className="stat">
                <span>Menunggu OTP</span>
                <strong>{waitingCount}</strong>
              </div>
            </div>

            <div className="panel">
              <h3 style={{ fontSize: 15, marginBottom: 10 }}>Bantuan</h3>
              {FAQ.map((f, i) => (
                <div key={f.q} className="faq-item">
                  <button
                    type="button"
                    className="faq-q"
                    onClick={() => setFaqOpen(faqOpen === i ? null : i)}
                  >
                    {f.q}
                    <span>{faqOpen === i ? "−" : "+"}</span>
                  </button>
                  {faqOpen === i && <div className="faq-a">{f.a}</div>}
                </div>
              ))}
            </div>

            <p
              style={{
                textAlign: "center",
                fontSize: 12,
                color: "var(--ink-3)",
                marginTop: 8,
              }}
            >
              NokStore · nomor virtual & OTP
            </p>
          </>
        )}
      </main>

      {/* Service sheet */}
      {svcOpen && (
        <div className="sheet-backdrop" onClick={() => setSvcOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h3>Pilih layanan</h3>
            <input
              className="input"
              placeholder="Cari..."
              value={svcSearch}
              onChange={(e) => setSvcSearch(e.target.value)}
              autoFocus
            />
            <div className="svc-list">
              {filteredServices.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  className={`svc-pick ${service?.code === s.code ? "active" : ""}`}
                  onClick={() => {
                    setService(s);
                    setSvcOpen(false);
                    setSvcSearch("");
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

      {/* Deposit sheet */}
      {depositOpen && (
        <div className="sheet-backdrop" onClick={() => !qris && setDepositOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h3>Top up saldo</h3>
            {!qris ? (
              <>
                <label className="field-label">
                  Nominal (min {formatRp(minDeposit)})
                </label>
                <input
                  className="input"
                  type="number"
                  min={minDeposit}
                  step={1000}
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
                {markupPct > 0 && (
                  <div className="summary">
                    <div className="summary-row">
                      <span>Nominal</span>
                      <span>{formatRp(depositAmount)}</span>
                    </div>
                    <div className="summary-row total">
                      <span>Total bayar</span>
                      <span>
                        {formatRp(Math.ceil(depositAmount * (1 + markupPct / 100)))}
                      </span>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  disabled={busy || depositAmount < minDeposit}
                  onClick={handleDeposit}
                >
                  {busy ? <span className="spinner" /> : "Buat QRIS"}
                </button>
              </>
            ) : (
              <>
                <div className="summary">
                  <div className="summary-row total">
                    <span>Total bayar</span>
                    <span>
                      {formatRp(qris.pay_amount ?? qris.credit_amount ?? 0)}
                    </span>
                  </div>
                </div>
                <p style={{ textAlign: "center", fontSize: 13, color: "var(--ink-3)" }}>
                  Scan QRIS · dicek otomatis
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="qris-img"
                  src={
                    qris.qr_image ||
                    qris.qris_url ||
                    `/api/qris-image?trx=${encodeURIComponent(qris.transaction_id)}`
                  }
                  alt="QRIS"
                />
                <div className="row" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    onClick={() => checkDepositStatus(false)}
                  >
                    Cek status
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      if (depositPollRef.current) clearTimeout(depositPollRef.current);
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
            type="button"
            className={`nav-item ${tab === "beli" ? "active" : ""}`}
            onClick={() => setTab("beli")}
          >
            <span className="ni">🛒</span>
            Beli
          </button>
          <button
            type="button"
            className={`nav-item ${tab === "otp" ? "active" : ""}`}
            onClick={() => setTab("otp")}
          >
            <span className="ni">📩</span>
            OTP
          </button>
          <button
            type="button"
            className={`nav-item ${tab === "riwayat" ? "active" : ""}`}
            onClick={() => setTab("riwayat")}
          >
            <span className="ni">📋</span>
            Riwayat
          </button>
          <button
            type="button"
            className={`nav-item ${tab === "profil" ? "active" : ""}`}
            onClick={() => setTab("profil")}
          >
            <span className="ni">👤</span>
            Profil
          </button>
        </div>
      </nav>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
