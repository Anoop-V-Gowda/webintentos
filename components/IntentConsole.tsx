"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  HelpCircle,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Terminal,
  X,
  XCircle,
} from "lucide-react";
import { useIntentOS } from "@/context/IntentOSContext";
import { checkStepPermission } from "@/lib/permissions";
import type { StepExecutionStatus, WorkflowStep } from "@/lib/types";

/**
 * Intent Command Console, Dry-Run Preview, Clarification UI, and Live Timeline.
 * Uses simple plain-English sentences by default; reveals step numbers, action
 * codes, parameters, and technical verification logs when "How it works" is ON.
 */

const EXAMPLE_INTENTS = [
  "Find why payment T002 failed",
  "Show failed payments below 2000",
  "Show failed payments from yesterday and export them",
  "Compare my three biggest failed payments",
  "fix the thing",
  "Find why payment T004 failed",
];

function StatusBadge({ status }: { status: StepExecutionStatus }) {
  switch (status) {
    case "pending":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          <Clock className="h-3 w-3" />
          Waiting
        </span>
      );
    case "running":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
          <Loader2 className="h-3 w-3 animate-spin" />
          Working...
        </span>
      );
    case "passed":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          Done
        </span>
      );
    case "failed":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-700">
          <XCircle className="h-3 w-3" />
          Failed
        </span>
      );
    case "denied":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
          <ShieldAlert className="h-3 w-3" />
          Not allowed
        </span>
      );
  }
}

function formatParamsSummary(step: WorkflowStep): string {
  const entries = Object.entries(step.params).filter(
    ([, val]) => val !== undefined && val !== ""
  );
  if (entries.length === 0) return "no params";
  return entries
    .map(([k, v]) => {
      if (k === "amount" && v && typeof v === "object") {
        const amt = v as { operator: string; value: number };
        return `amount ${amt.operator} ${amt.value}`;
      }
      return `${k}=${String(v)}`;
    })
    .join(" · ");
}

export function IntentConsole() {
  const {
    role,
    user,
    showTechnicalDetails,
    intentInput,
    setIntentInput,
    isPlanning,
    isExecuting,
    activePlan,
    executedSteps,
    plannerMode,
    fallbackReason,
    executionError,
    submitIntent,
    approveAndExecute,
    cancelPlan,
    clearWorkflow,
  } = useIntentOS();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitIntent();
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      {/* Header row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Terminal className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              What would you like to do?
            </h2>
            <p className="text-xs text-slate-500">
              Describe your goal in plain English — preview the steps before anything changes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {plannerMode === "fallback" && (
            <span
              title={fallbackReason ?? "Using basic keyword mode"}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              Fallback mode (no AI)
            </span>
          )}
          {plannerMode === "gemini" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              Smart AI mode
            </span>
          )}
          {(executedSteps.length > 0 || activePlan) && (
            <button
              type="button"
              onClick={clearWorkflow}
              disabled={isExecuting}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Friendly Fallback banner — never raw API error JSON */}
      {plannerMode === "fallback" && fallbackReason && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Fallback mode (no AI):</strong> {fallbackReason}
          </span>
        </div>
      )}

      {/* Intent Input Form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={intentInput}
          onChange={(e) => setIntentInput(e.target.value)}
          placeholder='e.g. "Find why payment T002 failed" or "Show failed payments from yesterday and export them"'
          disabled={isPlanning || isExecuting}
          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!intentInput.trim() || isPlanning || isExecuting}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPlanning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Preparing...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Preview Steps
            </>
          )}
        </button>
      </form>

      {/* Example Intent Chips */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs font-medium text-slate-500">Try:</span>
        {EXAMPLE_INTENTS.map((example) => (
          <button
            key={example}
            type="button"
            disabled={isPlanning || isExecuting}
            onClick={() => void submitIntent(example)}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
          >
            {example}
          </button>
        ))}
      </div>

      {/* Clarifying Question Card */}
      {activePlan?.kind === "clarify" && (
        <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
          <div className="flex items-start gap-3">
            <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-slate-900">
                Quick question
              </h3>
              <p className="mt-1 text-sm text-slate-700">{activePlan.question}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {activePlan.options?.map((opt) => (
                  <button
                    key={opt.intent}
                    type="button"
                    onClick={() => void submitIntent(opt.intent)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-xs transition hover:border-indigo-400 hover:bg-indigo-600 hover:text-white"
                  >
                    {opt.label}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dry-Run Preview Card */}
      {activePlan?.kind === "workflow" && activePlan.steps && (
        <div className="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                  Preview
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Signed in as <strong className="text-slate-800">{user?.userName}</strong> ({role})
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-slate-800">
                {activePlan.summary}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelPlan}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void approveAndExecute()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                <Play className="h-3.5 w-3.5" />
                Approve &amp; Run
              </button>
            </div>
          </div>

          <ul className="mt-3 space-y-2">
            {activePlan.steps.map((step, index) => {
              const perm = checkStepPermission(role, step);
              return (
                <li
                  key={step.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs"
                >
                  <div className="flex items-start gap-2.5">
                    {showTechnicalDetails ? (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-[11px] font-bold text-slate-700">
                        {index + 1}
                      </span>
                    ) : (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {showTechnicalDetails && (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                            {step.action}
                          </span>
                        )}
                        <span className="font-semibold text-slate-900">
                          {step.label}
                        </span>
                      </div>
                      {showTechnicalDetails && (
                        <p className="mt-0.5 text-slate-500">
                          {step.description}{" "}
                          <span className="font-mono text-[11px] text-slate-400">
                            ({formatParamsSummary(step)})
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  {perm.allowed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Ready
                    </span>
                  ) : (
                    <span
                      title={perm.reason}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-medium text-amber-800"
                    >
                      <ShieldAlert className="h-3 w-3" />
                      Not allowed
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Live Workflow Timeline */}
      {executedSteps.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              {showTechnicalDetails ? "Live Workflow Timeline" : "Progress"}
            </h3>
            {isExecuting && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Working...
              </span>
            )}
          </div>

          <ul className="space-y-2">
            {executedSteps.map((step, idx) => {
              const displayMsg = showTechnicalDetails
                ? step.verificationMessage
                : step.simpleMessage;

              return (
                <li
                  key={step.id}
                  className={`rounded-lg border px-3 py-2.5 text-xs transition ${
                    step.executionStatus === "running"
                      ? "border-indigo-300 bg-indigo-50/60"
                      : step.executionStatus === "failed"
                        ? "border-rose-200 bg-rose-50/60"
                        : step.executionStatus === "denied"
                          ? "border-amber-200 bg-amber-50/60"
                          : step.executionStatus === "passed"
                            ? "border-emerald-200 bg-white"
                            : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {showTechnicalDetails && (
                        <>
                          <span className="font-mono text-[11px] font-bold text-slate-500">
                            #{idx + 1}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {step.action}
                          </span>
                        </>
                      )}
                      <span className="font-semibold text-slate-900">
                        {step.label}
                      </span>
                      {showTechnicalDetails && step.retried && (
                        <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-800">
                          Retried 1x
                        </span>
                      )}
                    </div>
                    <StatusBadge status={step.executionStatus} />
                  </div>

                  {displayMsg && (
                    <p
                      className={`mt-1.5 text-xs ${
                        showTechnicalDetails ? "pl-6" : ""
                      } ${
                        step.executionStatus === "failed"
                          ? "font-medium text-rose-700"
                          : step.executionStatus === "denied"
                            ? "font-medium text-amber-800"
                            : "text-slate-600"
                      }`}
                    >
                      {displayMsg}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          {executionError && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
              <span>{executionError}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
