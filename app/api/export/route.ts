import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/session";
import {
  filterTransactions,
  getMockTransactions,
  getRelativeDate,
  getScopedTransactions,
  transactionsToCsv,
} from "@/lib/transactions";
import type { AuditLogEntry, DashboardFilters, TransactionStatus } from "@/lib/types";

/**
 * Server-enforced CSV export endpoint (`POST /api/export`).
 * Handles both transaction CSV exports and audit log CSV downloads.
 * Rejects Viewer requests with HTTP 403 and a friendly permission message.
 */
export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in to export data." },
      { status: 401 }
    );
  }

  let body: {
    type?: unknown;
    filters?: Partial<DashboardFilters>;
    refDate?: unknown;
    auditLogs?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid export request." },
      { status: 400 }
    );
  }

  const exportType = body.type === "audit" ? "audit" : "transactions";

  if (session.role !== "admin") {
    const message =
      exportType === "audit"
        ? "You don't have permission to download the audit log. Ask an admin."
        : "You don't have permission to export. Ask an admin.";
    return NextResponse.json({ error: message }, { status: 403 });
  }

  let refDate = new Date();
  if (typeof body.refDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.refDate)) {
    const [y, m, d] = body.refDate.split("-").map(Number);
    refDate = new Date(y, m - 1, d);
  }
  const dateStamp = getRelativeDate(0, refDate);

  if (exportType === "audit") {
    const logs = Array.isArray(body.auditLogs)
      ? (body.auditLogs as AuditLogEntry[])
      : [];
    if (logs.length === 0) {
      return NextResponse.json(
        { error: "There are no audit log entries to download yet." },
        { status: 400 }
      );
    }

    const headers = ["Time", "User", "Role", "Intent", "Step", "Result", "Message"];
    const escape = (val: string) => {
      const s = String(val ?? "");
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = logs.map((log) =>
      [
        log.time,
        log.userName ?? "",
        log.role,
        log.intent,
        log.step,
        log.result,
        log.message,
      ]
        .map(escape)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const filename = `webintentos-audit-log-${dateStamp}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Export-Count": String(logs.length),
        "X-Export-Filename": filename,
      },
    });
  }

  // Transactions export (Admin scoped = all 30)
  const rawStatus = body.filters?.status;
  const status: TransactionStatus | "all" =
    rawStatus === "success" || rawStatus === "failed" || rawStatus === "pending"
      ? rawStatus
      : "all";

  const rawAmount = body.filters?.amount;
  const amount =
    rawAmount &&
    typeof rawAmount === "object" &&
    (rawAmount.operator === "lt" ||
      rawAmount.operator === "gt" ||
      rawAmount.operator === "lte" ||
      rawAmount.operator === "gte") &&
    Number.isFinite(Number(rawAmount.value))
      ? { operator: rawAmount.operator, value: Number(rawAmount.value) }
      : null;

  const filters: DashboardFilters = {
    status,
    date: typeof body.filters?.date === "string" ? body.filters.date : "",
    search: typeof body.filters?.search === "string" ? body.filters.search : "",
    amount,
  };

  const scoped = getScopedTransactions(getMockTransactions(refDate), session);
  const matched = filterTransactions(scoped, filters, refDate);
  if (matched.length === 0) {
    return NextResponse.json(
      { error: "No matching transactions found to export." },
      { status: 400 }
    );
  }

  const csv = transactionsToCsv(matched);
  const filename = `webintentos-${filters.status}-${dateStamp}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Export-Count": String(matched.length),
      "X-Export-Filename": filename,
    },
  });
}
