import crypto from "crypto";
import { cookies } from "next/headers";
import type { UserSession } from "./types";

/**
 * Server-side demo authentication and signed cookie session management.
 * Supports two demo profiles: Viewer (Asha) and Admin (Priya).
 */

export const SESSION_COOKIE_NAME = "webintentos_session";

export const DEMO_PROFILES: Record<"asha" | "priya", UserSession> = {
  asha: {
    userName: "Asha",
    role: "viewer",
    email: "asha@webintentos.demo",
  },
  priya: {
    userName: "Priya",
    role: "admin",
    email: "priya@webintentos.demo",
  },
};

const globalForSecret = globalThis as typeof globalThis & {
  __webintentosSessionSecret?: string;
};

function getSessionSecret(): string {
  if (!globalForSecret.__webintentosSessionSecret) {
    globalForSecret.__webintentosSessionSecret =
      process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
  }
  return globalForSecret.__webintentosSessionSecret;
}

function signPayload(encoded: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
}

export function encodeSessionToken(session: UserSession): string {
  const encoded = Buffer.from(JSON.stringify(session), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function decodeSessionToken(token: string | undefined): UserSession | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = signPayload(encoded);

  try {
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<UserSession>;
    if (
      typeof parsed.userName === "string" &&
      (parsed.role === "viewer" || parsed.role === "admin") &&
      typeof parsed.email === "string"
    ) {
      return {
        userName: parsed.userName,
        role: parsed.role,
        email: parsed.email,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Reads and verifies the current user session from the HttpOnly session cookie.
 */
export async function getServerSession(): Promise<UserSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return decodeSessionToken(raw);
}
