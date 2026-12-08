"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Package,
  ReceiptText,
  RefreshCw,
  Settings,
  ShieldCheck,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useDueCollection } from "@/context/DueCollectionContext";
import { getProductAlerts, getTodayISODate } from "@/lib/alerts";
import { subscribeProducts } from "@/lib/inventory-service";
import { subscribeSales } from "@/lib/salesService";
import { getBusinessTypeLabel, shopPaths } from "@/lib/shop-service";
import { formatCurrency } from "@/lib/utils";
import type { Product, Sale } from "@/types";

export default function DashboardPage() {
  const { shop } = useAuth();
  const { totalOutstandingDue, customersWithDueCount, openCollectDueModal } =
    useDueCollection();
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);

  useEffect(() => {
    if (!shop?.id) return;
    const unsubProds = subscribeProducts(shop.id, setProducts);
    const unsubSales = subscribeSales(shop.id, setSales);
    return () => {
      unsubProds();
      unsubSales();
    };
  }, [shop?.id]);

  const inventorySummary = useMemo(() => {
    let lowOrOut = 0;
    let outOfStock = 0;
    let expiryAlerts = 0;
    let totalUnits = 0;

    products.forEach((p) => {
      totalUnits += p.quantity;
      const alerts = getProductAlerts(p);
      if (alerts.stock.isLowOrOut) lowOrOut += 1;
      if (alerts.stock.status === "out_of_stock") outOfStock += 1;
      if (
        alerts.expiry.status === "expired" ||
        alerts.expiry.status === "expiring_soon"
      ) {
        expiryAlerts += 1;
      }
    });

    return {
      totalProducts: products.length,
      totalUnits,
      lowOrOut,
      outOfStock,
      expiryAlerts,
    };
  }, [products]);

  const todaySummary = useMemo(() => {
    const today = getTodayISODate();
    let revenue = 0;
    let count = 0;
    for (const s of sales) {
      if (s.saleDate === today) {
        revenue += s.totalRevenue;
        count += 1;
      }
    }
    return { revenue, count };
  }, [sales]);

  const currency = shop?.currency ?? "BDT";

  const businessLabel = shop
    ? getBusinessTypeLabel(shop.businessType, shop.customBusinessType)
    : "Shop";

  const stats = [
    {
      label: "Total Products",
      value: String(inventorySummary.totalProducts),
      hint:
        inventorySummary.totalProducts === 0
          ? "Ready for catalog setup"
          : `${inventorySummary.totalUnits} total units in stock`,
      icon: Package,
      accent: "bg-blue-50 text-blue-600",
    },
    {
      label: "Low Stock Alerts",
      value: String(inventorySummary.lowOrOut),
      hint:
        inventorySummary.lowOrOut === 0
          ? "No items below threshold"
          : `${inventorySummary.outOfStock} out of stock · ${inventorySummary.expiryAlerts} expiry alerts`,
      icon: AlertCircle,
      accent: "bg-amber-50 text-amber-600",
    },
    {
      label: "Today's Sales",
      value: formatCurrency(todaySummary.revenue, currency),
      hint: `${todaySummary.count} ${todaySummary.count === 1 ? "invoice" : "invoices"} recorded`,
      icon: ReceiptText,
      accent: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Outstanding Dues",
      value: formatCurrency(totalOutstandingDue, currency),
      hint: `${customersWithDueCount} ${customersWithDueCount === 1 ? "customer" : "customers"} with balance`,
      icon: Wallet,
      accent: "bg-rose-50 text-rose-600",
    },
  ];

  const quickActions = [
    {
      href: "/inventory",
      title: "Manage Inventory",
      description: "Add products, categories, expiry dates, and alert thresholds.",
      icon: Package,
    },
    {
      href: "/restock",
      title: "Restock Queue",
      description: "1-click atomic restock for out-of-stock and low-stock items.",
      icon: RefreshCw,
    },
    {
      href: "/sales",
      title: "Record a Sale",
      description: "Create bills with cash, digital, or credit payments.",
      icon: ReceiptText,
    },
    {
      href: "/customers",
      title: "Customer Dues",
      description: "Track balances and log due payments.",
      icon: Users,
    },
    {
      href: "/settings",
      title: "Shop Settings",
      description: "Update shop name, logo, and business details.",
      icon: Settings,
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Shop Hero Card */}
        <section className="flex flex-col gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            {shop?.logoBase64 ? (
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1">
                <Image
                  src={shop.logoBase64}
                  alt={`${shop.name} logo`}
                  width={64}
                  height={64}
                  unoptimized
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                <Store className="h-8 w-8" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {shop?.name}
                </h1>
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  {businessLabel}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Your isolated business workspace is active and synced with
                Firestore.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
            <button
              type="button"
              onClick={() => openCollectDueModal()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Banknote className="h-4 w-4" />
              Collect Due
            </button>
            <Link
              href="/settings"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <Settings className="h-4 w-4 text-slate-500" />
              Edit Profile
            </Link>
          </div>
        </section>

        {/* KPI Grid */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    {stat.label}
                  </span>
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-xl ${stat.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-slate-400">{stat.hint}</p>
              </div>
            );
          })}
        </section>

        {/* Quick Actions */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Quick Navigation
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => openCollectDueModal()}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 text-left shadow-xs transition hover:border-emerald-300 hover:bg-emerald-50/70 hover:shadow-sm"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-2xs">
                  <Banknote className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Collect Due Payment
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {customersWithDueCount > 0
                      ? `${customersWithDueCount} ${customersWithDueCount === 1 ? "customer" : "customers"} owing ${formatCurrency(totalOutstandingDue, currency)}`
                      : "Record a customer due collection in 1 step."}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-emerald-500 transition-transform group-hover:translate-x-0.5" />
            </button>
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.href}
                  href={action.href}
                  className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition-colors group-hover:bg-emerald-50 group-hover:text-emerald-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {action.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {action.description}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                </Link>
              );
            })}
          </div>
        </section>

        {/* Multi-tenant architecture info */}
        {shop && (
          <section className="flex items-start gap-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/50 p-4 text-xs text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">Multi-Tenant Workspace Active</p>
              <p className="mt-0.5 text-emerald-800/80">
                All collections for this shop are scoped under{" "}
                <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px]">
                  {shopPaths.shop(shop.id)}/...
                </code>
              </p>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
