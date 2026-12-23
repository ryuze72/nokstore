import { NextRequest, NextResponse } from "next/server";
import * as supplier from "@/lib/supplier";
import * as smscode from "@/lib/smscode";
import * as kipay from "@/lib/kipay";
import { requireAdminRequest } from "@/lib/admin-auth";
import { totalUserBalances } from "@/lib/deposits";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const [nok, kip, userTotal] = await Promise.all([
    supplier.supplierBalance().catch((e) => ({
      success: false as const,
      error: e instanceof Error ? e.message : "error",
    })),
    kipay.getBalance().catch((e) => ({
      success: false as const,
      balance: null as number | null,
      error: e instanceof Error ? e.message : "error",
    })),
    totalUserBalances().catch(() => 0),
  ]);

  const nokosBalance =
    nok.success && (nok as { data?: { balance?: number } }).data
      ? Number((nok as { data?: { balance?: number } }).data!.balance || 0)
      : null;

  const kipayBalance =
    kip.success && kip.balance != null && Number.isFinite(Number(kip.balance))
      ? Number(kip.balance)
      : null;

  return NextResponse.json({
    success: true,
    data: {
      nokos: {
        configured: smscode.isConfigured(),
        balance: nokosBalance,
        currency: "IDR",
        provider: smscode.isConfigured() ? "smscode.gg" : "nokos.co.id",
        error: nok.success ? undefined : (nok as { error?: string }).error,
        note: smscode.isConfigured()
          ? "Saldo modal di smscode.gg (bukan saldo user toko)"
          : "Saldo modal provider (SMSCode token belum di-set)",
      },
      kipay: {
        ...kipay.publicConfig(),
        balance: kipayBalance,
        currency: "IDR",
        error: kipayBalance == null ? kip.error : undefined,
        note:
          kipayBalance != null
            ? "Saldo wallet/settlement KiPay (live)"
            : kipay.isConfigured()
              ? "KiPay terhubung. Saldo API tidak tersedia — cek dashboard kipay.id"
              : "KIPAY_PROJECT_KEY belum di-set",
      },
      store: {
        totalUserBalances: userTotal,
        note: "Total saldo deposit semua user di toko (Redis)",
      },
    },
  });
}
