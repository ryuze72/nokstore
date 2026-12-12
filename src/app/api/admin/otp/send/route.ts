import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";
import { generateOtp, saveOtp, sendOtpEmail, ADMIN_EMAIL } from "@/lib/admin-otp";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const code = generateOtp();
    await saveOtp(code);
    const sent = await sendOtpEmail(code);
    if (!sent.ok) {
      return NextResponse.json({ success: false, error: sent.error }, { status: 500 });
    }
    return NextResponse.json({ success: true, email: ADMIN_EMAIL, message: "Kode dikirim ke email" });
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 });
  }
}
