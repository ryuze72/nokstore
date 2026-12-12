import { NextRequest, NextResponse } from "next/server";
import { getStoredCred, saveCred, newChallenge } from "@/lib/webauthn";

export const runtime = "nodejs";

/** Pendaftaran Face ID publik — hanya 1 yang diizinkan. */
export async function GET(req: NextRequest) {
  const existing = await getStoredCred();
  if (existing) {
    return NextResponse.json({
      success: true,
      registered: true,
      message: "Face ID sudah terdaftar. Hanya 1 yang diizinkan.",
    });
  }

  const challenge = await newChallenge();
  const rpId = new URL(req.url).hostname;

  return NextResponse.json({
    success: true,
    registered: false,
    challenge,
    rpId,
    userId: "admin-nokosreceh",
  });
}

export async function POST(req: NextRequest) {
  try {
    const existing = await getStoredCred();
    if (existing) {
      return NextResponse.json(
        { success: false, error: "Face ID sudah terdaftar. Hanya 1 yang diizinkan." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id, publicKey } = body || {};
    if (!id || !publicKey) {
      return NextResponse.json({ success: false, error: "Data credential kurang" }, { status: 400 });
    }

    await saveCred({
      id: String(id),
      publicKey: String(publicKey),
      counter: 0,
      createdAt: Date.now(),
    });

    return NextResponse.json({ success: true, message: "Face ID berhasil didaftarkan (1 saja)" });
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 });
  }
}
