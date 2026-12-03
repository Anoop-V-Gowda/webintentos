import { NextResponse } from "next/server";
import {
  DEMO_PROFILES,
  SESSION_COOKIE_NAME,
  encodeSessionToken,
} from "@/lib/session";

/**
 * Demo login endpoint (`POST /api/auth/login`).
 * Issues a signed HttpOnly cookie for either Viewer (Asha) or Admin (Priya).
 */
export async function POST(request: Request) {
  let body: { profile?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const profileKey =
    body.profile === "asha" || body.profile === "priya" ? body.profile : null;

  if (!profileKey) {
    return NextResponse.json(
      { error: "Please choose a valid demo account." },
      { status: 400 }
    );
  }

  const session = DEMO_PROFILES[profileKey];
  const token = encodeSessionToken(session);

  const response = NextResponse.json({ user: session });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8, // 8 hours
  });
  return response;
}
