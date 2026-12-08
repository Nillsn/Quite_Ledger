"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, User } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

function CustomerDetailContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("id");

  return (
    <div className="space-y-6">
      <Link
        href="/customers"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Customers
      </Link>

      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <User className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Customer Detail
            </h1>
            <p className="text-xs text-slate-500">
              {customerId
                ? `Selected customer ID: ${customerId}`
                : "No customer ID provided in query string (?id=...)"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CustomerDetailPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            Loading customer details...
          </div>
        }
      >
        <CustomerDetailContent />
      </Suspense>
    </AppShell>
  );
}
