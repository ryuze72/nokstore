"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Service = { code: string; name: string };
type Country = { id: number; name: string; prefix: string };
type Activation = {
  activation_id: number;
  phone: string;
  price: number;
  expires_at: string;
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

export default function Home() {
  const [step, setStep] = useState(1);
  const [balance, setBalance] = useState<number | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [search, setSearch] = useState("");
  const [service, setService] = useState<Service | null>(null);
  const [country, setCountry] = useState<Country | null>(null);
  const [server, setServer] = useState<"s1" | "s2">("s2");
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
    const [svc, cty] = await Promise.all([
      api("getServices"),
      api("getCountries"),
    ]);
    if (svc.success) setServices(svc.data || []);
    if (cty.success) setCountries(cty.data || []);
  }, []);

  useEffect(() => {
    loadBalance();
    loadCatalog();
  }, [loadBalance, loadCatalog]);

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

  const filteredServices = services.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.code.toLowerCase().includes(search.toLowerCase())
  );

  const filteredCountries = countries.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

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
      showToast(`Nomor didapat: ${r.data.phone}`);
    } catch (e) {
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
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="balance-pill">
              {balance === null ? (
                <span className="spinner" />
              ) : (
                formatRp(balance)
              )}
              <button
                className="btn btn-primary"
                style={{ padding: "4px 12px", fontSize: 12 }}
                onClick={() => setDepositOpen(true)}
              >
                Top Up
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="container" style={{ paddingTop: 28, paddingBottom: 60 }}>
        <div className="steps">
          <div className={`step ${step === 1 ? "active" : step > 1 ? "done" : ""}`}>
            01 · Aplikasi
          </div>
          <div className={`step ${step === 2 ? "active" : step > 2 ? "done" : ""}`}>
            02 · Negara
          </div>
          <div className={`step ${step === 3 ? "active" : ""}`}>03 · Nomor & OTP</div>
        </div>

        {error && (
          <div
            className="card"
            style={{
              marginBottom: 16,
              borderColor: "rgba(239,68,68,0.4)",
              color: "var(--danger)",
              fontSize: 14,
            }}
          >
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="card">
            <h2 style={{ fontSize: 18, marginBottom: 4 }}>Pilih Aplikasi</h2>
            <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
              {services.length} layanan tersedia
            </p>
            <input
              className="input"
              placeholder="Cari WhatsApp, Telegram, Shopee..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ marginBottom: 16 }}
            />
            <div className="service-grid">
              {filteredServices.slice(0, 60).map((s) => (
                <button
                  key={s.code}
                  className={`service-item ${service?.code === s.code ? "selected" : ""}`}
                  onClick={() => {
                    setService(s);
                    setSearch("");
                    setStep(2);
                  }}
                >
                  <div className="name">{s.name}</div>
                  <div className="code">{s.code}</div>
                </button>
              ))}
            </div>
            {filteredServices.length === 0 && (
              <p style={{ color: "var(--text-muted)", textAlign: "center", padding: 24 }}>
                Tidak ditemukan
              </p>
            )}
          </div>
        )}

        {step === 2 && service && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div>
                <h2 style={{ fontSize: 18 }}>Pilih Negara</h2>
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>
                  Service: <strong>{service.name}</strong>
                </p>
              </div>
              <button className="btn btn-ghost" onClick={() => setStep(1)}>
                Ganti
              </button>
            </div>

            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              <button
                className={`btn ${server === "s2" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setServer("s2")}
                style={{ flex: 1 }}
              >
                Server Plus (hemat)
              </button>
              <button
                className={`btn ${server === "s1" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setServer("s1")}
                style={{ flex: 1 }}
              >
                Server Express
              </button>
            </div>

            <input
              className="input"
              placeholder="Cari negara..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ marginBottom: 12 }}
            />

            <div className="country-list">
              {filteredCountries.map((c) => (
                <button
                  key={c.id}
                  className={`country-item ${country?.id === c.id ? "selected" : ""}`}
                  onClick={() => setCountry(c)}
                >
                  <span>
                    {c.name}{" "}
                    <span style={{ color: "var(--text-muted)", fontSize: 12 }}>
                      {c.prefix}
                    </span>
                  </span>
                  {country?.id === c.id && (
                    <span className="badge badge-success">Dipilih</span>
                  )}
                </button>
              ))}
            </div>

            <button
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 16 }}
              disabled={!country || busy}
              onClick={handleOrder}
            >
              {busy ? <span className="spinner" /> : "Order Nomor"}
            </button>
          </div>
        )}

        {step === 3 && activation && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
              <h2 style={{ fontSize: 18 }}>Nomor & OTP</h2>
              <button className="btn btn-ghost" onClick={restart} style={{ fontSize: 13 }}>
                Mulai ulang
              </button>
            </div>

            <div
              style={{
                background: "var(--bg)",
                borderRadius: 10,
                padding: 16,
                marginBottom: 16,
              }}
            >
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Nomor</div>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  fontVariantNumeric: "tabular-nums",
                  marginTop: 4,
                }}
              >
                +{activation.phone}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  marginTop: 10,
                  fontSize: 13,
                  color: "var(--text-muted)",
                }}
              >
                <span>{service?.name}</span>
                <span>·</span>
                <span>{formatRp(activation.price)}</span>
                <span>·</span>
                <span>ID {activation.activation_id}</span>
              </div>
            </div>

            <div className={`otp-box ${otp?.code ? "has-code" : ""}`}>
              {otp?.status === "STATUS_OK" && otp.code ? (
                <>
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Kode OTP</div>
                  <div className="otp-code">{otp.code}</div>
                  {otp.sms && (
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{otp.sms}</div>
                  )}
                  <button
                    className="btn btn-success"
                    style={{ marginTop: 12 }}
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
                  <div className="spinner" style={{ margin: "0 auto 12px", width: 24, height: 24 }} />
                  <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
                    Menunggu OTP masuk...
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
                    Biasanya 10–30 detik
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

        {depositOpen && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.7)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 80,
              padding: 16,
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
                    style={{ marginTop: 6, marginBottom: 16 }}
                  />
                  <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                    {[20000, 50000, 100000, 200000].map((a) => (
                      <button
                        key={a}
                        className={`btn ${depositAmount === a ? "btn-primary" : "btn-ghost"}`}
                        style={{ fontSize: 12, padding: "6px 12px" }}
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
                      style={{ width: "100%", borderRadius: 8, background: "#fff" }}
                    />
                  ) : (
                    <p style={{ fontSize: 12 }}>QRIS URL: {qris.qris_url}</p>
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
