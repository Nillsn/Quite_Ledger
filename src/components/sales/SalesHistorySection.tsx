"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  ReceiptText,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { getStartOfMonthISODate, getTodayISODate } from "@/lib/alerts";
import { safeRecordAuditLog } from "@/lib/audit-service";
import {
  PAYMENT_METHOD_OPTIONS,
  deleteSaleTransaction,
} from "@/lib/salesService";
import { cn, formatCurrency, formatDisplayDate, roundMoney } from "@/lib/utils";
import { SaleFormPanel } from "@/components/sales/SaleFormPanel";
import type {
  Category,
  Customer,
  MemberRole,
  PaymentStatus,
  Product,
  Sale,
} from "@/types";

interface SalesHistorySectionProps {
  shopId: string;
  userId: string;
  role: MemberRole | null;
  currency: string;
  sales: Sale[];
  products: Product[];
  categories: Category[];
  customers: Customer[];
}

type DatePreset = "all" | "today" | "7d" | "month" | "custom";

function getNDaysAgoISODate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getPaymentStatusBadge(status: PaymentStatus) {
  switch (status) {
    case "paid":
      return {
        label: "Paid",
        className: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "partial":
      return {
        label: "Partial",
        className: "bg-amber-50 text-amber-800 border-amber-200",
      };
    case "due":
      return {
        label: "Due",
        className: "bg-rose-50 text-rose-700 border-rose-200",
      };
  }
}

function getPaymentMethodLabel(method: string): string {
  return (
    PAYMENT_METHOD_OPTIONS.find((m) => m.value === method)?.label ?? method
  );
}

export function SalesHistorySection({
  shopId,
  userId,
  role,
  currency,
  sales,
  products,
  categories,
  customers,
}: SalesHistorySectionProps) {
  const { hasPermission, member, user } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PaymentStatus>(
    "all"
  );
  const [expandedSaleIds, setExpandedSaleIds] = useState<Set<string>>(
    () => new Set()
  );

  // Edit & Delete modals
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [confirmDeleteSale, setConfirmDeleteSale] = useState<Sale | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canModifySales =
    (role === "admin" || role === "super_admin") && hasPermission("canEditSales");

  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    const today = getTodayISODate();
    if (preset === "all") {
      setFromDate("");
      setToDate("");
    } else if (preset === "today") {
      setFromDate(today);
      setToDate(today);
    } else if (preset === "7d") {
      setFromDate(getNDaysAgoISODate(6));
      setToDate(today);
    } else if (preset === "month") {
      setFromDate(getStartOfMonthISODate());
      setToDate(today);
    }
  };

  const toggleExpand = (saleId: string) => {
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

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sales.filter((sale) => {
      if (statusFilter !== "all" && sale.paymentStatus !== statusFilter) {
        return false;
      }
      if (fromDate && sale.saleDate < fromDate) {
        return false;
      }
      if (toDate && sale.saleDate > toDate) {
        return false;
      }
      if (q) {
        const matchesInvoice = sale.invoiceNumber.toLowerCase().includes(q);
        const matchesCustomer = sale.customerName.toLowerCase().includes(q);
        const matchesNotes = (sale.notes || "").toLowerCase().includes(q);
        const matchesItem = sale.items.some((item) =>
          item.productName.toLowerCase().includes(q)
        );
        if (
          !matchesInvoice &&
          !matchesCustomer &&
          !matchesNotes &&
          !matchesItem
        ) {
          return false;
        }
      }
      return true;
    });
  }, [sales, searchQuery, statusFilter, fromDate, toDate]);

  const filteredTotals = useMemo(() => {
    let revenue = 0;
    let cost = 0;
    let profit = 0;
    let paid = 0;
    let due = 0;

    for (const s of filteredSales) {
      revenue += s.totalRevenue;
      cost += s.totalCost;
      profit += s.netProfit;
      paid += s.paidAmount;
      due += s.dueAmount;
    }

    return {
      revenue: roundMoney(revenue),
      cost: roundMoney(cost),
      profit: roundMoney(profit),
      paid: roundMoney(paid),
      due: roundMoney(due),
    };
  }, [filteredSales]);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteSale) return;
    setDeleting(true);
    try {
      await deleteSaleTransaction({
        shopId,
        saleId: confirmDeleteSale.id,
        userId,
      });
      safeRecordAuditLog({
        shopId,
        action: "sale.edited",
        actorUid: userId,
        actorName: member?.displayName || user?.displayName || user?.email || "Admin",
        actorRole: role,
        targetId: confirmDeleteSale.id,
        targetLabel: confirmDeleteSale.invoiceNumber,
        summary: `Deleted & reversed sale ${confirmDeleteSale.invoiceNumber} (${formatCurrency(confirmDeleteSale.totalRevenue, currency)}).`,
        metadata: {
          operation: "deleted_and_reversed",
          invoiceNumber: confirmDeleteSale.invoiceNumber,
          reversedRevenue: confirmDeleteSale.totalRevenue,
        },
      });
      toast.success(
        `Deleted ${confirmDeleteSale.invoiceNumber} and restored stock/customer balances.`
      );
      setConfirmDeleteSale(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete sale."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Date Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All Dates" },
                { id: "today", label: "Today" },
                { id: "7d", label: "Last 7 Days" },
                { id: "month", label: "This Month" },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyDatePreset(preset.id)}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                  datePreset === preset.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | PaymentStatus)
            }
            aria-label="Filter by payment status"
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="due">Due</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search invoice #, customer, or product..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="sm:col-span-3">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setDatePreset("custom");
                  setFromDate(e.target.value);
                }}
                aria-label="From date"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-8 pr-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="sm:col-span-3">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setDatePreset("custom");
                  setToDate(e.target.value);
                }}
                aria-label="To date"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-8 pr-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Filtered Aggregates Strip */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-4">
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Invoices
            </span>
            <span className="font-bold text-slate-900">
              {filteredSales.length}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Revenue
            </span>
            <span className="font-bold text-slate-900">
              {formatCurrency(filteredTotals.revenue, currency)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Net Profit
            </span>
            <span
              className={cn(
                "font-bold",
                filteredTotals.profit >= 0
                  ? "text-emerald-700"
                  : "text-rose-600"
              )}
            >
              {formatCurrency(filteredTotals.profit, currency)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Outstanding Due
            </span>
            <span
              className={cn(
                "font-bold",
                filteredTotals.due > 0 ? "text-rose-600" : "text-slate-700"
              )}
            >
              {formatCurrency(filteredTotals.due, currency)}
            </span>
          </div>
        </div>
      </div>

      {/* History List */}
      {sales.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <ReceiptText className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">
            No sales recorded yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            Completed POS bills will appear here with profit snapshots, stock
            deductions, and edit/delete reversal support.
          </p>
        </div>
      ) : filteredSales.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No sales match your current search or date filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("all");
              applyDatePreset("all");
            }}
            className="mt-3 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          {/* Mobile Cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {filteredSales.map((sale) => {
              const badge = getPaymentStatusBadge(sale.paymentStatus);
              const expanded = expandedSaleIds.has(sale.id);
              return (
                <div key={sale.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {sale.invoiceNumber}
                        </span>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                            badge.className
                          )}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-600">
                        <User className="h-3 w-3 text-slate-400" />
                        {sale.customerName}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatDisplayDate(sale.saleDate)} ·{" "}
                        {getPaymentMethodLabel(sale.paymentMethod)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900">
                        {formatCurrency(sale.totalRevenue, currency)}
                      </p>
                      <p
                        className={cn(
                          "text-[11px] font-semibold",
                          sale.netProfit >= 0
                            ? "text-emerald-700"
                            : "text-rose-600"
                        )}
                      >
                        Profit: {formatCurrency(sale.netProfit, currency)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        Cost
                      </span>
                      <span className="font-medium text-slate-700">
                        {formatCurrency(sale.totalCost, currency)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        Paid
                      </span>
                      <span className="font-semibold text-emerald-700">
                        {formatCurrency(sale.paidAmount, currency)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        Due
                      </span>
                      <span
                        className={cn(
                          "font-bold",
                          sale.dueAmount > 0
                            ? "text-rose-600"
                            : "text-slate-600"
                        )}
                      >
                        {formatCurrency(sale.dueAmount, currency)}
                      </span>
                    </div>
                  </div>

                  {/* Expandable Items */}
                  <button
                    type="button"
                    onClick={() => toggleExpand(sale.id)}
                    className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    <span>
                      {sale.items.length}{" "}
                      {sale.items.length === 1 ? "item" : "items"}
                    </span>
                    {expanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {expanded && (
                    <div className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/50 p-2.5 text-xs">
                      {sale.items.map((item, idx) => (
                        <div
                          key={`${item.productId}-${idx}`}
                          className="flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-800">
                              {item.productName}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {item.quantity} ×{" "}
                              {formatCurrency(
                                item.sellingPriceAtSale,
                                currency
                              )}{" "}
                              (cost snapshot:{" "}
                              {formatCurrency(item.costPriceAtSale, currency)})
                            </p>
                          </div>
                          <span className="shrink-0 font-bold text-slate-900">
                            {formatCurrency(item.subtotal, currency)}
                          </span>
                        </div>
                      ))}
                      {sale.notes && (
                        <p className="border-t border-slate-200/70 pt-1.5 text-[11px] italic text-slate-500">
                          Note: {sale.notes}
                        </p>
                      )}
                    </div>
                  )}

                  {canModifySales && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingSale(sale)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSale(sale)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Invoice / Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                  <th className="px-4 py-3 text-right">Cost / Profit</th>
                  <th className="px-4 py-3 text-right">Paid / Due</th>
                  <th className="px-4 py-3">Status</th>
                  {canModifySales && (
                    <th className="px-4 py-3 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSales.map((sale) => {
                  const badge = getPaymentStatusBadge(sale.paymentStatus);
                  return (
                    <tr
                      key={sale.id}
                      className="align-top transition-colors hover:bg-slate-50/70"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <p className="font-mono text-xs font-bold text-slate-900">
                          {sale.invoiceNumber}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDisplayDate(sale.saleDate)}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 text-xs font-semibold",
                            sale.isWalkIn ? "text-slate-600" : "text-slate-900"
                          )}
                        >
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          {sale.customerName}
                        </span>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {getPaymentMethodLabel(sale.paymentMethod)}
                        </p>
                      </td>

                      <td className="max-w-xs px-4 py-3.5 text-xs text-slate-600">
                        <ul className="space-y-0.5">
                          {sale.items.map((item, idx) => (
                            <li
                              key={`${item.productId}-${idx}`}
                              className="truncate"
                              title={`${item.productName}: ${item.quantity} × ${formatCurrency(item.sellingPriceAtSale, currency)} (Cost: ${formatCurrency(item.costPriceAtSale, currency)})`}
                            >
                              <span className="font-semibold text-slate-800">
                                {item.quantity}×
                              </span>{" "}
                              {item.productName}
                            </li>
                          ))}
                        </ul>
                        {sale.notes && (
                          <p className="mt-1 truncate text-[11px] italic text-slate-400">
                            {sale.notes}
                          </p>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-slate-900">
                        {formatCurrency(sale.totalRevenue, currency)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-xs">
                        <p className="text-slate-500">
                          Cost: {formatCurrency(sale.totalCost, currency)}
                        </p>
                        <p
                          className={cn(
                            "mt-0.5 font-bold",
                            sale.netProfit >= 0
                              ? "text-emerald-700"
                              : "text-rose-600"
                          )}
                        >
                          {sale.netProfit >= 0 ? "+" : ""}
                          {formatCurrency(sale.netProfit, currency)}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-xs">
                        <p className="font-semibold text-emerald-700">
                          Paid: {formatCurrency(sale.paidAmount, currency)}
                        </p>
                        <p
                          className={cn(
                            "mt-0.5 font-semibold",
                            sale.dueAmount > 0
                              ? "text-rose-600"
                              : "text-slate-400"
                          )}
                        >
                          Due: {formatCurrency(sale.dueAmount, currency)}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            badge.className
                          )}
                        >
                          {badge.label}
                        </span>
                      </td>

                      {canModifySales && (
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingSale(sale)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                              aria-label={`Edit ${sale.invoiceNumber}`}
                              title="Edit sale"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSale(sale)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              aria-label={`Delete ${sale.invoiceNumber}`}
                              title="Delete sale"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Sale Modal */}
      {editingSale && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setEditingSale(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-sale-modal-title"
        >
          <div
            className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl bg-slate-50 shadow-xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <h2
                  id="edit-sale-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  Edit Sale · {editingSale.invoiceNumber}
                </h2>
                <p className="text-xs text-slate-500">
                  Inventory stock and customer due balances recalculate
                  atomically upon saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSale(null)}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close edit modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <SaleFormPanel
                key={editingSale.id}
                shopId={shopId}
                userId={userId}
                currency={currency}
                products={products}
                categories={categories}
                customers={customers}
                editingSale={editingSale}
                onSaved={() => setEditingSale(null)}
                onCancelEdit={() => setEditingSale(null)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteSale && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !deleting && setConfirmDeleteSale(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-sale-modal-title"
        >
          <div
            className="w-full rounded-t-3xl bg-white p-5 shadow-xl sm:max-w-md sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="delete-sale-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  Delete {confirmDeleteSale.invoiceNumber}?
                </h3>
                <p className="text-xs text-slate-500">
                  This runs inside an atomic Firestore transaction.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5 text-xs text-slate-700">
              <p>
                • Sold quantities for{" "}
                <strong>{confirmDeleteSale.items.length}</strong> product(s)
                will be restored to inventory.
              </p>
              {confirmDeleteSale.customerId && (
                <p>
                  • Customer{" "}
                  <strong>{confirmDeleteSale.customerName}</strong> will have{" "}
                  {formatCurrency(confirmDeleteSale.totalRevenue, currency)}{" "}
                  reversed from total purchases and{" "}
                  {formatCurrency(confirmDeleteSale.dueAmount, currency)}{" "}
                  reversed from due balance.
                </p>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteSale(null)}
                disabled={deleting}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete &amp; Reverse
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
