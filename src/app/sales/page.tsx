"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  History,
  Package,
  Plus,
  ReceiptText,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { SaleFormPanel } from "@/components/sales/SaleFormPanel";
import { SalesHistorySection } from "@/components/sales/SalesHistorySection";
import { KpiGridSkeleton, ListRowsSkeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { getTodayISODate } from "@/lib/alerts";
import { subscribeCategories, subscribeProducts } from "@/lib/inventory-service";
import {
  calculateRemainingStockValue,
  subscribeCustomers,
  subscribeSales,
} from "@/lib/salesService";
import { cn, formatCurrency, roundMoney } from "@/lib/utils";
import type { Category, Customer, Product, Sale } from "@/types";

type SalesTab = "pos" | "history";

export default function SalesPage() {
  const { shop, user, role } = useAuth();

  const [activeTab, setActiveTab] = useState<SalesTab>("pos");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [loadedShopId, setLoadedShopId] = useState<string | null>(null);
  const loading = Boolean(shop?.id) && loadedShopId !== shop?.id;

  useEffect(() => {
    if (!shop?.id) return;
    const currentShopId = shop.id;

    let prodsReady = false;
    let catsReady = false;
    let custsReady = false;
    let salesReady = false;

    const checkReady = () => {
      if (prodsReady && catsReady && custsReady && salesReady) {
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
        console.error("Failed to load products:", err);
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

    const unsubCusts = subscribeCustomers(
      currentShopId,
      (data) => {
        setCustomers(data);
        custsReady = true;
        checkReady();
      },
      (err) => {
        console.error("Failed to load customers:", err);
        toast.error("Could not load customers.");
        custsReady = true;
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
        console.error("Failed to load sales:", err);
        toast.error("Could not load sales history.");
        salesReady = true;
        checkReady();
      }
    );

    return () => {
      unsubProds();
      unsubCats();
      unsubCusts();
      unsubSales();
    };
  }, [shop?.id]);

  const remainingStockValue = useMemo(
    () => calculateRemainingStockValue(products),
    [products]
  );

  const summary = useMemo(() => {
    const today = getTodayISODate();
    let todayRevenue = 0;
    let todayProfit = 0;
    let todayCount = 0;
    let totalSalesDue = 0;

    for (const sale of sales) {
      totalSalesDue += sale.dueAmount;
      if (sale.saleDate === today) {
        todayRevenue += sale.totalRevenue;
        todayProfit += sale.netProfit;
        todayCount += 1;
      }
    }

    const totalCustomerDue = customers.reduce(
      (sum, c) => sum + (c.currentDue || 0),
      0
    );
    const customersWithDue = customers.filter((c) => c.currentDue > 0).length;

    return {
      todayRevenue: roundMoney(todayRevenue),
      todayProfit: roundMoney(todayProfit),
      todayCount,
      outstandingDue: roundMoney(
        customers.length > 0 ? totalCustomerDue : totalSalesDue
      ),
      customersWithDue,
    };
  }, [sales, customers]);

  const currency = shop?.currency ?? "BDT";

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              POS &amp; Sales
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Fast mobile billing, atomic stock deduction, and live profit
              tracking.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-xs select-none">
            <button
              type="button"
              onClick={() => setActiveTab("pos")}
              className={cn(
                "ql-tap inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition sm:flex-none sm:text-sm",
                activeTab === "pos"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              )}
            >
              <Plus className="h-4 w-4" />
              New Sale
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={cn(
                "ql-tap inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition sm:flex-none sm:text-sm",
                activeTab === "history"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              )}
            >
              <History className="h-4 w-4" />
              History{" "}
              <span className="tabular-nums opacity-80">({sales.length})</span>
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Today&apos;s Sales
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ReceiptText className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {formatCurrency(summary.todayRevenue, currency)}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-slate-400">
              {summary.todayCount}{" "}
              {summary.todayCount === 1 ? "invoice" : "invoices"} today
            </p>
          </div>

          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Today&apos;s Profit
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <p
              className={cn(
                "tabular-nums mt-2.5 font-display text-lg font-extrabold tracking-tight sm:text-xl",
                summary.todayProfit >= 0 ? "text-emerald-700" : "text-rose-600"
              )}
            >
              {formatCurrency(summary.todayProfit, currency)}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              Cost snapshot at sale
            </p>
          </div>

          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Outstanding Dues
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {formatCurrency(summary.outstandingDue, currency)}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-slate-400">
              {summary.customersWithDue}{" "}
              {summary.customersWithDue === 1 ? "customer" : "customers"} with
              due
            </p>
          </div>

          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Stock Value
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Package className="h-4 w-4" />
              </div>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {formatCurrency(remainingStockValue, currency)}
            </p>
            <p className="tabular-nums mt-0.5 text-xs text-slate-400">
              Across {products.length} products
            </p>
          </div>
        </div>

        {/* Main Workspace */}
        {loading || !shop || !user ? (
          <div className="space-y-4">
            <KpiGridSkeleton count={2} />
            <ListRowsSkeleton rows={4} />
          </div>
        ) : activeTab === "pos" ? (
          <SaleFormPanel
            shopId={shop.id}
            userId={user.uid}
            userDisplayName={user.displayName ?? user.email ?? undefined}
            currency={currency}
            products={products}
            categories={categories}
            customers={customers}
          />
        ) : (
          <SalesHistorySection
            shopId={shop.id}
            userId={user.uid}
            role={role}
            currency={currency}
            sales={sales}
            products={products}
            categories={categories}
            customers={customers}
          />
        )}
      </div>
    </AppShell>
  );
}
