"use client";

import React from "react";
import { AlertTriangle, Terminal } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export function FirebaseConfigNotice() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-3xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
          <BrandLogo size="sm" />
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>

        <h1 className="text-xl font-bold text-slate-900">
          Firebase Configuration Needed
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          QuiteLedger uses Firebase Auth and Firestore directly from the client.
          Add your Firebase Web App credentials to{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            .env.local
          </code>{" "}
          to activate authentication and shop storage.
        </p>

        <div className="mt-5 rounded-2xl bg-slate-900 p-4 text-xs text-slate-200">
          <div className="mb-2 flex items-center gap-2 text-slate-400">
            <Terminal className="h-3.5 w-3.5" />
            <span>Copy .env.example to .env.local</span>
          </div>
          <pre className="overflow-x-auto font-mono leading-relaxed text-emerald-300">
{`NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...`}
          </pre>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          After saving{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">
            .env.local
          </code>
          , restart the Next.js dev server or rebuild the static export.
        </p>
      </div>
    </div>
  );
}
