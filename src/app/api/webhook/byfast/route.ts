import { NextRequest, NextResponse } from "next/server";
import { autoCreditIfPaid } from "@/lib/deposits";

export const runtime = "nodejs";

/**
 * Webhook ByFast (opsional) — auto kredit lebih cepat tanpa nunggu poll.
 * Set URL di panel ByFast: https://nokstore.vercel.app/api/webhook/byfast
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const trx = String(
      body.trx_id || body.transaction_id || body.trxId || ""
    );
    const status = String(body.status || "").toLowerCase();
    const amount = Number(body.amount || body.credit_amount || 0);

    if (!trx) {
      return NextResponse.json({ success: false, error: "trx_id wajib" }, { status: 400 });
    }

    const paid =
      status === "paid" ||
      status === "success" ||
      status === "settlement" ||
      body.paid === true;

    if (!paid) {
      return NextResponse.json({ success: true, ignored: true, status });
    }

    const r = await autoCreditIfPaid(trx, amount);
    return NextResponse.json({
      success: true,
      credited: r.credited,
      already: r.already,
      balance: r.balance,
      userId: r.userId,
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
    tip: "POST trx_id + status=paid untuk auto-kredit",
  });
}
