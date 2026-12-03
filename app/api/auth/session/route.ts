import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/session";

/**
 * Session inspection endpoint (`GET /api/auth/session`).
 * Returns the authenticated demo user or null.
 */
export async function GET() {
  const session = await getServerSession();
  return NextResponse.json({ user: session });
}
