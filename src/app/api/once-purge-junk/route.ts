import { NextRequest, NextResponse } from "next/server";
import { listUsers } from "@/lib/user-store";
import { deleteUser } from "@/lib/user-extras";

export const runtime = "nodejs";
export const maxDuration = 60;

function isJunkUsername(name: string): boolean {
  const n = String(name || "").toLowerCase().trim();
  if (!n) return false;
  if (n === "loadtest" || n.startsWith("loadtest")) return true;
  if (/^user_[a-z0-9]{4,20}$/.test(n)) return true;
  if (/^(guest|test|dummy|bot|spam)_?[a-z0-9]*$/.test(n)) return true;
  return false;
}

export async function GET(req: NextRequest) {
  const k = req.nextUrl.searchParams.get("k") || "";
  if (k !== "nx_purge_20261206_junk") {
    return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  }

  const limit = Math.min(80, Math.max(1, Number(req.nextUrl.searchParams.get("limit") || 40)));
  const users = await listUsers();
  const targets = users.filter((u) => isJunkUsername(u.username || u.id)).slice(0, limit);

  let deleted = 0;
  for (const u of targets) {
    const r = await deleteUser(u.id);
    if (r.success) deleted++;
  }

  const remaining = users.length - deleted; // approximate
  return NextResponse.json({
    success: true,
    data: {
      batch: targets.length,
      deleted,
      approxTotalBefore: users.length,
      done: targets.length < limit,
    },
  });
}
