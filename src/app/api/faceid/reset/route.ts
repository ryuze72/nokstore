import { NextResponse } from "next/server";
import { clearCred, getStoredCred } from "@/lib/webauthn";

export const runtime = "nodejs";

/** Hapus Face ID agar bisa daftar ulang di perangkat ini. */
export async function POST() {
  const existing = await getStoredCred();
  if (!existing) {
    return NextResponse.json({ success: true, cleared: false, message: "Belum ada Face ID" });
  }
  await clearCred();
  return NextResponse.json({ success: true, cleared: true, message: "Face ID dihapus. Daftar ulang di /faceluid.html" });
}
