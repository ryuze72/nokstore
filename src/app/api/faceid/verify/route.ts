import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Verifikasi Face ID publik dinonaktifkan karena tidak memverifikasi tanda tangan kriptografi WebAuthn.
 * Gunakan login admin berbasis Email + OTP + Turnstile.
 */
export async function GET() {
  return NextResponse.json(
    { success: false, error: "Login Face ID dinonaktifkan. Gunakan OTP admin." },
    { status: 403 }
  );
}

export async function POST() {
  return NextResponse.json(
    { success: false, error: "Login Face ID dinonaktifkan. Gunakan OTP admin." },
    { status: 403 }
  );
}
