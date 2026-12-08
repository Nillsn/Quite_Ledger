"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  Check,
  Loader2,
  PackagePlus,
  PencilLine,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  getStartOfMonthISODate,
  getTodayISODate,
} from "@/lib/alerts";
import {
  CATEGORY_COLOR_PRESETS,
  addProductWithInitialStock,
  createCategory,
  updateProduct,
} from "@/lib/inventory-service";
import { cn, formatCurrency } from "@/lib/utils";
import type { Category, Product } from "@/types";

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  shopId: string;
  userId?: string;
  currency?: string;
  categories: Category[];
  editingProduct?: Product | null;
}

export function ProductFormModal({
  open,
  onClose,
  shopId,
  userId,
  currency = "BDT",
  categories,
  editingProduct = null,
}: ProductFormModalProps) {
  const isEditing = Boolean(editingProduct);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(DEFAULT_LOW_STOCK_THRESHOLD)
  );
  const [expiryDate, setExpiryDate] = useState("");
  const [stockEntryDate, setStockEntryDate] = useState(getTodayISODate());

  // Inline quick-add category state
  const [showInlineCategory, setShowInlineCategory] = useState(false);
  const [inlineCategoryName, setInlineCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editingProduct) {
      setName(editingProduct.name);
      setCategoryId(editingProduct.categoryId || "");
      setCostPrice(String(editingProduct.costPrice));
      setSellingPrice(String(editingProduct.sellingPrice));
      setQuantity(String(editingProduct.quantity));
      setLowStockThreshold(
        String(editingProduct.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)
      );
      setExpiryDate(editingProduct.expiryDate ?? "");
      setStockEntryDate(editingProduct.stockEntryDate || getTodayISODate());
    } else {
      setName("");
      setCategoryId(categories[0]?.id ?? "");
      setCostPrice("");
      setSellingPrice("");
      setQuantity("1");
      setLowStockThreshold(String(DEFAULT_LOW_STOCK_THRESHOLD));
      setExpiryDate("");
      setStockEntryDate(getTodayISODate());
    }

    setShowInlineCategory(false);
    setInlineCategoryName("");
  }, [open, editingProduct, categories.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const parsedCost = Number(costPrice) || 0;
  const parsedSelling = Number(sellingPrice) || 0;
  const parsedQty = Math.max(0, Math.floor(Number(quantity) || 0));
  const initialTotalCost = parsedQty * parsedCost;
  const unitMargin = parsedSelling - parsedCost;

  const handleQuickAddCategory = async () => {
    const trimmed = inlineCategoryName.trim();
    if (!trimmed) {
      toast.error("Enter a category name.");
      return;
    }
    const existing = categories.find(
      (c) => c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      setCategoryId(existing.id);
      setShowInlineCategory(false);
      setInlineCategoryName("");
      toast.info(`Selected existing category "${existing.name}".`);
      return;
    }

    setCreatingCategory(true);
    try {
      const created = await createCategory(shopId, {
        name: trimmed,
        color:
          CATEGORY_COLOR_PRESETS[
            categories.length % CATEGORY_COLOR_PRESETS.length
          ],
      });
      setCategoryId(created.id);
      setShowInlineCategory(false);
      setInlineCategoryName("");
      toast.success(`Category "${created.name}" added.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to add category."
      );
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Product name is required.");
      return;
    }

    const numericCost = Number(costPrice);
    if (costPrice === "" || !Number.isFinite(numericCost) || numericCost < 0) {
      toast.error("Please enter a valid cost price (0 or greater).");
      return;
    }

    const numericSelling = Number(sellingPrice);
    if (
      sellingPrice === "" ||
      !Number.isFinite(numericSelling) ||
      numericSelling < 0
    ) {
      toast.error("Please enter a valid selling price (0 or greater).");
      return;
    }

    const numericQty = Number(quantity);
    if (quantity === "" || !Number.isFinite(numericQty) || numericQty < 0) {
      toast.error("Please enter a valid stock quantity (0 or greater).");
      return;
    }

    const numericThreshold = Number(lowStockThreshold);
    if (
      lowStockThreshold === "" ||
      !Number.isFinite(numericThreshold) ||
      numericThreshold < 0
    ) {
      toast.error("Low stock threshold must be 0 or greater.");
      return;
    }

    const selectedCategory = categories.find((c) => c.id === categoryId);
    const resolvedCategoryId = selectedCategory ? selectedCategory.id : "";
    const resolvedCategoryName = selectedCategory
      ? selectedCategory.name
      : "Uncategorized";

    setSubmitting(true);
    try {
      const payload = {
        name: trimmedName,
        categoryId: resolvedCategoryId,
        categoryName: resolvedCategoryName,
        costPrice: numericCost,
        sellingPrice: numericSelling,
        quantity: Math.floor(numericQty),
        lowStockThreshold: Math.floor(numericThreshold),
        expiryDate: expiryDate.trim() || undefined,
        stockEntryDate: stockEntryDate || getTodayISODate(),
      };

      if (editingProduct) {
        await updateProduct(shopId, editingProduct.id, payload);
        toast.success(`Updated "${trimmedName}".`);
      } else {
        await addProductWithInitialStock(shopId, payload, userId);
        toast.success(`Added "${trimmedName}" and logged initial stock entry.`);
      }
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save product."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const todayISO = getTodayISODate();
  const monthStartISO = getStartOfMonthISODate();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:max-w-xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              {isEditing ? (
                <PencilLine className="h-4 w-4" />
              ) : (
                <PackagePlus className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2
                id="product-modal-title"
                className="text-base font-bold text-slate-900"
              >
                {isEditing ? "Edit Product Stock" : "Add Product Stock"}
              </h2>
              <p className="text-xs text-slate-500">
                {isEditing
                  ? "Update item pricing, quantity, alert threshold, or dates"
                  : "Creates product and records initial stock entry in history"}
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
          {/* Product Name */}
          <div>
            <label
              htmlFor="product-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Product Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="product-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Turmeric Powder 200g, Paracetamol 500mg, TetraBits"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              required
              disabled={submitting}
            />
          </div>

          {/* Category Selector + Inline Quick-Add */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="product-category"
                className="text-xs font-semibold text-slate-700"
              >
                Category
              </label>
              <button
                type="button"
                onClick={() => setShowInlineCategory((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                <Plus className="h-3.5 w-3.5" />
                {showInlineCategory ? "Cancel quick add" : "Quick add category"}
              </button>
            </div>

            <select
              id="product-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              disabled={submitting}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="">Uncategorized</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            {showInlineCategory && (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-2.5">
                <input
                  type="text"
                  value={inlineCategoryName}
                  onChange={(e) => setInlineCategoryName(e.target.value)}
                  placeholder="New category name..."
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                  disabled={creatingCategory}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleQuickAddCategory();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleQuickAddCategory()}
                  disabled={creatingCategory || !inlineCategoryName.trim()}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {creatingCategory ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  Create & Select
                </button>
              </div>
            )}
          </div>

          {/* Pricing Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="product-cost"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Cost Price / Buying ({currency}){" "}
                <span className="text-rose-500">*</span>
              </label>
              <input
                id="product-cost"
                type="number"
                step="0.01"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="product-selling"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Selling Price ({currency}){" "}
                <span className="text-rose-500">*</span>
              </label>
              <input
                id="product-selling"
                type="number"
                step="0.01"
                min="0"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
            </div>
          </div>

          {/* Quantity & Low Stock Threshold */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="product-quantity"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                {isEditing ? "Current Stock Quantity" : "Initial Stock Quantity"}{" "}
                <span className="text-rose-500">*</span>
              </label>
              <input
                id="product-quantity"
                type="number"
                step="1"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                required
                disabled={submitting}
              />
            </div>

            <div>
              <label
                htmlFor="product-threshold"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Low Stock Alert Threshold
              </label>
              <input
                id="product-threshold"
                type="number"
                step="1"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                placeholder="5"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={submitting}
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Warns when stock is at or below this number (default 5)
              </p>
            </div>
          </div>

          {/* Dates: Stock Entry Date & Optional Expiry Date */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="product-entry-date"
                  className="text-xs font-semibold text-slate-700"
                >
                  Stock Entry Date
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setStockEntryDate(monthStartISO)}
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition",
                      stockEntryDate === monthStartISO
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    )}
                  >
                    1st of Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockEntryDate(todayISO)}
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition",
                      stockEntryDate === todayISO
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    )}
                  >
                    Today
                  </button>
                </div>
              </div>
              <div className="relative">
                <input
                  id="product-entry-date"
                  type="date"
                  value={stockEntryDate}
                  onChange={(e) => setStockEntryDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  disabled={submitting}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Supports backdating (e.g., start of month)
              </p>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="product-expiry-date"
                  className="text-xs font-semibold text-slate-700"
                >
                  Expiry Date{" "}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                {expiryDate && (
                  <button
                    type="button"
                    onClick={() => setExpiryDate("")}
                    className="text-[11px] font-medium text-rose-600 hover:text-rose-700"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                id="product-expiry-date"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={submitting}
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Leave empty for non-perishable items
              </p>
            </div>
          </div>

          {/* Live Financial Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <Calendar className="h-4 w-4 text-slate-400" />
              <span>
                Unit margin:{" "}
                <strong
                  className={
                    unitMargin >= 0 ? "text-emerald-700" : "text-rose-600"
                  }
                >
                  {formatCurrency(unitMargin, currency)}
                </strong>
              </span>
            </div>
            {!isEditing && (
              <div className="text-slate-600">
                Initial stock cost:{" "}
                <strong className="text-slate-900">
                  {formatCurrency(initialTotalCost, currency)}
                </strong>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Save Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
