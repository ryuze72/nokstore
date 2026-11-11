import { NextRequest, NextResponse } from "next/server";
import { listBroadcasts, latestBroadcast } from "@/lib/broadcasts";

export const runtime = "nodejs";

/** Public: storefront polls this for admin broadcasts */
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const since = url.searchParams.get("since") || "";
    const latest = url.searchParams.get("latest") === "1";

    if (latest) {
      const item = await latestBroadcast();
      return NextResponse.json({
        success: true,
        data: item,
      });
    }

    const list = await listBroadcasts(20);
    const filtered = since
      ? list.filter((b) => b.createdAt > since)
      : list;

    return NextResponse.json({
      success: true,
      data: filtered,
      latestId: list[0]?.id || null,
      latestAt: list[0]?.createdAt || null,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
