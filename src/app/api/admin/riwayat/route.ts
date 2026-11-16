import { NextRequest, NextResponse } from "next/server";
import { listRiwayat, type RiwayatBucket } from "@/lib/riwayat-log";
import { requireAdminRequest } from "@/lib/admin-auth";

export const runtime = "nodejs";

const ALLOWED: RiwayatBucket[] = [
  "orders",
  "purchases",
  "topup",
  "auth",
  "ledger",
  "events",
];

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const type = (req.nextUrl.searchParams.get("type") || "events") as RiwayatBucket;
  const limit = Number(req.nextUrl.searchParams.get("limit") || 100);
  const bucket = ALLOWED.includes(type) ? type : "events";

  const data = await listRiwayat(bucket, limit);

  // Bisa diunduh sebagai JSON file
  if (req.nextUrl.searchParams.get("download") === "1") {
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${bucket}.json"`,
      },
    });
  }

  return NextResponse.json({
    success: true,
    type: bucket,
    total: data.length,
    data,
    source: "redis",
    folder: "riwayat-nokosreceh",
  });
}
