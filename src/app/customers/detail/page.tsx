"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Banknote,
  FileSpreadsheet,
  History,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ReceiptText,
  User,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { CustomerFormModal } from "@/components/customers/CustomerFormModal";
import { CustomerLedgerStatement } from "@/components/customers/CustomerLedgerStatement";
import { CustomerTimeline } from "@/components/customers/CustomerTimeline";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useDueCollection } from "@/context/DueCollectionContext";
import {
  buildCustomerTimeline,
  subscribeCustomerById,
  subscribeCustomerSales,
  subscribeDuePayments,
} from "@/lib/customerService";
import { cn, formatCurrency, roundMoney } from "@/lib/utils";
import type { Customer, DuePayment, Sale } from "@/types";

type DetailTab = "timeline" | "ledger";

function CustomerDetailContent() {
  const searchParams = useSearchParams();
  const customerId = searchParams.get("id")?.trim() || "";

  const { shop, role, hasPermission } = useAuth();
  const { openCollectDueModal } = useDueCollection();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [duePayments, setDuePayments] = useState<DuePayment[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("timeline");
  const [editModalOpen, setEditModalOpen] = useState(false);

  const currentKey =
    shop?.id && customerId ? `${shop.id}:${customerId}` : null;
  const loading = Boolean(currentKey) && loadedKey !== currentKey;
  const currency = shop?.currency ?? "BDT";
  const canEditCustomers =
    (role === "admin" || role === "super_admin" || Boolean(shop)) &&
    hasPermission("canManageCustomers");
  const canCollectDue = hasPermission("canCollectDue");

  useEffect(() => {
    if (!shop?.id || !customerId) return;
    const key = `${shop.id}:${customerId}`;

    let custReady = false;
    let salesReady = false;
    let paymentsReady = false;

    const markReady = () => {
      if (custReady && salesReady && paymentsReady) {
        setLoadedKey(key);
      }
    };

    const unsubCust = subscribeCustomerById(
      shop.id,
      customerId,
      (data) => {
        setCustomer(data);
        custReady = true;
        markReady();
      },
      (err) => {
        console.error("Failed to load customer:", err);
        toast.error("Could not load customer profile.");
        custReady = true;
        markReady();
      }
    );

    const unsubSales = subscribeCustomerSales(
      shop.id,
      customerId,
      (data) => {
        setSales(data);
        salesReady = true;
        markReady();
      },
      (err) => {
        console.error("Failed to load customer sales:", err);
        toast.error("Could not load customer purchases.");
        salesReady = true;
        markReady();
      }
    );

    const unsubPayments = subscribeDuePayments(
      shop.id,
      (data) => {
        setDuePayments(data);
        paymentsReady = true;
        markReady();
      },
      (err) => {
        console.error("Failed to load due payments:", err);
        toast.error("Could not load due payment history.");
        paymentsReady = true;
        markReady();
      },
      customerId
    );

    return () => {
      unsubCust();
      unsubSales();
      unsubPayments();
    };
  }, [shop?.id, customerId]);

  const timelineEntries = useMemo(
    () => buildCustomerTimeline({ sales, duePayments }),
    [sales, duePayments]
  );

  const summary = useMemo(() => {
    if (!customer) {
      return { totalBilled: 0, totalPaid: 0, currentDue: 0 };
    }
    const totalBilled = roundMoney(customer.totalPurchased);
    const currentDue = roundMoney(customer.currentDue);
    const totalPaid =
      customer.totalPaid !== undefined
        ? roundMoney(customer.totalPaid)
        : Math.max(0, roundMoney(totalBilled - currentDue));

    return { totalBilled, totalPaid, currentDue };
  }, [customer]);

  if (!customerId) {
    return (
      <div className="space-y-6">
        <Link
          href="/customers"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>

        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <User className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            No Customer Selected
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Open a customer from the directory to view their purchase history,
            due collections, and ledger statement.
          </p>
          <Link
            href="/customers"
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            Go to Customer Directory
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Link
          href="/customers"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>

        <div className="flex items-center justify-center gap-2.5 rounded-3xl border border-slate-200/80 bg-white p-12 text-sm text-slate-500 shadow-xs">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          <span>Loading customer profile & ledger...</span>
        </div>
      </div>
    );
  }

  if (!customer || !shop) {
    return (
      <div className="space-y-6">
        <Link
          href="/customers"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>

        <div className="rounded-3xl border border-dashed border-rose-200 bg-white p-8 text-center">
          <h1 className="text-lg font-bold text-slate-900">
            Customer Not Found
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            This customer record may have been deleted or belongs to another
            shop.
          </p>
          <Link
            href="/customers"
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            Return to Directory
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between">
        <Link
          href="/customers"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>
      </div>

      {/* Customer Profile Header */}
      <section className="flex flex-col gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <User className="h-7 w-7" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {customer.name}
              </h1>
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  summary.currentDue > 0
                    ? "bg-rose-50 text-rose-700"
                    : "bg-emerald-50 text-emerald-700"
                )}
              >
                {summary.currentDue > 0 ? "Due Outstanding" : "Settled"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              {customer.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {customer.phone}
                </span>
              )}
              {customer.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  {customer.email}
                </span>
              )}
              {customer.address && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {customer.address}
                </span>
              )}
            </div>

            {customer.notes && (
              <p className="text-xs text-slate-500">Note: {customer.notes}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canEditCustomers && (
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <Pencil className="h-4 w-4 text-slate-500" />
              Edit Profile
            </button>
          )}
          {canCollectDue && (
            <button
              type="button"
              onClick={() =>
                openCollectDueModal({
                  customerId: customer.id,
                  lockCustomer: true,
                })
              }
              disabled={summary.currentDue <= 0}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              <Banknote className="h-4 w-4" />
              Collect Due
            </button>
          )}
        </div>
      </section>

      {/* Summary Cards: Total Billed, Total Paid, Current Due */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Billed
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <ReceiptText className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            {formatCurrency(summary.totalBilled, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Across {sales.length} {sales.length === 1 ? "invoice" : "invoices"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Paid
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tracking-tight text-emerald-700">
            {formatCurrency(summary.totalPaid, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Includes {duePayments.length} due{" "}
            {duePayments.length === 1 ? "collection" : "collections"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Current Due
            </span>
            <span
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-xl",
                summary.currentDue > 0
                  ? "bg-rose-50 text-rose-600"
                  : "bg-emerald-50 text-emerald-600"
              )}
            >
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <p
            className={cn(
              "mt-2.5 text-2xl font-bold tracking-tight",
              summary.currentDue > 0 ? "text-rose-600" : "text-emerald-600"
            )}
          >
            {formatCurrency(summary.currentDue, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.currentDue > 0
              ? "Outstanding balance to collect"
              : "Account is fully settled"}
          </p>
        </div>
      </section>

      {/* Tabs: Timeline vs Ledger Statement */}
      <section className="space-y-4">
        <div
          className="inline-flex w-full rounded-2xl border border-slate-200 bg-slate-100/80 p-1 sm:w-auto"
          role="tablist"
          aria-label="Customer history views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "timeline"}
            onClick={() => setActiveTab("timeline")}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition sm:flex-none",
              activeTab === "timeline"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <History className="h-4 w-4 text-emerald-600" />
            Purchase & Payment History ({timelineEntries.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "ledger"}
            onClick={() => setActiveTab("ledger")}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition sm:flex-none",
              activeTab === "ledger"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Ledger Statement
          </button>
        </div>

        {activeTab === "timeline" ? (
          <CustomerTimeline entries={timelineEntries} currency={currency} />
        ) : (
          <CustomerLedgerStatement
            shop={shop}
            customer={customer}
            sales={sales}
            duePayments={duePayments}
          />
        )}
      </section>

      <CustomerFormModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        shopId={shop.id}
        editingCustomer={customer}
      />
    </div>
  );
}

export default function CustomerDetailPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="flex items-center gap-2 rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            Loading customer details...
          </div>
        }
      >
        <CustomerDetailContent />
      </Suspense>
    </AppShell>
  );
}
