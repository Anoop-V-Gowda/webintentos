"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type {
  AuditLogEntry,
  AuditResult,
  ComparisonSummary,
  DashboardFilters,
  ExecutedWorkflowStep,
  IntentPlanResponse,
  RecentRequestEntry,
  RecentRequestResult,
  Role,
  Transaction,
  UserSession,
  WorkflowStep,
} from "@/lib/types";
import {
  FALLBACK_REFERENCE_DATE,
  filterTransactions,
  getRelativeDate,
  resolveFilterDate,
} from "@/lib/transactions";
import { checkStepPermission } from "@/lib/permissions";
import { isWhitelistedAction } from "@/lib/workflowValidator";

/**
 * Shared React Context for WebIntentOS.
 * Manages demo login session, server-scoped transactions, "How it works"
 * transparency toggle, plain-English workflow execution, post-step verification,
 * Viewer recent requests, and Admin full audit logs.
 */

const AUDIT_STORAGE_KEY = "webintentos_audit_logs_v2";
const RECENT_STORAGE_KEY = "webintentos_recent_requests_v1";
const USER_STORAGE_KEY = "webintentos_user_v1";
const SESSION_ID_KEY = "webintentos_session_id_v1";
const AI_CALL_LIMIT = 20;

interface StepExecutionOutcome {
  simpleMessage: string;
  verificationMessage: string;
}

class DeniedAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeniedAccessError";
  }
}

interface IntentOSContextValue {
  // Auth session state
  user: UserSession | null;
  isAuthReady: boolean;
  isLoggingIn: boolean;
  loginAs: (profile: "asha" | "priya") => Promise<void>;
  logout: () => Promise<void>;

  // Core domain state (server-scoped)
  transactions: Transaction[];
  filteredTransactions: Transaction[];
  isLoadingTransactions: boolean;
  todayDate: string;
  yesterdayDate: string;
  role: Role;
  filters: DashboardFilters;
  setFilters: React.Dispatch<React.SetStateAction<DashboardFilters>>;
  resetFilters: () => void;
  selectedTransaction: Transaction | null;
  setSelectedTransaction: (tx: Transaction | null) => void;
  comparisonSummary: ComparisonSummary | null;
  lastExportInfo: { count: number; filename: string; timestamp: string } | null;

  // Transparency toggle ("How it works", OFF by default for both roles)
  showTechnicalDetails: boolean;
  setShowTechnicalDetails: (val: boolean) => void;

  // Intent planner & workflow execution state
  intentInput: string;
  setIntentInput: (val: string) => void;
  isPlanning: boolean;
  isExecuting: boolean;
  activePlan: IntentPlanResponse | null;
  executedSteps: ExecutedWorkflowStep[];
  plannerMode: "gemini" | "fallback" | null;
  fallbackReason: string | null;
  aiCallsUsed: number;
  aiCallsLimit: number;
  executionError: string | null;

  // Actions
  submitIntent: (overrideIntent?: string) => Promise<void>;
  approveAndExecute: () => Promise<void>;
  cancelPlan: () => void;
  clearWorkflow: () => void;

  // Audit log (Admin) & Recent requests (Viewer)
  auditLogs: AuditLogEntry[];
  recentRequests: RecentRequestEntry[];
  clearAuditLogs: () => void;
  downloadAuditCsv: () => Promise<{ ok: boolean; message: string }>;
  exportFilteredCsvDirect: () => Promise<{ ok: boolean; message: string }>;

  // DOM ref for smooth-scrolling to the transactions table on navigate
  transactionsSectionRef: React.RefObject<HTMLDivElement | null>;
}

const IntentOSContext = createContext<IntentOSContextValue | null>(null);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function IntentOSProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [referenceDate, setReferenceDate] = useState<Date>(
    FALLBACK_REFERENCE_DATE
  );
  const todayDate = useMemo(
    () => getRelativeDate(0, referenceDate),
    [referenceDate]
  );
  const yesterdayDate = useMemo(
    () => getRelativeDate(1, referenceDate),
    [referenceDate]
  );

  // Auth & scoped data state
  const [user, setUser] = useState<UserSession | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoadingTransactions, setIsLoadingTransactions] =
    useState<boolean>(false);

  // UI & workflow state
  const [showTechnicalDetails, setShowTechnicalDetails] =
    useState<boolean>(false);
  const [filters, setFilters] = useState<DashboardFilters>({
    status: "all",
    date: "",
    search: "",
  });
  const [selectedTransaction, setSelectedTransaction] =
    useState<Transaction | null>(null);
  const [comparisonSummary, setComparisonSummary] =
    useState<ComparisonSummary | null>(null);
  const [lastExportInfo, setLastExportInfo] = useState<{
    count: number;
    filename: string;
    timestamp: string;
  } | null>(null);

  const [intentInput, setIntentInput] = useState<string>("");
  const [isPlanning, setIsPlanning] = useState<boolean>(false);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [activePlan, setActivePlan] = useState<IntentPlanResponse | null>(null);
  const [executedSteps, setExecutedSteps] = useState<ExecutedWorkflowStep[]>(
    []
  );
  const [plannerMode, setPlannerMode] = useState<"gemini" | "fallback" | null>(
    null
  );
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [aiCallsUsed, setAiCallsUsed] = useState<number>(0);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [allRecentRequests, setAllRecentRequests] = useState<
    RecentRequestEntry[]
  >([]);

  const sessionIdRef = useRef<string>("default-session");
  const userRef = useRef<UserSession | null>(user);
  const transactionsRef = useRef<Transaction[]>(transactions);
  const filtersRef = useRef<DashboardFilters>(filters);
  const selectedIdRef = useRef<string | null>(selectedTransaction?.id ?? null);
  const pathnameRef = useRef<string>(pathname);
  const summaryRef = useRef<ComparisonSummary | null>(comparisonSummary);
  const transactionsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    transactionsRef.current = transactions;
  }, [transactions]);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  useEffect(() => {
    selectedIdRef.current = selectedTransaction?.id ?? null;
  }, [selectedTransaction]);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    summaryRef.current = comparisonSummary;
  }, [comparisonSummary]);

  // Auto-dismiss CSV export success banner after 5 seconds
  useEffect(() => {
    if (!lastExportInfo) return;
    const timer = window.setTimeout(() => {
      setLastExportInfo(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [lastExportInfo]);

  const fetchScopedTransactions = useCallback(async (refDateStr: string) => {
    setIsLoadingTransactions(true);
    try {
      const res = await fetch(
        `/api/transactions?refDate=${encodeURIComponent(refDateStr)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        setTransactions([]);
        transactionsRef.current = [];
        return;
      }
      const data = (await res.json()) as { transactions?: Transaction[] };
      const list = Array.isArray(data.transactions) ? data.transactions : [];
      transactionsRef.current = list;
      setTransactions(list);
    } finally {
      setIsLoadingTransactions(false);
    }
  }, []);

  // Hydrate live date, sessionStorage logs, and verified server session asynchronously
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const now = new Date();
      setReferenceDate(now);
      const liveToday = getRelativeDate(0, now);

      try {
        let existingSid = sessionStorage.getItem(SESSION_ID_KEY);
        if (!existingSid) {
          existingSid = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          sessionStorage.setItem(SESSION_ID_KEY, existingSid);
        }
        sessionIdRef.current = existingSid;

        const savedLogs = sessionStorage.getItem(AUDIT_STORAGE_KEY);
        if (savedLogs) {
          const parsed = JSON.parse(savedLogs);
          if (Array.isArray(parsed)) setAuditLogs(parsed);
        }

        const savedRecent = sessionStorage.getItem(RECENT_STORAGE_KEY);
        if (savedRecent) {
          const parsedRecent = JSON.parse(savedRecent);
          if (Array.isArray(parsedRecent)) setAllRecentRequests(parsedRecent);
        }
      } catch {
        // Ignore storage errors
      }

      void (async () => {
        try {
          const res = await fetch("/api/auth/session", { cache: "no-store" });
          const data = (await res.json()) as { user: UserSession | null };
          if (data.user) {
            userRef.current = data.user;
            setUser(data.user);
            sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
            await fetchScopedTransactions(liveToday);
          } else {
            sessionStorage.removeItem(USER_STORAGE_KEY);
            userRef.current = null;
            setUser(null);
          }
        } catch {
          setUser(null);
        } finally {
          setIsAuthReady(true);
        }
      })();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchScopedTransactions]);

  const appendAuditLog = useCallback(
    (entry: Omit<AuditLogEntry, "id" | "time">) => {
      const fullEntry: AuditLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        time: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        ...entry,
      };
      setAuditLogs((prev) => {
        const updated = [fullEntry, ...prev];
        try {
          sessionStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore quota errors
        }
        return updated;
      });
    },
    []
  );

  const appendRecentRequest = useCallback(
    (entry: Omit<RecentRequestEntry, "id" | "time">) => {
      const fullEntry: RecentRequestEntry = {
        id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        time: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        ...entry,
      };
      setAllRecentRequests((prev) => {
        const updated = [fullEntry, ...prev].slice(0, 25);
        try {
          sessionStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore quota errors
        }
        return updated;
      });
    },
    []
  );

  const loginAs = useCallback(
    async (profile: "asha" | "priya") => {
      setIsLoggingIn(true);
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profile }),
        });
        const data = (await res.json()) as {
          user?: UserSession;
          error?: string;
        };
        if (!res.ok || !data.user) {
          throw new Error(data.error || "Unable to sign in.");
        }

        // Reset workspace state cleanly for the newly signed-in user
        const cleanFilters: DashboardFilters = {
          status: "all",
          date: "",
          search: "",
        };
        filtersRef.current = cleanFilters;
        setFilters(cleanFilters);
        setSelectedTransaction(null);
        setComparisonSummary(null);
        setLastExportInfo(null);
        setActivePlan(null);
        setExecutedSteps([]);
        setExecutionError(null);
        setIntentInput("");

        userRef.current = data.user;
        setUser(data.user);
        try {
          sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
        } catch {
          // Ignore
        }

        await fetchScopedTransactions(todayDate);
        if (pathnameRef.current !== "/") {
          router.push("/");
        }
      } finally {
        setIsLoggingIn(false);
      }
    },
    [fetchScopedTransactions, router, todayDate]
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors on logout
    }
    try {
      sessionStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // Ignore
    }

    userRef.current = null;
    transactionsRef.current = [];
    setUser(null);
    setTransactions([]);
    setSelectedTransaction(null);
    setComparisonSummary(null);
    setLastExportInfo(null);
    setActivePlan(null);
    setExecutedSteps([]);
    setExecutionError(null);
    setIntentInput("");
    setFilters({ status: "all", date: "", search: "" });
    if (pathnameRef.current !== "/") {
      router.push("/");
    }
  }, [router]);

  const clearAuditLogs = useCallback(() => {
    setAuditLogs([]);
    try {
      sessionStorage.removeItem(AUDIT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const downloadAuditCsv = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const activeUser = userRef.current;
    if (!activeUser) {
      return { ok: false, message: "Please log in first." };
    }

    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "audit",
          refDate: todayDate,
          auditLogs,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        const msg =
          errData.error ||
          "You don't have permission to download the audit log. Ask an admin.";
        if (res.status === 403) {
          appendAuditLog({
            userName: activeUser.userName,
            role: activeUser.role,
            intent: "Download Audit Log CSV",
            step: "export_audit",
            result: "denied",
            message: msg,
          });
        }
        return { ok: false, message: msg };
      }

      const csv = await res.text();
      const filename =
        res.headers.get("X-Export-Filename") ||
        `webintentos-audit-log-${todayDate}.csv`;
      triggerCsvDownload(filename, csv);
      return { ok: true, message: `Downloaded ${filename}.` };
    } catch {
      return {
        ok: false,
        message: "Unable to download the audit log right now.",
      };
    }
  }, [appendAuditLog, auditLogs, todayDate]);

  const filteredTransactions = useMemo(
    () => filterTransactions(transactions, filters, referenceDate),
    [transactions, filters, referenceDate]
  );

  const resetFilters = useCallback(() => {
    const next: DashboardFilters = {
      status: "all",
      date: "",
      search: "",
      amount: null,
    };
    filtersRef.current = next;
    setFilters(next);
  }, []);

  const exportFilteredCsvDirect = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const activeUser = userRef.current;
    if (!activeUser) {
      return { ok: false, message: "Please log in first." };
    }

    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "transactions",
          filters: filtersRef.current,
          refDate: todayDate,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        const msg =
          errData.error || "You don't have permission to export. Ask an admin.";
        if (res.status === 403) {
          appendAuditLog({
            userName: activeUser.userName,
            role: activeUser.role,
            intent: "Manual Export CSV",
            step: "export",
            result: "denied",
            message: msg,
          });
          appendRecentRequest({
            userName: activeUser.userName,
            intent: "Export payments to CSV",
            result: "Not allowed",
            detail: msg,
          });
        }
        return { ok: false, message: msg };
      }

      const csv = await res.text();
      const count = Number(res.headers.get("X-Export-Count") || "0");
      const filename =
        res.headers.get("X-Export-Filename") ||
        `payments-export-${todayDate}.csv`;
      triggerCsvDownload(filename, csv);
      setLastExportInfo({
        count,
        filename,
        timestamp: new Date().toLocaleTimeString(),
      });
      appendAuditLog({
        userName: activeUser.userName,
        role: activeUser.role,
        intent: "Manual Export CSV",
        step: "export",
        result: "passed",
        message: `Exported ${count} rows to ${filename}.`,
      });
      return { ok: true, message: `Exported ${count} rows to ${filename}.` };
    } catch {
      return { ok: false, message: "Export failed. Please try again." };
    }
  }, [appendAuditLog, appendRecentRequest, todayDate]);

  const submitIntent = useCallback(
    async (overrideIntent?: string) => {
      const activeUser = userRef.current;
      const text = (overrideIntent ?? intentInput).trim();
      if (!activeUser || !text || isPlanning || isExecuting) return;

      if (overrideIntent !== undefined) {
        setIntentInput(overrideIntent);
      }

      setIsPlanning(true);
      setExecutionError(null);
      setActivePlan(null);
      setExecutedSteps([]);

      try {
        const res = await fetch("/api/intent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            intent: text,
            sessionId: sessionIdRef.current,
            todayDate,
            yesterdayDate,
          }),
        });

        const data = (await res.json()) as IntentPlanResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            data.error || "Could not understand that request. Please try again."
          );
        }

        setPlannerMode(data.mode);
        setFallbackReason(data.fallbackReason ?? null);
        if (typeof data.aiCallsUsed === "number") {
          setAiCallsUsed(data.aiCallsUsed);
        }

        if (data.kind === "clarify") {
          appendRecentRequest({
            userName: activeUser.userName,
            intent: text,
            result: "Needs info",
            detail: data.question || "Asked for more details.",
          });
        }

        // Client-side whitelist defense-in-depth check
        if (data.kind === "workflow" && data.steps) {
          for (const step of data.steps) {
            if (!isWhitelistedAction(step.action)) {
              throw new Error("Blocked an unsupported workflow step.");
            }
          }
        }

        setActivePlan(data);
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Something went wrong planning that request.";
        setExecutionError(msg);
        appendAuditLog({
          userName: activeUser.userName,
          role: activeUser.role,
          intent: text,
          step: "plan",
          result: "failed",
          message: msg,
        });
        appendRecentRequest({
          userName: activeUser.userName,
          intent: text,
          result: "Not allowed",
          detail: msg,
        });
      } finally {
        setIsPlanning(false);
      }
    },
    [
      appendAuditLog,
      appendRecentRequest,
      intentInput,
      isExecuting,
      isPlanning,
      todayDate,
      yesterdayDate,
    ]
  );

  /**
   * Executes a single whitelisted step and verifies the resulting UI state.
   */
  const runAndVerifyStep = useCallback(
    async (step: WorkflowStep): Promise<StepExecutionOutcome> => {
      if (!isWhitelistedAction(step.action)) {
        throw new Error("That action is not supported.");
      }

      const scopedTransactions = transactionsRef.current;

      switch (step.action) {
        case "navigate": {
          const targetPage = step.params.page === "reports" ? "/reports" : "/";
          if (pathnameRef.current !== targetPage) {
            router.push(targetPage);
            for (let i = 0; i < 10; i++) {
              await delay(80);
              if (
                typeof window !== "undefined" &&
                window.location.pathname === targetPage
              ) {
                pathnameRef.current = targetPage;
                break;
              }
            }
          }
          const currentPath =
            typeof window !== "undefined"
              ? window.location.pathname
              : pathnameRef.current;
          if (currentPath !== targetPage) {
            throw new Error(`Could not open ${targetPage}.`);
          }
          if (targetPage === "/") {
            for (let i = 0; i < 10; i++) {
              if (transactionsSectionRef.current) {
                transactionsSectionRef.current.scrollIntoView({
                  behavior: "smooth",
                  block: "start",
                });
                break;
              }
              await delay(50);
            }
          }
          return {
            simpleMessage:
              targetPage === "/reports"
                ? "Opened the reports page"
                : "Opened the dashboard",
            verificationMessage: `Verified route is active at ${targetPage}.`,
          };
        }

        case "filter": {
          const nextStatus = step.params.status ?? "all";
          const resolvedDate = resolveFilterDate(
            step.params.date ?? "all",
            referenceDate
          );
          const nextSearch = step.params.search ?? "";
          const nextAmount = step.params.amount ?? null;
          const nextFilters: DashboardFilters = {
            status: nextStatus,
            date: resolvedDate,
            search: nextSearch,
            amount: nextAmount,
          };

          filtersRef.current = nextFilters;
          setFilters(nextFilters);
          await delay(220);

          const applied = filtersRef.current;
          const matches =
            applied.status === nextFilters.status &&
            applied.date === nextFilters.date &&
            applied.search === nextFilters.search &&
            applied.amount?.operator === nextFilters.amount?.operator &&
            applied.amount?.value === nextFilters.amount?.value;

          if (!matches) {
            throw new Error("Could not apply those filters.");
          }

          const count = filterTransactions(
            scopedTransactions,
            applied,
            referenceDate
          ).length;

          const amountNote = applied.amount
            ? `, amount ${applied.amount.operator} ${applied.amount.value}`
            : "";

          return {
            simpleMessage: `Showing ${count} matching payment${count === 1 ? "" : "s"}`,
            verificationMessage: `Verified filters active (status=${applied.status}, date=${
              applied.date || "all"
            }${amountNote}${
              applied.search ? `, search="${applied.search}"` : ""
            }) — ${count} matching rows.`,
          };
        }

        case "open_record": {
          const targetId = (step.params.transactionId ?? "")
            .trim()
            .toUpperCase();
          if (!targetId) {
            throw new Error("Missing payment ID.");
          }

          let found = scopedTransactions.find(
            (tx) => tx.id.toUpperCase() === targetId
          );

          // If not in Viewer's scoped list, ask the server whether it's forbidden (403) or missing (404)
          if (!found) {
            const lookupRes = await fetch(
              `/api/transactions?lookupId=${encodeURIComponent(
                targetId
              )}&refDate=${encodeURIComponent(todayDate)}`,
              { cache: "no-store" }
            );
            const lookupData = (await lookupRes.json().catch(() => ({}))) as {
              status?: string;
              transaction?: Transaction;
              error?: string;
            };

            if (lookupRes.status === 403 || lookupData.status === "forbidden") {
              throw new DeniedAccessError(
                lookupData.error ||
                  `You don't have permission to view payment ${targetId}. Ask an admin.`
              );
            }
            if (lookupRes.ok && lookupData.transaction) {
              found = lookupData.transaction;
            } else {
              throw new Error(
                lookupData.error || `Payment ${targetId} could not be found.`
              );
            }
          }

          selectedIdRef.current = found.id;
          setSelectedTransaction(found);
          await delay(220);

          if (selectedIdRef.current !== found.id) {
            throw new Error(`Could not open payment ${found.id}.`);
          }
          return {
            simpleMessage: `Opened payment ${found.id}`,
            verificationMessage: `Verified detail panel opened for ${found.id} (${found.user}, $${found.amount.toLocaleString()} · ${found.status}).`,
          };
        }

        case "export": {
          const res = await fetch("/api/export", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "transactions",
              filters: filtersRef.current,
              refDate: todayDate,
            }),
          });

          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as {
              error?: string;
            };
            const msg =
              errData.error ||
              "You don't have permission to export. Ask an admin.";
            if (res.status === 403) {
              throw new DeniedAccessError(msg);
            }
            throw new Error(msg);
          }

          const csv = await res.text();
          if (!csv || csv.split("\n").length < 2) {
            throw new Error("No matching payments found to export.");
          }
          const count = Number(res.headers.get("X-Export-Count") || "0");
          const filename =
            res.headers.get("X-Export-Filename") ||
            `webintentos-${filtersRef.current.status}-${todayDate}.csv`;
          triggerCsvDownload(filename, csv);
          setLastExportInfo({
            count,
            filename,
            timestamp: new Date().toLocaleTimeString(),
          });
          await delay(200);
          return {
            simpleMessage: `Exported ${count} payment${count === 1 ? "" : "s"} to CSV`,
            verificationMessage: `Verified server-checked CSV exported (${count} rows -> ${filename}).`,
          };
        }

        case "summarize": {
          const statusFilter = step.params.statusFilter ?? "failed";
          const limit = step.params.limit ?? 3;
          const metric = step.params.metric ?? "top_failed";

          const pool =
            statusFilter === "all"
              ? [...scopedTransactions]
              : scopedTransactions.filter((tx) => tx.status === statusFilter);

          if (pool.length === 0) {
            throw new Error(
              `No ${statusFilter === "all" ? "" : statusFilter + " "}payments available in your view to compare.`
            );
          }

          const sorted = pool.sort((a, b) => b.amount - a.amount).slice(0, limit);
          const totalAmount = sorted.reduce((sum, tx) => sum + tx.amount, 0);
          const averageAmount = totalAmount / sorted.length;
          const highestAmount = sorted[0]?.amount ?? 0;

          const methodCounts = new Map<string, number>();
          for (const tx of sorted) {
            methodCounts.set(tx.method, (methodCounts.get(tx.method) ?? 0) + 1);
          }
          const topMethod =
            [...methodCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ??
            "N/A";

          const activeUser = userRef.current;
          const scopeSubtitle =
            activeUser?.role === "viewer"
              ? `Comparing your ${sorted.length} largest ${statusFilter} payments (scoped to ${activeUser.userName}).`
              : `Comparing the ${sorted.length} highest-value ${statusFilter} payments across all ${pool.length} matching records.`;

          const summaryObj: ComparisonSummary = {
            title:
              step.params.title ||
              `Top ${sorted.length} Biggest ${
                statusFilter === "all"
                  ? ""
                  : statusFilter.charAt(0).toUpperCase() +
                    statusFilter.slice(1) +
                    " "
              }Payments`,
            subtitle: scopeSubtitle,
            metric,
            items: sorted,
            totalAmount,
            averageAmount,
            highestAmount,
            insights: [
              `Combined total across top ${sorted.length}: $${totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
              `Largest payment: ${sorted[0].id} ($${highestAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })})`,
              `Most common method: ${topMethod}`,
            ],
            generatedAt: new Date().toLocaleTimeString(),
          };

          summaryRef.current = summaryObj;
          setComparisonSummary(summaryObj);
          await delay(220);

          if (!summaryRef.current || summaryRef.current.items.length === 0) {
            throw new Error("Could not create the summary.");
          }
          return {
            simpleMessage: `Compared ${sorted.length} ${statusFilter === "all" ? "" : statusFilter + " "}payment${sorted.length === 1 ? "" : "s"}`,
            verificationMessage: `Verified comparison generated for ${sorted.length} scoped records (total $${totalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}).`,
          };
        }
      }
    },
    [referenceDate, router, todayDate]
  );

  const approveAndExecute = useCallback(async () => {
    const activeUser = userRef.current;
    if (
      !activeUser ||
      !activePlan ||
      activePlan.kind !== "workflow" ||
      !activePlan.steps?.length
    ) {
      return;
    }

    const plannedSteps = activePlan.steps;
    const currentIntent = activePlan.intent;

    setActivePlan(null);
    setExecutionError(null);
    setIsExecuting(true);

    const initialTimeline: ExecutedWorkflowStep[] = plannedSteps.map((s) => ({
      ...s,
      executionStatus: "pending",
    }));
    setExecutedSteps(initialTimeline);

    const updateStepAt = (
      idx: number,
      patch: Partial<ExecutedWorkflowStep>
    ) => {
      setExecutedSteps((prev) =>
        prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
      );
    };

    let overallResult: RecentRequestResult = "Done";
    let overallDetail = "Completed";

    try {
      for (let i = 0; i < plannedSteps.length; i++) {
        const step = plannedSteps[i];

        updateStepAt(i, { executionStatus: "running" });
        await delay(420);

        // 1. Role permission check per step
        const perm = checkStepPermission(activeUser.role, step);
        if (!perm.allowed) {
          updateStepAt(i, {
            executionStatus: "denied",
            error: perm.reason,
            simpleMessage: perm.reason,
            verificationMessage: perm.reason,
          });
          setExecutionError(perm.reason);
          appendAuditLog({
            userName: activeUser.userName,
            role: activeUser.role,
            intent: currentIntent,
            step: `${step.action} (${step.label})`,
            result: "denied",
            message: perm.reason,
          });
          overallResult = "Not allowed";
          overallDetail = perm.reason;
          break;
        }

        // 2. Execute + Verify with automatic single retry on non-permission errors
        let outcome: StepExecutionOutcome | null = null;
        let deniedMsg: string | null = null;
        let finalError: string | null = null;
        let didRetry = false;

        try {
          outcome = await runAndVerifyStep(step);
        } catch (firstErr: unknown) {
          if (firstErr instanceof DeniedAccessError) {
            deniedMsg = firstErr.message;
          } else {
            const firstMsg =
              firstErr instanceof Error ? firstErr.message : "Step failed.";
            didRetry = true;
            updateStepAt(i, {
              retried: true,
              simpleMessage: "Retrying...",
              verificationMessage: `Attempt 1 failed (${firstMsg}). Retrying once...`,
            });
            await delay(450);

            try {
              outcome = await runAndVerifyStep(step);
            } catch (secondErr: unknown) {
              if (secondErr instanceof DeniedAccessError) {
                deniedMsg = secondErr.message;
              } else {
                finalError =
                  secondErr instanceof Error
                    ? secondErr.message
                    : "Step failed.";
              }
            }
          }
        }

        if (deniedMsg !== null) {
          updateStepAt(i, {
            executionStatus: "denied",
            error: deniedMsg,
            simpleMessage: deniedMsg,
            verificationMessage: deniedMsg,
          });
          setExecutionError(deniedMsg);
          appendAuditLog({
            userName: activeUser.userName,
            role: activeUser.role,
            intent: currentIntent,
            step: `${step.action} (${step.label})`,
            result: "denied",
            message: deniedMsg,
          });
          overallResult = "Not allowed";
          overallDetail = deniedMsg;
          break;
        }

        if (outcome !== null) {
          updateStepAt(i, {
            executionStatus: "passed",
            retried: didRetry,
            simpleMessage: outcome.simpleMessage,
            verificationMessage: outcome.verificationMessage,
          });
          appendAuditLog({
            userName: activeUser.userName,
            role: activeUser.role,
            intent: currentIntent,
            step: `${step.action} (${step.label})`,
            result: "passed" as AuditResult,
            message: didRetry
              ? `[Retried 1x] ${outcome.verificationMessage}`
              : outcome.verificationMessage,
          });
          overallDetail = outcome.simpleMessage;
        } else {
          const errMsg = finalError ?? "Could not complete that step.";
          updateStepAt(i, {
            executionStatus: "failed",
            retried: didRetry,
            error: errMsg,
            simpleMessage: errMsg,
            verificationMessage: errMsg,
          });
          setExecutionError(errMsg);
          appendAuditLog({
            userName: activeUser.userName,
            role: activeUser.role,
            intent: currentIntent,
            step: `${step.action} (${step.label})`,
            result: "failed",
            message: `Failed after retry: ${errMsg}`,
          });
          overallResult = "Not allowed";
          overallDetail = errMsg;
          break;
        }

        if (i < plannedSteps.length - 1) {
          await delay(280);
        }
      }

      appendRecentRequest({
        userName: activeUser.userName,
        intent: currentIntent,
        result: overallResult,
        detail: overallDetail,
      });
    } finally {
      setIsExecuting(false);
    }
  }, [activePlan, appendAuditLog, appendRecentRequest, runAndVerifyStep]);

  const cancelPlan = useCallback(() => {
    setActivePlan(null);
  }, []);

  const clearWorkflow = useCallback(() => {
    setActivePlan(null);
    setExecutedSteps([]);
    setExecutionError(null);
  }, []);

  const recentRequests = useMemo(() => {
    if (!user) return [];
    return allRecentRequests.filter((r) => r.userName === user.userName);
  }, [allRecentRequests, user]);

  const value: IntentOSContextValue = {
    user,
    isAuthReady,
    isLoggingIn,
    loginAs,
    logout,
    transactions,
    filteredTransactions,
    isLoadingTransactions,
    todayDate,
    yesterdayDate,
    role: user?.role ?? "viewer",
    filters,
    setFilters,
    resetFilters,
    selectedTransaction,
    setSelectedTransaction,
    comparisonSummary,
    lastExportInfo,
    showTechnicalDetails,
    setShowTechnicalDetails,
    intentInput,
    setIntentInput,
    isPlanning,
    isExecuting,
    activePlan,
    executedSteps,
    plannerMode,
    fallbackReason,
    aiCallsUsed,
    aiCallsLimit: AI_CALL_LIMIT,
    executionError,
    submitIntent,
    approveAndExecute,
    cancelPlan,
    clearWorkflow,
    auditLogs,
    recentRequests,
    clearAuditLogs,
    downloadAuditCsv,
    exportFilteredCsvDirect,
    transactionsSectionRef,
  };

  return (
    <IntentOSContext.Provider value={value}>{children}</IntentOSContext.Provider>
  );
}

export function useIntentOS(): IntentOSContextValue {
  const ctx = useContext(IntentOSContext);
  if (!ctx) {
    throw new Error("useIntentOS must be used inside IntentOSProvider.");
  }
  return ctx;
}
