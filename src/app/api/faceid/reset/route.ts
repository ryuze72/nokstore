import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Reset publik dinonaktifkan. */
export async function POST() {
  return NextResponse.json(
    { success: false, error: "Reset dinonaktifkan" },
    { status: 403 }
  );
}
