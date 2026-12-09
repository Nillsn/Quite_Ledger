"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, LogOut, RefreshCw, ShieldBan } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { BrandIcon } from "@/components/BrandLogo";
import { FirebaseConfigNotice } from "@/components/FirebaseConfigNotice";
import { ShopOnboarding } from "@/components/onboarding/ShopOnboarding";

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const {
    user,
    shop,
    member,
    isSuspended,
    authLoading,
    shopLoading,
    shopLoadError,
    retryLoadShop,
    signOut,
    isConfigured,
  } = useAuth();

  useEffect(() => {
    if (isConfigured && !authLoading && !user) {
      router.replace("/login");
    }
  }, [isConfigured, authLoading, user, router]);

  if (!isConfigured) {
    return <FirebaseConfigNotice />;
  }

  if (authLoading || (user && shopLoading)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#f6f8fa] px-4 select-none">
        <div className="relative flex items-center justify-center">
          <div className="absolute h-20 w-20 animate-ping rounded-3xl bg-emerald-500/15" />
          <BrandIcon
            className="relative h-14 w-14 rounded-2xl shadow-lg shadow-emerald-900/10"
            title="QuiteLedger"
          />
        </div>
        <div className="flex flex-col items-center gap-1.5 text-center">
          <p className="font-display text-sm font-bold tracking-tight text-slate-900">
            Quite<span className="text-emerald-600">Ledger</span>
          </p>
          <div className="h-1 w-28 overflow-hidden rounded-full bg-slate-200">
            <div className="ql-skeleton h-full w-full rounded-full" />
          </div>
          <p className="text-xs font-medium text-slate-400">
            Syncing workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (shopLoadError && !shop) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f6f8fa] px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            Could not load your shop
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">{shopLoadError}</p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => void retryLoadShop()}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              <RefreshCw className="h-4 w-4" />
              Try Again
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!shop) {
    return <ShopOnboarding />;
  }

  if (isSuspended || member?.status === "disabled") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8fafc] px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-rose-200/90 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/70">
            <ShieldBan className="h-7 w-7" />
          </div>
          <span className="mt-4 inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-700">
            Access Suspended
          </span>
          <h1 className="mt-3 font-display text-xl font-extrabold tracking-tight text-slate-900">
            Admin Account Disabled
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Your access to{" "}
            <span className="font-semibold text-slate-900">{shop.name}</span>{" "}
            has been suspended by the Super Admin. Operational records, sales,
            and inventory actions are blocked while your account is disabled.
          </p>
          <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-left text-xs text-slate-600">
            <p className="truncate font-semibold text-slate-800">
              {member?.email || user.email}
            </p>
            <p className="mt-0.5 text-slate-500">
              Contact your shop&apos;s Super Admin if you believe this is a
              mistake.
            </p>
          </div>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => void retryLoadShop()}
              className="ql-tap flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              Check Status
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="ql-tap flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
