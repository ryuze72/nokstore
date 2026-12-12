import { NextRequest, NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { requireAdminRequest } from "@/lib/admin-auth";

export const runtime = "nodejs";

/** Hanya baca. Tidak ada DELETE — log tidak bisa dihapus. */
export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const data = await listAudit(200);
  return NextResponse.json({ success: true, data, immutable: true });
}
