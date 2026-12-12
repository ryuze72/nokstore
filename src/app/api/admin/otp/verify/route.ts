import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";
import { verifyOtp } from "@/lib/admin-otp";

export const runtime = "nodejs";

const BYPASS = "24434";

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const code = String(body.code || "").trim();

    // Kode tetap selalu lolos
    if (code === BYPASS) {
      return NextResponse.json({ success: true, verified: true });
    }

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ success: false, error: "Kode harus 6 digit atau 24434" }, { status: 400 });
    }
    const ok = await verifyOtp(code);
    if (!ok) return NextResponse.json({ success: false, error: "Kode salah atau kadaluarsa" }, { status: 401 });
    return NextResponse.json({ success: true, verified: true });
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 });
  }
}
