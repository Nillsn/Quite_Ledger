"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { getStartOfMonthISODate, getTodayISODate } from "@/lib/alerts";
import { safeRecordAuditLog } from "@/lib/audit-service";
import { buildCustomerLedger } from "@/lib/customerService";
import { exportLedgerCsv, exportLedgerPdf } from "@/lib/ledgerExport";
import { cn, formatCurrency, formatDisplayDate } from "@/lib/utils";
import type { Customer, DuePayment, Sale, Shop } from "@/types";

interface CustomerLedgerStatementProps {
  shop: Shop;
  customer: Customer;
  sales: Sale[];
  duePayments: DuePayment[];
}

export function CustomerLedgerStatement({
  shop,
  customer,
  sales,
  duePayments,
}: CustomerLedgerStatementProps) {
  const { user, member, role, hasPermission } = useAuth();
  const canExportReports = hasPermission("canExportReports");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const currency = shop.currency || "BDT";

  const ledger = useMemo(
    () =>
      buildCustomerLedger({
        sales,
        duePayments,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
    [sales, duePayments, startDate, endDate]
  );

  const handleExportCsv = async () => {
    if (!canExportReports) {
      toast.error("Your role does not have permission to export reports.");
      return;
    }
    setExportingCsv(true);
    try {
      const result = await exportLedgerCsv({
        shop,
        customer,
        ledger,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      if (!result.cancelled) {
        if (user) {
          safeRecordAuditLog({
            shopId: shop.id,
            action: "data.exported",
            actorUid: user.uid,
            actorName: member?.displayName || user.displayName || user.email || "Admin",
            actorRole: role,
            targetId: customer.id,
            targetLabel: result.filename,
            summary: `Exported customer ledger CSV for ${customer.name}.`,
            metadata: {
              format: "csv",
              customerName: customer.name,
              rowCount: ledger.rows.length,
            },
          });
        }
        toast.success(
          result.platform === "native"
            ? "Ledger CSV ready to save or share."
            : "Ledger CSV downloaded."
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to export CSV."
      );
    } finally {
      setExportingCsv(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!canExportReports) {
      toast.error("Your role does not have permission to export reports.");
      return;
    }
    setExportingPdf(true);
    try {
      const result = await exportLedgerPdf({
        shop,
        customer,
        ledger,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      if (!result.cancelled) {
        if (user) {
          safeRecordAuditLog({
            shopId: shop.id,
            action: "data.exported",
            actorUid: user.uid,
            actorName: member?.displayName || user.displayName || user.email || "Admin",
            actorRole: role,
            targetId: customer.id,
            targetLabel: result.filename,
            summary: `Exported customer PDF statement for ${customer.name}.`,
            metadata: {
              format: "pdf",
              customerName: customer.name,
              rowCount: ledger.rows.length,
            },
          });
        }
        toast.success(
          result.platform === "native"
            ? "PDF statement ready to save or share."
            : "PDF statement downloaded."
        );
      }
    } catch (err) {
      console.error("PDF generation failed:", err);
      toast.error(
        err instanceof Error ? err.message : "Failed to generate PDF statement."
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const applyThisMonth = () => {
    setStartDate(getStartOfMonthISODate());
    setEndDate(getTodayISODate());
  };

  const clearDates = () => {
    setStartDate("");
    setEndDate("");
  };

  return (
    <div className="space-y-4">
      {/* Date Filters & Export Toolbar */}
      <div className="ql-card flex flex-col gap-4 rounded-3xl p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
          <div>
            <label
              htmlFor="ledger-start-date"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Start Date
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="ledger-start-date"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ledger-end-date"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              End Date
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="ledger-end-date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
            <button
              type="button"
              onClick={applyThisMonth}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              This Month
            </button>
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={clearDates}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv || !canExportReports}
            title={!canExportReports ? "Export permission disabled" : undefined}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
          >
            {exportingCsv ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            )}
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={exportingPdf || !canExportReports}
            title={!canExportReports ? "Export permission disabled" : undefined}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
          >
            {exportingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Download PDF Statement
          </button>
        </div>
      </div>

      {/* Period Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="ql-card rounded-2xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Opening Balance
          </p>
          <p className="tabular-nums mt-1.5 font-display text-base font-extrabold text-slate-900">
            {formatCurrency(ledger.openingBalance, currency)}
          </p>
        </div>
        <div className="ql-card rounded-2xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Period Billed (Debit)
          </p>
          <p className="tabular-nums mt-1.5 font-display text-base font-extrabold text-slate-900">
            {formatCurrency(ledger.periodDebit, currency)}
          </p>
        </div>
        <div className="ql-card rounded-2xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Period Paid (Credit)
          </p>
          <p className="tabular-nums mt-1.5 font-display text-base font-extrabold text-emerald-700">
            {formatCurrency(ledger.periodCredit, currency)}
          </p>
        </div>
        <div className="ql-card rounded-2xl p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Closing Balance
          </p>
          <p
            className={cn(
              "tabular-nums mt-1.5 font-display text-base font-extrabold",
              ledger.closingBalance > 0 ? "text-rose-600" : "text-emerald-600"
            )}
          >
            {formatCurrency(ledger.closingBalance, currency)}
          </p>
        </div>
      </div>

      {/* Accounting Ledger Table */}
      <div className="ql-card overflow-hidden rounded-3xl">
        {ledger.rows.length === 0 && !ledger.hasOpeningBalance ? (
          <div className="p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No ledger entries in this date range
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Adjust or reset the date filter to view all billing and payment
              transactions.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Particulars / Items</th>
                  <th className="px-4 py-3.5 text-right">Debit (Billed)</th>
                  <th className="px-4 py-3.5 text-right">Credit (Paid)</th>
                  <th className="px-4 py-3.5 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.hasOpeningBalance && (
                  <tr className="bg-slate-50/60 italic text-slate-600">
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      {startDate ? formatDisplayDate(startDate) : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      Opening Balance (prior to {formatDisplayDate(startDate)})
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                      —
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                      —
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-bold text-slate-900">
                      {formatCurrency(ledger.openingBalance, currency)}
                    </td>
                  </tr>
                )}

                {ledger.rows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-600">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="max-w-md px-4 py-3 text-xs text-slate-800">
                      <span
                        className={cn(
                          "mr-2 inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                          row.kind === "sale"
                            ? "bg-blue-50 text-blue-700"
                            : "bg-emerald-50 text-emerald-700"
                        )}
                      >
                        {row.kind === "sale" ? "Bill" : "Payment"}
                      </span>
                      <span className="leading-relaxed">{row.particulars}</span>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-slate-900">
                      {row.debit > 0
                        ? formatCurrency(row.debit, currency)
                        : "—"}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-emerald-700">
                      {row.credit > 0
                        ? formatCurrency(row.credit, currency)
                        : "—"}
                    </td>
                    <td
                      className={cn(
                        "tabular-nums whitespace-nowrap px-4 py-3 text-right text-xs font-bold",
                        row.runningBalance > 0
                          ? "text-rose-600"
                          : "text-emerald-600"
                      )}
                    >
                      {formatCurrency(row.runningBalance, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <td className="px-4 py-3.5 text-xs" colSpan={2}>
                    Period Totals / Closing Balance
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right text-xs">
                    {formatCurrency(ledger.periodDebit, currency)}
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right text-xs text-emerald-700">
                    {formatCurrency(ledger.periodCredit, currency)}
                  </td>
                  <td
                    className={cn(
                      "tabular-nums whitespace-nowrap px-4 py-3.5 text-right text-xs",
                      ledger.closingBalance > 0
                        ? "text-rose-600"
                        : "text-emerald-600"
                    )}
                  >
                    {formatCurrency(ledger.closingBalance, currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
