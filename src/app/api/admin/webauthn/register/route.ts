import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";
import { getStoredCred, saveCred, newChallenge } from "@/lib/webauthn";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const existing = await getStoredCred();
  const challenge = await newChallenge();
  const rpId = new URL(req.url).hostname;

  return NextResponse.json({
    success: true,
    registered: !!existing,
    challenge,
    rpId,
    userId: "admin-nokosreceh",
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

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

    return NextResponse.json({ success: true, message: "Face ID terdaftar (hanya 1)" });
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 });
  }
}
