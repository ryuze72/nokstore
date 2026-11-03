import { NextResponse } from "next/server";
import { clearAdminCookie } from "@/lib/admin-session";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function POST() {
  await clearAdminCookie();
  await writeAudit({ actor: "admin", action: "admin.logout" });
  return NextResponse.json({ success: true });
}
