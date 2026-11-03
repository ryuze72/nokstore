import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  listUsers,
  creditUser,
  debitUser,
  setUserStatus,
} from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";
import * as byfast from "@/lib/byfast";
import * as nokos from "@/lib/nokos";

export const runtime = "nodejs";

export async function GET() {
  const users = await listUsers();
  return NextResponse.json({ success: true, data: users });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "listUsers" || action === "list") {
      return NextResponse.json({ success: true, data: await listUsers() });
    }

    if (action === "creditUser" || action === "assignDeposit") {
      const schema = z.object({
        userId: z.string().min(1),
        amount: z.number().int().positive(),
        reason: z.string().optional(),
        trx_id: z.string().optional(),
        note: z.string().optional(),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ success: false, error: "userId & amount wajib" }, { status: 400 });
      }
      const reason = parsed.data.reason || "admin_credit";
      const ref = parsed.data.trx_id || parsed.data.note || `admin-${Date.now()}`;
      const r = await creditUser(parsed.data.userId, parsed.data.amount, reason, ref, "admin");
      if (!r.success) return NextResponse.json(r, { status: 400 });
      await writeAudit({
        actor: "admin",
        action: "user.credit",
        target: parsed.data.userId,
        after: { amount: parsed.data.amount, balance: r.balance, reason, ref },
      });
      return NextResponse.json({
        success: true,
        data: { balance: r.balance, users: await listUsers() },
      });
    }

    if (action === "debitUser") {
      const r = await debitUser(String(body.userId), Number(body.amount), "admin_debit");
      if (!r.success) return NextResponse.json(r, { status: 400 });
      await writeAudit({
        actor: "admin",
        action: "user.debit",
        target: String(body.userId),
        after: { amount: body.amount, balance: r.balance },
      });
      return NextResponse.json({
        success: true,
        data: { balance: r.balance, users: await listUsers() },
      });
    }

    if (action === "setStatus") {
      const status = String(body.status || "ACTIVE") as "ACTIVE" | "SUSPENDED" | "BANNED";
      const u = await setUserStatus(String(body.userId), status);
      await writeAudit({
        actor: "admin",
        action: "user.status",
        target: String(body.userId),
        after: { status },
      });
      return NextResponse.json({ success: true, data: u, users: await listUsers() });
    }

    if (action === "nokosBalance") {
      return NextResponse.json(await nokos.getBalance());
    }

    if (action === "createNokosDeposit") {
      const amount = Number(body.amount || 0);
      if (amount < 10000) {
        return NextResponse.json(
          { success: false, error: "Minimal top up Nokos Rp10.000" },
          { status: 400 }
        );
      }
      const dep = await nokos.createDeposit(amount);
      await writeAudit({
        actor: "admin",
        action: "nokos.deposit_create",
        after: { amount },
      });
      return NextResponse.json(dep);
    }

    if (action === "checkNokosDeposit") {
      const trx = String(body.transaction_id || "");
      if (!trx)
        return NextResponse.json({ success: false, error: "transaction_id wajib" }, { status: 400 });
      return NextResponse.json(await nokos.checkDeposit(trx));
    }

    if (action === "byfastPaid") {
      const list = await byfast.listTransactions();
      if (!list.success) return NextResponse.json(list);
      const paid = (list.data || []).filter((t) =>
        ["success", "paid", "settlement"].includes(t.status)
      );
      return NextResponse.json({ success: true, data: paid.slice(0, 50) });
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
