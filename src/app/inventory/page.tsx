"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  History,
  Loader2,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBadges } from "@/components/inventory/AlertBadges";
import { CategoryManagerModal } from "@/components/inventory/CategoryManagerModal";
import { ProductFormModal } from "@/components/inventory/ProductFormModal";
import { RestockModal } from "@/components/inventory/RestockModal";
import { StockHistoryList } from "@/components/inventory/StockHistoryList";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { ListRowsSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getProductAlerts } from "@/lib/alerts";
import {
  deleteProduct,
  subscribeCategories,
  subscribeProducts,
  subscribeStockHistory,
} from "@/lib/inventory-service";
import { calculateRemainingStockValue } from "@/lib/salesService";
import { cn, formatCurrency, formatDisplayDate } from "@/lib/utils";
import type { Category, Product, StockHistory } from "@/types";

type AlertFilterTab =
  | "all"
  | "low_stock"
  | "expiring"
  | "expiring_soon"
  | "expired";

function resolveFilterTab(rawFilter: string | null): AlertFilterTab {
  switch (rawFilter) {
    case "low_stock":
    case "expiring":
    case "expiring_soon":
    case "expired":
      return rawFilter;
    default:
      return "all";
  }
}

function InventoryContent({
  initialFilter = "all",
}: {
  initialFilter?: AlertFilterTab;
}) {
  const { shop, user, hasPermission } = useAuth();
  const canDeleteProducts = hasPermission("canDeleteProducts");
  const canRestockInventory = hasPermission("canRestockInventory");

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockHistory, setStockHistory] = useState<StockHistory[]>([]);
  const [loadedShopId, setLoadedShopId] = useState<string | null>(null);
  const loading = Boolean(shop?.id) && loadedShopId !== shop?.id;

  // Filters
  const [activeTab, setActiveTab] = useState<AlertFilterTab>(initialFilter);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [restockProduct, setRestockProduct] = useState<Product | null>(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  // Delete confirmation
  const [deletingProductId, setDeletingProductId] = useState<string | null>(
    null
  );
  const [confirmDeleteProduct, setConfirmDeleteProduct] =
    useState<Product | null>(null);

  useEffect(() => {
    if (!shop?.id) return;
    const currentShopId = shop.id;

    let catsLoaded = false;
    let prodsLoaded = false;
    const markReady = () => {
      if (catsLoaded && prodsLoaded) {
        setLoadedShopId(currentShopId);
      }
    };

    const unsubCats = subscribeCategories(
      currentShopId,
      (data) => {
        setCategories(data);
        catsLoaded = true;
        markReady();
      },
      (err) => {
        console.error("Failed to load categories:", err);
        toast.error("Could not load categories.");
        catsLoaded = true;
        markReady();
      }
    );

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

    const unsubHistory = subscribeStockHistory(
      currentShopId,
      (data) => setStockHistory(data),
      (err) => console.error("Failed to load stock history:", err)
    );

    return () => {
      unsubCats();
      unsubProds();
      unsubHistory();
    };
  }, [shop?.id]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((cat) => {
      if (cat.color) map.set(cat.id, cat.color);
    });
    return map;
  }, [categories]);

  const enrichedProducts = useMemo(() => {
    return products.map((product) => ({
      product,
      alerts: getProductAlerts(product),
    }));
  }, [products]);

  const counts = useMemo(() => {
    let lowStock = 0;
    let outOfStock = 0;
    let expiringSoon = 0;
    let expired = 0;
    let totalUnits = 0;

    enrichedProducts.forEach(({ product, alerts }) => {
      totalUnits += product.quantity;

      if (alerts.stock.status === "out_of_stock") {
        outOfStock += 1;
        lowStock += 1;
      } else if (alerts.stock.status === "low_stock") {
        lowStock += 1;
      }

      if (alerts.expiry.status === "expiring_soon") {
        expiringSoon += 1;
      } else if (alerts.expiry.status === "expired") {
        expired += 1;
      }
    });

    const totalCostValue = calculateRemainingStockValue(products);

    return {
      all: products.length,
      lowStock,
      outOfStock,
      expiringSoon,
      expired,
      totalUnits,
      totalCostValue,
    };
  }, [enrichedProducts, products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return enrichedProducts.filter(({ product, alerts }) => {
      if (activeTab === "low_stock" && !alerts.stock.isLowOrOut) {
        return false;
      }
      if (
        activeTab === "expiring" &&
        alerts.expiry.status !== "expiring_soon" &&
        alerts.expiry.status !== "expired"
      ) {
        return false;
      }
      if (
        activeTab === "expiring_soon" &&
        alerts.expiry.status !== "expiring_soon"
      ) {
        return false;
      }
      if (activeTab === "expired" && alerts.expiry.status !== "expired") {
        return false;
      }

      if (selectedCategoryId === "__uncategorized__") {
        if (product.categoryId) return false;
      } else if (
        selectedCategoryId !== "all" &&
        product.categoryId !== selectedCategoryId
      ) {
        return false;
      }

      if (q) {
        const matchesName = product.name.toLowerCase().includes(q);
        const matchesCategory = (product.categoryName || "")
          .toLowerCase()
          .includes(q);
        if (!matchesName && !matchesCategory) return false;
      }

      return true;
    });
  }, [enrichedProducts, activeTab, selectedCategoryId, searchQuery]);

  const hasUncategorized = useMemo(
    () => products.some((p) => !p.categoryId),
    [products]
  );

  const openAddProduct = () => {
    setEditingProduct(null);
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setProductModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!shop?.id || !confirmDeleteProduct) return;
    if (!canDeleteProducts) {
      toast.error("Your role does not have permission to delete products.");
      return;
    }
    setDeletingProductId(confirmDeleteProduct.id);
    try {
      await deleteProduct(shop.id, confirmDeleteProduct.id);
      toast.success(`Deleted "${confirmDeleteProduct.name}".`);
      setConfirmDeleteProduct(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete product."
      );
    } finally {
      setDeletingProductId(null);
    }
  };

  const currency = shop?.currency ?? "BDT";

  const filterTabs: Array<{
    id: AlertFilterTab;
    label: string;
    count: number;
    tone: "slate" | "amber" | "rose";
  }> = [
    { id: "all", label: "All", count: counts.all, tone: "slate" },
    {
      id: "low_stock",
      label: "Low Stock",
      count: counts.lowStock,
      tone: "amber",
    },
    {
      id: "expiring",
      label: "Expiring / Expired",
      count: counts.expiringSoon + counts.expired,
      tone: counts.expired > 0 ? "rose" : "amber",
    },
    {
      id: "expiring_soon",
      label: "Expiring Soon",
      count: counts.expiringSoon,
      tone: "amber",
    },
    { id: "expired", label: "Expired", count: counts.expired, tone: "rose" },
  ];

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Page Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Inventory &amp; Alerts
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Track product stock, categories, expiry alerts, and entry dates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="ql-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              <History className="h-4 w-4 text-slate-500" />
              History <span className="tabular-nums">({stockHistory.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryModalOpen(true)}
              className="ql-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              <Tag className="h-4 w-4 text-slate-500" />
              Categories <span className="tabular-nums">({categories.length})</span>
            </button>

            <button
              type="button"
              onClick={openAddProduct}
              className="ql-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Stock Valuation
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Package className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {formatCurrency(counts.totalCostValue, currency)}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-slate-400">
              {counts.all} products · {counts.totalUnits} units
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("low_stock")}
            className="ql-card-interactive rounded-2xl p-4 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Low / Out of Stock
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {counts.lowStock}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-slate-400">
              {counts.outOfStock} out of stock
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("expiring_soon")}
            className="ql-card-interactive rounded-2xl p-4 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Expiring (30d)
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <CalendarClock className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {counts.expiringSoon}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-slate-400">
              {counts.expired} already expired
            </p>
          </button>

          <Link
            href="/restock"
            className="ql-card-interactive group flex flex-col justify-between rounded-2xl border-emerald-200/80 bg-emerald-50/60 p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Restock Queue
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <RefreshCw className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between">
              <div>
                <p className="tabular-nums font-display text-lg font-extrabold tracking-tight text-emerald-950 sm:text-xl">
                  {counts.lowStock} items
                </p>
                <p className="text-xs text-emerald-700">Open restock center</p>
              </div>
              <ArrowRight className="h-4 w-4 text-emerald-700 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        </div>

        {/* Filter Bar: Alert Tabs + Category Dropdown + Search */}
        <div className="ql-card space-y-3 rounded-2xl p-3.5 sm:p-4">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 select-none">
            {filterTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "ql-tap inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm",
                    isActive
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold",
                      isActive
                        ? "bg-white/20 text-white"
                        : tab.count > 0 && tab.tone === "rose"
                          ? "bg-rose-100 text-rose-700"
                          : tab.count > 0 && tab.tone === "amber"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-white text-slate-600"
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products or categories..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                aria-label="Filter by category"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
                {hasUncategorized && (
                  <option value="__uncategorized__">Uncategorized</option>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Product Catalog */}
        {loading ? (
          <ListRowsSkeleton rows={5} />
        ) : products.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Package className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              No products in your inventory yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              Add your first item with cost price, selling price, low-stock
              threshold, and optional expiry date. You can also create custom
              categories inline.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openAddProduct}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Add First Product
              </button>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Tag className="h-4 w-4" />
                Set Up Categories
              </button>
            </div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-700">
              No products match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveTab("all");
                setSelectedCategoryId("all");
                setSearchQuery("");
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="ql-card overflow-hidden rounded-2xl">
            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredProducts.map(({ product, alerts }) => {
                const catColor = product.categoryId
                  ? categoryColorMap.get(product.categoryId)
                  : undefined;
                const scaleMax = Math.max(
                  (product.lowStockThreshold || 5) * 2,
                  product.quantity,
                  1
                );
                const healthPct = Math.min(
                  100,
                  Math.round((product.quantity / scaleMax) * 100)
                );
                return (
                  <div key={product.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-display text-sm font-bold text-slate-900">
                          {product.name}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                            {catColor && (
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: catColor }}
                              />
                            )}
                            {product.categoryName || "Uncategorized"}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <p
                          className={cn(
                            "tabular-nums font-display text-base font-extrabold",
                            alerts.stock.status === "out_of_stock"
                              ? "text-rose-600"
                              : alerts.stock.status === "low_stock"
                                ? "text-amber-700"
                                : "text-slate-900"
                          )}
                        >
                          {product.quantity}
                        </p>
                        <p className="tabular-nums text-[11px] text-slate-400">
                          min {product.lowStockThreshold}
                        </p>
                      </div>
                    </div>

                    {/* Visual Stock-Health Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            alerts.stock.status === "out_of_stock"
                              ? "bg-rose-500"
                              : alerts.stock.status === "low_stock"
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          )}
                          style={{
                            width: `${product.quantity <= 0 ? 0 : Math.max(healthPct, 8)}%`,
                          }}
                        />
                      </div>
                      <AlertBadges
                        product={product}
                        alerts={alerts}
                        showHealthy
                        compact
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50/90 p-2.5 text-xs">
                      <div>
                        <span className="block text-[10px] text-slate-400">
                          Cost / Buy
                        </span>
                        <span className="tabular-nums font-semibold text-slate-800">
                          {formatCurrency(product.costPrice, currency)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">
                          Selling Price
                        </span>
                        <span className="tabular-nums font-semibold text-emerald-700">
                          {formatCurrency(product.sellingPrice, currency)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">
                          Entry Date
                        </span>
                        <span className="text-slate-700">
                          {formatDisplayDate(product.stockEntryDate)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">
                          Expiry Date
                        </span>
                        <span className="text-slate-700">
                          {product.expiryDate
                            ? formatDisplayDate(product.expiryDate)
                            : "Non-perishable"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      {canRestockInventory && (
                        <button
                          type="button"
                          onClick={() => setRestockProduct(product)}
                          className={cn(
                            "ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                            alerts.stock.isLowOrOut
                              ? "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
                              : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          )}
                        >
                          <PackageCheck className="h-3.5 w-3.5" />
                          Restock
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditProduct(product)}
                        className="ql-tap inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      {canDeleteProducts && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProduct(product)}
                          className="ql-tap inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden max-h-[68vh] overflow-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs">
                  <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3.5">Product</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5 text-right">Cost</th>
                    <th className="px-4 py-3.5 text-right">Selling</th>
                    <th className="px-4 py-3.5 text-right">Stock</th>
                    <th className="px-4 py-3.5">Status Alerts</th>
                    <th className="px-4 py-3.5">Dates</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map(({ product, alerts }) => {
                    const catColor = product.categoryId
                      ? categoryColorMap.get(product.categoryId)
                      : undefined;
                    return (
                      <tr
                        key={product.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900">
                            {product.name}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                            {catColor && (
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: catColor }}
                              />
                            )}
                            {product.categoryName || "Uncategorized"}
                          </span>
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right text-slate-600">
                          {formatCurrency(product.costPrice, currency)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-semibold text-slate-900">
                          {formatCurrency(product.sellingPrice, currency)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right">
                          <span
                            className={cn(
                              "font-bold",
                              alerts.stock.status === "out_of_stock"
                                ? "text-rose-600"
                                : alerts.stock.status === "low_stock"
                                  ? "text-amber-700"
                                  : "text-slate-900"
                            )}
                          >
                            {product.quantity}
                          </span>
                          <span className="ml-1 text-xs text-slate-400">
                            / {product.lowStockThreshold}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <AlertBadges
                            product={product}
                            alerts={alerts}
                            showHealthy
                          />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                          <div>
                            Entry:{" "}
                            <span className="text-slate-700">
                              {formatDisplayDate(product.stockEntryDate)}
                            </span>
                          </div>
                          <div className="mt-0.5">
                            Expiry:{" "}
                            <span
                              className={cn(
                                alerts.expiry.status === "expired"
                                  ? "font-semibold text-rose-600"
                                  : alerts.expiry.status === "expiring_soon"
                                    ? "font-semibold text-amber-700"
                                    : "text-slate-600"
                              )}
                            >
                              {product.expiryDate
                                ? formatDisplayDate(product.expiryDate)
                                : "Non-perishable"}
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            {canRestockInventory && alerts.stock.isLowOrOut && (
                              <button
                                type="button"
                                onClick={() => setRestockProduct(product)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                                title="Quick restock"
                              >
                                <PackageCheck className="h-3.5 w-3.5" />
                                Restock
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditProduct(product)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                              aria-label={`Edit ${product.name}`}
                              title="Edit product"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {canDeleteProducts && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProduct(product)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                aria-label={`Delete ${product.name}`}
                                title="Delete product"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {shop && productModalOpen && (
        <ProductFormModal
          key={editingProduct?.id ?? "new-product"}
          open={productModalOpen}
          onClose={() => {
            setProductModalOpen(false);
            setEditingProduct(null);
          }}
          shopId={shop.id}
          userId={user?.uid}
          currency={currency}
          categories={categories}
          editingProduct={editingProduct}
        />
      )}

      {/* Category Manager Modal */}
      {shop && categoryModalOpen && (
        <CategoryManagerModal
          open={categoryModalOpen}
          onClose={() => setCategoryModalOpen(false)}
          shopId={shop.id}
          businessType={shop.businessType}
          categories={categories}
          products={products}
        />
      )}

      {/* Quick Restock Modal */}
      {shop && restockProduct && (
        <RestockModal
          key={restockProduct.id}
          product={restockProduct}
          onClose={() => setRestockProduct(null)}
          shopId={shop.id}
          userId={user?.uid}
          currency={currency}
        />
      )}

      {/* Stock History Modal */}
      <ModalSheet
        open={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        maxWidthClass="sm:max-w-3xl"
        className="bg-[#f6f8fa]"
        title={
          <span className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <History className="h-4 w-4" />
            </span>
            Stock Entry &amp; Restock History
          </span>
        }
        subtitle="All initial stock entries and restocks logged to Firestore"
      >
        <StockHistoryList entries={stockHistory} currency={currency} />
      </ModalSheet>

      {/* Delete Product Confirmation Modal */}
      <ModalSheet
        open={Boolean(confirmDeleteProduct)}
        onClose={() => setConfirmDeleteProduct(null)}
        maxWidthClass="sm:max-w-sm"
        title="Delete Product?"
        footer={
          confirmDeleteProduct && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProduct(null)}
                disabled={deletingProductId === confirmDeleteProduct.id}
                className="ql-tap min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deletingProductId === confirmDeleteProduct.id}
                className="ql-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingProductId === confirmDeleteProduct.id && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Delete
              </button>
            </div>
          )
        }
      >
        {confirmDeleteProduct && (
          <p className="text-sm text-slate-600">
            Remove <strong>{confirmDeleteProduct.name}</strong> from your
            inventory? Historical stock logs will be preserved.
          </p>
        )}
      </ModalSheet>
    </AppShell>
  );
}

function InventorySearchWrapper() {
  const searchParams = useSearchParams();
  const initialFilter = resolveFilterTab(searchParams.get("filter"));
  return <InventoryContent key={initialFilter} initialFilter={initialFilter} />;
}

export default function InventoryPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="flex items-center justify-center gap-2 rounded-3xl border border-slate-200/80 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            Loading inventory...
          </div>
        </AppShell>
      }
    >
      <InventorySearchWrapper />
    </Suspense>
  );
}
