"use client";

import React from "react";
import { ArrowUpRight, History, PackagePlus, RefreshCw } from "lucide-react";
import { cn, formatCurrency, formatDisplayDate } from "@/lib/utils";
import type { StockHistory } from "@/types";

interface StockHistoryListProps {
  entries: StockHistory[];
  currency?: string;
  emptyMessage?: string;
  maxItems?: number;
}

export function StockHistoryList({
  entries,
  currency = "BDT",
  emptyMessage = "No stock entries logged yet.",
  maxItems,
}: StockHistoryListProps) {
  const visible = maxItems ? entries.slice(0, maxItems) : entries;

  if (visible.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-10 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <History className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-slate-600">
          {emptyMessage}
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
      {/* Mobile Cards */}
      <div className="divide-y divide-slate-100 md:hidden">
        {visible.map((entry) => {
          const isRestock = entry.type === "restock";
          const isSale = entry.type === "sale" || entry.quantityAdded < 0;
          const isReturn = entry.type === "return";
          const qtyLabel =
            entry.quantityAdded >= 0
              ? `+${entry.quantityAdded}`
              : `${entry.quantityAdded}`;
          return (
            <div key={entry.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {entry.productName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDisplayDate(entry.date)}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                    isSale
                      ? "bg-rose-50 text-rose-700"
                      : isReturn
                        ? "bg-amber-50 text-amber-800"
                        : isRestock
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-blue-50 text-blue-700"
                  )}
                >
                  {isRestock ? (
                    <RefreshCw className="h-3 w-3" />
                  ) : (
                    <PackagePlus className="h-3 w-3" />
                  )}
                  {entry.type}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                <div>
                  <span className="block text-[10px] text-slate-400">
                    Qty Change
                  </span>
                  <span
                    className={cn(
                      "font-semibold",
                      entry.quantityAdded < 0
                        ? "text-rose-600"
                        : "text-emerald-700"
                    )}
                  >
                    {qtyLabel}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">
                    Unit Cost
                  </span>
                  <span className="font-medium text-slate-800">
                    {formatCurrency(entry.costPrice, currency)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">
                    Total Cost
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(Math.abs(entry.totalCost), currency)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3 text-right">Qty Change</th>
              <th className="px-4 py-3 text-right">Cost Price</th>
              <th className="px-4 py-3 text-right">Total Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((entry) => {
              const isRestock = entry.type === "restock";
              const isSale = entry.type === "sale" || entry.quantityAdded < 0;
              const isReturn = entry.type === "return";
              const qtyLabel =
                entry.quantityAdded >= 0
                  ? `+${entry.quantityAdded}`
                  : `${entry.quantityAdded}`;
              return (
                <tr key={entry.id} className="hover:bg-slate-50/60">
                  <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-600">
                    {formatDisplayDate(entry.date)}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {entry.productName}
                    {entry.previousQuantity !== undefined &&
                      entry.newQuantity !== undefined && (
                        <span className="ml-2 inline-flex items-center gap-0.5 text-[11px] font-normal text-slate-400">
                          ({entry.previousQuantity}{" "}
                          <ArrowUpRight className="h-3 w-3" />{" "}
                          {entry.newQuantity})
                        </span>
                      )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
                        isSale
                          ? "bg-rose-50 text-rose-700"
                          : isReturn
                            ? "bg-amber-50 text-amber-800"
                            : isRestock
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-blue-50 text-blue-700"
                      )}
                    >
                      {isRestock ? (
                        <RefreshCw className="h-3 w-3" />
                      ) : (
                        <PackagePlus className="h-3 w-3" />
                      )}
                      {entry.type}
                    </span>
                  </td>
                  <td
                    className={cn(
                      "whitespace-nowrap px-4 py-3 text-right font-semibold",
                      entry.quantityAdded < 0
                        ? "text-rose-600"
                        : "text-emerald-700"
                    )}
                  >
                    {qtyLabel}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                    {formatCurrency(entry.costPrice, currency)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                    {formatCurrency(Math.abs(entry.totalCost), currency)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
