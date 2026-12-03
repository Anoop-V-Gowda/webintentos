"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Download,
  Lock,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import { useIntentOS } from "@/context/IntentOSContext";

/**
 * Reports Page (/reports).
 * Displays scoped payment analytics and workflow comparison summaries.
 * Viewer sees only her own payment breakdown; Admin sees all 30 records and export.
 */
export default function ReportsPage() {
  const {
    user,
    role,
    transactions,
    comparisonSummary,
    setSelectedTransaction,
    exportFilteredCsvDirect,
  } = useIntentOS();

  const [exportFeedback, setExportFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!exportFeedback?.ok) return;
    const timer = window.setTimeout(() => {
      setExportFeedback(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [exportFeedback]);

  const analytics = useMemo(() => {
    const totalCount = transactions.length;
    const totalVolume = transactions.reduce((s, t) => s + t.amount, 0);

    const byStatus = {
      success: transactions.filter((t) => t.status === "success"),
      failed: transactions.filter((t) => t.status === "failed"),
      pending: transactions.filter((t) => t.status === "pending"),
    };

    const failedVolume = byStatus.failed.reduce((s, t) => s + t.amount, 0);
    const failureRate =
      totalCount > 0 ? (byStatus.failed.length / totalCount) * 100 : 0;

    const methodMap = new Map<string, { count: number; amount: number }>();
    for (const tx of byStatus.failed) {
      const existing = methodMap.get(tx.method) ?? { count: 0, amount: 0 };
      methodMap.set(tx.method, {
        count: existing.count + 1,
        amount: existing.amount + tx.amount,
      });
    }
    const failedByMethod = [...methodMap.entries()]
      .map(([method, stats]) => ({ method, ...stats }))
      .sort((a, b) => b.amount - a.amount);

    const topFailed = [...byStatus.failed]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    return {
      totalCount,
      totalVolume,
      byStatus,
      failedVolume,
      failureRate,
      failedByMethod,
      topFailed,
    };
  }, [transactions]);

  const handleExport = async () => {
    const res = await exportFilteredCsvDirect();
    setExportFeedback(res);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <BarChart3 className="h-5 w-5 text-indigo-600" />
            <h1 className="text-lg font-bold text-slate-900">
              {role === "viewer"
                ? "Your Payment Reports"
                : "Payment Operations Reports"}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              <Lock className="h-3 w-3" />
              {role === "viewer"
                ? `Scoped to ${user?.userName} (${transactions.length} records)`
                : `All records (${transactions.length})`}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Failure breakdown, payment methods, and comparisons within your access scope.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          {role === "admin" && (
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {exportFeedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs ${
            exportFeedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {exportFeedback.message}
        </div>
      )}

      {/* Intent-Generated Comparison Summary Card */}
      {comparisonSummary && (
        <section className="rounded-2xl border-2 border-indigo-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                <Sparkles className="h-3 w-3" />
                Comparison Summary · {comparisonSummary.generatedAt}
              </span>
              <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                {comparisonSummary.title}
              </h2>
              <p className="text-xs text-slate-500">
                {comparisonSummary.subtitle}
              </p>
            </div>

            <div className="flex gap-4 text-right">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Combined Total
                </p>
                <p className="text-lg font-bold text-rose-700">
                  $
                  {comparisonSummary.totalAmount.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Average</p>
                <p className="text-lg font-bold text-slate-900">
                  $
                  {comparisonSummary.averageAmount.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {comparisonSummary.items.map((item, idx) => {
              const pct =
                comparisonSummary.highestAmount > 0
                  ? Math.round(
                      (item.amount / comparisonSummary.highestAmount) * 100
                    )
                  : 0;

              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                        #{idx + 1} · {item.id}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {item.date}
                      </span>
                    </div>

                    <p className="mt-3 text-2xl font-bold text-slate-900">
                      ${item.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-slate-700">
                      {item.user} · {item.method}
                    </p>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <p className="mt-3 rounded-lg border border-rose-200 bg-white p-2.5 text-xs text-rose-800">
                      {item.reason}
                    </p>
                  </div>

                  <Link
                    href="/"
                    onClick={() => setSelectedTransaction(item)}
                    className="mt-3 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  >
                    Open {item.id} on Dashboard →
                  </Link>
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl bg-slate-50 p-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Key Takeaways
            </h3>
            <ul className="mt-2 space-y-1 text-xs text-slate-700">
              {comparisonSummary.insights.map((insight) => (
                <li key={insight} className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                  {insight}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Overall Scoped Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Total Volume ({analytics.totalCount} payments)
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            ${analytics.totalVolume.toLocaleString("en-US", { minimumFractionDigits: 2 })}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">
              Failed Payment Total
            </p>
            <TrendingDown className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-1 text-2xl font-bold text-rose-700">
            ${analytics.failedVolume.toLocaleString("en-US", { minimumFractionDigits: 2 })}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {analytics.byStatus.failed.length} failed ({analytics.failureRate.toFixed(1)}% failure rate)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Status Mix</p>
          <div className="mt-2 flex items-center gap-3 text-xs font-semibold">
            <span className="text-emerald-700">
              {analytics.byStatus.success.length} Success
            </span>
            <span className="text-rose-700">
              {analytics.byStatus.failed.length} Failed
            </span>
            <span className="text-amber-700">
              {analytics.byStatus.pending.length} Pending
            </span>
          </div>
          <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="bg-emerald-500"
              style={{
                width: `${
                  analytics.totalCount > 0
                    ? (analytics.byStatus.success.length / analytics.totalCount) * 100
                    : 0
                }%`,
              }}
            />
            <div
              className="bg-rose-500"
              style={{
                width: `${
                  analytics.totalCount > 0
                    ? (analytics.byStatus.failed.length / analytics.totalCount) * 100
                    : 0
                }%`,
              }}
            />
            <div
              className="bg-amber-400"
              style={{
                width: `${
                  analytics.totalCount > 0
                    ? (analytics.byStatus.pending.length / analytics.totalCount) * 100
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Breakdown by Rail + Top Failed Reference */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">
            Failed Amounts by Method
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Breakdown across the payments you can access.
          </p>
          <div className="mt-4 space-y-3">
            {analytics.failedByMethod.map((row) => {
              const pct =
                analytics.failedVolume > 0
                  ? Math.round((row.amount / analytics.failedVolume) * 100)
                  : 0;
              return (
                <div key={row.method} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      {row.method} ({row.count})
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      ${row.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">
            Largest Failed Payments
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Ask &quot;Compare my three biggest failed payments&quot; above to see a side-by-side comparison.
          </p>
          <ul className="mt-4 divide-y divide-slate-100">
            {analytics.topFailed.map((tx) => (
              <li
                key={tx.id}
                className="flex items-start justify-between gap-3 py-2.5 text-xs"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold text-slate-900">
                      <span className="font-mono text-indigo-700">{tx.id}</span> ·{" "}
                      {tx.user}
                    </p>
                    <p className="text-slate-500">{tx.reason}</p>
                  </div>
                </div>
                <span className="whitespace-nowrap font-mono font-bold text-rose-700">
                  ${tx.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
