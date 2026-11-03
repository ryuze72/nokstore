import { NextRequest, NextResponse } from "next/server";
import { adminPassword } from "@/lib/settings";
import * as users from "@/lib/users";
import * as byfast from "@/lib/byfast";
import * as nokos from "@/lib/nokos";

export const runtime = "nodejs";

function okAdmin(password?: string) {
  return password === adminPassword();
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const password = String(body.password || "");

    if (!okAdmin(password)) {
      return NextResponse.json(
        { success: false, error: "Password admin salah" },
        { status: 401 }
      );
    }

    if (action === "listUsers") {
      return NextResponse.json({ success: true, data: users.listUsers() });
    }

    if (action === "creditUser" || action === "assignDeposit") {
      const userId = String(body.userId || "");
      const amount = Number(body.amount || 0);
      const trx = String(body.trx_id || body.note || `admin-${Date.now()}`);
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

    if (action === "debitUser") {
      const r = users.debitUser(String(body.userId || ""), Number(body.amount || 0));
      if (!r.success) return NextResponse.json(r, { status: 400 });
      return NextResponse.json({
        success: true,
        data: { balance: r.balance, users: users.listUsers() },
      });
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
      return NextResponse.json(await nokos.checkDeposit(trx));
    }

    if (action === "nokosBalance") {
      return NextResponse.json(await nokos.getBalance());
    }

    if (action === "byfastPaid") {
      const list = await byfast.listTransactions();
      if (!list.success) return NextResponse.json(list);
      const paid = (list.data || []).filter((t) =>
        ["success", "paid", "settlement"].includes(t.status)
      );
      return NextResponse.json({ success: true, data: paid.slice(0, 30) });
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
