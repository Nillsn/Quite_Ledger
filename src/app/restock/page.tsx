"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  History,
  PackageCheck,
  PackageX,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBadges } from "@/components/inventory/AlertBadges";
import { RestockModal } from "@/components/inventory/RestockModal";
import { StockHistoryList } from "@/components/inventory/StockHistoryList";
import { ListRowsSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getProductAlerts, getUrgentRestockProducts } from "@/lib/alerts";
import {
  subscribeCategories,
  subscribeProducts,
  subscribeStockHistory,
} from "@/lib/inventory-service";
import { cn, formatCurrency, formatDisplayDate } from "@/lib/utils";
import type { Category, Product, StockHistory } from "@/types";

export default function RestockPage() {
  const { shop, user, hasPermission } = useAuth();
  const canRestockInventory = hasPermission("canRestockInventory");

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [stockHistory, setStockHistory] = useState<StockHistory[]>([]);
  const [loadedShopId, setLoadedShopId] = useState<string | null>(null);
  const loading = Boolean(shop?.id) && loadedShopId !== shop?.id;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [activeView, setActiveView] = useState<"queue" | "history">("queue");

  useEffect(() => {
    if (!shop?.id) return;
    const currentShopId = shop.id;

    let prodsLoaded = false;
    let catsLoaded = false;
    const markReady = () => {
      if (prodsLoaded && catsLoaded) {
        setLoadedShopId(currentShopId);
      }
    };

    const unsubProds = subscribeProducts(
      currentShopId,
      (data) => {
        setProducts(data);
        prodsLoaded = true;
        markReady();
      },
      (err) => {
        console.error("Failed to load products:", err);
        toast.error("Could not load products.");
        prodsLoaded = true;
        markReady();
      }
    );

    const unsubCats = subscribeCategories(
      currentShopId,
      (data) => {
        setCategories(data);
        catsLoaded = true;
        markReady();
      },
      () => {
        catsLoaded = true;
        markReady();
      }
    );

    const unsubHistory = subscribeStockHistory(
      currentShopId,
      (data) => setStockHistory(data),
      (err) => console.error("Failed to load stock history:", err)
    );

    return () => {
      unsubProds();
      unsubCats();
      unsubHistory();
    };
  }, [shop?.id]);

  const urgentProducts = useMemo(
    () => getUrgentRestockProducts(products),
    [products]
  );

  const filteredUrgent = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return urgentProducts.filter((product) => {
      if (
        selectedCategoryId !== "all" &&
        product.categoryId !== selectedCategoryId
      ) {
        return false;
      }
      if (q) {
        const matchesName = product.name.toLowerCase().includes(q);
        const matchesCat = (product.categoryName || "")
          .toLowerCase()
          .includes(q);
        if (!matchesName && !matchesCat) return false;
      }
      return true;
    });
  }, [urgentProducts, searchQuery, selectedCategoryId]);

  const restockHistoryEntries = useMemo(
    () => stockHistory.filter((entry) => entry.type === "restock"),
    [stockHistory]
  );

  const outOfStockCount = useMemo(
    () => urgentProducts.filter((p) => p.quantity <= 0).length,
    [urgentProducts]
  );
  const lowStockCount = urgentProducts.length - outOfStockCount;

  const totalRestockSpend = useMemo(
    () =>
      restockHistoryEntries.reduce(
        (sum, entry) => sum + (entry.totalCost || 0),
        0
      ),
    [restockHistoryEntries]
  );

  const currency = shop?.currency ?? "BDT";

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Restock Center
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Out-of-stock and low-stock items prioritized by urgency.
            </p>
          </div>

          <Link
            href="/inventory"
            className="ql-tap inline-flex min-h-[44px] items-center justify-center gap-1.5 self-start rounded-xl border border-slate-200/90 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 sm:self-center"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Inventory
          </Link>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="ql-card rounded-2xl border-rose-200/80 bg-rose-50/40 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
                Out of Stock (Critical)
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <PackageX className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-rose-950">
              {outOfStockCount}
            </p>
            <p className="mt-0.5 text-xs text-rose-700/80">
              0 units available right now
            </p>
          </div>

          <div className="ql-card rounded-2xl border-amber-200/80 bg-amber-50/40 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Low Stock Warning
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-amber-950">
              {lowStockCount}
            </p>
            <p className="mt-0.5 text-xs text-amber-800/80">
              At or below alert threshold
            </p>
          </div>

          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Logged Restocks
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <RefreshCw className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-slate-900">
              {restockHistoryEntries.length}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-slate-400">
              Total spend: {formatCurrency(totalRestockSpend, currency)}
            </p>
          </div>
        </div>

        {/* View Toggle + Filters */}
        <div className="ql-card flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="flex items-center gap-1.5 select-none">
            <button
              type="button"
              onClick={() => setActiveView("queue")}
              className={cn(
                "ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm",
                activeView === "queue"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
              )}
            >
              <PackageCheck className="h-4 w-4" />
              Queue <span className="tabular-nums">({urgentProducts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView("history")}
              className={cn(
                "ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm",
                activeView === "history"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
              )}
            >
              <History className="h-4 w-4" />
              History <span className="tabular-nums">({restockHistoryEntries.length})</span>
            </button>
          </div>

          {activeView === "queue" && (
            <div className="flex flex-1 flex-col gap-2 sm:max-w-md sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search queue..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                aria-label="Filter queue by category"
                className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <ListRowsSkeleton rows={5} />
        ) : activeView === "history" ? (
          <StockHistoryList
            entries={restockHistoryEntries}
            currency={currency}
            emptyMessage="No restock transactions recorded yet."
          />
        ) : urgentProducts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-emerald-300 bg-emerald-50/40 px-6 py-14 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              All products are sufficiently stocked!
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              No items are currently out of stock or below their low-stock alert
              threshold.
            </p>
            <Link
              href="/inventory"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              View Full Inventory
            </Link>
          </div>
        ) : filteredUrgent.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-700">
              No urgent items match your search.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategoryId("all");
              }}
              className="mt-3 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Reset search
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredUrgent.map((product, index) => {
              const alerts = getProductAlerts(product);
              const isOut = alerts.stock.status === "out_of_stock";
              const threshold = Math.max(product.lowStockThreshold || 5, 1);
              const fillPct = Math.min(
                100,
                Math.round((product.quantity / threshold) * 100)
              );

              return (
                <div
                  key={product.id}
                  className={cn(
                    "flex flex-col gap-4 rounded-2xl border bg-white p-4 shadow-xs transition sm:flex-row sm:items-center sm:justify-between",
                    isOut ? "border-rose-200/90" : "border-amber-200/90"
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-slate-100 px-1.5 text-xs font-bold text-slate-600">
                        #{index + 1}
                      </span>
                      <h3 className="truncate text-base font-bold text-slate-900">
                        {product.name}
                      </h3>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                        {product.categoryName || "Uncategorized"}
                      </span>
                    </div>

                    <AlertBadges product={product} alerts={alerts} />

                    {/* Stock meter + details */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <span>
                          Stock:{" "}
                          <strong
                            className={
                              isOut ? "text-rose-600" : "text-amber-700"
                            }
                          >
                            {product.quantity}
                          </strong>{" "}
                          / {product.lowStockThreshold} min
                        </span>
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              isOut ? "bg-rose-500" : "bg-amber-500"
                            )}
                            style={{ width: `${Math.max(fillPct, isOut ? 0 : 8)}%` }}
                          />
                        </div>
                      </div>

                      <span>
                        Cost:{" "}
                        <strong className="text-slate-900">
                          {formatCurrency(product.costPrice, currency)}
                        </strong>
                      </span>

                      <span>
                        Sell:{" "}
                        <strong className="text-slate-900">
                          {formatCurrency(product.sellingPrice, currency)}
                        </strong>
                      </span>

                      {product.expiryDate && (
                        <span>
                          Expiry:{" "}
                          <strong className="text-slate-800">
                            {formatDisplayDate(product.expiryDate)}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 1-Click Restock Button */}
                  <div className="flex shrink-0 items-center justify-end">
                    <button
                      type="button"
                      disabled={!canRestockInventory}
                      onClick={() => {
                        if (!canRestockInventory) {
                          toast.error("Your role does not allow restocking inventory.");
                          return;
                        }
                        setSelectedProduct(product);
                      }}
                      className="ql-tap inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                    >
                      <PackageCheck className="h-4 w-4" />
                      Restock
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 1-Click Restock Modal */}
      {shop && selectedProduct && (
        <RestockModal
          key={selectedProduct.id}
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          shopId={shop.id}
          userId={user?.uid}
          currency={currency}
        />
      )}
    </AppShell>
  );
}
