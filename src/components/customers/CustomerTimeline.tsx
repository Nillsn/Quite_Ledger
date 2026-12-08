"use client";

import React, { useState } from "react";
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  Package,
  ReceiptText,
} from "lucide-react";
import {
  getPaymentMethodLabel,
  type CustomerTimelineEntry,
} from "@/lib/customerService";
import { cn, formatCurrency, formatDisplayDate } from "@/lib/utils";
import type { PaymentStatus } from "@/types";

interface CustomerTimelineProps {
  entries: CustomerTimelineEntry[];
  currency: string;
}

const PAYMENT_STATUS_STYLES: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  paid: {
    label: "Paid",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  },
  partial: {
    label: "Partial",
    className: "bg-amber-50 text-amber-700 border-amber-200/80",
  },
  due: {
    label: "Due",
    className: "bg-rose-50 text-rose-700 border-rose-200/80",
  },
};

export function CustomerTimeline({
  entries,
  currency,
}: CustomerTimelineProps) {
  const [expandedSaleIds, setExpandedSaleIds] = useState<Set<string>>(
    () => new Set()
  );

  const toggleSale = (saleId: string) => {
    setExpandedSaleIds((prev) => {
      const next = new Set(prev);
      if (next.has(saleId)) {
        next.delete(saleId);
      } else {
        next.add(saleId);
      }
      return next;
    });
  };

  if (entries.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <ReceiptText className="h-6 w-6" />
        </div>
        <h3 className="mt-3 text-base font-semibold text-slate-900">
          No purchase or payment history yet
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Sales linked to this customer and due payments will appear here in
          chronological order.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => {
        if (entry.kind === "sale") {
          const { sale } = entry;
          const isExpanded = expandedSaleIds.has(sale.id);
          const statusBadge =
            PAYMENT_STATUS_STYLES[sale.paymentStatus] ??
            PAYMENT_STATUS_STYLES.paid;

          return (
            <div
              key={entry.id}
              className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition hover:border-slate-300"
            >
              <button
                type="button"
                onClick={() => toggleSale(sale.id)}
                className="flex w-full items-start justify-between gap-3 p-4 text-left"
                aria-expanded={isExpanded}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <ReceiptText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {sale.invoiceNumber}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                          statusBadge.className
                        )}
                      >
                        {statusBadge.label}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {getPaymentMethodLabel(sale.paymentMethod)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDisplayDate(entry.date)} ·{" "}
                      {sale.items.length}{" "}
                      {sale.items.length === 1 ? "item" : "items"}
                      {sale.notes ? ` · ${sale.notes}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900">
                      {formatCurrency(sale.totalRevenue, currency)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Paid {formatCurrency(sale.paidAmount, currency)}
                      {sale.dueAmount > 0 && (
                        <span className="font-semibold text-rose-600">
                          {" "}
                          · Due {formatCurrency(sale.dueAmount, currency)}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-50 text-slate-500">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Package className="h-3.5 w-3.5 text-slate-400" />
                    Purchased Items
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="px-3 py-2">Item</th>
                          <th className="px-3 py-2 text-right">Qty</th>
                          <th className="px-3 py-2 text-right">Unit Price</th>
                          <th className="px-3 py-2 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sale.items.map((item, idx) => (
                          <tr key={`${item.productId}-${idx}`}>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {item.productName}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-600">
                              {item.quantity}
                              {item.unit ? ` ${item.unit}` : ""}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-600">
                              {formatCurrency(
                                item.sellingPriceAtSale,
                                currency
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-900">
                              {formatCurrency(item.subtotal, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        }

        const { payment } = entry;
        return (
          <div
            key={entry.id}
            className="rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-4 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Banknote className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      Due Payment Collected
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      {getPaymentMethodLabel(payment.paymentMethod)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {formatDisplayDate(entry.date)} · Balance:{" "}
                    {formatCurrency(payment.previousDue, currency)} →{" "}
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(payment.remainingDue, currency)}
                    </span>
                  </p>
                  {payment.note && (
                    <p className="mt-1 text-xs text-slate-500">
                      Note: {payment.note}
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0 text-right">
                <p className="text-sm font-bold text-emerald-700">
                  + {formatCurrency(payment.amount, currency)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Paid against due
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
