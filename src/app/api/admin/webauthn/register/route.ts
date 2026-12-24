import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Dinonaktifkan sampai verifikasi tanda tangan kriptografi WebAuthn diimplementasikan penuh. */
export async function GET() {
  return NextResponse.json(
    { success: false, error: "Pendaftaran WebAuthn/Face ID dinonaktifkan demi keamanan." },
    { status: 403 }
  );
}

export async function POST() {
  return NextResponse.json(
    { success: false, error: "Pendaftaran WebAuthn/Face ID dinonaktifkan demi keamanan." },
    { status: 403 }
  );
}
