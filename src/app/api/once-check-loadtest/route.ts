import { NextRequest, NextResponse } from "next/server";
import { listUsers } from "@/lib/user-store";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const k = req.nextUrl.searchParams.get("k") || "";
  if (k !== "nx_check_20261206_loadtest") {
    return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  }
  const users = await listUsers();
  const loadtest = users
    .filter((u) => {
      const name = String(u.username || u.id || "").toLowerCase();
      return name === "loadtest" || name.startsWith("loadtest");
    })
    .map((u) => u.username || u.id)
    .slice(0, 50);
  return NextResponse.json({
    success: true,
    data: {
      totalUsers: users.length,
      loadtestCount: loadtest.length === 50 ? ">=50" : loadtest.length,
      sample: loadtest,
    },
  });
}
