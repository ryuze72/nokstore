import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as kipay from "@/lib/kipay";
import { requireAdminRequest } from "@/lib/admin-auth";
import { totalUserBalances } from "@/lib/deposits";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const [nok, userTotal] = await Promise.all([
    nokos.getBalance().catch((e) => ({
      success: false as const,
      error: e instanceof Error ? e.message : "error",
    })),
    totalUserBalances().catch(() => 0),
  ]);

  const nokosBalance =
    nok.success && nok.data ? Number(nok.data.balance || 0) : null;

  return NextResponse.json({
    success: true,
    data: {
      nokos: {
        configured: Boolean(process.env.NOKOS_API_KEY),
        balance: nokosBalance,
        currency: "IDR",
        error: nok.success ? undefined : (nok as { error?: string }).error,
        note: "Saldo modal di nokos.co.id (bukan saldo user toko)",
      },
      kipay: {
        ...kipay.publicConfig(),
        // KiPay project key tidak selalu expose saldo wallet publik;
        // tampilkan status konfigurasi + mode.
        balance: null,
        note: kipay.isConfigured()
          ? "KiPay terhubung (QRIS). Saldo settlement cek dashboard kipay.id"
          : "KIPAY_PROJECT_KEY belum di-set",
      },
      store: {
        totalUserBalances: userTotal,
        note: "Total saldo deposit semua user di toko (Redis)",
      },
    },
  });
}
