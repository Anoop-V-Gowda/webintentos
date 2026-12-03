"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Filter,
  Lock,
  Mail,
  RotateCcw,
  Search,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useIntentOS } from "@/context/IntentOSContext";
import type { TransactionStatus } from "@/lib/types";

/**
 * Dashboard Page (/).
 * Renders server-scoped payment KPIs, filters (status, date, search),
 * scoped transactions table, and Record Detail Panel.
 * Export CSV button is hidden for Viewer and enforced server-side.
 */

function TransactionStatusPill({ status }: { status: TransactionStatus }) {
  if (status === "success") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
        <CheckCircle2 className="h-3 w-3" />
        Success
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
        <AlertCircle className="h-3 w-3" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
      <Clock className="h-3 w-3" />
      Pending
    </span>
  );
}

export default function DashboardPage() {
  const {
    user,
    role,
    transactions,
    filteredTransactions,
    isLoadingTransactions,
    todayDate: today,
    yesterdayDate: yesterday,
    filters,
    setFilters,
    resetFilters,
    selectedTransaction,
    setSelectedTransaction,
    comparisonSummary,
    lastExportInfo,
    exportFilteredCsvDirect,
    transactionsSectionRef,
  } = useIntentOS();

  const [manualExportFeedback, setManualExportFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!manualExportFeedback?.ok) return;
    const timer = window.setTimeout(() => {
      setManualExportFeedback(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [manualExportFeedback]);

  const successCount = filteredTransactions.filter(
    (t) => t.status === "success"
  ).length;
  const failedCount = filteredTransactions.filter(
    (t) => t.status === "failed"
  ).length;
  const pendingCount = filteredTransactions.filter(
    (t) => t.status === "pending"
  ).length;
  const filteredVolume = filteredTransactions.reduce((s, t) => s + t.amount, 0);

  const handleManualExport = async () => {
    const result = await exportFilteredCsvDirect();
    setManualExportFeedback(result);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Matching Volume</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            ${filteredVolume.toLocaleString("en-US", { minimumFractionDigits: 2 })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {filteredTransactions.length} of {transactions.length} visible
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Successful</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">{successCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Settled cleanly</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Failed</p>
          <p className="mt-1 text-xl font-bold text-rose-700">{failedCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Needs attention</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Pending</p>
          <p className="mt-1 text-xl font-bold text-amber-700">{pendingCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">In progress</p>
        </div>
      </div>

      {/* Export / Summary Banners */}
      {lastExportInfo && role === "admin" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          <span>
            <strong>Last CSV Export:</strong> {lastExportInfo.filename} ({lastExportInfo.count} rows at {lastExportInfo.timestamp})
          </span>
        </div>
      )}

      {comparisonSummary && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs text-indigo-900">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            <strong>Active Summary:</strong> {comparisonSummary.title}
          </span>
          <Link
            href="/reports"
            className="font-semibold text-indigo-700 underline hover:text-indigo-900"
          >
            View on Reports →
          </Link>
        </div>
      )}

      {/* Main Content Grid: Transactions Table + Record Detail Panel */}
      <div
        ref={transactionsSectionRef}
        className="grid scroll-mt-24 grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <div
          className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 ${
            selectedTransaction ? "lg:col-span-8" : "lg:col-span-12"
          }`}
        >
          {/* Table Header & Scope Pill */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-slate-900">
                  {role === "viewer" ? "Your Payments" : "All Customer Payments"}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  <Lock className="h-3 w-3" />
                  {role === "viewer"
                    ? `Scoped to ${user?.userName} (${transactions.length} records)`
                    : `Admin scope (${transactions.length} records)`}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Click any payment to see its full details.
              </p>
            </div>

            {role === "admin" && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleManualExport()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
            )}
          </div>

          {manualExportFeedback && (
            <div
              className={`mb-3 rounded-lg border px-3 py-2 text-xs ${
                manualExportFeedback.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              {manualExportFeedback.message}
            </div>
          )}

          {/* Filter Controls */}
          <div className="mb-4 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12">
            <div className="relative sm:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                placeholder="Search ID (T002), method, or reason..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 sm:col-span-3">
              <Filter className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <select
                aria-label="Filter by status"
                value={filters.status}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    status: e.target.value as TransactionStatus | "all",
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="success">Success</option>
                <option value="failed">Failed</option>
                <option value="pending">Pending</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 sm:col-span-4">
              <input
                type="date"
                aria-label="Filter by date"
                value={filters.date}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, date: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={resetFilters}
                title="Reset all filters"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>

            {/* Quick Date Chips */}
            <div className="flex flex-wrap items-center gap-1.5 sm:col-span-12">
              <span className="text-[11px] font-medium text-slate-500">
                Quick date:
              </span>
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, date: "" }))}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  filters.date === ""
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, date: today }))}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  filters.date === today
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                Today ({today})
              </button>
              <button
                type="button"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, date: yesterday }))
                }
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  filters.date === yesterday
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                Yesterday ({yesterday})
              </button>
              {filters.amount && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                  Amount{" "}
                  {filters.amount.operator === "lt"
                    ? "<"
                    : filters.amount.operator === "lte"
                      ? "<="
                      : filters.amount.operator === "gt"
                        ? ">"
                        : ">="}{" "}
                  ${filters.amount.value.toLocaleString("en-US")}
                  <button
                    type="button"
                    aria-label="Clear amount filter"
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, amount: null }))
                    }
                    className="ml-0.5 rounded hover:bg-indigo-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>
          </div>

          {/* Transactions Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-3">ID</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Amount</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Method</th>
                  <th className="py-2.5 pl-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingTransactions ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-xs text-slate-500"
                    >
                      Loading payments...
                    </td>
                  </tr>
                ) : filteredTransactions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-xs text-slate-500"
                    >
                      No payments match those filters.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => {
                    const isSelected = selectedTransaction?.id === tx.id;
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => setSelectedTransaction(tx)}
                        className={`cursor-pointer transition ${
                          isSelected ? "bg-indigo-50/90" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="whitespace-nowrap py-3 pr-3 font-mono font-semibold text-indigo-700">
                          {tx.id}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-900">
                          {tx.user}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold text-slate-900">
                          ${tx.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <TransactionStatusPill status={tx.status} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-slate-600">
                          {tx.date}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                          {tx.method}
                        </td>
                        <td className="max-w-[260px] truncate py-3 pl-3 text-slate-500">
                          {tx.reason}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Record Detail Panel */}
        {selectedTransaction && (
          <aside className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm lg:col-span-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-indigo-600">
                  Payment Details
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                  Payment {selectedTransaction.id}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close detail panel"
                onClick={() => setSelectedTransaction(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5">
                <div>
                  <p className="text-xs text-slate-500">Amount</p>
                  <p className="text-2xl font-bold text-slate-900">
                    $
                    {selectedTransaction.amount.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </p>
                </div>
                <TransactionStatusPill status={selectedTransaction.status} />
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  selectedTransaction.status === "failed"
                    ? "border-rose-200 bg-rose-50/70"
                    : selectedTransaction.status === "pending"
                      ? "border-amber-200 bg-amber-50/70"
                      : "border-emerald-200 bg-emerald-50/70"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <FileText className="h-3.5 w-3.5" />
                  Status Reason
                </div>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {selectedTransaction.reason}
                </p>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <User className="h-3.5 w-3.5" />
                    Customer
                  </dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedTransaction.user}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </dt>
                  <dd className="font-mono text-slate-700">
                    {selectedTransaction.email}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <CreditCard className="h-3.5 w-3.5" />
                    Method &amp; Account
                  </dt>
                  <dd className="text-right font-medium text-slate-900">
                    <div>{selectedTransaction.method}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {selectedTransaction.accountDetail}
                    </div>
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    Date
                  </dt>
                  <dd className="font-mono text-slate-900">
                    {selectedTransaction.date}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
