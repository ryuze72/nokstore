import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";
import { listReports, setReportStatus } from "@/lib/reports";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const list = await listReports(150);
  return NextResponse.json({ success: true, data: list, total: list.length });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    const action = String(body.action || "");
    if (action === "setStatus") {
      const id = String(body.id || "");
      const status = body.status === "DONE" ? "DONE" : "OPEN";
      const ok = await setReportStatus(id, status);
      if (!ok) {
        return NextResponse.json({ success: false, error: "Laporan tidak ditemukan" }, { status: 404 });
      }
      await writeAudit({
        actor: "admin",
        action: "report.status",
        target: id,
        after: { status },
      }).catch(() => {});
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
