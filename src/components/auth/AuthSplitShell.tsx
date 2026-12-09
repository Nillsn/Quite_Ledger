"use client";

import React from "react";
import { CheckCircle2, ReceiptText, ShieldCheck, TrendingUp } from "lucide-react";
import { BrandIcon } from "@/components/BrandLogo";

interface AuthSplitShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: ReceiptText,
    title: "Instant POS Billing",
    description: "Ring up walk-in or credit sales in seconds with live profit tracking.",
  },
  {
    icon: TrendingUp,
    title: "Smart Inventory & Alerts",
    description: "Auto-deduct stock on every invoice and catch low or expiring items early.",
  },
  {
    icon: ShieldCheck,
    title: "Customer Due Ledger",
    description: "Banking-grade running balances, due collection, and branded PDF statements.",
  },
];

export function AuthSplitShell({ title, subtitle, children }: AuthSplitShellProps) {
  return (
    <div className="min-h-screen bg-[#f6f8fa] lg:grid lg:grid-cols-12">
      {/* Desktop Left Brand Panel */}
      <div className="relative hidden overflow-hidden bg-[#0f172a] text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        {/* Abstract Geometric Emerald & Slate Backdrop */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-emerald-600/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "radial-gradient(#94a3b8 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
          aria-hidden="true"
        />

        {/* Top Lockup */}
        <div className="relative z-10 flex items-center gap-3 select-none">
          <BrandIcon className="h-10 w-10 rounded-xl shadow-md" />
          <span className="font-display text-xl font-bold tracking-tight">
            <span className="text-white">Quite</span>
            <span className="text-[#6ee7b7]">Ledger</span>
          </span>
        </div>

        {/* Core Value Copy */}
        <div className="relative z-10 my-auto py-10">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-[#6ee7b7]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Built for Independent Shops
          </span>
          <h2 className="mt-5 font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-white xl:text-4xl">
            Every rupee, item, and due —{" "}
            <span className="text-[#6ee7b7]">accounted for.</span>
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            A fast, mobile-first POS billing, inventory control, and customer
            credit ledger designed for real-world retail counters.
          </p>

          <div className="mt-8 space-y-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-xs"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-[#6ee7b7]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
          <span>QuiteLedger POS &amp; Ledger</span>
          <span className="font-mono text-[11px] text-emerald-400/90">
            REAL-TIME SYNC
          </span>
        </div>
      </div>

      {/* Right / Mobile Form Canvas */}
      <div className="flex min-h-screen flex-col lg:col-span-7 lg:justify-center lg:px-10 lg:py-12">
        {/* Mobile App-like Splash Header */}
        <div className="safe-area-top relative overflow-hidden bg-[#0f172a] px-5 pt-8 pb-14 text-white lg:hidden">
          <div
            className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-emerald-500/25 blur-2xl"
            aria-hidden="true"
          />
          <div className="relative z-10 mx-auto max-w-md">
            <div className="flex items-center gap-2.5 select-none">
              <BrandIcon className="h-10 w-10 rounded-xl shadow-md" title="QuiteLedger" />
              <span className="font-display text-lg font-bold tracking-tight">
                <span className="text-white">Quite</span>
                <span className="text-[#6ee7b7]">Ledger</span>
              </span>
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-white">
              {title}
            </h1>
            <p className="mt-1 text-sm text-slate-300">{subtitle}</p>
          </div>
        </div>

        {/* Form Card */}
        <div className="mx-auto -mt-8 w-full max-w-md flex-1 px-4 pb-10 lg:mt-0 lg:flex-none lg:px-0 lg:pb-0">
          <div className="mb-6 hidden lg:block">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
          </div>

          <div className="ql-card rounded-3xl p-6 sm:p-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
