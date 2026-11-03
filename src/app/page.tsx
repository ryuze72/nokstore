"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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

const POPULAR = [
  { code: "wa", name: "WhatsApp" },
  { code: "tg", name: "Telegram" },
  { code: "ig", name: "Instagram" },
  { code: "fb", name: "Facebook" },
  { code: "go", name: "Google" },
  { code: "tw", name: "Twitter/X" },
  { code: "lf", name: "TikTok" },
  { code: "ds", name: "Discord" },
  { code: "sp", name: "Shopee" },
  { code: "mm", name: "Microsoft" },
];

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
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "jt";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "rb";
  return String(n);
}

export default function Home() {
  const [step, setStep] = useState(1);
  const [balance, setBalance] = useState<number | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [search, setSearch] = useState("");
  const [service, setService] = useState<Service | null>(null);
  const [country, setCountry] = useState<Country | null>(null);
  const [server, setServer] = useState<"s1" | "s2">("s2");
  const [priceRows, setPriceRows] = useState<PriceRow[]>([]);
  const [pricesLoading, setPricesLoading] = useState(false);
  const [onlyStock, setOnlyStock] = useState(true);
  const [activation, setActivation] = useState<Activation | null>(null);
  const [otp, setOtp] = useState<{ code?: string; sms?: string; status: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState(50000);
  const [qris, setQris] = useState<{
    transaction_id: string;
    qris_url: string;
    expires_at: string;
  } | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadBalance = useCallback(async () => {
    const r = await api("getBalance");
    if (r.success) setBalance(r.data?.balance ?? 0);
  }, []);

  const loadCatalog = useCallback(async () => {
    const [svc, cty] = await Promise.all([api("getServices"), api("getCountries")]);
    if (svc.success) setServices(svc.data || []);
    if (cty.success) setCountries(cty.data || []);
  }, []);

  useEffect(() => {
    loadBalance();
    loadCatalog();
  }, [loadBalance, loadCatalog]);

  // Load prices when service or server changes
  useEffect(() => {
    if (!service || step !== 2) return;
    let cancelled = false;
    (async () => {
      setPricesLoading(true);
      setPriceRows([]);
      const r = await api("getPrices", { service: service.code, server });
      if (cancelled) return;
      if (r.success && r.data?.rows) {
        setPriceRows(r.data.rows);
      }
      setPricesLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [service, server, step]);

  // Poll OTP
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

  const countryMap = useMemo(() => {
    const m = new Map<number, Country>();
    countries.forEach((c) => m.set(c.id, c));
    return m;
  }, [countries]);

  const countryOffers = useMemo(() => {
    const byId = new Map<number, PriceRow>();
    for (const row of priceRows) {
      if (row.service !== service?.code) continue;
      byId.set(row.countryId, row);
    }

    let list = countries.map((c) => {
      const p = byId.get(c.id);
      return {
        country: c,
        count: p?.count ?? 0,
        priceIdr: p?.priceIdr ?? 0,
        hasPrice: !!p,
      };
    });

    // Prefer countries that have stock data
    list = list.filter((x) => x.hasPrice || !onlyStock);
    if (onlyStock) list = list.filter((x) => x.count > 0);

    const q = search.toLowerCase().trim();
    if (q) {
      list = list.filter(
        (x) =>
          x.country.name.toLowerCase().includes(q) ||
          String(x.country.id).includes(q)
      );
    }

    list.sort((a, b) => {
      // Indonesia first
      if (a.country.id === 6) return -1;
      if (b.country.id === 6) return 1;
      // more stock first
      if (b.count !== a.count) return b.count - a.count;
      return a.country.name.localeCompare(b.country.name);
    });

    return list;
  }, [countries, priceRows, service, search, onlyStock]);

  const selectedOffer = country
    ? countryOffers.find((o) => o.country.id === country.id)
    : null;

  const filteredServices = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return services;
    return services.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
  }, [services, search]);

  function pickService(s: Service) {
    setService(s);
    setCountry(null);
    setSearch("");
    setError("");
    setStep(2);
  }

  async function handleOrder() {
    if (!service || !country) return;
    setBusy(true);
    setError("");
    try {
      const r = await api("getNumber", {
        service: service.code,
        country: country.id,
        server,
        idempotencyKey: `ord-${Date.now()}`,
      });
      if (!r.success) {
        setError(r.error || "Gagal order nomor");
        return;
      }
      setActivation(r.data);
      setOtp({ status: "STATUS_WAIT_CODE" });
      setStep(3);
      loadBalance();
      showToast(`Nomor didapat: +${r.data.phone}`);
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
      showToast("Aktivasi dibatalkan, saldo dikembalikan");
      setActivation(null);
      setOtp(null);
      setStep(1);
      loadBalance();
    } else {
      setError(r.error || "Gagal cancel");
    }
  }

  async function handleFinish() {
    if (!activation) return;
    await api("setStatus", { id: activation.activation_id, status: 6 });
    showToast("Aktivasi selesai");
    setActivation(null);
    setOtp(null);
    setStep(1);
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
      showToast("Deposit berhasil!");
      setQris(null);
      setDepositOpen(false);
      loadBalance();
    } else if (r.data?.status === "expired") {
      setError("QRIS sudah expired");
      setQris(null);
    } else {
      showToast("Masih menunggu pembayaran...");
    }
  }

  function restart() {
    setActivation(null);
    setOtp(null);
    setService(null);
    setCountry(null);
    setError("");
    setStep(1);
    setSearch("");
  }

  return (
    <>
      <header className="header">
        <div className="container header-inner">
          <div className="logo">
            Nok<span>Store</span>
          </div>
          <div className="balance-pill">
            {balance === null ? (
              <span className="spinner" />
            ) : (
              <span>{formatRp(balance)}</span>
            )}
            <button
              className="btn btn-primary"
              style={{ padding: "6px 14px", fontSize: 12, borderRadius: 999 }}
              onClick={() => setDepositOpen(true)}
            >
              Top Up
            </button>
          </div>
        </div>
      </header>

      <main className="container" style={{ paddingTop: 22, paddingBottom: 64 }}>
        <div className="steps">
          <div className={`step ${step === 1 ? "active" : step > 1 ? "done" : ""}`}>
            1 · Aplikasi
          </div>
          <div className={`step ${step === 2 ? "active" : step > 2 ? "done" : ""}`}>
            2 · Negara
          </div>
          <div className={`step ${step === 3 ? "active" : ""}`}>3 · OTP</div>
        </div>

        {error && (
          <div
            className="card"
            style={{
              marginBottom: 14,
              borderColor: "rgba(239,68,68,0.4)",
              color: "var(--danger)",
              fontSize: 14,
              padding: "12px 16px",
            }}
          >
            {error}
          </div>
        )}

        {/* STEP 1 — Service */}
        {step === 1 && (
          <div className="card">
            <h2 style={{ fontSize: 18, marginBottom: 4 }}>Pilih Aplikasi</h2>
            <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 14 }}>
              {services.length > 0
                ? `${services.length.toLocaleString("id-ID")} layanan tersedia`
                : "Memuat katalog..."}
            </p>

            <div className="quick-row">
              {POPULAR.map((p) => {
                const found =
                  services.find((s) => s.code === p.code) ||
                  services.find((s) => s.name.toLowerCase() === p.name.toLowerCase());
                return (
                  <button
                    key={p.code}
                    className="quick-chip"
                    onClick={() => {
                      if (found) pickService(found);
                      else {
                        setSearch(p.name);
                      }
                    }}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>

            <input
              className="input"
              placeholder="Cari WhatsApp, Telegram, Shopee..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ marginBottom: 14 }}
            />

            {services.length === 0 ? (
              <div className="empty">
                <span className="spinner" style={{ marginBottom: 10 }} />
                <div>Memuat layanan...</div>
              </div>
            ) : (
              <div className="service-grid">
                {filteredServices.slice(0, 80).map((s) => (
                  <button
                    key={s.code}
                    className={`service-item ${service?.code === s.code ? "selected" : ""}`}
                    onClick={() => pickService(s)}
                  >
                    <div className="name">{s.name}</div>
                    <div className="code">{s.code}</div>
                  </button>
                ))}
              </div>
            )}

            {services.length > 0 && filteredServices.length === 0 && (
              <p className="empty">Tidak ditemukan</p>
            )}
            {filteredServices.length > 80 && (
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                  textAlign: "center",
                  marginTop: 12,
                }}
              >
                Menampilkan 80 dari {filteredServices.length} — ketik pencarian untuk memfilter
              </p>
            )}
          </div>
        )}

        {/* STEP 2 — Country + stock + price */}
        {step === 2 && service && (
          <div className="card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 12,
                marginBottom: 14,
              }}
            >
              <div>
                <h2 style={{ fontSize: 18 }}>Pilih Negara</h2>
                <p style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 2 }}>
                  <strong style={{ color: "var(--text)" }}>{service.name}</strong>
                  <span style={{ margin: "0 6px", opacity: 0.4 }}>·</span>
                  <span className="badge badge-muted">{service.code}</span>
                </p>
              </div>
              <button className="btn btn-ghost" style={{ padding: "8px 12px" }} onClick={() => setStep(1)}>
                Ganti
              </button>
            </div>

            <div className="server-toggle">
              <button
                className={`server-opt ${server === "s2" ? "active" : ""}`}
                onClick={() => {
                  setServer("s2");
                  setCountry(null);
                }}
              >
                <div className="stitle">Server Plus</div>
                <div className="sdesc">Lebih hemat · stok besar</div>
              </button>
              <button
                className={`server-opt ${server === "s1" ? "active" : ""}`}
                onClick={() => {
                  setServer("s1");
                  setCountry(null);
                }}
              >
                <div className="stitle">Server Express</div>
                <div className="sdesc">Lebih cepat · harga beda</div>
              </button>
            </div>

            <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
              <input
                className="input"
                placeholder="Cari negara..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ flex: 1 }}
              />
              <button
                className={`btn ${onlyStock ? "btn-primary" : "btn-ghost"}`}
                style={{ padding: "10px 12px", fontSize: 12, whiteSpace: "nowrap" }}
                onClick={() => setOnlyStock((v) => !v)}
                title="Tampilkan hanya yang ada stok"
              >
                {onlyStock ? "Stok saja" : "Semua"}
              </button>
            </div>

            {pricesLoading ? (
              <div className="empty">
                <span className="spinner" style={{ marginBottom: 8 }} />
                <div>Cek stok & harga...</div>
              </div>
            ) : countryOffers.length === 0 ? (
              <div className="empty">
                Tidak ada negara dengan stok untuk layanan ini.
                <br />
                <button
                  className="btn btn-ghost"
                  style={{ marginTop: 12 }}
                  onClick={() => setOnlyStock(false)}
                >
                  Tampilkan semua negara
                </button>
              </div>
            ) : (
              <div className="country-list">
                {countryOffers.map((o) => {
                  const selected = country?.id === o.country.id;
                  const out = o.count <= 0;
                  return (
                    <button
                      key={o.country.id}
                      className={`country-item ${selected ? "selected" : ""} ${out ? "disabled" : ""}`}
                      disabled={out}
                      onClick={() => !out && setCountry(o.country)}
                    >
                      <div>
                        <div className="cname">{o.country.name}</div>
                        <div className="meta">
                          {o.count > 0 ? (
                            <span className="badge badge-success">
                              {formatCount(o.count)} stok
                            </span>
                          ) : (
                            <span className="badge badge-muted">Habis</span>
                          )}
                          {o.country.id === 6 && (
                            <span className="badge badge-accent">Lokal</span>
                          )}
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        {o.priceIdr > 0 ? (
                          <div className="price">{formatRp(o.priceIdr)}</div>
                        ) : (
                          <div className="stock">—</div>
                        )}
                        <div className="stock">est.</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedOffer && selectedOffer.count > 0 && (
              <div className="summary-bar" style={{ marginTop: 14 }}>
                <span>
                  {service.name} · {selectedOffer.country.name}
                </span>
                <span>
                  Stok <strong>{formatCount(selectedOffer.count)}</strong>
                </span>
                <span>
                  Harga est. <strong>{formatRp(selectedOffer.priceIdr)}</strong>
                </span>
              </div>
            )}

            <button
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 12 }}
              disabled={!country || busy || (selectedOffer?.count ?? 0) <= 0}
              onClick={handleOrder}
            >
              {busy ? (
                <span className="spinner" />
              ) : country ? (
                `Order nomor · ${selectedOffer?.priceIdr ? formatRp(selectedOffer.priceIdr) : "..."}`
              ) : (
                "Pilih negara dulu"
              )}
            </button>
            <p
              style={{
                fontSize: 11,
                color: "var(--text-muted)",
                textAlign: "center",
                marginTop: 10,
              }}
            >
              Nomor di-assign otomatis dari pool stok. Harga final mengikuti tagihan API.
            </p>
          </div>
        )}

        {/* STEP 3 — Number + OTP */}
        {step === 3 && activation && (
          <div className="card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: 14,
                alignItems: "center",
              }}
            >
              <h2 style={{ fontSize: 18 }}>Nomor & OTP</h2>
              <button className="btn btn-ghost" onClick={restart} style={{ fontSize: 13, padding: "8px 12px" }}>
                Mulai ulang
              </button>
            </div>

            <div className="phone-card">
              <div className="label">Nomor virtual</div>
              <div className="number">+{activation.phone}</div>
              <div className="tags">
                <span className="badge badge-accent">{service?.name}</span>
                <span className="badge badge-muted">{formatRp(activation.price)}</span>
                <span className="badge badge-muted">ID {activation.activation_id}</span>
              </div>
            </div>

            <div className={`otp-box ${otp?.code ? "has-code" : ""}`}>
              {otp?.status === "STATUS_OK" && otp.code ? (
                <>
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Kode OTP</div>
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
                  <div className="spinner" style={{ margin: "0 auto 12px", width: 26, height: 26 }} />
                  <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
                    Menunggu OTP masuk...
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
                    Biasanya 10–60 detik · auto-refresh
                  </div>
                </>
              )}
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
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
                Salin Nomor
              </button>
            </div>
          </div>
        )}

        <p className="footer-note">NokStore · nomor virtual via Nokos API</p>

        {/* Deposit modal */}
        {depositOpen && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.72)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 80,
              padding: 16,
              backdropFilter: "blur(4px)",
            }}
            onClick={() => !qris && setDepositOpen(false)}
          >
            <div
              className="card"
              style={{ width: "100%", maxWidth: 400 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 style={{ fontSize: 18, marginBottom: 16 }}>Top Up Saldo</h2>

              {!qris ? (
                <>
                  <label style={{ fontSize: 13, color: "var(--text-muted)" }}>
                    Nominal (min Rp 10.000)
                  </label>
                  <input
                    className="input"
                    type="number"
                    min={10000}
                    step={10000}
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(Number(e.target.value))}
                    style={{ marginTop: 6, marginBottom: 14 }}
                  />
                  <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                    {[20000, 50000, 100000, 200000].map((a) => (
                      <button
                        key={a}
                        className={`btn ${depositAmount === a ? "btn-primary" : "btn-ghost"}`}
                        style={{ fontSize: 12, padding: "7px 12px" }}
                        onClick={() => setDepositAmount(a)}
                      >
                        {formatRp(a)}
                      </button>
                    ))}
                  </div>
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
                  <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 12 }}>
                    Scan QRIS di bawah. Saldo otomatis masuk setelah bayar.
                  </p>
                  {qris.qris_url.startsWith("data:") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qris.qris_url}
                      alt="QRIS"
                      style={{ width: "100%", borderRadius: 10, background: "#fff" }}
                    />
                  ) : (
                    <p style={{ fontSize: 12, wordBreak: "break-all" }}>{qris.qris_url}</p>
                  )}
                  <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                    <button className="btn btn-primary" style={{ flex: 1 }} onClick={checkDepositStatus}>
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
      </main>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
