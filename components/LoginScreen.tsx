"use client";

import React, { useState } from "react";
import { ArrowRight, Cpu, Lock, Shield, User } from "lucide-react";
import { useIntentOS } from "@/context/IntentOSContext";

/**
 * Demo Login Screen shown before entering WebIntentOS.
 * Provides one-click login for Viewer (Asha) and Admin (Priya) in a clean
 * enterprise login card layout without requiring password entry.
 */
export function LoginScreen() {
  const { loginAs, isLoggingIn } = useIntentOS();
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (profile: "asha" | "priya") => {
    setError(null);
    try {
      await loginAs(profile);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not sign in right now."
      );
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
            <Cpu className="h-6 w-6 text-indigo-400" />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
            Sign in to WebIntentOS
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Payment Operations Workspace · Choose a demo account to continue
          </p>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Account Cards */}
        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={isLoggingIn}
            onClick={() => void handleLogin("asha")}
            className="group flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-indigo-400 hover:bg-indigo-50/50 disabled:opacity-60"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 shadow-xs ring-1 ring-slate-200 group-hover:text-indigo-600">
                <User className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    Login as Viewer (Asha)
                  </span>
                </div>
                <p className="text-xs text-slate-500">asha@webintentos.demo</p>
                <p className="mt-1 text-[11px] text-slate-600">
                  Views only her own payments · No CSV export
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
          </button>

          <button
            type="button"
            disabled={isLoggingIn}
            onClick={() => void handleLogin("priya")}
            className="group flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-indigo-500 hover:bg-indigo-50/60 disabled:opacity-60"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    Login as Admin (Priya)
                  </span>
                </div>
                <p className="text-xs text-slate-500">priya@webintentos.demo</p>
                <p className="mt-1 text-[11px] text-slate-600">
                  Full access to all payments, CSV exports &amp; audit log
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-4 text-[11px] text-slate-400">
          <Lock className="h-3 w-3" />
          <span>Demo session · Role permissions enforced on the server</span>
        </div>
      </div>
    </div>
  );
}
