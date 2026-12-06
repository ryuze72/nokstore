import { NextRequest, NextResponse } from "next/server";
import { listUsers } from "@/lib/user-store";
import { deleteUser } from "@/lib/user-extras";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** One-shot: GET ?k=nx_purge_20261206_loadtest → hapus semua user loadtest* */
export async function GET(req: NextRequest) {
  const k = req.nextUrl.searchParams.get("k") || "";
  if (k !== "nx_purge_20261206_loadtest") {
    return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  }

  const users = await listUsers();
  const targets = users.filter((u) => {
    const name = String(u.username || u.id || "").toLowerCase();
    return name === "loadtest" || name.startsWith("loadtest");
  });

  let deleted = 0;
  const errors: string[] = [];
  for (const u of targets) {
    const r = await deleteUser(u.id);
    if (r.success) deleted++;
    else errors.push(`${u.id}: ${r.error || "fail"}`);
  }

  await writeAudit({
    actor: "system",
    action: "user.purge_loadtest_once",
    after: { matched: targets.length, deleted, errors: errors.slice(0, 20) },
  }).catch(() => {});

  return NextResponse.json({
    success: true,
    data: {
      totalUsers: users.length,
      matched: targets.length,
      deleted,
      errors: errors.slice(0, 20),
    },
  });
}
