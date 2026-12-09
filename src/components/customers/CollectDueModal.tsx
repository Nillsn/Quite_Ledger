"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Calendar,
  Check,
  Loader2,
  Search,
  User,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getTodayISODate } from "@/lib/alerts";
import {
  collectDueTransaction,
  DUE_PAYMENT_METHOD_OPTIONS,
  type CollectDueResult,
} from "@/lib/customerService";
import { cn, formatCurrency, roundMoney } from "@/lib/utils";
import type { Customer, DuePaymentMethod } from "@/types";

interface CollectDueModalProps {
  open: boolean;
  onClose: () => void;
  shopId: string;
  userId?: string;
  currency?: string;
  customers: Customer[];
  initialCustomerId?: string | null;
  lockCustomer?: boolean;
  onCollected?: (result: CollectDueResult) => void;
}

function CollectDueModalBody({
  onClose,
  shopId,
  userId,
  currency = "BDT",
  customers,
  initialCustomerId,
  lockCustomer = false,
  onCollected,
}: Omit<CollectDueModalProps, "open">) {
  const customersWithDue = useMemo(
    () =>
      customers
        .filter((c) => c.currentDue > 0)
        .sort((a, b) => b.currentDue - a.currentDue),
    [customers]
  );

  const resolvedInitialId = useMemo(() => {
    if (initialCustomerId) return initialCustomerId;
    if (customersWithDue.length === 1) return customersWithDue[0].id;
    return "";
  }, [initialCustomerId, customersWithDue]);

  const [selectedCustomerId, setSelectedCustomerId] =
    useState<string>(resolvedInitialId);
  const [customerSearch, setCustomerSearch] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(getTodayISODate());
  const [paymentMethod, setPaymentMethod] =
    useState<DuePaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const filteredDueCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customersWithDue;
    return customersWithDue.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q)
    );
  }, [customersWithDue, customerSearch]);

  const parsedAmount = roundMoney(Number(amount) || 0);
  const currentDue = roundMoney(selectedCustomer?.currentDue ?? 0);
  const isAmountValid =
    Boolean(selectedCustomer) &&
    currentDue > 0 &&
    Number.isFinite(Number(amount)) &&
    parsedAmount > 0 &&
    parsedAmount <= currentDue;
  const remainingAfter = selectedCustomer
    ? Math.max(0, roundMoney(currentDue - Math.max(0, parsedAmount)))
    : 0;

  const handleSelectCustomer = (cust: Customer) => {
    setSelectedCustomerId(cust.id);
    setAmount((prev) => (prev ? prev : String(cust.currentDue)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      toast.error("You must be signed in to record a due payment.");
      return;
    }
    if (!selectedCustomer) {
      toast.error("Please select a customer with an outstanding due.");
      return;
    }
    if (currentDue <= 0) {
      toast.error(`"${selectedCustomer.name}" has no outstanding due.`);
      return;
    }

    const numericAmount = roundMoney(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Amount collected must be greater than 0.");
      return;
    }
    if (numericAmount > currentDue) {
      toast.error(
        `Amount collected cannot exceed current due (${formatCurrency(currentDue, currency)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await collectDueTransaction({
        shopId,
        customerId: selectedCustomer.id,
        amount: numericAmount,
        paymentDate: paymentDate || getTodayISODate(),
        paymentMethod,
        note: note.trim() || undefined,
        userId,
      });

      toast.success(
        `Collected ${formatCurrency(numericAmount, currency)} from ${selectedCustomer.name}.`
      );
      onCollected?.(result);
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to collect due payment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="collect-due-modal-title"
    >
      <div
        className="animate-sheet-up flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-900/10 bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-slate-300/90" aria-hidden="true" />
        </div>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Banknote className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="collect-due-modal-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Collect Due Payment
              </h2>
              <p className="text-xs text-slate-500">
                Record payment and update customer balance atomically
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ql-tap flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
          {/* Customer Selection */}
          {lockCustomer && selectedCustomer ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-600 shadow-2xs">
                    <User className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {selectedCustomer.name}
                    </p>
                    {selectedCustomer.phone && (
                      <p className="truncate text-xs text-slate-500">
                        {selectedCustomer.phone}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium text-slate-500">
                    Current Due
                  </p>
                  <p
                    className={cn(
                      "text-sm font-bold",
                      currentDue > 0 ? "text-rose-600" : "text-emerald-600"
                    )}
                  >
                    {formatCurrency(currentDue, currency)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Customer <span className="text-rose-500">*</span>
                </label>
                <span className="text-[11px] text-slate-500">
                  {customersWithDue.length} with due
                </span>
              </div>

              {customersWithDue.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-900">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    All customers are settled! There are no outstanding due
                    balances right now.
                  </span>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search customer by name or phone..."
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      disabled={submitting}
                    />
                  </div>

                  <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/50 p-1.5">
                    {filteredDueCustomers.length === 0 ? (
                      <p className="py-3 text-center text-xs text-slate-500">
                        No matching customers with due balance.
                      </p>
                    ) : (
                      filteredDueCustomers.map((cust) => {
                        const isSelected = cust.id === selectedCustomerId;
                        return (
                          <button
                            key={cust.id}
                            type="button"
                            onClick={() => handleSelectCustomer(cust)}
                            disabled={submitting}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition",
                              isSelected
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "bg-white text-slate-800 hover:bg-emerald-50"
                            )}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold">
                                {cust.name}
                              </p>
                              <p
                                className={cn(
                                  "truncate text-[11px]",
                                  isSelected
                                    ? "text-emerald-100"
                                    : "text-slate-500"
                                )}
                              >
                                {cust.phone || "No phone"}
                              </p>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold",
                                isSelected
                                  ? "bg-white/20 text-white"
                                  : "bg-rose-50 text-rose-700"
                              )}
                            >
                              {formatCurrency(cust.currentDue, currency)}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Amount Collected */}
          {selectedCustomer && currentDue > 0 && (
            <>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="collect-due-amount"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Amount Collected ({currency}){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setAmount(String(currentDue))}
                    disabled={submitting}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    Pay Full ({formatCurrency(currentDue, currency)})
                  </button>
                </div>
                <input
                  id="collect-due-amount"
                  type="number"
                  min="0.01"
                  max={currentDue}
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`Max ${currentDue}`}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  required
                  disabled={submitting}
                />

                {amount !== "" && parsedAmount > currentDue && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rose-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    Amount cannot exceed current due of{" "}
                    {formatCurrency(currentDue, currency)}.
                  </p>
                )}

                {amount !== "" && parsedAmount <= 0 && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rose-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    Amount collected must be greater than 0.
                  </p>
                )}

                <div className="mt-2 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-500">
                    Remaining Due After Payment
                  </span>
                  <span
                    className={cn(
                      "font-bold",
                      remainingAfter === 0
                        ? "text-emerald-600"
                        : "text-slate-900"
                    )}
                  >
                    {formatCurrency(remainingAfter, currency)}
                  </span>
                </div>
              </div>

              {/* Payment Date & Method */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="collect-due-date"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Payment Date
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="collect-due-date"
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      max={getTodayISODate()}
                      className="w-full rounded-xl border border-slate-200 py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      required
                      disabled={submitting}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="collect-due-method"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Payment Method
                  </label>
                  <div className="relative">
                    <Wallet className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <select
                      id="collect-due-method"
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as DuePaymentMethod)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      disabled={submitting}
                    >
                      {DUE_PAYMENT_METHOD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Optional Note */}
              <div>
                <label
                  htmlFor="collect-due-note"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Note{" "}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="collect-due-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g., Paid in cash / bKash ref #4821"
                  maxLength={1000}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  disabled={submitting}
                />
              </div>
            </>
          )}

          {selectedCustomer && currentDue <= 0 && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
              <Check className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <strong>{selectedCustomer.name}</strong> has zero outstanding
                due.
              </span>
            </div>
          )}

          {/* Footer */}
          <div className="safe-area-bottom sticky bottom-0 -mx-5 -mb-5 flex items-center justify-end gap-2.5 border-t border-slate-100 bg-white/95 px-5 py-3.5 backdrop-blur-sm">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="ql-tap min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !isAmountValid}
              className="ql-tap inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Collection
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CollectDueModal(props: CollectDueModalProps) {
  if (!props.open) return null;

  return (
    <CollectDueModalBody
      key={`${props.initialCustomerId ?? "global"}-${props.lockCustomer ? "locked" : "open"}`}
      onClose={props.onClose}
      shopId={props.shopId}
      userId={props.userId}
      currency={props.currency}
      customers={props.customers}
      initialCustomerId={props.initialCustomerId}
      lockCustomer={props.lockCustomer}
      onCollected={props.onCollected}
    />
  );
}
