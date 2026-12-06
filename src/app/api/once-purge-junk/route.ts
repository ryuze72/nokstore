import { NextRequest, NextResponse } from "next/server";
import { listUsers } from "@/lib/user-store";
import { deleteUser } from "@/lib/user-extras";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Pola sampah: user_1b7481ng, user_1h614ysi, dll */
function isJunkUsername(name: string): boolean {
  const n = String(name || "").toLowerCase().trim();
  if (!n) return false;
  // loadtest sisa
  if (n === "loadtest" || n.startsWith("loadtest")) return true;
  // auto-generated user_<random>
  if (/^user_[a-z0-9]{4,20}$/.test(n)) return true;
  // guest / test patterns
  if (/^(guest|test|dummy|bot|spam)_?[a-z0-9]*$/.test(n)) return true;
  return false;
}

export async function GET(req: NextRequest) {
  const k = req.nextUrl.searchParams.get("k") || "";
  if (k !== "nx_purge_20261206_junk") {
    return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
  }

  const dry = req.nextUrl.searchParams.get("dry") === "1";
  const users = await listUsers();
  const targets = users.filter((u) => isJunkUsername(u.username || u.id));

  if (dry) {
    return NextResponse.json({
      success: true,
      data: {
        dry: true,
        totalUsers: users.length,
        matched: targets.length,
        sample: targets.slice(0, 30).map((u) => u.username || u.id),
      },
    });
  }

  let deleted = 0;
  const errors: string[] = [];
  for (const u of targets) {
    const r = await deleteUser(u.id);
    if (r.success) deleted++;
    else errors.push(`${u.id}: ${r.error || "fail"}`);
  }

  await writeAudit({
    actor: "system",
    action: "user.purge_junk",
    after: { matched: targets.length, deleted, errors: errors.slice(0, 20) },
  }).catch(() => {});

  return NextResponse.json({
    success: true,
    data: {
      totalUsersBefore: users.length,
      matched: targets.length,
      deleted,
      errors: errors.slice(0, 20),
    },
  });
}
