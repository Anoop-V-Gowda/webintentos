import {
  ALLOWED_ACTIONS,
  type AmountFilter,
  type AmountOperator,
  type PageTarget,
  type TransactionStatus,
  type WorkflowAction,
  type WorkflowStep,
  type WorkflowStepParams,
} from "./types";

/**
 * Runtime whitelist validation and parameter sanitization for workflow steps.
 * Ensures neither AI outputs nor fallback plans can ever introduce actions
 * outside the 5 whitelisted primitives.
 */

const VALID_PAGES = new Set<PageTarget>(["dashboard", "reports"]);
const VALID_STATUSES = new Set<TransactionStatus | "all">([
  "all",
  "success",
  "failed",
  "pending",
]);
const VALID_METRICS = new Set([
  "top_failed",
  "status_breakdown",
  "daily_overview",
  "custom",
]);
const VALID_AMOUNT_OPERATORS = new Set<AmountOperator>(["lt", "gt", "lte", "gte"]);

function parseAmountFilter(raw: unknown): AmountFilter | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as Record<string, unknown>;
  const op =
    typeof candidate.operator === "string"
      ? candidate.operator.toLowerCase().trim()
      : "";
  const val = Number(candidate.value);
  if (
    VALID_AMOUNT_OPERATORS.has(op as AmountOperator) &&
    Number.isFinite(val) &&
    val >= 0
  ) {
    return {
      operator: op as AmountOperator,
      value: val,
    };
  }
  return undefined;
}

export function isWhitelistedAction(action: unknown): action is WorkflowAction {
  return (
    typeof action === "string" &&
    (ALLOWED_ACTIONS as readonly string[]).includes(action)
  );
}

/**
 * Validates and normalizes an array of raw step objects.
 * Throws a descriptive error if any step uses a non-whitelisted action.
 */
export function validateAndNormalizeSteps(rawSteps: unknown): WorkflowStep[] {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
    throw new Error("Workflow plan must contain at least one valid step.");
  }

  return rawSteps.map((raw, index) => {
    if (!raw || typeof raw !== "object") {
      throw new Error(`Invalid step object at index ${index}.`);
    }

    const candidate = raw as Record<string, unknown>;
    if (!isWhitelistedAction(candidate.action)) {
      throw new Error(
        `Rejected unwhitelisted action '${String(candidate.action)}'. Allowed actions: ${ALLOWED_ACTIONS.join(", ")}.`
      );
    }

    const rawParams =
      candidate.params && typeof candidate.params === "object"
        ? (candidate.params as Record<string, unknown>)
        : {};

    const params: WorkflowStepParams = {};

    switch (candidate.action) {
      case "navigate": {
        const page =
          typeof rawParams.page === "string"
            ? rawParams.page.toLowerCase()
            : "dashboard";
        params.page = VALID_PAGES.has(page as PageTarget)
          ? (page as PageTarget)
          : "dashboard";
        break;
      }
      case "filter": {
        const status =
          typeof rawParams.status === "string"
            ? rawParams.status.toLowerCase()
            : "all";
        params.status = VALID_STATUSES.has(status as TransactionStatus | "all")
          ? (status as TransactionStatus | "all")
          : "all";
        params.date =
          typeof rawParams.date === "string" ? rawParams.date.trim() : "all";
        params.search =
          typeof rawParams.search === "string" ? rawParams.search.trim() : "";
        const parsedAmount = parseAmountFilter(rawParams.amount);
        if (parsedAmount) {
          params.amount = parsedAmount;
        }
        break;
      }
      case "open_record": {
        const txId =
          typeof rawParams.transactionId === "string"
            ? rawParams.transactionId.trim().toUpperCase()
            : "";
        if (!txId) {
          throw new Error(`Step ${index + 1} (open_record) is missing transactionId.`);
        }
        params.transactionId = txId;
        break;
      }
      case "export": {
        params.format = "csv";
        break;
      }
      case "summarize": {
        const metric =
          typeof rawParams.metric === "string" ? rawParams.metric : "top_failed";
        params.metric = VALID_METRICS.has(metric)
          ? (metric as WorkflowStepParams["metric"])
          : "top_failed";
        const limitNum = Number(rawParams.limit);
        params.limit =
          Number.isFinite(limitNum) && limitNum > 0
            ? Math.min(Math.round(limitNum), 10)
            : 3;
        const statusFilter =
          typeof rawParams.statusFilter === "string"
            ? rawParams.statusFilter.toLowerCase()
            : "failed";
        params.statusFilter = VALID_STATUSES.has(
          statusFilter as TransactionStatus | "all"
        )
          ? (statusFilter as TransactionStatus | "all")
          : "failed";
        params.title =
          typeof rawParams.title === "string" && rawParams.title.trim()
            ? rawParams.title.trim()
            : undefined;
        break;
      }
    }

    const label =
      typeof candidate.label === "string" && candidate.label.trim()
        ? candidate.label.trim()
        : defaultStepLabel(candidate.action, params);

    const description =
      typeof candidate.description === "string" && candidate.description.trim()
        ? candidate.description.trim()
        : label;

    return {
      id:
        typeof candidate.id === "string" && candidate.id.trim()
          ? candidate.id.trim()
          : `step-${index + 1}`,
      action: candidate.action,
      label,
      description,
      params,
    };
  });
}

function defaultStepLabel(action: WorkflowAction, params: WorkflowStepParams): string {
  switch (action) {
    case "navigate":
      return params.page === "reports"
        ? "Open the reports page"
        : "Open the dashboard";
    case "filter": {
      const parts: string[] = [];
      if (params.status && params.status !== "all") parts.push(params.status);
      parts.push("payments");
      if (params.amount) {
        const opWord: Record<AmountOperator, string> = {
          lt: "under",
          lte: "at or under",
          gt: "over",
          gte: "at or over",
        };
        parts.push(`${opWord[params.amount.operator]} $${params.amount.value.toLocaleString("en-US")}`);
      }
      if (params.date && params.date !== "all") parts.push(`from ${params.date}`);
      if (params.search) parts.push(`matching ${params.search}`);
      return `Show ${parts.join(" ")}`;
    }
    case "open_record":
      return `Open payment ${params.transactionId ?? ""}`.trim();
    case "export":
      return "Export matching payments to CSV";
    case "summarize":
      return params.title ?? "Compare matching payments";
  }
}
