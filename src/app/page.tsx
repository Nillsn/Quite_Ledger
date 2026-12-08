"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Calendar,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Package,
  PackagePlus,
  Plus,
  ReceiptText,
  RefreshCw,
  Store,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  DailyCategoryChart,
  MonthlyPerformanceChart,
} from "@/components/dashboard/DashboardCharts";
import {
  AddStockLauncherModal,
  EditDuePaymentModal,
  EditStockEntryModal,
} from "@/components/dashboard/DashboardQuickEditModals";
import { RecentActivityFeed } from "@/components/dashboard/RecentActivityFeed";
import { ProductFormModal } from "@/components/inventory/ProductFormModal";
import { RestockModal } from "@/components/inventory/RestockModal";
import { AppShell } from "@/components/layout/AppShell";
import { SaleFormPanel } from "@/components/sales/SaleFormPanel";
import { useAuth } from "@/context/AuthContext";
import { useDueCollection } from "@/context/DueCollectionContext";
import { getTodayISODate } from "@/lib/alerts";
import { subscribeDuePayments } from "@/lib/customerService";
import {
  buildDailyCategoryBreakdown,
  buildDashboardAlertLists,
  buildMonthlyChartData,
  buildRecentActivityFeed,
  computeDashboardKPIs,
  formatMonthLabel,
  getCurrentMonthISO,
  shiftDayISO,
  shiftMonthISO,
  type ActivityTypeFilter,
  type DashboardViewMode,
} from "@/lib/dashboardAnalytics";
import {
  subscribeCategories,
  subscribeProducts,
  subscribeStockHistory,
} from "@/lib/inventory-service";
import { subscribeSales } from "@/lib/salesService";
import { getBusinessTypeLabel } from "@/lib/shop-service";
import { cn, formatCurrency, formatDisplayDate } from "@/lib/utils";
import type {
  Category,
  DuePayment,
  Product,
  Sale,
  StockHistory,
} from "@/types";

const MONTH_OPTIONS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

export default function DashboardPage() {
  const { user, shop, role } = useAuth();
  const {
    customers,
    totalOutstandingDue,
    customersWithDueCount,
    openCollectDueModal,
  } = useDueCollection();

  // Live Firestore collections
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [stockHistory, setStockHistory] = useState<StockHistory[]>([]);
  const [duePayments, setDuePayments] = useState<DuePayment[]>([]);
  const [loadedShopId, setLoadedShopId] = useState<string | null>(null);

  // View toggle & period state
  const [viewMode, setViewMode] = useState<DashboardViewMode>("daily");
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getTodayISODate()
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getCurrentMonthISO()
  );

  // Activity feed controls
  const [activityTypeFilter, setActivityTypeFilter] =
    useState<ActivityTypeFilter>("all");
  const [onlySelectedPeriod, setOnlySelectedPeriod] = useState(false);

  // Quick Action & Quick Edit modals
  const [addStockLauncherOpen, setAddStockLauncherOpen] = useState(false);
  const [newProductModalOpen, setNewProductModalOpen] = useState(false);
  const [restockProduct, setRestockProduct] = useState<Product | null>(null);

  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [editingStockEntry, setEditingStockEntry] =
    useState<StockHistory | null>(null);
  const [editingDuePayment, setEditingDuePayment] =
    useState<DuePayment | null>(null);

  useEffect(() => {
    if (!shop?.id) return;
    const currentShopId = shop.id;

    let prodsReady = false;
    let catsReady = false;
    let salesReady = false;
    let stockReady = false;
    let duesReady = false;

    const checkReady = () => {
      if (prodsReady && catsReady && salesReady && stockReady && duesReady) {
        setLoadedShopId(currentShopId);
      }
    };

    const unsubProds = subscribeProducts(
      currentShopId,
      (data) => {
        setProducts(data);
        prodsReady = true;
        checkReady();
      },
      (err) => {
        console.error("Dashboard products error:", err);
        toast.error("Could not load products.");
        prodsReady = true;
        checkReady();
      }
    );

    const unsubCats = subscribeCategories(
      currentShopId,
      (data) => {
        setCategories(data);
        catsReady = true;
        checkReady();
      },
      () => {
        catsReady = true;
        checkReady();
      }
    );

    const unsubSales = subscribeSales(
      currentShopId,
      (data) => {
        setSales(data);
        salesReady = true;
        checkReady();
      },
      (err) => {
        console.error("Dashboard sales error:", err);
        toast.error("Could not load sales.");
        salesReady = true;
        checkReady();
      }
    );

    const unsubStock = subscribeStockHistory(
      currentShopId,
      (data) => {
        setStockHistory(data);
        stockReady = true;
        checkReady();
      },
      (err) => {
        console.error("Dashboard stock history error:", err);
        stockReady = true;
        checkReady();
      }
    );

    const unsubDues = subscribeDuePayments(
      currentShopId,
      (data) => {
        setDuePayments(data);
        duesReady = true;
        checkReady();
      },
      (err) => {
        console.error("Dashboard due payments error:", err);
        duesReady = true;
        checkReady();
      }
    );

    return () => {
      unsubProds();
      unsubCats();
      unsubSales();
      unsubStock();
      unsubDues();
    };
  }, [shop?.id]);

  const loading = Boolean(shop?.id) && loadedShopId !== shop?.id;
  const currency = shop?.currency ?? "BDT";
  const canQuickEdit = role === "admin" || role === "super_admin";
  const todayISO = getTodayISODate();
  const currentMonthISO = getCurrentMonthISO();

  const businessLabel = shop
    ? getBusinessTypeLabel(shop.businessType, shop.customBusinessType)
    : "Shop";

  // Build available years for Month/Year selector
  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const years = new Set<number>([
      currentYear - 1,
      currentYear,
      currentYear + 1,
    ]);
    for (const s of sales) {
      const y = Number(s.saleDate?.slice(0, 4));
      if (y >= 2000 && y <= 2100) years.add(y);
    }
    for (const h of stockHistory) {
      const y = Number(h.date?.slice(0, 4));
      if (y >= 2000 && y <= 2100) years.add(y);
    }
    const selYear = Number(selectedMonth.slice(0, 4));
    if (selYear >= 2000 && selYear <= 2100) years.add(selYear);
    return Array.from(years).sort((a, b) => b - a);
  }, [sales, stockHistory, selectedMonth]);

  const [selectedYearPart, selectedMonthPart] = selectedMonth.split("-");

  const kpis = useMemo(
    () =>
      computeDashboardKPIs({
        products,
        sales,
        stockHistory,
        duePayments,
        totalOutstandingDue,
        customersWithDueCount,
        mode: viewMode,
        selectedDate,
        selectedMonth,
      }),
    [
      products,
      sales,
      stockHistory,
      duePayments,
      totalOutstandingDue,
      customersWithDueCount,
      viewMode,
      selectedDate,
      selectedMonth,
    ]
  );

  const monthlyChartData = useMemo(
    () => buildMonthlyChartData({ sales, monthISO: selectedMonth }),
    [sales, selectedMonth]
  );

  const dailyCategoryData = useMemo(
    () =>
      buildDailyCategoryBreakdown({
        sales,
        products,
        categories,
        selectedDate,
      }),
    [sales, products, categories, selectedDate]
  );

  const alerts = useMemo(
    () => buildDashboardAlertLists(products),
    [products]
  );

  const activityItems = useMemo(
    () =>
      buildRecentActivityFeed({
        sales,
        stockHistory,
        duePayments,
        mode: viewMode,
        selectedDate,
        selectedMonth,
        onlySelectedPeriod,
        typeFilter: activityTypeFilter,
        limit: 18,
      }),
    [
      sales,
      stockHistory,
      duePayments,
      viewMode,
      selectedDate,
      selectedMonth,
      onlySelectedPeriod,
      activityTypeFilter,
    ]
  );

  const periodLabel =
    viewMode === "daily"
      ? formatDisplayDate(selectedDate)
      : formatMonthLabel(selectedMonth);

  const periodShortLabel = viewMode === "daily" ? "Day" : "Month";

  const urgentRestockCount = alerts.lowStockItems.length;
  const urgentExpiryCount = alerts.expiringItems.length;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Top Header + View Toggle & Period Picker */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Shop Identity */}
            <div className="flex items-center gap-3.5">
              {shop?.logoBase64 || shop?.logoUrl ? (
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1 sm:h-14 sm:w-14">
                  <Image
                    src={shop.logoBase64 || shop.logoUrl || ""}
                    alt={`${shop.name} logo`}
                    width={56}
                    height={56}
                    unoptimized
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm sm:h-14 sm:w-14">
                  <Store className="h-6 w-6" />
                </div>
              )}

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    {shop?.name || "Dashboard"}
                  </h1>
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    {businessLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  Showing{" "}
                  <span className="font-semibold text-slate-700">
                    {viewMode === "daily" ? "Daily" : "Monthly"}
                  </span>{" "}
                  metrics for{" "}
                  <span className="font-semibold text-emerald-700">
                    {periodLabel}
                  </span>
                </p>
              </div>
            </div>

            {/* Segmented Switch + Date / Month-Year Picker */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
              {/* Segmented Switch */}
              <div
                className="inline-flex rounded-2xl border border-slate-200 bg-slate-100/80 p-1"
                role="tablist"
                aria-label="Dashboard view mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "daily"}
                  onClick={() => setViewMode("daily")}
                  className={cn(
                    "flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:flex-none sm:text-sm",
                    viewMode === "daily"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Daily Dashboard
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "monthly"}
                  onClick={() => setViewMode("monthly")}
                  className={cn(
                    "flex-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:flex-none sm:text-sm",
                    viewMode === "monthly"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Monthly Dashboard
                </button>
              </div>

              {/* Date Picker or Month/Year Picker */}
              {viewMode === "daily" ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate((prev) => shiftDayISO(prev, -1))
                    }
                    className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
                    aria-label="Previous day"
                    title="Previous day"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <div className="relative flex-1 sm:flex-none">
                    <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        if (e.target.value) setSelectedDate(e.target.value);
                      }}
                      aria-label="Select dashboard date"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm font-semibold text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate((prev) => shiftDayISO(prev, 1))
                    }
                    className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
                    aria-label="Next day"
                    title="Next day"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  {selectedDate !== todayISO && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayISO)}
                      className="h-10 rounded-xl bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      Today
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedMonth((prev) => shiftMonthISO(prev, -1))
                    }
                    className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
                    aria-label="Previous month"
                    title="Previous month"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <select
                    value={selectedMonthPart}
                    onChange={(e) =>
                      setSelectedMonth(`${selectedYearPart}-${e.target.value}`)
                    }
                    aria-label="Select month"
                    className="h-10 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm font-semibold text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    {MONTH_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedYearPart}
                    onChange={(e) =>
                      setSelectedMonth(`${e.target.value}-${selectedMonthPart}`)
                    }
                    aria-label="Select year"
                    className="h-10 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm font-semibold text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedMonth((prev) => shiftMonthISO(prev, 1))
                    }
                    className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
                    aria-label="Next month"
                    title="Next month"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  {selectedMonth !== currentMonthISO && (
                    <button
                      type="button"
                      onClick={() => setSelectedMonth(currentMonthISO)}
                      className="h-10 rounded-xl bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      This Month
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Quick Action Bar */}
          <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setAddStockLauncherOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm font-bold text-blue-800 shadow-2xs transition hover:border-blue-300 hover:bg-blue-100/80"
            >
              <PackagePlus className="h-4 w-4 shrink-0 text-blue-600" />
              <span>+ Add Stock</span>
            </button>

            <Link
              href="/sales"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>+ New Sale</span>
            </Link>

            <button
              type="button"
              onClick={() => openCollectDueModal()}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm font-bold text-emerald-800 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-100/80"
            >
              <Banknote className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Collect Due</span>
            </button>

            <Link
              href="/restock"
              className={cn(
                "inline-flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold shadow-2xs transition",
                urgentRestockCount > 0
                  ? "border-amber-200 bg-amber-50/90 text-amber-900 hover:border-amber-300 hover:bg-amber-100/80"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              )}
            >
              <RefreshCw
                className={cn(
                  "h-4 w-4 shrink-0",
                  urgentRestockCount > 0 ? "text-amber-600" : "text-slate-500"
                )}
              />
              <span className="truncate">Restock Low Items</span>
              {urgentRestockCount > 0 && (
                <span className="rounded-full bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {urgentRestockCount}
                </span>
              )}
            </Link>
          </div>
        </section>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-3xl border border-slate-200/80 bg-white py-20 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            Syncing live shop metrics...
          </div>
        ) : (
          <>
            {/* Core KPI Summary Cards */}
            <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              {/* 1. Stock Added + Live Remaining Stock Value */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Stock Added ({periodShortLabel})
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Package className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
                    {formatCurrency(kpis.stockAddedCost, currency)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    +{kpis.stockAddedUnits} units across {kpis.stockAddedCount}{" "}
                    {kpis.stockAddedCount === 1 ? "entry" : "entries"}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-400">
                      Live Remaining Stock Value
                    </span>
                    <span className="text-sm font-bold text-slate-800">
                      {formatCurrency(kpis.remainingStockValue, currency)}
                    </span>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
                    {kpis.totalInventoryUnits} units
                  </span>
                </div>
              </div>

              {/* 2. Total Sales Revenue */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Total Sales Revenue
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <ReceiptText className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
                    {formatCurrency(kpis.salesRevenue, currency)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {kpis.salesCount}{" "}
                    {kpis.salesCount === 1 ? "invoice" : "invoices"} in{" "}
                    {periodLabel}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-400">Cost of Goods Sold</span>
                  <span className="font-semibold text-slate-700">
                    {formatCurrency(kpis.salesCost, currency)}
                  </span>
                </div>
              </div>

              {/* 3. Net Profit */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Net Profit ({periodShortLabel})
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                      <TrendingUp className="h-4 w-4" />
                    </div>
                  </div>
                  <p
                    className={cn(
                      "mt-2.5 text-2xl font-bold tracking-tight",
                      kpis.netProfit >= 0
                        ? "text-emerald-700"
                        : "text-rose-600"
                    )}
                  >
                    {formatCurrency(kpis.netProfit, currency)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Computed from cost price snapshot at sale
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-400">Gross Profit Margin</span>
                  <span
                    className={cn(
                      "rounded-lg px-2 py-0.5 font-bold",
                      kpis.profitMarginPct >= 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
                    )}
                  >
                    {kpis.profitMarginPct}%
                  </span>
                </div>
              </div>

              {/* 4. New Due Generated, Due Collected & Overall Outstanding Due */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Total Outstanding Due
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                      <Wallet className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
                    {formatCurrency(kpis.totalOutstandingDue, currency)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Overall across {kpis.customersWithDueCount}{" "}
                    {kpis.customersWithDueCount === 1
                      ? "customer"
                      : "customers"}
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                  <div>
                    <span className="block text-[11px] text-slate-400">
                      New Due ({periodShortLabel})
                    </span>
                    <span className="text-xs font-bold text-rose-600">
                      {formatCurrency(kpis.newDueGenerated, currency)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[11px] text-slate-400">
                      Collected ({periodShortLabel})
                    </span>
                    <span className="text-xs font-bold text-emerald-700">
                      {formatCurrency(kpis.dueCollected, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Live Alert Panel */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Low Stock / Out of Stock Card -> /restock */}
              <Link
                href="/restock"
                className={cn(
                  "group block rounded-3xl border p-4 shadow-xs transition sm:p-5",
                  urgentRestockCount > 0
                    ? "border-amber-200/90 bg-white hover:border-amber-300 hover:shadow-sm"
                    : "border-slate-200/80 bg-white hover:border-emerald-300"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                        alerts.outOfStockCount > 0
                          ? "bg-rose-50 text-rose-600"
                          : urgentRestockCount > 0
                            ? "bg-amber-50 text-amber-600"
                            : "bg-emerald-50 text-emerald-600"
                      )}
                    >
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-slate-900">
                          Low Stock / Out of Stock
                        </h2>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-bold",
                            urgentRestockCount > 0
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-50 text-emerald-700"
                          )}
                        >
                          {urgentRestockCount}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {urgentRestockCount === 0
                          ? "All inventory items are above threshold."
                          : `${alerts.outOfStockCount} out of stock · ${alerts.lowStockCount} low stock`}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 group-hover:underline">
                    Restock
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>

                {alerts.lowStockItems.length > 0 && (
                  <div className="mt-3.5 divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50/60">
                    {alerts.lowStockItems.slice(0, 5).map(({ product, stock }) => (
                      <div
                        key={product.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {product.categoryName || "Uncategorized"} · Min{" "}
                            {product.lowStockThreshold}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-bold text-slate-800">
                            {product.quantity} left
                          </span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold",
                              stock.status === "out_of_stock"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            )}
                          >
                            {stock.label}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Link>

              {/* Expiring Soon / Expired Card -> /inventory?filter=expiring */}
              <Link
                href="/inventory?filter=expiring"
                className={cn(
                  "group block rounded-3xl border p-4 shadow-xs transition sm:p-5",
                  urgentExpiryCount > 0
                    ? "border-rose-200/80 bg-white hover:border-rose-300 hover:shadow-sm"
                    : "border-slate-200/80 bg-white hover:border-emerald-300"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                        alerts.expiredCount > 0
                          ? "bg-rose-50 text-rose-600"
                          : urgentExpiryCount > 0
                            ? "bg-amber-50 text-amber-600"
                            : "bg-emerald-50 text-emerald-600"
                      )}
                    >
                      <CalendarClock className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-slate-900">
                          Expiring Soon / Expired
                        </h2>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-bold",
                            alerts.expiredCount > 0
                              ? "bg-rose-100 text-rose-700"
                              : urgentExpiryCount > 0
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                          )}
                        >
                          {urgentExpiryCount}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {urgentExpiryCount === 0
                          ? "No items expired or expiring within 30 days."
                          : `${alerts.expiredCount} expired · ${alerts.expiringSoonCount} expiring within 30d`}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 group-hover:underline">
                    View items
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>

                {alerts.expiringItems.length > 0 && (
                  <div className="mt-3.5 divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50/60">
                    {alerts.expiringItems
                      .slice(0, 5)
                      .map(({ product, expiry }) => {
                        const days = expiry.daysUntilExpiry ?? 0;
                        const countdownText =
                          expiry.status === "expired"
                            ? `${Math.abs(days)}d ago`
                            : days === 0
                              ? "Today"
                              : `${days}d left`;

                        return (
                          <div
                            key={product.id}
                            className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800">
                                {product.name}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                Exp {formatDisplayDate(product.expiryDate)} ·{" "}
                                {product.quantity} in stock
                              </p>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                                expiry.status === "expired"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-800"
                              )}
                            >
                              {expiry.label} ({countdownText})
                            </span>
                          </div>
                        );
                      })}
                  </div>
                )}
              </Link>
            </section>

            {/* Primary Analytics Chart (Monthly Bar/Area OR Daily Category Breakdown) */}
            {viewMode === "monthly" ? (
              <MonthlyPerformanceChart
                data={monthlyChartData}
                monthLabel={periodLabel}
                currency={currency}
              />
            ) : (
              <DailyCategoryChart
                data={dailyCategoryData}
                selectedDate={selectedDate}
                currency={currency}
              />
            )}

            {/* Recent Activity Feed */}
            <RecentActivityFeed
              items={activityItems}
              currency={currency}
              canQuickEdit={canQuickEdit}
              typeFilter={activityTypeFilter}
              onTypeFilterChange={setActivityTypeFilter}
              onlySelectedPeriod={onlySelectedPeriod}
              onOnlySelectedPeriodChange={setOnlySelectedPeriod}
              viewMode={viewMode}
              periodLabel={periodLabel}
              onEditSale={(sale) => setEditingSale(sale)}
              onEditStockEntry={(entry) => setEditingStockEntry(entry)}
              onEditDuePayment={(payment) => setEditingDuePayment(payment)}
            />
          </>
        )}
      </div>

      {/* Add Stock Launcher Modal */}
      {shop && (
        <AddStockLauncherModal
          open={addStockLauncherOpen}
          onClose={() => setAddStockLauncherOpen(false)}
          products={products}
          currency={currency}
          onAddNewProduct={() => setNewProductModalOpen(true)}
          onSelectRestockProduct={(product) => setRestockProduct(product)}
        />
      )}

      {/* New Product Modal (from + Add Stock) */}
      {shop && newProductModalOpen && (
        <ProductFormModal
          key="dashboard-new-product"
          open={newProductModalOpen}
          onClose={() => setNewProductModalOpen(false)}
          shopId={shop.id}
          userId={user?.uid}
          currency={currency}
          categories={categories}
          editingProduct={null}
        />
      )}

      {/* Quick Restock Modal (from + Add Stock) */}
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

      {/* Quick Edit Sale Modal (Admin / Super Admin) */}
      {shop && user && editingSale && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setEditingSale(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="dashboard-edit-sale-title"
        >
          <div
            className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl bg-slate-50 shadow-xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <h2
                  id="dashboard-edit-sale-title"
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
                aria-label="Close edit sale modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <SaleFormPanel
                key={editingSale.id}
                shopId={shop.id}
                userId={user.uid}
                userDisplayName={user.displayName ?? user.email ?? undefined}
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

      {/* Quick Edit Stock-In Entry Modal (Admin / Super Admin) */}
      {shop && editingStockEntry && (
        <EditStockEntryModal
          key={editingStockEntry.id}
          entry={editingStockEntry}
          onClose={() => setEditingStockEntry(null)}
          shopId={shop.id}
          currency={currency}
        />
      )}

      {/* Quick Edit Due Payment Modal (Admin / Super Admin) */}
      {shop && editingDuePayment && (
        <EditDuePaymentModal
          key={editingDuePayment.id}
          payment={editingDuePayment}
          onClose={() => setEditingDuePayment(null)}
          shopId={shop.id}
          userId={user?.uid}
          currency={currency}
          customers={customers}
        />
      )}
    </AppShell>
  );
}
