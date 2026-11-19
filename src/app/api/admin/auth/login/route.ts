import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loginAdmin } from "@/lib/admin-auth";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

const schema = z.object({
  username: z.string().min(1).optional(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json(
        { success: false, error: "Username dan password wajib" },
        { status: 400 }
      );
    }
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    const username = body.data.username || "admin";
    const result = await loginAdmin(username, body.data.password, ip);
    if (!result.success) {
      return NextResponse.json(result, { status: 401 });
    }

    try {
      await writeAudit({
        actor: username,
        action: "admin.login",
        ip,
      });
    } catch {
      /* audit optional */
    }

    // token ikut dikirim (backup kalau cookie di-block browser)
    return NextResponse.json({
      success: true,
      token: result.token,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
