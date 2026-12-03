import type {
  AmountFilter,
  AmountOperator,
  ClarifyingOption,
  IntentPlanResponse,
  TransactionStatus,
  UserSession,
  WorkflowStep,
} from "./types";
import { validateAndNormalizeSteps } from "./workflowValidator";

/**
 * Deterministic keyword-based fallback planner used whenever Gemini is
 * unavailable, unconfigured, busy (503/429), or the 20-call session cap is hit.
 * Generates plain-English step labels and respects role scoping.
 */

const VAGUE_PATTERNS = [
  /^fix\b/i,
  /^help\b/i,
  /^do\s+(something|it|this|that)\b/i,
  /^check\s+(it|this|that|the\s+thing)\b/i,
  /^handle\b/i,
  /^resolve\b/i,
  /\bthe thing\b/i,
  /\bsomething\b/i,
  /^what\s+happened\??$/i,
];

const DEFAULT_CLARIFYING_OPTIONS: ClarifyingOption[] = [
  {
    label: "Find why payment T002 failed",
    intent: "Find why payment T002 failed",
  },
  {
    label: "Show yesterday's failed payments & export",
    intent: "Show failed payments from yesterday and export them",
  },
  {
    label: "Compare my 3 biggest failed payments",
    intent: "Compare my three biggest failed payments",
  },
  {
    label: "Open failure summary on Reports",
    intent: "Go to reports and summarize payment statuses",
  },
];

function extractLimit(text: string): number {
  const wordMap: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
  };
  const digitMatch = text.match(/\b(\d+)\b/);
  if (digitMatch) {
    const n = Number(digitMatch[1]);
    if (n >= 1 && n <= 10) return n;
  }
  for (const [word, num] of Object.entries(wordMap)) {
    if (new RegExp(`\\b${word}\\b`, "i").test(text)) {
      return num;
    }
  }
  return 3;
}

function extractStatus(text: string): TransactionStatus | "all" {
  if (/\b(fail|failed|failure|failures|error|declined)\b/i.test(text)) {
    return "failed";
  }
  if (/\b(success|successful|succeeded|completed|settled|paid)\b/i.test(text)) {
    return "success";
  }
  if (/\b(pending|waiting|queued|processing)\b/i.test(text)) {
    return "pending";
  }
  return "all";
}

function extractDateToken(text: string): string {
  if (/\byesterday\b/i.test(text)) return "yesterday";
  if (/\btoday\b/i.test(text)) return "today";
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];
  return "all";
}

export function extractSearchHint(text: string): string {
  const txMatch = text.match(/\b(T\d{3,4})\b/i);
  if (txMatch) {
    return txMatch[1].toUpperCase();
  }
  const methods = ["visa", "mastercard", "ach", "wire", "paypal", "upi"];
  for (const method of methods) {
    if (new RegExp(`\\b${method}\\b`, "i").test(text)) {
      return method;
    }
  }
  return "";
}

export function extractAmountFilter(text: string): AmountFilter | undefined {
  const patterns: Array<{ regex: RegExp; operator: AmountOperator }> = [
    {
      regex:
        /(?:<=|\bat most\b|\bno more than\b|\bup to\b|\bnot more than\b)\s*\$?\s*([\d,]+(?:\.\d+)?)/i,
      operator: "lte",
    },
    {
      regex:
        /(?:>=|\bat least\b|\bminimum\b|\bno less than\b)\s*\$?\s*([\d,]+(?:\.\d+)?)/i,
      operator: "gte",
    },
    {
      regex:
        /(?:<|\bbelow\b|\bunder\b|\bless than\b|\bsmaller than\b|\blower than\b)\s*\$?\s*([\d,]+(?:\.\d+)?)/i,
      operator: "lt",
    },
    {
      regex:
        /(?:>|\babove\b|\bover\b|\bmore than\b|\bgreater than\b|\bhigher than\b|\bbigger than\b|\bexceeding\b)\s*\$?\s*([\d,]+(?:\.\d+)?)/i,
      operator: "gt",
    },
  ];

  for (const { regex, operator } of patterns) {
    const match = text.match(regex);
    if (match) {
      const value = Number(match[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value >= 0) {
        return { operator, value };
      }
    }
  }
  return undefined;
}

function buildPlainFilterLabel(
  status: TransactionStatus | "all",
  date: string,
  search: string,
  amount?: AmountFilter
): string {
  const parts: string[] = [];
  if (status !== "all") parts.push(status);
  parts.push("payments");
  if (amount) {
    const opWord: Record<AmountOperator, string> = {
      lt: "under",
      lte: "at or under",
      gt: "over",
      gte: "at or over",
    };
    parts.push(`${opWord[amount.operator]} $${amount.value.toLocaleString("en-US")}`);
  }
  if (date !== "all") {
    parts.push(date === "today" || date === "yesterday" ? `from ${date}` : `on ${date}`);
  }
  if (search) parts.push(`matching "${search}"`);
  return `Show ${parts.join(" ")}`;
}

export function runFallbackPlanner(
  rawIntent: string,
  fallbackReason: string,
  aiCallsUsed: number,
  aiCallsLimit: number,
  session?: UserSession
): IntentPlanResponse {
  const intent = rawIntent.trim();
  const lower = intent.toLowerCase();
  const scopeNoun = session?.role === "viewer" ? "your" : "all";

  // 1. Specific transaction ID lookup (e.g. "Find why payment T002 failed")
  const txMatch = intent.match(/\b(T\d{3,4})\b/i);
  if (txMatch) {
    const txId = txMatch[1].toUpperCase();
    const steps: WorkflowStep[] = validateAndNormalizeSteps([
      {
        id: "step-1",
        action: "navigate",
        label: "Open the dashboard",
        description: "Navigate to the Dashboard transactions workspace (/).",
        params: { page: "dashboard" },
      },
      {
        id: "step-2",
        action: "filter",
        label: `Find payment ${txId}`,
        description: `Filter transactions table with search="${txId}".`,
        params: { status: "all", date: "all", search: txId },
      },
      {
        id: "step-3",
        action: "open_record",
        label: `Open payment ${txId}`,
        description: `Open record detail panel for transactionId=${txId}.`,
        params: { transactionId: txId },
      },
    ]);

    return {
      kind: "workflow",
      intent,
      summary: `Find payment ${txId} on the dashboard and open its details.`,
      steps,
      mode: "fallback",
      fallbackReason,
      aiCallsUsed,
      aiCallsLimit,
    };
  }

  // 2. Vague / ambiguous check
  const hasConcreteKeyword =
    /\b(failed|failure|success|pending|yesterday|today|export|csv|compare|biggest|largest|top|report|reports|dashboard|summarize|summary|visa|mastercard|ach|wire|paypal|upi|below|under|above|over|less than|more than|greater than|at least|at most)\b/i.test(
      intent
    );

  if (
    intent.length < 6 ||
    VAGUE_PATTERNS.some((pattern) => pattern.test(intent)) ||
    !hasConcreteKeyword
  ) {
    return {
      kind: "clarify",
      intent,
      summary: "I need a bit more detail before continuing.",
      question: `"${intent}" is a little broad. What would you like me to do?`,
      options: DEFAULT_CLARIFYING_OPTIONS,
      mode: "fallback",
      fallbackReason,
      aiCallsUsed,
      aiCallsLimit,
    };
  }

  // 3. Compare / Summarize intent (e.g. "Compare my three biggest failed payments")
  if (
    /\b(compare|biggest|largest|highest|top|summarize|summary|breakdown|overview)\b/i.test(
      lower
    )
  ) {
    const statusFilter = extractStatus(lower);
    const effectiveStatus =
      statusFilter === "all" && /\bfail/i.test(lower) ? "failed" : statusFilter;
    const limit = extractLimit(lower);
    const targetStatus =
      effectiveStatus === "all" &&
      /\b(biggest|largest|top)\b/i.test(lower) &&
      !/\ball\b/i.test(lower)
        ? "failed"
        : effectiveStatus;

    const metric =
      /\b(overview|breakdown|status)\b/i.test(lower) &&
      !/\b(biggest|largest|top)\b/i.test(lower)
        ? "status_breakdown"
        : "top_failed";

    const plainSummaryLabel =
      metric === "status_breakdown"
        ? `Summarize ${scopeNoun} payment statuses`
        : `Compare ${scopeNoun} ${limit} biggest ${
            targetStatus === "all" ? "" : targetStatus + " "
          }payments`.replace(/\s+/g, " ");

    const rawSteps: unknown[] = [
      {
        id: "step-1",
        action: "navigate",
        label: "Open the reports page",
        description: "Navigate to the Reports & Analytics view (/reports).",
        params: { page: "reports" },
      },
      {
        id: "step-2",
        action: "summarize",
        label: plainSummaryLabel,
        description: `Compute ${metric} summary (limit=${limit}, statusFilter=${targetStatus}) within ${
          session?.role ?? "current"
        } scope.`,
        params: {
          metric,
          limit,
          statusFilter: targetStatus,
          title:
            metric === "status_breakdown"
              ? "Payment Status & Method Breakdown"
              : `Top ${limit} Biggest ${
                  targetStatus.charAt(0).toUpperCase() + targetStatus.slice(1)
                } Payments`,
        },
      },
    ];

    if (/\b(export|csv|download)\b/i.test(lower)) {
      rawSteps.push({
        id: "step-3",
        action: "export",
        label: "Export matching payments to CSV",
        description: "Server-checked CSV export of matching transactions.",
        params: { format: "csv" },
      });
    }

    return {
      kind: "workflow",
      intent,
      summary: `Open reports and ${plainSummaryLabel.toLowerCase()}.`,
      steps: validateAndNormalizeSteps(rawSteps),
      mode: "fallback",
      fallbackReason,
      aiCallsUsed,
      aiCallsLimit,
    };
  }

  // 4. Filter / Export / Navigate intents
  const status = extractStatus(lower);
  const date = extractDateToken(lower);
  const search = extractSearchHint(lower);
  const amount = extractAmountFilter(lower);
  const wantsExport = /\b(export|csv|download)\b/i.test(lower);
  const wantsReports =
    /\breport(s)?\b/i.test(lower) && status === "all" && !amount && !wantsExport;

  if (wantsReports) {
    const steps = validateAndNormalizeSteps([
      {
        id: "step-1",
        action: "navigate",
        label: "Open the reports page",
        description: "Switch to the Reports analytics page (/reports).",
        params: { page: "reports" },
      },
    ]);
    return {
      kind: "workflow",
      intent,
      summary: "Open the reports page.",
      steps,
      mode: "fallback",
      fallbackReason,
      aiCallsUsed,
      aiCallsLimit,
    };
  }

  const filterLabel = buildPlainFilterLabel(status, date, search, amount);
  const amountDesc = amount ? `, amount ${amount.operator} ${amount.value}` : "";
  const rawSteps: unknown[] = [
    {
      id: "step-1",
      action: "navigate",
      label: "Open the dashboard",
      description: "Navigate to the Dashboard transactions table (/).",
      params: { page: "dashboard" },
    },
    {
      id: "step-2",
      action: "filter",
      label: filterLabel,
      description: `Apply filters (status=${status}, date=${date}${amountDesc}${
        search ? `, search="${search}"` : ""
      }).`,
      params: amount ? { status, date, search, amount } : { status, date, search },
    },
  ];

  if (wantsExport) {
    rawSteps.push({
      id: "step-3",
      action: "export",
      label: "Export matching payments to CSV",
      description: "Call server-checked CSV export endpoint (/api/export).",
      params: { format: "csv" },
    });
  }

  const steps = validateAndNormalizeSteps(rawSteps);

  return {
    kind: "workflow",
    intent,
    summary: `${filterLabel}${wantsExport ? " and export them to CSV" : ""}.`,
    steps,
    mode: "fallback",
    fallbackReason,
    aiCallsUsed,
    aiCallsLimit,
  };
}
