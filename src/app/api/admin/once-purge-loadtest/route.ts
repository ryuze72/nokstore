import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(
    { success: false, error: "Endpoint ini sudah dinonaktifkan. Gunakan panel admin." },
    { status: 410 }
  );
}
