import { NextRequest, NextResponse } from "next/server";
import { getDb, getFirebaseInitError, hasFirebase } from "@/lib/firebase";
import { hasRedis, getRedis } from "@/lib/redis";
import { col } from "@/lib/firebase";
import { requireAdminRequest } from "@/lib/admin-auth";
import { extractClientIp, isIpAllowed } from "@/lib/admin-ip";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!(await isIpAllowed(extractClientIp(req.headers)))) {
    return NextResponse.json({ ok: false, error: "IP tidak diizinkan" }, { status: 403 });
  }
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const redisConfigured = hasRedis();
  let redisOk = false;
  let redisError: string | null = null;

  if (redisConfigured) {
    try {
      const r = getRedis()!;
      await r.set("ping", "1");
      const v = await r.get("ping");
      redisOk = v === "1" || v === 1;
    } catch (e) {
      redisError = e instanceof Error ? e.message : String(e);
    }
  }

  const firebaseConfigured = hasFirebase();
  let firebaseOk = false;
  let firebaseError: string | null = getFirebaseInitError();

  if (firebaseConfigured) {
    const db = getDb();
    if (!db) {
      firebaseError = getFirebaseInitError() || "getDb null";
    } else {
      try {
        const ref = db.collection(col.users).doc("_ping");
        await ref.set({ ping: true, at: new Date().toISOString() });
        await ref.delete().catch(() => undefined);
        firebaseOk = true;
      } catch (e) {
        const err = e as { code?: number | string; message?: string };
        firebaseError = err.message || String(e);
      }
    }
  }

  return NextResponse.json({
    ok: redisOk || firebaseOk,
    store: redisOk ? "redis" : firebaseOk ? "firebase" : "none",
    redis: { configured: redisConfigured, ok: redisOk, error: redisError },
    firebase: {
      configured: firebaseConfigured,
      ok: firebaseOk,
      error: firebaseError,
      projectId: process.env.FIREBASE_PROJECT_ID || null,
    },
    tip: !redisOk
      ? "Firebase masih NOT_FOUND. Pakai Upstash Redis (gratis) — lihat chat untuk langkah."
      : "Redis OK — daftar user sudah permanent.",
  });
}
