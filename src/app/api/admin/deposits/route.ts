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
export const maxDuration = 30;

function noteUserId(note: string | undefined): string {
  if (!note) return "";
  const s = String(note).trim();
  const m1 = s.match(/(?:nokstore|topup):([^:]+):/i);
  if (m1 && m1[1]) return String(m1[1]).trim().toLowerCase();
  const m2 = s.match(/^topup\s+([a-z0-9_]+)/i);
  if (m2 && m2[1]) return String(m2[1]).trim().toLowerCase();
  return "";
}

function safeUsername(row: DepositLog | null): string | undefined {
  if (!row || !row.username) return undefined;
  return String(row.username);
}

async function syncOneFromKipay(trxId: string) {
  const live = await kipay.getTransaction(trxId);
  if (!live.success || !live.data) {
    return { trxId, error: live.error || "not found" };
  }
  const d = live.data;
  const local = await getDepositByTrx(trxId);
  const userId =
    (local && local.userId ? String(local.userId) : "") ||
    noteUserId(d.note) ||
    "";
  const username = safeUsername(local);
  const amount = Number(d.requested_amount || (local ? local.amount : 0) || d.amount || 0);

  if (d.status === "paid") {
    if (userId) {
      const auto = await autoCreditIfPaid(trxId, amount);
      const uid = auto.userId ? String(auto.userId) : userId;
      if (!local) {
        await logDeposit({
          trxId, userId: uid, username, amount,
          payAmount: d.amount, status: "PAID", gateway: "kipay",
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
      return { trxId, status: "PAID", credited: auto.credited, already: auto.already };
    }
    await logDeposit({ trxId, userId: "unknown", amount, payAmount: d.amount, status: "PAID", gateway: "kipay" });
    await updateDepositLog(trxId, { status: "PAID", paidAt: new Date().toISOString(), payAmount: d.amount, amount });
    return { trxId, status: "PAID" };
  }

  if (d.status === "expired" || d.status === "failed" || d.status === "canceled") {
    const st = d.status === "expired" ? "GAGAL_BAYAR" : String(d.status).toUpperCase();
    await updateDepositLog(trxId, { status: st, payAmount: d.amount, amount, gateway: "kipay", userId: userId || undefined });
    return { trxId, status: d.status };
  }

  if (!local && userId) {
    await logDeposit({
      trxId, userId, amount, payAmount: d.amount,
      status: "PENDING", gateway: "kipay", expiresAt: d.expires_at,
    });
  }
  return { trxId, status: d.status };
}

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    // List saja — jangan sync KiPay di sini (bikin timeout).
    // Sync dilakukan lewat action syncKipay / importKipay.
    const rows = await listDeposits(200);
    const seen = new Set<string>();
    const unique: DepositLog[] = [];
    for (const x of rows) {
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

    const paid = data.filter((x) => /PAID|SUCCESS|MANUAL/i.test(String(x.status || "")));
    const pending = data.filter((x) => /PENDING|WAIT/i.test(String(x.status || "")));
    const kipayPaid = paid.filter((x) => String(x.gateway || "").toLowerCase() === "kipay");

    return NextResponse.json({
      success: true,
      data,
      total: data.length,
      source: "redis",
      totals: {
        all: data.length,
        paid: paid.length,
        pending: pending.length,
        totalPaidAmount: paid.reduce((s, x) => s + Number(x.amount || 0), 0),
        totalKipayPaid: kipayPaid.reduce((s, x) => s + Number(x.amount || 0), 0),
        totalPendingAmount: pending.reduce((s, x) => s + Number(x.amount || 0), 0),
        note: "List dari Redis. Sync KiPay lewat tombol sync / import.",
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
      const username = body.username != null && String(body.username) !== "" ? String(body.username) : undefined;
      if (!userId || amount <= 0) {
        return NextResponse.json({ success: false, error: "userId & amount wajib" }, { status: 400 });
      }
      const r = await creditUser(userId, amount, "deposit_manual", trxId, "admin");
      if (!r.success) return NextResponse.json(r, { status: 400 });
      await logDeposit({ trxId, userId, username, amount, payAmount: amount, status: "MANUAL", gateway: "manual" });
      await updateDepositLog(trxId, { status: "MANUAL", paidAt: new Date().toISOString() });
      await writeAudit({ actor: "admin", action: "deposit.manual_confirm", target: userId, after: { amount, trxId, balance: r.balance } });
      return NextResponse.json({ success: true, data: { balance: r.balance } });
    }

    if (action === "syncKipay") {
      const trxId = String(body.trxId || "");
      if (!trxId) return NextResponse.json({ success: false, error: "trxId wajib" }, { status: 400 });
      const res = await syncOneFromKipay(trxId);
      if (res.error && !res.status) return NextResponse.json({ success: false, error: res.error }, { status: 404 });
      return NextResponse.json({ success: true, data: res });
    }

    if (action === "importKipay" || action === "syncKipayBulk") {
      const raw = body.trxIds || body.refs || body.ids || "";
      let list: string[] = Array.isArray(raw)
        ? raw.map(String)
        : String(raw).split(/[\s,;\n]+/).map((s) => s.trim()).filter(Boolean);
      if (!list.length) {
        return NextResponse.json({ success: false, error: "trxIds wajib" }, { status: 400 });
      }
      const results = [];
      for (const id of list.slice(0, 15)) {
        try { results.push(await syncOneFromKipay(id)); }
        catch (e) { results.push({ trxId: id, error: e instanceof Error ? e.message : "error" }); }
      }
      await writeAudit({ actor: "admin", action: "deposit.import_kipay", after: { count: results.length } });
      return NextResponse.json({ success: true, data: results, total: results.length });
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
