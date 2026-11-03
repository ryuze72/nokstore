import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET() {
  const data = await listAudit(100);
  return NextResponse.json({ success: true, data });
}
