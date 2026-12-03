"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Cpu,
  Eye,
  LayoutDashboard,
  Loader2,
  LogOut,
  Shield,
  User,
} from "lucide-react";
import { useIntentOS } from "@/context/IntentOSContext";
import { IntentConsole } from "./IntentConsole";
import { AuditLogPanel } from "./AuditLogPanel";
import { LoginScreen } from "./LoginScreen";

/**
 * Persistent application shell across Dashboard (/) and Reports (/reports).
 * Gates the workspace behind the Demo Login Screen, displays the logged-in
 * user's name and role with Logout, and provides the "How it works" toggle.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    user,
    isAuthReady,
    logout,
    aiCallsUsed,
    aiCallsLimit,
    plannerMode,
    showTechnicalDetails,
    setShowTechnicalDetails,
  } = useIntentOS();

  if (!isAuthReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Loading WebIntentOS...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation & Session Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
                <Cpu className="h-5 w-5 text-indigo-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold tracking-tight text-slate-900">
                    WebIntentOS
                  </span>
                  <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 sm:inline-block">
                    SNH-WD-05
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Intent-Based Payment Workspace
                </p>
              </div>
            </Link>

            <nav className="ml-2 flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              <Link
                href="/"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  pathname === "/"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Dashboard
              </Link>
              <Link
                href="/reports"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  pathname === "/reports"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Reports
              </Link>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {plannerMode === "fallback" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                Fallback mode (no AI)
              </span>
            )}

            {/* "How it works" Toggle — OFF by default, available to both Viewer & Admin */}
            <button
              type="button"
              role="switch"
              aria-checked={showTechnicalDetails}
              onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                showTechnicalDetails
                  ? "border-indigo-300 bg-indigo-50 text-indigo-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
              title="Show or hide technical workflow details"
            >
              <Eye className="h-3.5 w-3.5" />
              How it works: {showTechnicalDetails ? "ON" : "OFF"}
            </button>

            {showTechnicalDetails && (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-600">
                AI Calls: {aiCallsUsed}/{aiCallsLimit}
              </span>
            )}

            {/* Signed-in User Badge + Logout */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1">
              <div className="flex items-center gap-1.5 text-xs">
                {user.role === "admin" ? (
                  <Shield className="h-3.5 w-3.5 text-indigo-600" />
                ) : (
                  <User className="h-3.5 w-3.5 text-slate-600" />
                )}
                <span className="font-semibold text-slate-900">
                  {user.userName}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    user.role === "admin"
                      ? "bg-indigo-100 text-indigo-700"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {user.role}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700"
              >
                <LogOut className="h-3 w-3" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
        <IntentConsole />
        {children}
        <AuditLogPanel />
      </main>
    </div>
  );
}
