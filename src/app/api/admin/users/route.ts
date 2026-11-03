import { NextRequest, NextResponse } from "next/server";
import { adminPassword } from "@/lib/settings";
import * as users from "@/lib/users";
import * as byfast from "@/lib/byfast";
import * as nokos from "@/lib/nokos";

function okAdmin(password?: string) {
  return password === adminPassword();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, password } = body;

    if (!okAdmin(password)) {
      return NextResponse.json(
        { success: false, error: "Password admin salah" },
        { status: 401 }
      );
    }

    if (action === "listUsers") {
      return NextResponse.json({
        success: true,
        data: users.listUsers(),
      });
    }

    if (action === "creditUser") {
      const r = users.creditUser(
        String(body.userId),
        Number(body.amount),
        String(body.note || "admin")
      );
      if (!r.success) {
        return NextResponse.json(r, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        data: { balance: r.balance, users: users.listUsers() },
      });
    }

    if (action === "debitUser") {
      const r = users.debitUser(String(body.userId), Number(body.amount));
      if (!r.success) {
        return NextResponse.json(r, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        data: { balance: r.balance, users: users.listUsers() },
      });
    }

    /** Buat QRIS deposit ke Nokos (provider) — admin bayar manual */
    if (action === "createNokosDeposit") {
      const amount = Number(body.amount || 0);
      if (amount < 10000) {
        return NextResponse.json(
          { success: false, error: "Minimal top up Nokos Rp10.000" },
          { status: 400 }
        );
      }
      const dep = await nokos.createDeposit(amount);
      return NextResponse.json(dep);
    }

    if (action === "checkNokosDeposit") {
      const trx = String(body.transaction_id || "");
      if (!trx) {
        return NextResponse.json(
          { success: false, error: "transaction_id wajib" },
          { status: 400 }
        );
      }
      const st = await nokos.checkDeposit(trx);
      return NextResponse.json(st);
    }

    if (action === "nokosBalance") {
      const b = await nokos.getBalance();
      return NextResponse.json(b);
    }

    if (action === "byfastPaid") {
      const list = await byfast.listTransactions();
      if (!list.success) return NextResponse.json(list);
      const paid = (list.data || []).filter((t) =>
        ["success", "paid", "settlement"].includes(t.status)
      );
      return NextResponse.json({ success: true, data: paid.slice(0, 30) });
    }

    /** Admin assign kredit ke user dari trx ByFast (manual) */
    if (action === "assignDeposit") {
      const userId = String(body.userId || "");
      const amount = Number(body.amount || 0);
      const trx = String(body.trx_id || body.note || `manual-${Date.now()}`);
      if (!userId || amount <= 0) {
        return NextResponse.json(
          { success: false, error: "userId & amount wajib" },
          { status: 400 }
        );
      }
      const r = users.creditUser(userId, amount, trx);
      if (!r.success) return NextResponse.json(r, { status: 400 });
      return NextResponse.json({
        success: true,
        data: { balance: r.balance, users: users.listUsers() },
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
