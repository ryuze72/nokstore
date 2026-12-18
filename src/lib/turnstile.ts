/**
 * Cloudflare Turnstile server-side verification
 */
export async function verifyTurnstile(
  token: string,
  ip?: string
): Promise<{ ok: boolean; error?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    // Fail closed in production if misconfigured
    if (process.env.NODE_ENV === "production") {
      return { ok: false, error: "TURNSTILE_SECRET_KEY belum di-set di Vercel" };
    }
    // Dev fallback: allow if no secret (local only)
    return { ok: true };
  }

  const t = String(token || "").trim();
  if (!t) return { ok: false, error: "Selesaikan CAPTCHA dulu" };

  try {
    const body = new URLSearchParams();
    body.set("secret", secret);
    body.set("response", t);
    if (ip && ip !== "unknown") body.set("remoteip", ip);

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      }
    );
    const data = (await res.json()) as {
      success?: boolean;
      "error-codes"?: string[];
    };
    if (!data.success) {
      return {
        ok: false,
        error: "CAPTCHA gagal. Refresh halaman dan coba lagi.",
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Gagal verifikasi CAPTCHA" };
  }
}

export function getTurnstileSiteKey(): string {
  return process.env.TURNSTILE_SITE_KEY || "0x4AAAAAAG1vn0l5RUrw-YoX";
}
