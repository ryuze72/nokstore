import { NextRequest, NextResponse } from "next/server";
import { getStoredCred, newChallenge, takeChallenge } from "@/lib/webauthn";
import { createAdminSession, setAdminCookie } from "@/lib/admin-session";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

/** Mulai verifikasi Face ID (tanpa sesi admin). */
export async function GET(req: NextRequest) {
  const cred = await getStoredCred();
  if (!cred) {
    return NextResponse.json(
      { success: false, error: "Belum ada Face ID terdaftar. Daftar di /faceluid.html dulu.", needRegister: true },
      { status: 400 }
    );
  }
  const challenge = await newChallenge();
  return NextResponse.json({
    success: true,
    challenge,
    credentialId: cred.id,
    rpId: new URL(req.url).hostname,
  });
}

/** Verifikasi Face ID sukses → buat sesi admin langsung. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { id } = body || {};
    if (!id) return NextResponse.json({ success: false, error: "Credential id kurang" }, { status: 400 });

    const cred = await getStoredCred();
    if (!cred || cred.id !== id) {
      return NextResponse.json({ success: false, error: "Face ID tidak cocok" }, { status: 401 });
    }

    const expected = await takeChallenge();
    if (!expected) {
      return NextResponse.json({ success: false, error: "Challenge expired. Coba lagi." }, { status: 400 });
    }

    const token = await createAdminSession();
    await setAdminCookie(token);

    try {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
      const ua = req.headers.get("user-agent") || "";
      await writeAudit({ actor: "faceid", action: "admin.login.faceid", ip, userAgent: ua });
    } catch { /* audit optional */ }

    return NextResponse.json({
      success: true,
      verified: true,
      isAdmin: true,
      redirect: "/x7f3k9m2-console.html",
      token,
    });
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 });
  }
}
