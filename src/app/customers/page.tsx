"use client";

import React from "react";
import { Plus, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { shopPaths } from "@/lib/shop-service";

export default function CustomersPage() {
  const { shop } = useAuth();

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Customers & Due Ledger
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Track customer credit balances and record due payments.
            </p>
          </div>
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600/60 px-4 py-2.5 text-sm font-semibold text-white cursor-not-allowed"
            title="Coming in next step"
          >
            <Plus className="h-4 w-4" />
            Add Customer (Step 2)
          </button>
        </div>

        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Users className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            Customer Credit Ledger Ready
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            Customer profiles will open via static-export friendly query routes
            such as{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
              /customers/detail?id=...
            </code>{" "}
            for full Capacitor APK compatibility.
          </p>
          {shop && (
            <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-slate-50 px-4 py-2 text-xs text-slate-600">
              <span>Firestore paths:</span>
              <code className="font-mono text-slate-800">
                {shopPaths.customers(shop.id)}
              </code>
              <span>·</span>
              <code className="font-mono text-slate-800">
                {shopPaths.duePayments(shop.id)}
              </code>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
