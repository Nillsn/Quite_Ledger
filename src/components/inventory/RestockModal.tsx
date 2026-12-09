"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Loader2, PackageCheck, X } from "lucide-react";
import { toast } from "sonner";
import { getTodayISODate } from "@/lib/alerts";
import { restockProductTransaction } from "@/lib/inventory-service";
import { formatCurrency, formatDisplayDate } from "@/lib/utils";
import { AlertBadges } from "@/components/inventory/AlertBadges";
import type { Product } from "@/types";

interface RestockModalProps {
  product: Product | null;
  onClose: () => void;
  shopId: string;
  userId?: string;
  currency?: string;
}

export function RestockModal({
  product,
  onClose,
  shopId,
  userId,
  currency = "BDT",
}: RestockModalProps) {
  const initialSuggestedQty = product
    ? Math.max(1, (product.lowStockThreshold || 5) * 2 - product.quantity)
    : 10;

  const [incomingQuantity, setIncomingQuantity] = useState(
    String(initialSuggestedQty)
  );
  const [updatedCostPrice, setUpdatedCostPrice] = useState(
    product ? String(product.costPrice) : ""
  );
  const [updatedSellingPrice, setUpdatedSellingPrice] = useState("");
  const [newExpiryDate, setNewExpiryDate] = useState("");
  const [restockDate, setRestockDate] = useState(getTodayISODate());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const parsedIncoming = Math.max(0, Math.floor(Number(incomingQuantity) || 0));
  const parsedCost = Number(updatedCostPrice) || 0;
  const newStockLevel = product.quantity + parsedIncoming;
  const totalRestockCost = parsedIncoming * parsedCost;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const qty = Math.floor(Number(incomingQuantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Incoming quantity must be greater than 0.");
      return;
    }

    const cost = Number(updatedCostPrice);
    if (updatedCostPrice === "" || !Number.isFinite(cost) || cost < 0) {
      toast.error("Please enter a valid cost price (0 or greater).");
      return;
    }

    let selling: number | undefined;
    if (updatedSellingPrice.trim() !== "") {
      const parsedSelling = Number(updatedSellingPrice);
      if (!Number.isFinite(parsedSelling) || parsedSelling < 0) {
        toast.error("Updated selling price must be 0 or greater.");
        return;
      }
      selling = parsedSelling;
    }

    setSubmitting(true);
    try {
      const result = await restockProductTransaction(
        shopId,
        {
          productId: product.id,
          incomingQuantity: qty,
          updatedCostPrice: cost,
          updatedSellingPrice: selling,
          newExpiryDate: newExpiryDate.trim() || undefined,
          date: restockDate || getTodayISODate(),
        },
        userId
      );
      toast.success(
        `Restocked "${product.name}" (+${qty}). New stock: ${result.newQuantity}.`
      );
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to complete restock."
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
      aria-labelledby="restock-modal-title"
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
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <PackageCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="restock-modal-title"
                className="truncate text-base font-bold text-slate-900"
              >
                Restock: {product.name}
              </h2>
              <p className="text-xs text-slate-500">
                {product.categoryName || "Uncategorized"} · Threshold:{" "}
                {product.lowStockThreshold}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-5"
        >
          {/* Current Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Current Stock
              </p>
              <p className="mt-0.5 text-lg font-bold text-slate-900">
                {product.quantity} units
              </p>
            </div>
            <AlertBadges product={product} />
          </div>

          {/* Incoming Quantity & Restock Date */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="restock-quantity"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Incoming Quantity <span className="text-rose-500">*</span>
              </label>
              <input
                id="restock-quantity"
                type="number"
                step="1"
                min="1"
                value={incomingQuantity}
                onChange={(e) => setIncomingQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                autoFocus
                required
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="restock-date"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Restock Date
              </label>
              <input
                id="restock-date"
                type="date"
                value={restockDate}
                onChange={(e) => setRestockDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={submitting}
              />
            </div>
          </div>

          {/* Prices */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="restock-cost"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Updated Cost Price ({currency}){" "}
                <span className="text-rose-500">*</span>
              </label>
              <input
                id="restock-cost"
                type="number"
                step="0.01"
                min="0"
                value={updatedCostPrice}
                onChange={(e) => setUpdatedCostPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Pre-filled with current ({formatCurrency(product.costPrice, currency)})
              </p>
            </div>

            <div>
              <label
                htmlFor="restock-selling"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Updated Selling Price{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="restock-selling"
                type="number"
                step="0.01"
                min="0"
                value={updatedSellingPrice}
                onChange={(e) => setUpdatedSellingPrice(e.target.value)}
                placeholder={`Keep ${formatCurrency(product.sellingPrice, currency)}`}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={submitting}
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Leave blank to keep current selling price
              </p>
            </div>
          </div>

          {/* New Expiry Date */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="restock-expiry"
                className="text-xs font-semibold text-slate-700"
              >
                New Expiry Date{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              {newExpiryDate && (
                <button
                  type="button"
                  onClick={() => setNewExpiryDate("")}
                  className="text-[11px] font-medium text-rose-600 hover:text-rose-700"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              id="restock-expiry"
              type="date"
              value={newExpiryDate}
              onChange={(e) => setNewExpiryDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {product.expiryDate
                ? `Current expiry: ${formatDisplayDate(product.expiryDate)} (leave blank to keep)`
                : "Leave empty for non-perishable items"}
            </p>
          </div>

          {/* Transaction Preview */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-950">
            <div className="flex items-center gap-1.5 font-medium">
              <span>Stock:</span>
              <span className="font-semibold">{product.quantity}</span>
              <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
              <span className="font-bold text-emerald-700">
                {newStockLevel}
              </span>
            </div>
            <div>
              Total Cost:{" "}
              <strong className="text-emerald-900">
                {formatCurrency(totalRestockCost, currency)}
              </strong>
            </div>
          </div>

          {/* Actions */}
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
              disabled={submitting || parsedIncoming <= 0}
              className="ql-tap inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Restock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
