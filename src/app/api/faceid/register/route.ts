import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Pendaftaran Face ID publik dinonaktifkan demi keamanan. */
export async function GET() {
  return NextResponse.json(
    { success: false, error: "Pendaftaran Face ID publik dinonaktifkan." },
    { status: 403 }
  );
}

export async function POST() {
  return NextResponse.json(
    { success: false, error: "Pendaftaran Face ID publik dinonaktifkan." },
    { status: 403 }
  );
}
