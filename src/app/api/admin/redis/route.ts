import { NextRequest, NextResponse } from "next/server";
import { getRedis, hasRedis } from "@/lib/redis";
import { listUsers } from "@/lib/user-store";
import { requireAdminRequest } from "@/lib/admin-auth";
import { extractClientIp, isIpAllowed } from "@/lib/admin-ip";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!(await isIpAllowed(extractClientIp(req.headers)))) {
    return NextResponse.json({ success: false, error: "IP tidak diizinkan" }, { status: 403 });
  }
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const configured = hasRedis();
  if (!configured) {
    return NextResponse.json({
      success: false,
      configured: false,
      error: "UPSTASH_REDIS_REST_URL / TOKEN belum di-set",
      users: [],
      keys: [],
      at: new Date().toISOString(),
    });
  }

  const r = getRedis()!;
  try {
    // ping
    const t0 = Date.now();
    await r.set("__admin_ping", Date.now());
    const pong = await r.get("__admin_ping");
    const latencyMs = Date.now() - t0;

    const users = await listUsers();

    // scan keys related to store
    const index = ((await r.smembers("users:index")) as string[]) || [];
    const sampleKeys: { key: string; type: string }[] = [];
    for (const id of index.slice(0, 50)) {
      sampleKeys.push({ key: `user:${id}`, type: "hash" });
    }
    sampleKeys.push({ key: "users:index", type: "set" });
    if (pong != null) sampleKeys.push({ key: "__admin_ping", type: "string" });

    const totalBalance = users.reduce((s, u) => s + Number(u.balance || 0), 0);

    return NextResponse.json({
      success: true,
      configured: true,
      connected: true,
      latencyMs,
      url: process.env.UPSTASH_REDIS_REST_URL || null,
      userCount: users.length,
      totalBalance,
      users,
      index,
      keys: sampleKeys,
      at: new Date().toISOString(),
    });
  } catch (e) {
    return NextResponse.json({
      success: false,
      configured: true,
      connected: false,
      error: e instanceof Error ? e.message : String(e),
      users: [],
      keys: [],
      at: new Date().toISOString(),
    });
  }
}
