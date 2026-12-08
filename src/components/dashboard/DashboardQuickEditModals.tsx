"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Loader2,
  PackageCheck,
  PackagePlus,
  Plus,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AlertBadges } from "@/components/inventory/AlertBadges";
import {
  DUE_PAYMENT_METHOD_OPTIONS,
  toLocalCalendarDate,
  updateDuePaymentTransaction,
} from "@/lib/customerService";
import { updateStockHistoryEntryTransaction } from "@/lib/inventory-service";
import { cn, formatCurrency, roundMoney } from "@/lib/utils";
import type {
  Customer,
  DuePayment,
  DuePaymentMethod,
  Product,
  StockHistory,
} from "@/types";

interface AddStockLauncherModalProps {
  open: boolean;
  onClose: () => void;
  products: Product[];
  currency: string;
  onAddNewProduct: () => void;
  onSelectRestockProduct: (product: Product) => void;
}

export function AddStockLauncherModal({
  open,
  onClose,
  products,
  currency,
  onAddNewProduct,
  onSelectRestockProduct,
}: AddStockLauncherModalProps) {
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.categoryName || "").toLowerCase().includes(q)
        )
      : products;
    return [...list].sort((a, b) => a.quantity - b.quantity).slice(0, 30);
  }, [products, search]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-stock-launcher-title"
    >
      <div
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:max-w-lg sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <PackagePlus className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="add-stock-launcher-title"
                className="text-base font-bold text-slate-900"
              >
                Add Stock
              </h2>
              <p className="text-xs text-slate-500">
                Restock an existing item or create a new catalog product.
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

        <div className="space-y-4 overflow-y-auto p-5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddNewProduct();
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Plus className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Add New Product
                </p>
                <p className="text-xs text-slate-600">
                  Create a brand-new item with initial stock &amp; cost price
                </p>
              </div>
            </div>
          </button>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Or Restock Existing Product
              </span>
              <span className="text-[11px] text-slate-400">
                {products.length} items
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product by name or category..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                autoFocus
              />
            </div>

            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                {products.length === 0
                  ? "No products in inventory yet. Add your first product above."
                  : "No matching products found."}
              </div>
            ) : (
              <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-200/80">
                {filteredProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectRestockProduct(product);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {product.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{product.categoryName || "Uncategorized"}</span>
                        <span>·</span>
                        <span>
                          Cost {formatCurrency(product.costPrice, currency)}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <AlertBadges product={product} />
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        <PackageCheck className="h-3.5 w-3.5" />
                        {product.quantity}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface EditStockEntryModalProps {
  entry: StockHistory | null;
  onClose: () => void;
  shopId: string;
  currency: string;
}

export function EditStockEntryModal({
  entry,
  onClose,
  shopId,
  currency,
}: EditStockEntryModalProps) {
  const [quantityAdded, setQuantityAdded] = useState(
    entry ? String(entry.quantityAdded) : ""
  );
  const [costPrice, setCostPrice] = useState(
    entry ? String(entry.costPrice) : ""
  );
  const [date, setDate] = useState(entry?.date || "");
  const [expiryDate, setExpiryDate] = useState(entry?.expiryDate ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!entry) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [entry, onClose]);

  if (!entry) return null;

  const parsedQty = Math.max(0, Math.floor(Number(quantityAdded) || 0));
  const parsedCost = Math.max(0, Number(costPrice) || 0);
  const previewTotal = roundMoney(parsedQty * parsedCost);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.floor(Number(quantityAdded));
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Quantity added must be greater than 0.");
      return;
    }
    const cost = Number(costPrice);
    if (costPrice === "" || !Number.isFinite(cost) || cost < 0) {
      toast.error("Cost price must be 0 or greater.");
      return;
    }

    setSubmitting(true);
    try {
      await updateStockHistoryEntryTransaction(shopId, {
        historyId: entry.id,
        quantityAdded: qty,
        costPrice: cost,
        date,
        expiryDate: expiryDate.trim() || undefined,
        note: note.trim() || undefined,
      });
      toast.success(`Updated stock-in entry for "${entry.productName}".`);
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update stock entry."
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
      aria-labelledby="edit-stock-entry-title"
    >
      <div
        className="w-full overflow-hidden rounded-t-3xl bg-white shadow-xl sm:max-w-md sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <PackagePlus className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="edit-stock-entry-title"
                className="truncate text-base font-bold text-slate-900"
              >
                Edit Stock Entry · {entry.productName}
              </h2>
              <p className="text-xs capitalize text-slate-500">
                {entry.type} entry · Inventory adjusts atomically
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-stock-qty"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Quantity Added
              </label>
              <input
                id="edit-stock-qty"
                type="number"
                min="1"
                step="1"
                value={quantityAdded}
                onChange={(e) => setQuantityAdded(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="edit-stock-cost"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Unit Cost ({currency})
              </label>
              <input
                id="edit-stock-cost"
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-stock-date"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Entry Date
              </label>
              <input
                id="edit-stock-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="edit-stock-expiry"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Expiry Date (opt.)
              </label>
              <input
                id="edit-stock-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={submitting}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-stock-note"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Note (optional)
            </label>
            <input
              id="edit-stock-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Supplier or batch note"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs">
            <span className="text-slate-500">Updated Total Cost</span>
            <span className="font-bold text-slate-900">
              {formatCurrency(previewTotal, currency)}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface EditDuePaymentModalProps {
  payment: DuePayment | null;
  onClose: () => void;
  shopId: string;
  userId?: string;
  currency: string;
  customers: Customer[];
}

export function EditDuePaymentModal({
  payment,
  onClose,
  shopId,
  userId,
  currency,
  customers,
}: EditDuePaymentModalProps) {
  const [amount, setAmount] = useState(payment ? String(payment.amount) : "");
  const [paymentDate, setPaymentDate] = useState(
    payment ? toLocalCalendarDate(payment.paidAt) : ""
  );
  const [paymentMethod, setPaymentMethod] = useState<DuePaymentMethod>(
    payment?.paymentMethod ?? "cash"
  );
  const [note, setNote] = useState(payment?.note ?? "");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!payment) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [payment, onClose]);

  if (!payment) return null;

  const customer = customers.find((c) => c.id === payment.customerId);
  const maxEditable = roundMoney(
    (customer?.currentDue ?? 0) + payment.amount
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      toast.error("You must be signed in to edit a due payment.");
      return;
    }

    const numericAmount = roundMoney(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Amount must be greater than 0.");
      return;
    }
    if (numericAmount > maxEditable) {
      toast.error(
        `Amount cannot exceed ${formatCurrency(maxEditable, currency)}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await updateDuePaymentTransaction({
        shopId,
        paymentId: payment.id,
        amount: numericAmount,
        paymentDate,
        paymentMethod,
        note: note.trim() || undefined,
        userId,
      });
      toast.success("Updated due collection record.");
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update due payment."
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
      aria-labelledby="edit-due-payment-title"
    >
      <div
        className="w-full overflow-hidden rounded-t-3xl bg-white shadow-xl sm:max-w-md sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Banknote className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="edit-due-payment-title"
                className="truncate text-base font-bold text-slate-900"
              >
                Edit Due Collection
              </h2>
              <p className="truncate text-xs text-slate-500">
                {payment.customerName || customer?.name || "Customer"} · Max{" "}
                {formatCurrency(maxEditable, currency)}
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-due-amount"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Collected ({currency})
              </label>
              <input
                id="edit-due-amount"
                type="number"
                min="0.01"
                step="0.01"
                max={maxEditable}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="edit-due-date"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Payment Date
              </label>
              <input
                id="edit-due-date"
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Payment Method
            </span>
            <div className="grid grid-cols-2 gap-2">
              {DUE_PAYMENT_METHOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPaymentMethod(opt.value)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                    paymentMethod === opt.value
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                  disabled={submitting}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-due-note"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Note (optional)
            </label>
            <input
              id="edit-due-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Receipt reference or note"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
