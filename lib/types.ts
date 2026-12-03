/**
 * Core TypeScript definitions for WebIntentOS.
 * Defines the strict workflow action whitelist, role permissions, demo login
 * session profiles, transaction records, timeline states, and audit/request logs.
 */

export type Role = "viewer" | "admin";

export interface UserSession {
  userName: string;
  role: Role;
  email: string;
}

export type TransactionStatus = "success" | "failed" | "pending";

export type PaymentMethod =
  | "Card (Visa)"
  | "Card (Mastercard)"
  | "ACH Transfer"
  | "Wire Transfer"
  | "UPI"
  | "PayPal";

export interface Transaction {
  id: string;
  user: string;
  amount: number;
  status: TransactionStatus;
  date: string; // YYYY-MM-DD
  reason: string;
  method: PaymentMethod;
  email: string;
  accountDetail: string; // Masked for non-owners in Viewer mode
  currency: "USD";
}

/**
 * Strict whitelist of allowed workflow actions.
 * Any action outside this tuple MUST be rejected by both server and client.
 */
export const ALLOWED_ACTIONS = [
  "navigate",
  "filter",
  "open_record",
  "export",
  "summarize",
] as const;

export type WorkflowAction = (typeof ALLOWED_ACTIONS)[number];

export type PageTarget = "dashboard" | "reports";

export type AmountOperator = "lt" | "gt" | "lte" | "gte";

export interface AmountFilter {
  operator: AmountOperator;
  value: number;
}

export interface WorkflowStepParams {
  // navigate
  page?: PageTarget;
  // filter
  status?: TransactionStatus | "all";
  date?: string; // "all" | "today" | "yesterday" | YYYY-MM-DD
  search?: string;
  amount?: AmountFilter;
  // open_record
  transactionId?: string;
  // export
  format?: "csv";
  // summarize
  metric?: "top_failed" | "status_breakdown" | "daily_overview" | "custom";
  limit?: number;
  statusFilter?: TransactionStatus | "all";
  title?: string;
}

export interface WorkflowStep {
  id: string;
  action: WorkflowAction;
  label: string; // Plain-English user-facing label
  description: string; // Technical description shown when "How it works" is ON
  params: WorkflowStepParams;
}

export type StepExecutionStatus =
  | "pending"
  | "running"
  | "passed"
  | "failed"
  | "denied";

export interface ExecutedWorkflowStep extends WorkflowStep {
  executionStatus: StepExecutionStatus;
  simpleMessage?: string; // Plain-English outcome (default view)
  verificationMessage?: string; // Technical verification detail ("How it works" ON)
  retried?: boolean;
  error?: string;
}

export interface ClarifyingOption {
  label: string;
  intent: string;
}

export interface IntentPlanResponse {
  kind: "workflow" | "clarify";
  intent: string;
  summary: string;
  steps?: WorkflowStep[];
  question?: string;
  options?: ClarifyingOption[];
  mode: "gemini" | "fallback";
  fallbackReason?: string;
  aiCallsUsed?: number;
  aiCallsLimit?: number;
}

export type AuditResult = "passed" | "failed" | "denied";

export interface AuditLogEntry {
  id: string;
  time: string;
  userName: string;
  role: Role;
  intent: string;
  step: string;
  result: AuditResult;
  message: string;
}

export type RecentRequestResult = "Done" | "Not allowed" | "Needs info";

export interface RecentRequestEntry {
  id: string;
  time: string;
  userName: string;
  intent: string;
  result: RecentRequestResult;
  detail: string;
}

export interface ComparisonSummary {
  title: string;
  subtitle: string;
  metric: string;
  items: Transaction[];
  totalAmount: number;
  averageAmount: number;
  highestAmount: number;
  insights: string[];
  generatedAt: string;
}

export interface DashboardFilters {
  status: TransactionStatus | "all";
  date: string; // "" or "all" for no filter, or YYYY-MM-DD
  search: string;
  amount?: AmountFilter | null;
}
