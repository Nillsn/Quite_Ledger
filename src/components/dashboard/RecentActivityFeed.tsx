"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Banknote,
  PackagePlus,
  Pencil,
  ReceiptText,
} from "lucide-react";
import { getPaymentMethodLabel } from "@/lib/customerService";
import type {
  ActivityItem,
  ActivityTypeFilter,
  DashboardViewMode,
} from "@/lib/dashboardAnalytics";
import { cn, formatCurrency, formatDisplayDate } from "@/lib/utils";
import type { DuePayment, Sale, StockHistory } from "@/types";

interface RecentActivityFeedProps {
  items: ActivityItem[];
  currency: string;
  canQuickEdit: boolean;
  canEditSales?: boolean;
  canEditStock?: boolean;
  canEditDue?: boolean;
  typeFilter: ActivityTypeFilter;
  onTypeFilterChange: (filter: ActivityTypeFilter) => void;
  onlySelectedPeriod: boolean;
  onOnlySelectedPeriodChange: (value: boolean) => void;
  viewMode: DashboardViewMode;
  periodLabel: string;
  onEditSale: (sale: Sale) => void;
  onEditStockEntry: (entry: StockHistory) => void;
  onEditDuePayment: (payment: DuePayment) => void;
}

const TYPE_TABS: Array<{ id: ActivityTypeFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "sale", label: "Sales" },
  { id: "stock_in", label: "Stock-ins" },
  { id: "due_collection", label: "Due Collected" },
];

export function RecentActivityFeed({
  items,
  currency,
  canQuickEdit,
  canEditSales,
  canEditStock,
  canEditDue,
  typeFilter,
  onTypeFilterChange,
  onlySelectedPeriod,
  onOnlySelectedPeriodChange,
  viewMode,
  periodLabel,
  onEditSale,
  onEditStockEntry,
  onEditDuePayment,
}: RecentActivityFeedProps) {
  const allowEditSale = canEditSales ?? canQuickEdit;
  const allowEditStock = canEditStock ?? canQuickEdit;
  const allowEditDue = canEditDue ?? canQuickEdit;
  return (
    <section className="ql-card rounded-3xl p-4 sm:p-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold tracking-tight text-slate-900">
              Recent Activity Feed
            </h2>
            <p className="text-xs text-slate-500">
              Live stream of sales, stock-ins, and due collections
              {onlySelectedPeriod ? ` for ${periodLabel}` : ""}.
            </p>
          </div>
        </div>

        <div className="inline-flex self-start rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 text-xs select-none sm:self-auto">
          <button
            type="button"
            onClick={() => onOnlySelectedPeriodChange(false)}
            className={cn(
              "ql-tap min-h-[34px] rounded-lg px-3 py-1 font-semibold transition",
              !onlySelectedPeriod
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            All Recent
          </button>
          <button
            type="button"
            onClick={() => onOnlySelectedPeriodChange(true)}
            className={cn(
              "ql-tap min-h-[34px] rounded-lg px-3 py-1 font-semibold transition",
              onlySelectedPeriod
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            Selected {viewMode === "daily" ? "Day" : "Month"}
          </button>
        </div>
      </div>

      {/* Type Filter Pills */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 select-none">
          {TYPE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTypeFilterChange(tab.id)}
              className={cn(
                "ql-tap min-h-[36px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
                typeFilter === tab.id
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Link
          href="/sales"
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
        >
          Sales Ledger
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Feed Rows */}
      {items.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No matching activity{" "}
            {onlySelectedPeriod ? `for ${periodLabel}` : "yet"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {onlySelectedPeriod
              ? "Switch to All Recent or change the date filter to view earlier entries."
              : "Sales, stock additions, and due collections will stream here live."}
          </p>
          {onlySelectedPeriod && (
            <button
              type="button"
              onClick={() => onOnlySelectedPeriodChange(false)}
              className="ql-tap mt-3 min-h-[38px] rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs ring-1 ring-slate-200 hover:bg-slate-50"
            >
              Show All Recent Activity
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          {items.map((item) => {
            if (item.kind === "sale") {
              const { sale } = item;
              const statusColor =
                sale.paymentStatus === "paid"
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70"
                  : sale.paymentStatus === "partial"
                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200/70"
                    : "bg-rose-50 text-rose-700 ring-1 ring-rose-200/70";
              const leftAccent =
                sale.paymentStatus === "paid"
                  ? "border-l-emerald-500"
                  : sale.paymentStatus === "partial"
                    ? "border-l-amber-500"
                    : "border-l-rose-500";

              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex flex-col gap-2.5 border-l-[3px] bg-white p-3.5 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between",
                    leftAccent
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <ReceiptText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {sale.invoiceNumber}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-700">
                          · {sale.customerName}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-bold capitalize",
                            statusColor
                          )}
                        >
                          {sale.paymentStatus}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDisplayDate(item.date)} ·{" "}
                        <span className="tabular-nums">
                          {sale.items.length}
                        </span>{" "}
                        {sale.items.length === 1 ? "item" : "items"} ·{" "}
                        {getPaymentMethodLabel(sale.paymentMethod)}
                        {sale.dueAmount > 0 && (
                          <span className="tabular-nums font-semibold text-rose-600">
                            {" "}
                            · Due {formatCurrency(sale.dueAmount, currency)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pl-12 sm:justify-end sm:pl-0">
                    <div className="text-left sm:text-right">
                      <p className="tabular-nums text-sm font-bold text-slate-900">
                        {formatCurrency(sale.totalRevenue, currency)}
                      </p>
                      <p
                        className={cn(
                          "tabular-nums text-[11px] font-semibold",
                          sale.netProfit >= 0
                            ? "text-emerald-700"
                            : "text-rose-600"
                        )}
                      >
                        Profit {formatCurrency(sale.netProfit, currency)}
                      </p>
                    </div>

                    {allowEditSale && (
                      <button
                        type="button"
                        onClick={() => onEditSale(sale)}
                        className="ql-tap inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                        title="Quick edit sale"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            if (item.kind === "stock_in") {
              const { entry } = item;
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-2.5 border-l-[3px] border-l-sky-500 bg-white p-3.5 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                      <PackagePlus className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {entry.productName}
                        </span>
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold capitalize text-sky-700 ring-1 ring-sky-200/70">
                          {entry.type === "initial" ? "Initial Stock" : "Restock"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDisplayDate(item.date)} ·{" "}
                        <span className="tabular-nums">
                          +{entry.quantityAdded}
                        </span>{" "}
                        units @{" "}
                        <span className="tabular-nums">
                          {formatCurrency(entry.costPrice, currency)}
                        </span>
                        {entry.note ? ` · ${entry.note}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pl-12 sm:justify-end sm:pl-0">
                    <div className="text-left sm:text-right">
                      <p className="tabular-nums text-sm font-bold text-slate-900">
                        {formatCurrency(entry.totalCost, currency)}
                      </p>
                      <p className="tabular-nums text-[11px] font-semibold text-sky-700">
                        +{entry.quantityAdded} units added
                      </p>
                    </div>

                    {allowEditStock && (
                      <button
                        type="button"
                        onClick={() => onEditStockEntry(entry)}
                        className="ql-tap inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                        title="Quick edit stock entry"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const { payment } = item;
            return (
              <div
                key={item.id}
                className="flex flex-col gap-2.5 border-l-[3px] border-l-amber-500 bg-white p-3.5 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <Banknote className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-slate-900">
                        {payment.customerName || "Customer"}
                      </span>
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200/70">
                        Due Collected
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDisplayDate(item.date)} ·{" "}
                      {getPaymentMethodLabel(payment.paymentMethod)} · Remaining{" "}
                      <span className="tabular-nums">
                        {formatCurrency(payment.remainingDue, currency)}
                      </span>
                      {payment.note ? ` · ${payment.note}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pl-12 sm:justify-end sm:pl-0">
                  <div className="text-left sm:text-right">
                    <p className="tabular-nums text-sm font-bold text-emerald-700">
                      +{formatCurrency(payment.amount, currency)}
                    </p>
                    <p className="tabular-nums text-[11px] text-slate-400">
                      Prev {formatCurrency(payment.previousDue, currency)}
                    </p>
                  </div>

                  {allowEditDue && (
                    <button
                      type="button"
                      onClick={() => onEditDuePayment(payment)}
                      className="ql-tap inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                      title="Quick edit due collection"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
