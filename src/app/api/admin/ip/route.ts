import { NextRequest, NextResponse } from "next/server";
import {
  addAllowedIp,
  extractClientIp,
  isIpLockEnabled,
  listAllowedIps,
  removeAllowedIp,
  setIpLockEnabled,
} from "@/lib/admin-ip";
import { requireAdminRequest } from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const currentIp = extractClientIp(req.headers);
  const [enabled, ips] = await Promise.all([isIpLockEnabled(), listAllowedIps()]);

  return NextResponse.json({
    success: true,
    data: {
      enabled,
      ips,
      currentIp,
      currentAllowed: !enabled || ips.includes(currentIp),
    },
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    ip?: string;
    enabled?: boolean;
  };
  const action = String(body.action || "");
  const currentIp = extractClientIp(req.headers);

  if (action === "add") {
    const r = await addAllowedIp(String(body.ip || ""));
    if (!r.ok) {
      return NextResponse.json({ success: false, error: r.error }, { status: 400 });
    }
    const ips = await listAllowedIps();
    return NextResponse.json({ success: true, data: { ips, currentIp } });
  }

  if (action === "add-current") {
    const r = await addAllowedIp(currentIp);
    if (!r.ok) {
      return NextResponse.json({ success: false, error: r.error }, { status: 400 });
    }
    const ips = await listAllowedIps();
    return NextResponse.json({ success: true, data: { ips, currentIp } });
  }

  if (action === "remove") {
    const ip = String(body.ip || "");
    await removeAllowedIp(ip);
    const ips = await listAllowedIps();
    return NextResponse.json({ success: true, data: { ips, currentIp } });
  }

  if (action === "enable") {
    // Safety: must have at least current IP before locking
    const ips = await listAllowedIps();
    if (!ips.includes(currentIp)) {
      await addAllowedIp(currentIp);
    }
    await setIpLockEnabled(true);
    const next = await listAllowedIps();
    return NextResponse.json({
      success: true,
      data: { enabled: true, ips: next, currentIp },
      message: "IP lock AKTIF. Hanya IP terdaftar yang bisa akses admin.",
    });
  }

  if (action === "disable") {
    await setIpLockEnabled(false);
    return NextResponse.json({
      success: true,
      data: { enabled: false, ips: await listAllowedIps(), currentIp },
      message: "IP lock nonaktif.",
    });
  }

  return NextResponse.json({ success: false, error: "action invalid" }, { status: 400 });
}
