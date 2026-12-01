import { NextRequest } from "next/server";
import { postHandler } from "@/lib/nokos-api-handler";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return postHandler(req);
}
