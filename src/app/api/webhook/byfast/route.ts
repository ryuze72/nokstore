import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import * as byfast from "@/lib/byfast";
import { autoCreditIfPaid } from "@/lib/deposits";

export const runtime = "nodejs";

/**
 * Webhook ByFast (opsional) — selalu re-check status transaksi ke API ByFast
 * sebelum mengkredit saldo user agar tidak bisa dipalsukan.
 */
export async function POST(req: NextRequest) {
  try {
    const secret = (process.env.BYFAST_WEBHOOK_SECRET || "").trim();
    if (secret) {
      const given = (
        req.headers.get("x-webhook-secret") ||
        req.headers.get("x-byfast-secret") ||
        ""
      ).trim();
      const a = Buffer.from(secret);
      const b = Buffer.from(given);
      if (!given || a.length !== b.length || !timingSafeEqual(a, b)) {
        return NextResponse.json(
          { success: false, error: "unauthorized" },
          { status: 401 }
        );
      }
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const trx = String(
      body.trx_id || body.transaction_id || body.trxId || ""
    ).trim();

    if (!trx) {
      return NextResponse.json(
        { success: false, error: "trx_id wajib" },
        { status: 400 }
      );
    }

    // Selalu verifikasi ulang status pembayaran langsung ke server ByFast
    const st = await byfast.checkStatus(trx);
    if (!st.success || !st.data) {
      return NextResponse.json(
        { success: false, error: st.error || "Gagal verifikasi transaksi ByFast" },
        { status: 502 }
      );
    }

    if (st.data.status !== "paid") {
      return NextResponse.json({
        success: true,
        ignored: true,
        status: st.data.status,
        credited: 0,
      });
    }

    const r = await autoCreditIfPaid(trx, st.data.amount);
    return NextResponse.json({
      success: true,
      status: "paid",
      credited: r.credited,
      already: r.already,
      error: r.error,
    });
  } catch (e) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : "error" },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    provider: "byfast",
  });
}
