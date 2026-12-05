import { NextRequest, NextResponse } from "next/server";
import { creditUser } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";
import {
  listDeposits,
  logDeposit,
  updateDepositLog,
  getDepositByTrx,
  type DepositLog,
} from "@/lib/deposit-log";
import { requireAdminRequest } from "@/lib/admin-auth";
import * as kipay from "@/lib/kipay";
import { autoCreditIfPaid } from "@/lib/users";

export const runtime = "nodejs";
export const maxDuration = 15;

function noteUserId(note: string | undefined): string {
  if (!note) return "";
  const m = String(note).match(/nokstore:([^:]+):/i);
  return m && m[1] ? String(m[1]) : "";
}

function safeUsername(row: DepositLog | null): string | undefined {
  if (!row) return undefined;
  if (!row.username) return undefined;
  return String(row.username);
}

async function syncOneFromKipay(trxId: string): Promise<{
  trxId: string;
  status?: string;
  credited?: number;
  already?: boolean;
  error?: string;
}> {
  const live = await kipay.getTransaction(trxId);
  if (!live.success || !live.data) {
    return { trxId, error: live.error || "not found" };
  }

  const d = live.data;
  const local: DepositLog | null = await getDepositByTrx(trxId);
  const userId =
    (local && local.userId ? String(local.userId) : "") ||
    noteUserId(d.note) ||
    "";
  const username = safeUsername(local);
  const amount = Number(
    d.requested_amount || (local ? local.amount : 0) || d.amount || 0
  );

  if (d.status === "paid") {
    if (userId) {
      const auto = await autoCreditIfPaid(trxId, amount);
      const uid = auto.userId ? String(auto.userId) : userId;

      if (!local) {
        await logDeposit({
          trxId,
          userId: uid,
          username,
          amount,
          payAmount: d.amount,
          status: "PAID",
          gateway: "kipay",
        });
      }

      await updateDepositLog(trxId, {
        status: "PAID",
        paidAt: new Date().toISOString(),
        payAmount: d.amount,
        amount,
        gateway: "kipay",
        userId: uid,
        username,
      });

      return {
        trxId,
        status: "PAID",
        credited: auto.credited,
        already: auto.already,
      };
    }

    await logDeposit({
      trxId,
      userId: "unknown",
      amount,
      payAmount: d.amount,
      status: "PAID",
      gateway: "kipay",
    });
    await updateDepositLog(trxId, {
      status: "PAID",
      paidAt: new Date().toISOString(),
      payAmount: d.amount,
      amount,
    });
    return { trxId, status: "PAID" };
  }

  if (d.status === "expired" || d.status === "failed" || d.status === "canceled") {
    const st =
      d.status === "expired" ? "GAGAL_BAYAR" : String(d.status).toUpperCase();
    await updateDepositLog(trxId, {
      status: st,
      payAmount: d.amount,
      amount,
      gateway: "kipay",
      userId: userId || undefined,
    });
    return { trxId, status: d.status };
  }

  if (!local && userId) {
    await logDeposit({
      trxId,
      userId,
      amount,
      payAmount: d.amount,
      status: "PENDING",
      gateway: "kipay",
      expiresAt: d.expires_at,
    });
  }

  return { trxId, status: d.status };
}

/** Quick live check for a few pending only — never block the whole list. */
async function softSyncPending(rows: DepositLog[], budgetMs = 4500): Promise<void> {
  const start = Date.now();
  const pending = rows
    .filter(
      (x) =>
        String(x.gateway || "").toLowerCase() === "kipay" &&
        /PENDING|WAIT/i.test(String(x.status || ""))
    )
    .slice(0, 5);

  for (const x of pending) {
    if (Date.now() - start > budgetMs) break;
    try {
      const live = await kipay.getTransaction(x.trxId);
      if (!live.success || !live.data) continue;
      const d = live.data;
      if (d.status === "paid") {
        await autoCreditIfPaid(
          x.trxId,
          Number(x.amount || d.requested_amount || 0)
        );
        await updateDepositLog(x.trxId, {
          status: "PAID",
          paidAt: new Date().toISOString(),
          payAmount: d.amount,
          userId: x.userId,
          amount: x.amount,
          gateway: "kipay",
        });
        x.status = "PAID";
        x.paidAt = new Date().toISOString();
        x.payAmount = d.amount;
      } else if (
        d.status === "expired" ||
        d.status === "failed" ||
        d.status === "canceled"
      ) {
        if (!/PAID|SUCCESS|MANUAL/i.test(String(x.status || ""))) {
          x.status =
            d.status === "expired"
              ? "GAGAL_BAYAR"
              : String(d.status).toUpperCase();
          await updateDepositLog(x.trxId, { status: x.status });
        }
      }
    } catch {
      // skip single trx — never fail the list
    }
  }
}

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rows = await listDeposits(500);

    // Soft sync only a few pending trx within a short budget so UI never hangs.
    await softSyncPending(rows, 4500);

    const fresh = await listDeposits(500);
    const seen = new Set<string>();
    const unique: DepositLog[] = [];
    for (const x of fresh) {
      if (seen.has(x.trxId)) continue;
      seen.add(x.trxId);
      unique.push(x);
    }

    const data = unique.map((x) => {
      const uname = x.username ? String(x.username) : "";
      return {
        id: x.id || x.trxId,
        trxId: x.trxId,
        userId: x.userId,
        amount: x.amount,
        payAmount: x.payAmount != null ? x.payAmount : x.amount,
        status: x.status,
        gateway: x.gateway,
        createdAt: x.createdAt,
        paidAt: x.paidAt || null,
        user: uname ? { username: uname } : null,
        username: uname || null,
      };
    });

    const paid = data.filter((x) =>
      /PAID|SUCCESS|MANUAL/i.test(String(x.status || ""))
    );
    const pending = data.filter((x) =>
      /PENDING|WAIT/i.test(String(x.status || ""))
    );
    const kipayPaid = paid.filter(
      (x) => String(x.gateway || "").toLowerCase() === "kipay"
    );

    return NextResponse.json({
      success: true,
      data,
      total: data.length,
      source: "redis+soft_kipay",
      totals: {
        all: data.length,
        paid: paid.length,
        pending: pending.length,
        totalPaidAmount: paid.reduce((s, x) => s + Number(x.amount || 0), 0),
        totalKipayPaid: kipayPaid.reduce(
          (s, x) => s + Number(x.amount || 0),
          0
        ),
        totalPendingAmount: pending.reduce(
          (s, x) => s + Number(x.amount || 0),
          0
        ),
        note: "List from Redis. Soft-sync max 5 pending KiPay (≤4.5s). Use syncKipay for one trx.",
      },
    });
  } catch (e) {
    console.error("[admin.deposits]", e);
    return NextResponse.json({
      success: true,
      data: [],
      total: 0,
      warning: e instanceof Error ? e.message : "gagal baca deposit",
      source: "error",
    });
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");

    if (action === "manualConfirm") {
      const userId = String(body.userId || "");
      const amount = Number(body.amount || 0);
      const trxId = String(body.trxId || `manual-${Date.now()}`);
      const username =
        body.username != null && String(body.username) !== ""
          ? String(body.username)
          : undefined;

      if (!userId || amount <= 0) {
        return NextResponse.json(
          { success: false, error: "userId & amount wajib" },
          { status: 400 }
        );
      }

      const r = await creditUser(
        userId,
        amount,
        "deposit_manual",
        trxId,
        "admin"
      );
      if (!r.success) return NextResponse.json(r, { status: 400 });

      await logDeposit({
        trxId,
        userId,
        username,
        amount,
        payAmount: amount,
        status: "MANUAL",
        gateway: "manual",
      });
      await updateDepositLog(trxId, {
        status: "MANUAL",
        paidAt: new Date().toISOString(),
      });

      await writeAudit({
        actor: "admin",
        action: "deposit.manual_confirm",
        target: userId,
        after: { amount, trxId, balance: r.balance },
      });

      return NextResponse.json({ success: true, data: { balance: r.balance } });
    }

    if (action === "syncKipay") {
      const trxId = String(body.trxId || "");
      if (!trxId) {
        return NextResponse.json(
          { success: false, error: "trxId wajib" },
          { status: 400 }
        );
      }
      const res = await syncOneFromKipay(trxId);
      if (res.error && !res.status) {
        return NextResponse.json(
          { success: false, error: res.error },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, data: res });
    }

    if (action === "importKipay" || action === "syncKipayBulk") {
      const raw = body.trxIds || body.refs || body.ids || "";
      let list: string[] = [];
      if (Array.isArray(raw)) {
        list = raw.map(String);
      } else {
        list = String(raw)
          .split(/[\s,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);
      }
      if (!list.length) {
        return NextResponse.json(
          {
            success: false,
            error: "trxIds wajib (satu atau banyak Ref QRIS-...)",
          },
          { status: 400 }
        );
      }

      const results: Array<{
        trxId: string;
        status?: string;
        credited?: number;
        already?: boolean;
        error?: string;
      }> = [];

      for (const id of list.slice(0, 20)) {
        try {
          results.push(await syncOneFromKipay(id));
        } catch (e) {
          results.push({
            trxId: id,
            error: e instanceof Error ? e.message : "error",
          });
        }
      }

      await writeAudit({
        actor: "admin",
        action: "deposit.import_kipay",
        after: { count: results.length },
      });

      return NextResponse.json({
        success: true,
        data: results,
        total: results.length,
      });
    }

    return NextResponse.json(
      { success: false, error: "action tidak dikenal" },
      { status: 400 }
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
