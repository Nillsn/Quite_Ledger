"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { CustomerFormModal } from "@/components/customers/CustomerFormModal";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useDueCollection } from "@/context/DueCollectionContext";
import { cn, formatCurrency, roundMoney } from "@/lib/utils";
import type { Customer } from "@/types";

type CustomerFilter = "all" | "has_due";

export default function CustomersPage() {
  const { shop, role, hasPermission } = useAuth();
  const {
    customers,
    totalOutstandingDue,
    customersWithDueCount,
    openCollectDueModal,
  } = useDueCollection();

  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<CustomerFilter>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const canEditCustomers =
    (role === "admin" || role === "super_admin" || Boolean(shop)) &&
    hasPermission("canManageCustomers");
  const canCollectDue = hasPermission("canCollectDue");
  const currency = shop?.currency ?? "BDT";

  const totalBilledAll = useMemo(
    () =>
      roundMoney(
        customers.reduce((sum, c) => sum + (Number(c.totalPurchased) || 0), 0)
      ),
    [customers]
  );

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((customer) => {
      if (filter === "has_due" && customer.currentDue <= 0) {
        return false;
      }
      if (!q) return true;
      const nameMatch = customer.name.toLowerCase().includes(q);
      const phoneMatch = (customer.phone ?? "").toLowerCase().includes(q);
      return nameMatch || phoneMatch;
    });
  }, [customers, filter, searchQuery]);

  const handleOpenAdd = () => {
    setEditingCustomer(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setModalOpen(true);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Customers &amp; Due Ledger
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Manage customer profiles, outstanding credit balances, and due
              collections.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canCollectDue && (
              <button
                type="button"
                onClick={() => openCollectDueModal()}
                className="ql-tap inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Banknote className="h-4 w-4" />
                Collect Due
              </button>
            )}

            {canEditCustomers && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="ql-tap inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Add Customer
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Customers
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-xl font-extrabold text-slate-900">
              {customers.length}
            </p>
          </div>

          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                With Due
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <UserCheck className="h-4 w-4" />
              </span>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-xl font-extrabold text-slate-900">
              {customersWithDueCount}
            </p>
          </div>

          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Billed
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Wallet className="h-4 w-4" />
              </span>
            </div>
            <p className="tabular-nums mt-2.5 font-display text-xl font-extrabold text-slate-900">
              {formatCurrency(totalBilledAll, currency)}
            </p>
          </div>

          <div className="ql-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Outstanding Due
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <Banknote className="h-4 w-4" />
              </span>
            </div>
            <p
              className={cn(
                "tabular-nums mt-2.5 font-display text-xl font-extrabold",
                totalOutstandingDue > 0 ? "text-rose-600" : "text-emerald-600"
              )}
            >
              {formatCurrency(totalOutstandingDue, currency)}
            </p>
          </div>
        </section>

        {/* Search & Filter Bar */}
        <section className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customers by name or phone..."
              aria-label="Search customers by name or phone"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1"
            role="group"
            aria-label="Filter customers"
          >
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
                filter === "all"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              All Customers ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("has_due")}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
                filter === "has_due"
                  ? "bg-white text-rose-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              Has Outstanding Due ({customersWithDueCount})
            </button>
          </div>
        </section>

        {/* Customer List */}
        {filteredCustomers.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Users className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              {customers.length === 0
                ? "No customers added yet"
                : "No matching customers"}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              {customers.length === 0
                ? "Add your first customer to track credit sales, purchase history, and due statements."
                : "Try clearing your search or switching between All Customers and Has Outstanding Due."}
            </p>
            {customers.length === 0 && canEditCustomers && (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Add Customer
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="space-y-3 md:hidden">
              {filteredCustomers.map((customer) => (
                <div
                  key={customer.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/customers/detail?id=${encodeURIComponent(customer.id)}`}
                      className="min-w-0 flex-1"
                    >
                      <h3 className="truncate text-base font-bold text-slate-900 hover:text-emerald-700">
                        {customer.name}
                      </h3>
                      <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                        <p className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{customer.phone || "No phone"}</span>
                        </p>
                        {customer.address && (
                          <p className="flex items-center gap-1.5 truncate">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">{customer.address}</span>
                          </p>
                        )}
                      </div>
                    </Link>

                    <div className="shrink-0 text-right">
                      <p className="text-[11px] font-medium text-slate-500">
                        Outstanding Due
                      </p>
                      <p
                        className={cn(
                          "text-sm font-bold",
                          customer.currentDue > 0
                            ? "text-rose-600"
                            : "text-emerald-600"
                        )}
                      >
                        {formatCurrency(customer.currentDue, currency)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Billed:{" "}
                        {formatCurrency(customer.totalPurchased, currency)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-2">
                      {canEditCustomers && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(customer)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      )}
                      {canCollectDue && customer.currentDue > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            openCollectDueModal({
                              customerId: customer.id,
                              lockCustomer: true,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          Collect Due
                        </button>
                      )}
                    </div>

                    <Link
                      href={`/customers/detail?id=${encodeURIComponent(customer.id)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      View Ledger
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3.5">Customer</th>
                      <th className="px-4 py-3.5">Phone</th>
                      <th className="px-4 py-3.5">Address</th>
                      <th className="px-4 py-3.5 text-right">
                        Total Purchased
                      </th>
                      <th className="px-4 py-3.5 text-right">
                        Current Outstanding Due
                      </th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCustomers.map((customer) => (
                      <tr
                        key={customer.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-3.5">
                          <Link
                            href={`/customers/detail?id=${encodeURIComponent(customer.id)}`}
                            className="font-semibold text-slate-900 hover:text-emerald-700"
                          >
                            {customer.name}
                          </Link>
                          {customer.email && (
                            <p className="text-xs text-slate-400">
                              {customer.email}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                          {customer.phone || "—"}
                        </td>
                        <td className="max-w-xs truncate px-4 py-3.5 text-xs text-slate-500">
                          {customer.address || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right text-xs font-semibold text-slate-800">
                          {formatCurrency(customer.totalPurchased, currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold",
                              customer.currentDue > 0
                                ? "bg-rose-50 text-rose-700"
                                : "bg-emerald-50 text-emerald-700"
                            )}
                          >
                            {formatCurrency(customer.currentDue, currency)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canCollectDue && customer.currentDue > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  openCollectDueModal({
                                    customerId: customer.id,
                                    lockCustomer: true,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                Collect
                              </button>
                            )}
                            {canEditCustomers && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(customer)}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                                title="Edit customer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            )}
                            <Link
                              href={`/customers/detail?id=${encodeURIComponent(customer.id)}`}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                            >
                              Profile
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {shop && (
        <CustomerFormModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          shopId={shop.id}
          editingCustomer={editingCustomer}
        />
      )}
    </AppShell>
  );
}
