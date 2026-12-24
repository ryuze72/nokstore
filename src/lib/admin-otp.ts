/**
 * Admin email OTP (2-step). Code stored in Redis, sent to fixed email.
 */
import { randomInt, timingSafeEqual } from "node:crypto";
import { getRedis, hasRedis } from "./redis";

const OTP_KEY = "admin:otp:code";
const OTP_FAILS_KEY = "admin:otp:fails";
const OTP_TTL = 300; // 5 menit
const MAX_OTP_ATTEMPTS = 5;
/** Email admin tetap — env optional; fallback ke email pemilik toko */
export const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL ||
  process.env.NEXT_PUBLIC_ADMIN_EMAIL ||
  "akunwarnet62@gmail.com"
)
  .trim()
  .toLowerCase();

export function generateOtp(): string {
  return String(randomInt(100000, 1000000));
}

export async function saveOtp(code: string) {
  if (!hasRedis()) throw new Error("Redis belum di-set");
  const r = getRedis()!;
  // Prefix forces string storage in Upstash (pure digits become numbers on GET)
  await r.set(OTP_KEY, `otp:${String(code).trim()}`, { ex: OTP_TTL });
  await r.del(OTP_FAILS_KEY);
}

export async function verifyOtp(input: string): Promise<boolean> {
  if (!hasRedis()) return false;
  const r = getRedis()!;
  const raw = await r.get(OTP_KEY);
  if (raw == null) return false;

  const stored = String(raw).trim().replace(/^otp:/, "");
  const got = String(input || "").trim();

  const a = Buffer.from(stored);
  const b = Buffer.from(got);
  const match =
    stored.length > 0 &&
    got.length > 0 &&
    a.length === b.length &&
    timingSafeEqual(a, b);

  if (!match) {
    const fails = Number(await r.incr(OTP_FAILS_KEY));
    if (fails === 1) await r.expire(OTP_FAILS_KEY, OTP_TTL);
    if (fails >= MAX_OTP_ATTEMPTS) {
      await r.del(OTP_KEY);
      await r.del(OTP_FAILS_KEY);
    }
    return false;
  }

  await r.del(OTP_KEY);
  await r.del(OTP_FAILS_KEY);
  return true;
}

export async function sendOtpEmail(code: string): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    return { ok: false, error: "RESEND_API_KEY belum di-set di Vercel" };
  }

  const from =
    process.env.RESEND_FROM_EMAIL ||
    "NokosReceh Admin <noreply@nokosreceh.my.id>";

  if (!ADMIN_EMAIL) {
    return { ok: false, error: "ADMIN_EMAIL belum di-set" };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [ADMIN_EMAIL],
      subject: "Kode verifikasi Admin NokosReceh",
      text: `Kode verifikasi admin kamu: ${code}\n\nKode berlaku 5 menit. Jangan bagikan ke siapapun.\n\nJika kamu tidak meminta kode ini, abaikan email ini.`,
    }),
  });

  if (!res.ok) {
    const t = await res.text().catch(() => "");
    return { ok: false, error: `Gagal kirim email: ${res.status} ${t.slice(0, 200)}` };
  }
  return { ok: true };
}
