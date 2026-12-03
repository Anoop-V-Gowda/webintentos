"use client";

import React, { useEffect, useState } from "react";
import { Download, History, ListChecks, Trash2 } from "lucide-react";
import { useIntentOS } from "@/context/IntentOSContext";

/**
 * Activity & Audit Log panel.
 * - Viewer (Asha): sees ONLY a simple "Recent requests" list of her own requests
 *   with plain statuses ("Done", "Not allowed", "Needs info") and no CSV export.
 * - Admin (Priya): sees the full Audit Log across users, including denied attempts,
 *   with server-checked CSV download and Clear controls.
 */
export function AuditLogPanel() {
  const {
    role,
    user,
    auditLogs,
    recentRequests,
    clearAuditLogs,
    downloadAuditCsv,
  } = useIntentOS();

  const [downloadMsg, setDownloadMsg] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!downloadMsg?.ok) return;
    const timer = window.setTimeout(() => {
      setDownloadMsg(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [downloadMsg]);

  if (role === "viewer") {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Recent requests
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              {user?.userName}&apos;s activity
            </span>
          </div>
        </div>

        {recentRequests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
            Your recent requests will appear here once you run an action.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentRequests.map((req) => (
              <li
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">
                    {req.intent}
                  </p>
                  <p className="mt-0.5 truncate text-slate-500">
                    {req.time} · {req.detail}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    req.result === "Done"
                      ? "bg-emerald-100 text-emerald-700"
                      : req.result === "Not allowed"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-indigo-100 text-indigo-700"
                  }`}
                >
                  {req.result}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  const handleDownloadCsv = async () => {
    const res = await downloadAuditCsv();
    setDownloadMsg(res);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Full Audit Log (Admin)
          </h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {auditLogs.length} event{auditLogs.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadCsv()}
            disabled={auditLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </button>
          <button
            type="button"
            onClick={clearAuditLogs}
            disabled={auditLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {downloadMsg && (
        <div
          className={`mb-3 rounded-lg border px-3 py-2 text-xs ${
            downloadMsg.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          {downloadMsg.message}
        </div>
      )}

      {auditLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
          No workflow steps recorded yet in this session. Approve an intent workflow to record audit entries.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3">Time</th>
                <th className="px-3 py-2">User</th>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Intent</th>
                <th className="px-3 py-2">Step</th>
                <th className="px-3 py-2">Result</th>
                <th className="py-2 pl-3">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-slate-500">
                    {entry.time}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                    {entry.userName}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        entry.role === "admin"
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {entry.role}
                    </span>
                  </td>
                  <td className="max-w-[180px] truncate px-3 py-2.5 font-medium text-slate-800">
                    {entry.intent}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-600">
                    {entry.step}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        entry.result === "passed"
                          ? "bg-emerald-100 text-emerald-700"
                          : entry.result === "denied"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {entry.result}
                    </span>
                  </td>
                  <td className="py-2.5 pl-3 text-slate-600">{entry.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
