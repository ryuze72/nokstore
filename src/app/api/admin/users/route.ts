import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  listUsers,
  creditUser,
  debitUser,
  setUserStatus,
  getUserPublic,
  resetUserPassword,
  listUserLedger,
  getUserPassword,
} from "@/lib/user-store";
import { setUserRole, deleteUser } from "@/lib/user-extras";
import { writeAudit } from "@/lib/audit";
import * as byfast from "@/lib/byfast";
import * as nokos from "@/lib/nokos";
import { createUserSession } from "@/lib/session";
import { requireAdminRequest } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Untuk response yang keluar ke toko/impersonate — jangan bawa password. */
function stripSecrets<T extends { password?: string }>(u: T) {
  const { password: _p, ...rest } = u as T & { password?: string };
  return rest;
}

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const id = sp.get("id");
  if (id) {
    const user = await getUserPublic(id);
    if (!user) {
      return NextResponse.json({ success: false, error: "User tidak ditemukan" }, { status: 404 });
    }
    const password = await getUserPassword(id);
    const ledger = await listUserLedger(id, 50);
    return NextResponse.json({
      success: true,
      data: { user: { ...user, password }, ledger },
    });
  }

  // Admin panel sengaja menampilkan password (fitur operasional toko)
  const users = await listUsers();
  const totalBalance = users.reduce((s, u) => s + Number(u.balance || 0), 0);
  const active = users.filter((u) => u.status === "ACTIVE").length;
  const suspended = users.filter(
    (u) => u.status === "SUSPENDED" || u.status === "BANNED"
  ).length;
  const day0 = new Date();
  day0.setHours(0, 0, 0, 0);
  const day7 = new Date(day0.getTime() - 7 * 86400000);
  const newToday = users.filter(
    (u) => u.createdAt && new Date(u.createdAt) >= day0
  ).length;
  const new7 = users.filter(
    (u) => u.createdAt && new Date(u.createdAt) >= day7
  ).length;

  return NextResponse.json({
    success: true,
    data: users,
    stats: {
      total: users.length,
      active,
      suspended,
      newToday,
      new7,
      totalBalance,
    },
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "listUsers" || action === "list") {
      return NextResponse.json({
        success: true,
        data: await listUsers(),
      });
    }

    if (action === "purgeLoadtest") {
      const users = await listUsers();
      const targets = users.filter((u) => {
        const name = String(u.username || u.id || "").toLowerCase();
        return name === "loadtest" || name.startsWith("loadtest");
      });
      let deleted = 0;
      const errors: string[] = [];
      for (const u of targets) {
        const r = await deleteUser(u.id);
        if (r.success) deleted++;
        else errors.push(`${u.id}: ${r.error || "fail"}`);
      }
      await writeAudit({
        actor: "admin",
        action: "user.purge_loadtest",
        after: { matched: targets.length, deleted, errors: errors.slice(0, 20) },
      }).catch(() => {});
      return NextResponse.json({
        success: true,
        data: { matched: targets.length, deleted, errors: errors.slice(0, 20) },
      });
    }

    if (action === "impersonate" || action === "loginAs") {
      const userId = String(body.userId || body.id || "").trim();
      if (!userId) {
        return NextResponse.json({ success: false, error: "userId wajib" }, { status: 400 });
      }
      const user = await getUserPublic(userId);
      if (!user) {
        return NextResponse.json({ success: false, error: "User tidak ditemukan" }, { status: 404 });
      }
      if (user.status === "BANNED" || user.status === "SUSPENDED") {
        return NextResponse.json(
          { success: false, error: "Akun sedang di-suspend/ban" },
          { status: 400 }
        );
      }
      const token = await createUserSession(user.id);
      await writeAudit({
        actor: "admin",
        action: "user.impersonate",
        target: user.id,
        after: { username: user.username },
      });
      return NextResponse.json({
        success: true,
        data: {
          token,
          user: stripSecrets(user),
          redirect: "/?impersonate=1",
        },
      });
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
      const before = await getUserPublic(parsed.data.userId);
      const reason = parsed.data.reason || "admin_credit";
      const ref = parsed.data.trx_id || parsed.data.note || `admin-${Date.now()}`;
      const r = await creditUser(parsed.data.userId, parsed.data.amount, reason, ref, "admin");
      if (!r.success) return NextResponse.json(r, { status: 400 });
      await writeAudit({
        actor: "admin",
        action: "user.credit",
        target: parsed.data.userId,
        before: { balance: before?.balance },
        after: { amount: parsed.data.amount, balance: r.balance, reason, ref },
      });
      return NextResponse.json({
        success: true,
        data: { balance: r.balance, users: await listUsers() },
      });
    }

    if (action === "debitUser") {
      const userId = String(body.userId || "");
      const amount = Math.round(Number(body.amount || 0));
      const reason = String(body.reason || "admin_debit");
      if (!userId || amount <= 0) {
        return NextResponse.json({ success: false, error: "userId & amount wajib" }, { status: 400 });
      }
      const before = await getUserPublic(userId);
      const r = await debitUser(userId, amount, reason);
      if (!r.success) return NextResponse.json(r, { status: 400 });
      await writeAudit({
        actor: "admin",
        action: "user.debit",
        target: userId,
        before: { balance: before?.balance },
        after: { amount, balance: r.balance, reason },
      });
      return NextResponse.json({
        success: true,
        data: { balance: r.balance, users: await listUsers() },
      });
    }

    if (action === "setStatus") {
      const rawStatus = String(body.status || "ACTIVE").toUpperCase();
      if (rawStatus !== "ACTIVE" && rawStatus !== "SUSPENDED" && rawStatus !== "BANNED") {
        return NextResponse.json({ success: false, error: "Status tidak valid" }, { status: 400 });
      }
      const status = rawStatus as "ACTIVE" | "SUSPENDED" | "BANNED";
      const userId = String(body.userId || "");
      const reason = String(body.reason || "");
      const before = await getUserPublic(userId);
      const u = await setUserStatus(userId, status);
      if (!u) {
        return NextResponse.json({ success: false, error: "User tidak ditemukan" }, { status: 404 });
      }
      await writeAudit({
        actor: "admin",
        action: "user.status",
        target: userId,
        before: { status: before?.status },
        after: { status, reason },
      });
      return NextResponse.json({
        success: true,
        data: u,
        users: await listUsers(),
      });
    }

    if (action === "resetPassword") {
      const userId = String(body.userId || "");
      const newPassword = String(body.newPassword || "");
      if (!userId || newPassword.length < 4) {
        return NextResponse.json(
          { success: false, error: "userId & password baru (min 4) wajib" },
          { status: 400 }
        );
      }
      const r = await resetUserPassword(userId, newPassword);
      if (!r.success) return NextResponse.json(r, { status: 400 });
      await writeAudit({
        actor: "admin",
        action: "user.reset_password",
        target: userId,
        after: { reset: true },
      });
      return NextResponse.json({ success: true });
    }

    if (action === "setRole") {
      const userId = String(body.userId || "");
      const role = String(body.role || "user");
      if (!userId) {
        return NextResponse.json({ success: false, error: "userId wajib" }, { status: 400 });
      }
      const before = await getUserPublic(userId);
      const u = await setUserRole(userId, role);
      if (!u) {
        return NextResponse.json({ success: false, error: "User tidak ditemukan" }, { status: 404 });
      }
      await writeAudit({
        actor: "admin",
        action: "user.role",
        target: userId,
        before: { role: before?.role },
        after: { role },
      });
      return NextResponse.json({
        success: true,
        data: u,
        users: await listUsers(),
      });
    }

    if (action === "deleteUser") {
      const userId = String(body.userId || "");
      if (!userId) {
        return NextResponse.json({ success: false, error: "userId wajib" }, { status: 400 });
      }
      const r = await deleteUser(userId);
      if (!r.success) return NextResponse.json(r, { status: 400 });
      await writeAudit({
        actor: "admin",
        action: "user.delete",
        target: userId,
      });
      return NextResponse.json({
        success: true,
        users: await listUsers(),
      });
    }

    if (action === "ledger") {
      const userId = String(body.userId || "");
      const ledger = await listUserLedger(userId, 50);
      return NextResponse.json({ success: true, data: ledger });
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
      if (!list.success) return NextResponse.json({ success: true, data: [], warning: list.error });
      const paid = (list.data || []).filter((t) =>
        ["success", "paid", "settlement"].includes(t.status)
      );
      return NextResponse.json({ success: true, data: paid.slice(0, 50) });
    }

    if (action === "exportCsv") {
      const users = await listUsers();
      const escCsv = (val: unknown) => {
        let s = String(val ?? "");
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
        return s;
      };
      const header = "id,username,balance,role,status,createdAt\n";
      const lines = users.map((u) =>
        [u.id, u.username, u.balance, u.role, u.status, u.createdAt || ""]
          .map(escCsv)
          .join(",")
      );
      return new NextResponse(header + lines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="users.csv"',
        },
      });
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
