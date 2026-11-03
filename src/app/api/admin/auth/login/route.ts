import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loginAdmin } from "@/lib/admin-auth";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

const schema = z.object({
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ success: false, error: "Password wajib" }, { status: 400 });
    }
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    const result = await loginAdmin(body.data.password, ip);
    if (!result.success) {
      return NextResponse.json(result, { status: 401 });
    }

    await writeAudit({
      actor: "admin",
      action: "admin.login",
      ip,
    });

    return NextResponse.json({ success: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
