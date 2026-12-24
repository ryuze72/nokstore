import { NextRequest, NextResponse } from "next/server";
import { getDb, getFirebaseInitError, hasFirebase } from "@/lib/firebase";
import { col } from "@/lib/firebase";
import { requireAdminRequest } from "@/lib/admin-auth";
import { extractClientIp, isIpAllowed } from "@/lib/admin-ip";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!(await isIpAllowed(extractClientIp(req.headers)))) {
    return NextResponse.json({ success: false, error: "IP tidak diizinkan" }, { status: 403 });
  }
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const configured = hasFirebase();
  const initErr = getFirebaseInitError();
  const db = getDb();

  if (!configured) {
    return NextResponse.json({
      success: false,
      configured: false,
      error: "FIREBASE_SERVICE_ACCOUNT belum di-set",
    });
  }

  if (!db) {
    return NextResponse.json({
      success: false,
      configured: true,
      error: initErr || "Gagal init Firebase",
    });
  }

  try {
    // ping: baca collection users (kosong pun ok)
    const snap = await db.collection(col.users).limit(1).get();
    return NextResponse.json({
      success: true,
      configured: true,
      connected: true,
      usersSample: snap.size,
      message: "Firestore OK",
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({
      success: false,
      configured: true,
      connected: false,
      error: msg,
      hint: /NOT_FOUND/i.test(msg)
        ? "Buat Firestore Database dulu di Firebase Console"
        : undefined,
    });
  }
}
