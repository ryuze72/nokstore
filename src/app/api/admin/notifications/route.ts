import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";
import { createBroadcast, listBroadcasts } from "@/lib/broadcasts";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const list = await listBroadcasts(40);
  return NextResponse.json({ success: true, data: list });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { title?: string; body?: string };
    const item = await createBroadcast({
      title: body.title || "",
      body: body.body || "",
      by: "admin",
    });

    await writeAudit({
      actor: "admin",
      action: "notification.send",
      target: item.id,
      after: { title: item.title, body: item.body },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      data: item,
      message: "Notifikasi dikirim. User yang buka toko & aktifkan notifikasi browser akan menerimanya.",
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Gagal kirim";
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
