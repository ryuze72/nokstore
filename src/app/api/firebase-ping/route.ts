import { NextResponse } from "next/server";
import { getDb, getFirebaseInitError, hasFirebase } from "@/lib/firebase";
import { col } from "@/lib/firebase";

export const runtime = "nodejs";

/** Diagnosa publik (tanpa secret) — hapus setelah Firebase stabil */
export async function GET() {
  const configured = hasFirebase();
  const projectId = process.env.FIREBASE_PROJECT_ID || "(from JSON)";
  const hasSplit =
    Boolean(process.env.FIREBASE_PROJECT_ID) &&
    Boolean(process.env.FIREBASE_CLIENT_EMAIL) &&
    Boolean(process.env.FIREBASE_PRIVATE_KEY);
  const hasJson = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT);
  const keyLooksOk = Boolean(
    process.env.FIREBASE_PRIVATE_KEY?.includes("BEGIN PRIVATE KEY") ||
      process.env.FIREBASE_SERVICE_ACCOUNT?.includes("BEGIN PRIVATE KEY")
  );

  if (!configured) {
    return NextResponse.json({
      ok: false,
      configured: false,
      error: "env firebase kosong",
    });
  }

  const db = getDb();
  if (!db) {
    return NextResponse.json({
      ok: false,
      configured: true,
      hasSplit,
      hasJson,
      keyLooksOk,
      projectId,
      error: getFirebaseInitError() || "getDb null",
    });
  }

  try {
    const ref = db.collection(col.users).doc("_ping");
    await ref.set({
      ping: true,
      at: new Date().toISOString(),
    });
    const snap = await ref.get();
    await ref.delete().catch(() => undefined);
    return NextResponse.json({
      ok: true,
      configured: true,
      hasSplit,
      hasJson,
      keyLooksOk,
      projectId,
      wrote: snap.exists,
      message: "Firestore write/read OK",
    });
  } catch (e) {
    const err = e as { code?: number | string; message?: string; details?: string };
    return NextResponse.json({
      ok: false,
      configured: true,
      hasSplit,
      hasJson,
      keyLooksOk,
      projectId,
      code: err.code ?? null,
      error: err.message || String(e),
      details: err.details || null,
      hint:
        String(err.code) === "5" || /NOT_FOUND/i.test(String(err.message))
          ? "Aktifkan Cloud Firestore API di Google Cloud, atau buat ulang DB Native mode"
          : null,
    });
  }
}
