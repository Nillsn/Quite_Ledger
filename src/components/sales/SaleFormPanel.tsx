"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Package,
  Plus,
  ReceiptText,
  Search,
  ShoppingCart,
  Trash2,
  User,
  UserPlus,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { getTodayISODate } from "@/lib/alerts";
import { safeRecordAuditLog } from "@/lib/audit-service";
import {
  PAYMENT_METHOD_OPTIONS,
  WALK_IN_CUSTOMER_NAME,
  calculateSaleTotals,
  createSaleTransaction,
  updateSaleTransaction,
} from "@/lib/salesService";
import { cn, formatCurrency, roundMoney } from "@/lib/utils";
import { QuickCustomerModal } from "@/components/sales/QuickCustomerModal";
import type {
  Category,
  Customer,
  PaymentMethod,
  Product,
  Sale,
} from "@/types";

interface CartLine {
  productId: string;
  productName: string;
  unit?: string;
  quantityInput: string;
  sellingPriceInput: string;
  costPriceAtSale: number;
}

interface SaleFormPanelProps {
  shopId: string;
  userId: string;
  userDisplayName?: string;
  currency: string;
  products: Product[];
  categories: Category[];
  customers: Customer[];
  editingSale?: Sale | null;
  onSaved?: (sale: Sale) => void;
  onCancelEdit?: () => void;
}

function buildInitialCart(editingSale?: Sale | null): CartLine[] {
  if (!editingSale) return [];
  return editingSale.items.map((item) => ({
    productId: item.productId,
    productName: item.productName,
    ...(item.unit ? { unit: item.unit } : {}),
    quantityInput: String(item.quantity),
    sellingPriceInput: String(item.sellingPriceAtSale),
    costPriceAtSale: item.costPriceAtSale,
  }));
}

export function SaleFormPanel({
  shopId,
  userId,
  userDisplayName,
  currency,
  products,
  categories,
  customers,
  editingSale = null,
  onSaved,
  onCancelEdit,
}: SaleFormPanelProps) {
  const { hasPermission, member, role } = useAuth();
  const isEditing = Boolean(editingSale);
  const canCreateSales = hasPermission("canCreateSales");
  const canEditSales = hasPermission("canEditSales");
  const canManageCustomers = hasPermission("canManageCustomers");
  const canPerformSaleAction = isEditing ? canEditSales : canCreateSales;

  const [cart, setCart] = useState<CartLine[]>(() =>
    buildInitialCart(editingSale)
  );
  const [saleDate, setSaleDate] = useState<string>(
    editingSale?.saleDate || getTodayISODate()
  );
  const [customerMode, setCustomerMode] = useState<"walk_in" | "customer">(
    editingSale && editingSale.customerId ? "customer" : "walk_in"
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    editingSale?.customerId ?? ""
  );
  const [customerSearch, setCustomerSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    editingSale?.paymentMethod ?? "cash"
  );
  const [paidAmountInput, setPaidAmountInput] = useState<string>(
    editingSale ? String(editingSale.paidAmount) : "0"
  );
  const [isPaidCustom, setIsPaidCustom] = useState<boolean>(
    editingSale ? editingSale.paidAmount !== editingSale.totalRevenue : false
  );
  const [notes, setNotes] = useState<string>(editingSale?.notes ?? "");

  // Product picker filters
  const [productSearch, setProductSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");

  // Quick customer modal
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Map original quantities from editingSale so editing allows up to (currentStock + originalSaleQty)
  const originalQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    if (!editingSale) return map;
    for (const item of editingSale.items) {
      map.set(
        item.productId,
        roundMoney((map.get(item.productId) ?? 0) + item.quantity)
      );
    }
    return map;
  }, [editingSale]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const getMaxAvailableForProduct = (productId: string): number => {
    const current = Math.max(0, productById.get(productId)?.quantity ?? 0);
    const original = originalQtyByProduct.get(productId) ?? 0;
    return roundMoney(current + original);
  };

  const cartQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      const qty = Number(line.quantityInput);
      if (Number.isFinite(qty) && qty > 0) {
        map.set(line.productId, roundMoney((map.get(line.productId) ?? 0) + qty));
      }
    }
    return map;
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products
      .filter((p) => {
        if (
          selectedCategoryId !== "all" &&
          p.categoryId !== selectedCategoryId
        ) {
          return false;
        }
        if (q) {
          const matchName = p.name.toLowerCase().includes(q);
          const matchCat = (p.categoryName || "").toLowerCase().includes(q);
          const matchSku = (p.sku || "").toLowerCase().includes(q);
          const matchBarcode = (p.barcode || "").toLowerCase().includes(q);
          if (!matchName && !matchCat && !matchSku && !matchBarcode) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const availA = getMaxAvailableForProduct(a.id) > 0 ? 1 : 0;
        const availB = getMaxAvailableForProduct(b.id) > 0 ? 1 : 0;
        if (availB !== availA) return availB - availA;
        return a.name.localeCompare(b.name);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, productSearch, selectedCategoryId, originalQtyByProduct]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const activeCustomer = useMemo(() => {
    if (customerMode !== "customer" || !selectedCustomerId) return null;
    return customers.find((c) => c.id === selectedCustomerId) ?? null;
  }, [customerMode, selectedCustomerId, customers]);

  // Compute totals live
  const computedLines = useMemo(() => {
    return cart.map((line) => {
      const parsedQty = Number(line.quantityInput);
      const safeQty =
        Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
      const parsedPrice = Number(line.sellingPriceInput);
      const safePrice =
        line.sellingPriceInput !== "" &&
        Number.isFinite(parsedPrice) &&
        parsedPrice >= 0
          ? roundMoney(parsedPrice)
          : 0;
      const maxAvailable = getMaxAvailableForProduct(line.productId);
      const productMissing = !productById.has(line.productId);

      let lineError: string | null = null;
      if (productMissing) {
        lineError = "Product removed from inventory";
      } else if (line.quantityInput === "" || !Number.isFinite(parsedQty) || parsedQty <= 0) {
        lineError = "Enter quantity > 0";
      } else if (parsedQty > maxAvailable) {
        lineError = `Exceeds available stock (max ${maxAvailable})`;
      } else if (
        line.sellingPriceInput === "" ||
        !Number.isFinite(parsedPrice) ||
        parsedPrice < 0
      ) {
        lineError = "Enter valid price (>= 0)";
      }

      return {
        ...line,
        qty: safeQty,
        sellingPriceAtSale: safePrice,
        subtotal: roundMoney(safeQty * safePrice),
        maxAvailable,
        lineError,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, productById, originalQtyByProduct]);

  const grandTotal = useMemo(() => {
    return roundMoney(
      computedLines.reduce((sum, item) => sum + item.subtotal, 0)
    );
  }, [computedLines]);

  // Effective paid amount: defaults to full grandTotal unless custom edited
  const effectivePaidInput = isPaidCustom
    ? paidAmountInput
    : String(grandTotal);
  const parsedPaidAmount = Number(effectivePaidInput);
  const safePaidAmount =
    effectivePaidInput !== "" &&
    Number.isFinite(parsedPaidAmount) &&
    parsedPaidAmount >= 0
      ? roundMoney(parsedPaidAmount)
      : 0;

  const totals = useMemo(() => {
    return calculateSaleTotals(
      computedLines.map((item) => ({
        quantity: item.qty,
        costPriceAtSale: item.costPriceAtSale,
        sellingPriceAtSale: item.sellingPriceAtSale,
      })),
      safePaidAmount
    );
  }, [computedLines, safePaidAmount]);

  const hasLineErrors = computedLines.some((item) => Boolean(item.lineError));
  const isPaidInvalid =
    effectivePaidInput === "" ||
    !Number.isFinite(parsedPaidAmount) ||
    parsedPaidAmount < 0 ||
    roundMoney(parsedPaidAmount) > grandTotal;
  const isDueWalkInViolation =
    totals.dueAmount > 0 && customerMode === "walk_in";
  const isMissingCustomerSelection =
    customerMode === "customer" && !activeCustomer;

  const canSubmit =
    !submitting &&
    canPerformSaleAction &&
    cart.length > 0 &&
    !hasLineErrors &&
    !isPaidInvalid &&
    !isDueWalkInViolation &&
    !isMissingCustomerSelection;

  const handleAddProduct = (product: Product) => {
    const maxAvail = getMaxAvailableForProduct(product.id);
    if (maxAvail <= 0) {
      toast.error(`"${product.name}" is out of stock.`);
      return;
    }

    const existingIdx = cart.findIndex((c) => c.productId === product.id);
    if (existingIdx >= 0) {
      const currentQty = Number(cart[existingIdx].quantityInput) || 0;
      if (currentQty + 1 > maxAvail) {
        toast.error(
          `Cannot add more "${product.name}". Only ${maxAvail} available in stock.`
        );
        return;
      }
      setCart((prev) =>
        prev.map((item, idx) =>
          idx === existingIdx
            ? { ...item, quantityInput: String(roundMoney(currentQty + 1)) }
            : item
        )
      );
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        productId: product.id,
        productName: product.name,
        ...(product.unit ? { unit: product.unit } : {}),
        quantityInput: "1",
        sellingPriceInput: String(product.sellingPrice),
        costPriceAtSale: roundMoney(product.costPrice),
      },
    ]);
  };

  const handleUpdateLineQty = (productId: string, nextValue: string) => {
    setCart((prev) =>
      prev.map((line) =>
        line.productId === productId
          ? { ...line, quantityInput: nextValue }
          : line
      )
    );
  };

  const handleStepLineQty = (productId: string, delta: number) => {
    const line = cart.find((c) => c.productId === productId);
    if (!line) return;
    const maxAvail = getMaxAvailableForProduct(productId);
    const current = Number(line.quantityInput) || 0;
    const next = Math.max(0, roundMoney(current + delta));
    if (next <= 0) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      return;
    }
    if (next > maxAvail) {
      toast.error(`Only ${maxAvail} available for "${line.productName}".`);
      return;
    }
    handleUpdateLineQty(productId, String(next));
  };

  const handleUpdateLinePrice = (productId: string, nextValue: string) => {
    setCart((prev) =>
      prev.map((line) =>
        line.productId === productId
          ? { ...line, sellingPriceInput: nextValue }
          : line
      )
    );
  };

  const handleRemoveLine = (productId: string) => {
    setCart((prev) => prev.filter((line) => line.productId !== productId));
  };

  const handlePaidChange = (val: string) => {
    setIsPaidCustom(true);
    setPaidAmountInput(val);
  };

  const handleResetToFullPayment = () => {
    setIsPaidCustom(false);
    setPaidAmountInput(String(grandTotal));
    if (paymentMethod === "credit") {
      setPaymentMethod("cash");
    }
  };

  const handleSetAllDue = () => {
    if (customerMode === "walk_in") {
      setCustomerMode("customer");
    }
    setIsPaidCustom(true);
    setPaidAmountInput("0");
    setPaymentMethod("credit");
  };

  const resetPosAfterCreate = () => {
    setCart([]);
    setSaleDate(getTodayISODate());
    setCustomerMode("walk_in");
    setSelectedCustomerId("");
    setCustomerSearch("");
    setPaymentMethod("cash");
    setIsPaidCustom(false);
    setPaidAmountInput("0");
    setNotes("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!canPerformSaleAction) {
      toast.error(
        isEditing
          ? "Your role does not have permission to edit sales."
          : "Your role does not have permission to create sales."
      );
      return;
    }

    if (cart.length === 0) {
      toast.error("Add at least one product to record a sale.");
      return;
    }
    if (hasLineErrors) {
      toast.error("Please fix item quantity or price errors before saving.");
      return;
    }
    if (isPaidInvalid) {
      toast.error("Paid amount must be between 0 and the Grand Total.");
      return;
    }
    if (isMissingCustomerSelection) {
      toast.error("Select a customer or switch to Walk-in Customer.");
      return;
    }
    if (isDueWalkInViolation) {
      toast.error(
        "Due balance requires a linked customer. Walk-in customers must pay in full."
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        saleDate: saleDate || getTodayISODate(),
        customerId:
          customerMode === "customer" && activeCustomer
            ? activeCustomer.id
            : undefined,
        items: computedLines.map((line) => ({
          productId: line.productId,
          quantity: line.qty,
          sellingPriceAtSale: line.sellingPriceAtSale,
        })),
        paidAmount: totals.paidAmount,
        paymentMethod,
        notes: notes.trim() || undefined,
      };

      if (editingSale) {
        const updated = await updateSaleTransaction({
          shopId,
          saleId: editingSale.id,
          userId,
          input: payload,
        });
        safeRecordAuditLog({
          shopId,
          action: "sale.edited",
          actorUid: userId,
          actorName: member?.displayName || userDisplayName || "Admin",
          actorRole: role,
          targetId: updated.id,
          targetLabel: updated.invoiceNumber,
          summary: `Edited sale ${updated.invoiceNumber} (${formatCurrency(editingSale.totalRevenue, currency)} -> ${formatCurrency(updated.totalRevenue, currency)}).`,
          metadata: {
            invoiceNumber: updated.invoiceNumber,
            previousTotal: editingSale.totalRevenue,
            newTotal: updated.totalRevenue,
            previousDue: editingSale.dueAmount,
            newDue: updated.dueAmount,
          },
        });
        toast.success(`Sale ${updated.invoiceNumber} updated.`);
        onSaved?.(updated);
      } else {
        const created = await createSaleTransaction({
          shopId,
          userId,
          userDisplayName,
          input: payload,
        });
        toast.success(
          `Sale ${created.invoiceNumber} recorded (${formatCurrency(created.totalRevenue, currency)}).`
        );
        resetPosAfterCreate();
        onSaved?.(created);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save sale."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const todayISO = getTodayISODate();

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start"
      >
        {/* LEFT / TOP: Product Catalog Picker */}
        <section className="ql-card space-y-3.5 rounded-3xl p-4 sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/60">
                <Package className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Select Products
                </h2>
                <p className="text-xs text-slate-500">
                  Tap an item to add to bill · Live stock checked
                </p>
              </div>
            </div>
            <span className="tabular-nums rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              {products.filter((p) => getMaxAvailableForProduct(p.id) > 0).length}{" "}
              in stock
            </span>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Search products by name, category, SKU..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          {/* Horizontal Scrollable Category Pills */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 select-none">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={cn(
                "ql-tap min-h-[36px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
                selectedCategoryId === "all"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
              )}
            >
              All ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={cn(
                  "ql-tap min-h-[36px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
                  selectedCategoryId === cat.id
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Product Grid */}
          {products.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No inventory products found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Add products in Inventory first before creating a sale.
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center text-sm text-slate-500">
              No products match &ldquo;{productSearch}&rdquo;.
            </div>
          ) : (
            <div className="grid max-h-[420px] grid-cols-1 gap-2.5 overflow-y-auto pr-0.5 sm:grid-cols-2 lg:max-h-[560px]">
              {filteredProducts.map((product) => {
                const maxAvail = getMaxAvailableForProduct(product.id);
                const inCartQty = cartQtyByProduct.get(product.id) ?? 0;
                const remainingAfterCart = roundMoney(maxAvail - inCartQty);
                const isOut = maxAvail <= 0;
                const isAtLimit = !isOut && remainingAfterCart <= 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isOut}
                    onClick={() => handleAddProduct(product)}
                    className={cn(
                      "group relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.99]",
                      isOut
                        ? "cursor-not-allowed border-slate-200 bg-slate-50/70 opacity-60"
                        : inCartQty > 0
                          ? "border-emerald-400 bg-emerald-50/40 shadow-xs"
                          : "border-slate-200/90 bg-white hover:border-emerald-300 hover:shadow-xs"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {product.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">
                          {product.categoryName || "Uncategorized"}
                        </p>
                      </div>
                      {inCartQty > 0 && (
                        <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                          {inCartQty} in bill
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="tabular-nums font-display text-sm font-extrabold text-emerald-700">
                        {formatCurrency(product.sellingPrice, currency)}
                      </span>
                      <span
                        className={cn(
                          "tabular-nums rounded-lg px-2 py-0.5 text-[11px] font-semibold",
                          isOut
                            ? "bg-rose-100 text-rose-700"
                            : isAtLimit
                              ? "bg-amber-100 text-amber-800"
                              : remainingAfterCart <= product.lowStockThreshold
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-700"
                        )}
                      >
                        {isOut
                          ? "Out of Stock"
                          : isAtLimit
                            ? `Max (${maxAvail})`
                            : `${remainingAfterCart} left`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT / BOTTOM: Bill Cart + Customer + Payment */}
        <section className="ql-card space-y-4 rounded-3xl p-4 sm:p-5 lg:sticky lg:top-20 lg:col-span-5">
          {/* Bill Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <ShoppingCart className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {isEditing
                    ? `Edit ${editingSale?.invoiceNumber}`
                    : "Current Bill"}
                </h2>
                <p className="text-xs text-slate-500">
                  {cart.length} {cart.length === 1 ? "item" : "items"} selected
                </p>
              </div>
            </div>

            {cart.length > 0 && !isEditing && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700"
              >
                Clear bill
              </button>
            )}
          </div>

          {/* Cart Items */}
          {cart.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center">
              <ReceiptText className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-xs font-semibold text-slate-600">
                Your bill is empty
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Tap products on the left to add them to this sale.
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-0.5">
              {computedLines.map((line) => (
                <div
                  key={line.productId}
                  className={cn(
                    "rounded-2xl border p-3",
                    line.lineError
                      ? "border-rose-300 bg-rose-50/50"
                      : "border-slate-200/80 bg-slate-50/60"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                        {line.productName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Available stock: {line.maxAvailable} · Cost:{" "}
                        {formatCurrency(line.costPriceAtSale, currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line.productId)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Remove ${line.productName}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2.5 grid grid-cols-12 items-center gap-2">
                    {/* Quantity Stepper */}
                    <div className="col-span-5 flex items-center rounded-xl border border-slate-200 bg-white">
                      <button
                        type="button"
                        onClick={() => handleStepLineQty(line.productId, -1)}
                        className="flex h-8 w-8 items-center justify-center text-slate-500 hover:text-slate-900"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        max={Math.max(1, line.maxAvailable)}
                        value={line.quantityInput}
                        onChange={(e) =>
                          handleUpdateLineQty(line.productId, e.target.value)
                        }
                        aria-label={`Quantity for ${line.productName}`}
                        className="w-full min-w-0 bg-transparent text-center text-xs font-bold text-slate-900 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleStepLineQty(line.productId, 1)}
                        disabled={line.qty >= line.maxAvailable}
                        className="flex h-8 w-8 items-center justify-center text-slate-500 hover:text-slate-900 disabled:opacity-30"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Unit Price */}
                    <div className="col-span-4">
                      <div className="relative">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.sellingPriceInput}
                          onChange={(e) =>
                            handleUpdateLinePrice(
                              line.productId,
                              e.target.value
                            )
                          }
                          aria-label={`Unit price for ${line.productName}`}
                          className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-right text-xs font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Line Subtotal */}
                    <div className="col-span-3 text-right">
                      <p className="text-xs font-bold text-slate-900">
                        {formatCurrency(line.subtotal, currency)}
                      </p>
                    </div>
                  </div>

                  {line.lineError && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      {line.lineError}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Sale Date */}
          <div className="border-t border-slate-100 pt-3">
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="sale-date-input"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Sale Date
              </label>
              <button
                type="button"
                onClick={() => setSaleDate(todayISO)}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[11px] font-semibold transition",
                  saleDate === todayISO
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                )}
              >
                Today
              </button>
            </div>
            <input
              id="sale-date-input"
              type="date"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              disabled={submitting}
            />
          </div>

          {/* Customer Selector */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <User className="h-3.5 w-3.5 text-slate-400" />
                Customer
              </span>
              {canManageCustomers && (
                <button
                  type="button"
                  onClick={() => setQuickCustomerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  New Customer
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setCustomerMode("walk_in");
                  setSelectedCustomerId("");
                }}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  customerMode === "walk_in"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                {WALK_IN_CUSTOMER_NAME}
              </button>
              <button
                type="button"
                onClick={() => setCustomerMode("customer")}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  customerMode === "customer"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                Saved Customer ({customers.length})
              </button>
            </div>

            {customerMode === "customer" && (
              <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                {customers.length > 4 && (
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Filter customers by name or phone..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                  />
                )}
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  aria-label="Select customer"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="">-- Choose a customer --</option>
                  {filteredCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.phone ? ` (${c.phone})` : ""}
                      {c.currentDue > 0
                        ? ` · Due: ${formatCurrency(c.currentDue, currency)}`
                        : ""}
                    </option>
                  ))}
                </select>

                {activeCustomer && (
                  <div className="flex items-center justify-between px-1 text-[11px] text-slate-600">
                    <span>
                      Total Purchased:{" "}
                      <strong>
                        {formatCurrency(activeCustomer.totalPurchased, currency)}
                      </strong>
                    </span>
                    <span>
                      Current Due:{" "}
                      <strong
                        className={
                          activeCustomer.currentDue > 0
                            ? "text-rose-600"
                            : "text-emerald-700"
                        }
                      >
                        {formatCurrency(activeCustomer.currentDue, currency)}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Payment Section */}
          <div className="space-y-3 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Wallet className="h-3.5 w-3.5 text-slate-400" />
                Payment &amp; Due
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetToFullPayment}
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[11px] font-semibold transition",
                    !isPaidCustom || safePaidAmount === grandTotal
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  )}
                >
                  Full
                </button>
                <button
                  type="button"
                  onClick={handleSetAllDue}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-200"
                >
                  All Due (0)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="paid-amount-input"
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Paid Amount ({currency})
                </label>
                <input
                  id="paid-amount-input"
                  type="number"
                  step="0.01"
                  min="0"
                  max={grandTotal}
                  value={effectivePaidInput}
                  onChange={(e) => handlePaidChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  disabled={submitting}
                />
              </div>

              <div>
                <label
                  htmlFor="payment-method-select"
                  className="mb-1 block text-[11px] font-semibold text-slate-600"
                >
                  Payment Method
                </label>
                <div className="relative">
                  <CreditCard className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <select
                    id="payment-method-select"
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as PaymentMethod)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    disabled={submitting}
                  >
                    {PAYMENT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {isPaidInvalid && cart.length > 0 && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Paid amount must be between 0 and{" "}
                {formatCurrency(grandTotal, currency)}.
              </p>
            )}

            {/* Walk-in Due Validation Alert */}
            {isDueWalkInViolation && (
              <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <p className="font-semibold">
                    Walk-in customers cannot have a due balance (
                    {formatCurrency(totals.dueAmount, currency)} due). Link a
                    customer profile or pay the full amount.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pl-6">
                  <button
                    type="button"
                    onClick={() => setCustomerMode("customer")}
                    className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-xs hover:bg-slate-100"
                  >
                    Select Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickCustomerOpen(true)}
                    className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-xs hover:bg-emerald-50"
                  >
                    + Quick Create
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToFullPayment}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                  >
                    Pay Full
                  </button>
                </div>
              </div>
            )}

            {/* Optional Notes */}
            <div>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional invoice note..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                disabled={submitting}
              />
            </div>
          </div>

          {/* Totals Breakdown */}
          <div className="space-y-2 rounded-2xl border border-slate-900/10 bg-[#0f172a] p-4 text-xs text-slate-300 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Grand Total</span>
              <span className="tabular-nums font-display text-lg font-extrabold text-white">
                {formatCurrency(totals.totalRevenue, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Paid Amount</span>
              <span className="tabular-nums font-semibold text-[#6ee7b7]">
                {formatCurrency(totals.paidAmount, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Due Amount</span>
              <span
                className={cn(
                  "tabular-nums font-bold",
                  totals.dueAmount > 0 ? "text-rose-400" : "text-slate-300"
                )}
              >
                {formatCurrency(totals.dueAmount, currency)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
              <span className="tabular-nums">
                Cost: {formatCurrency(totals.totalCost, currency)}
              </span>
              <span className="tabular-nums">
                Est. Net Profit:{" "}
                <strong
                  className={
                    totals.netProfit >= 0 ? "text-[#6ee7b7]" : "text-rose-400"
                  }
                >
                  {formatCurrency(totals.netProfit, currency)}
                </strong>
              </span>
            </div>
          </div>

          {!canPerformSaleAction && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {isEditing
                  ? "Your account does not have permission to edit sales."
                  : "Your account does not have permission to create sales."}
              </span>
            </div>
          )}

          {/* Submit Buttons */}
          <div className="flex items-center gap-2">
            {isEditing && onCancelEdit && (
              <button
                type="button"
                onClick={onCancelEdit}
                disabled={submitting}
                className="ql-tap min-h-[48px] rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={!canSubmit}
              className="ql-tap inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span className="tabular-nums">
                {isEditing
                  ? "Save Sale Changes"
                  : `Complete Sale · ${formatCurrency(totals.totalRevenue, currency)}`}
              </span>
            </button>
          </div>
        </section>
      </form>

      <QuickCustomerModal
        open={quickCustomerOpen}
        onClose={() => setQuickCustomerOpen(false)}
        shopId={shopId}
        onCreated={(customer) => {
          setCustomerMode("customer");
          setSelectedCustomerId(customer.id);
        }}
      />
    </>
  );
}
