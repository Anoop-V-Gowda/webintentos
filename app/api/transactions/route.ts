import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/session";
import {
  FALLBACK_REFERENCE_DATE,
  getMockTransactions,
  getScopedTransactions,
} from "@/lib/transactions";

/**
 * Server-scoped transactions endpoint (`GET /api/transactions`).
 * - Enforces role-based data scoping on the server so Viewer (Asha) only
 *   receives her own transactions while Admin (Priya) receives all 30.
 * - Supports `?lookupId=T004` to distinguish "exists but forbidden for Viewer"
 *   (403) from "does not exist" (404) without leaking any record fields.
 */
export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in to view transactions." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const refParam = searchParams.get("refDate");
  let refDate = FALLBACK_REFERENCE_DATE;
  if (refParam && /^\d{4}-\d{2}-\d{2}$/.test(refParam)) {
    const [y, m, d] = refParam.split("-").map(Number);
    refDate = new Date(y, m - 1, d);
  } else {
    refDate = new Date();
  }

  const all = getMockTransactions(refDate);
  const scoped = getScopedTransactions(all, session);

  const lookupId = searchParams.get("lookupId")?.trim().toUpperCase();
  if (lookupId) {
    const inScoped = scoped.find((tx) => tx.id.toUpperCase() === lookupId);
    if (inScoped) {
      return NextResponse.json({ status: "ok", transaction: inScoped });
    }
    const existsAnywhere = all.some((tx) => tx.id.toUpperCase() === lookupId);
    if (existsAnywhere) {
      return NextResponse.json(
        {
          status: "forbidden",
          error: `You don't have permission to view payment ${lookupId}. Ask an admin.`,
        },
        { status: 403 }
      );
    }
    return NextResponse.json(
      {
        status: "not_found",
        error: `Payment ${lookupId} could not be found.`,
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    transactions: scoped,
    role: session.role,
    userName: session.userName,
  });
}
