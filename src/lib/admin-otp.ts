/**
 * Admin email OTP (2-step). Code stored in Redis, sent to fixed email.
 */
import { randomInt, timingSafeEqual } from "node:crypto";
import { getRedis, hasRedis } from "./redis";

const OTP_KEY = "admin:otp:code";
const OTP_TTL = 300; // 5 menit
export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "").trim();

export function generateOtp(): string {
  return String(randomInt(100000, 1000000));
}

export async function saveOtp(code: string) {
  if (!hasRedis()) throw new Error("Redis belum di-set");
  // Prefix forces string storage in Upstash (pure digits become numbers on GET)
  await getRedis()!.set(OTP_KEY, `otp:${String(code).trim()}`, { ex: OTP_TTL });
}

export async function verifyOtp(input: string): Promise<boolean> {
  if (!hasRedis()) return false;
  const raw = await getRedis()!.get(OTP_KEY);
  if (raw == null) return false;

  const stored = String(raw).trim().replace(/^otp:/, "");
  const got = String(input || "").trim();

  if (!stored || !got) return false;
  const a = Buffer.from(stored);
  const b = Buffer.from(got);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  await getRedis()!.del(OTP_KEY);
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
    return { ok: false, error: `Gagal kirim email: ${t || res.status}` };
  }
  return { ok: true };
}
