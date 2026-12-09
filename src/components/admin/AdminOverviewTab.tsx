"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  BarChart3,
  Download,
  KeyRound,
  ScrollText,
  ShieldBan,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { getTodayISODate } from "@/lib/alerts";
import { toLocalCalendarDate } from "@/lib/customerService";
import { KpiGridSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { cn, formatCurrency, roundMoney } from "@/lib/utils";
import type {
  AuditLog,
  DuePayment,
  Sale,
  ShopInvite,
  ShopMember,
} from "@/types";

type StaffRange = "daily" | "7d" | "30d";

interface StaffPerformanceRow {
  uid: string;
  name: string;
  roleLabel: string;
  salesRevenue: number;
  invoicesCreated: number;
  dueCollected: number;
  duePaymentsCount: number;
  totalVolume: number;
}

interface AdminOverviewTabProps {
  currency: string;
  loading: boolean;
  nowMs: number;
  members: ShopMember[];
  invites: ShopInvite[];
  sales: Sale[];
  duePayments: DuePayment[];
  auditLogs: AuditLog[];
  canManageTeam: boolean;
  canAccessAudit: boolean;
  onQuickCreateAdmin: () => void;
  onQuickGenerateInvite: () => void;
  onQuickExportBackup: () => void;
  onQuickViewAuditLog: () => void;
}

function getCutoffISODate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getTodayISODate(d);
}

function formatCompactAxis(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return String(value);
}

interface StaffTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
  payload?: StaffPerformanceRow;
}

function StaffChartTooltip({
  active,
  payload,
  currency,
}: {
  active?: boolean;
  payload?: StaffTooltipPayloadItem[];
  currency: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="min-w-[210px] rounded-2xl border border-slate-900/10 bg-white/95 p-3.5 text-xs shadow-xl backdrop-blur-md">
      <div className="mb-2 border-b border-slate-100 pb-2">
        <p className="font-display font-bold text-slate-900">{row.name}</p>
        <p className="text-[11px] text-slate-500">{row.roleLabel}</p>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            Sales Revenue
          </span>
          <span className="tabular-nums font-bold text-slate-900">
            {formatCurrency(row.salesRevenue, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-sky-600" />
            Due Collected
          </span>
          <span className="tabular-nums font-bold text-slate-900">
            {formatCurrency(row.dueCollected, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1.5">
          <span className="text-slate-500">Invoices Created</span>
          <span className="tabular-nums font-semibold text-slate-800">
            {row.invoicesCreated}
          </span>
        </div>
      </div>
    </div>
  );
}

export function AdminOverviewTab({
  currency,
  loading,
  nowMs,
  members,
  invites,
  sales,
  duePayments,
  auditLogs,
  canManageTeam,
  canAccessAudit,
  onQuickCreateAdmin,
  onQuickGenerateInvite,
  onQuickExportBackup,
  onQuickViewAuditLog,
}: AdminOverviewTabProps) {
  const [range, setRange] = useState<StaffRange>("7d");
  const [chartType, setChartType] = useState<"bar" | "area">("bar");

  const todayISO = getTodayISODate();

  const kpis = useMemo(() => {
    const activeAdmins = members.filter((m) => m.status === "active").length;
    const disabledAccounts = members.filter(
      (m) => m.status === "disabled"
    ).length;
    const activeInvites = invites.filter(
      (inv) =>
        inv.status === "active" && new Date(inv.expiresAt).getTime() > nowMs
    ).length;

    const actionsToday = auditLogs.filter(
      (log) => toLocalCalendarDate(log.createdAt) === todayISO
    ).length;

    let todaySalesVolume = 0;
    let todayInvoices = 0;
    for (const s of sales) {
      if (toLocalCalendarDate(s.saleDate) === todayISO) {
        todaySalesVolume += s.totalRevenue;
        todayInvoices += 1;
      }
    }

    let todayDueVolume = 0;
    let todayDueCount = 0;
    for (const p of duePayments) {
      if (toLocalCalendarDate(p.paidAt) === todayISO) {
        todayDueVolume += p.amount;
        todayDueCount += 1;
      }
    }

    return {
      activeAdmins,
      disabledAccounts,
      activeInvites,
      actionsToday,
      todaySalesVolume: roundMoney(todaySalesVolume),
      todayInvoices,
      todayDueVolume: roundMoney(todayDueVolume),
      todayDueCount,
      todayCombinedVolume: roundMoney(todaySalesVolume + todayDueVolume),
    };
  }, [members, invites, auditLogs, sales, duePayments, todayISO, nowMs]);

  const staffPerformance = useMemo<StaffPerformanceRow[]>(() => {
    const startISO =
      range === "daily"
        ? todayISO
        : range === "7d"
          ? getCutoffISODate(6)
          : getCutoffISODate(29);

    const memberMap = new Map<string, ShopMember>();
    for (const m of members) {
      memberMap.set(m.uid, m);
    }

    const stats = new Map<string, StaffPerformanceRow>();
    const ensureRow = (uid: string, fallbackName?: string) => {
      const existing = stats.get(uid);
      if (existing) return existing;
      const member = memberMap.get(uid);
      const name =
        member?.displayName ||
        fallbackName ||
        member?.email?.split("@")[0] ||
        `Staff (${uid.slice(0, 6)})`;
      const roleLabel =
        member?.role === "super_admin"
          ? "Super Admin"
          : member?.role === "admin"
            ? member.status === "disabled"
              ? "Admin (Disabled)"
              : "Admin"
            : "Former Member";
      const row: StaffPerformanceRow = {
        uid,
        name,
        roleLabel,
        salesRevenue: 0,
        invoicesCreated: 0,
        dueCollected: 0,
        duePaymentsCount: 0,
        totalVolume: 0,
      };
      stats.set(uid, row);
      return row;
    };

    // Seed active members so staff with 0 activity still appear cleanly
    for (const m of members) {
      ensureRow(m.uid, m.displayName || m.email);
    }

    for (const sale of sales) {
      const dateStr = toLocalCalendarDate(sale.saleDate);
      if (dateStr < startISO || dateStr > todayISO) continue;
      const actorUid = sale.createdBy || "unknown";
      const row = ensureRow(actorUid, sale.createdByName);
      row.salesRevenue = roundMoney(row.salesRevenue + sale.totalRevenue);
      row.invoicesCreated += 1;
    }

    for (const payment of duePayments) {
      const dateStr = toLocalCalendarDate(payment.paidAt);
      if (dateStr < startISO || dateStr > todayISO) continue;
      const actorUid = payment.receivedBy || "unknown";
      const row = ensureRow(actorUid);
      row.dueCollected = roundMoney(row.dueCollected + payment.amount);
      row.duePaymentsCount += 1;
    }

    return Array.from(stats.values())
      .map((row) => ({
        ...row,
        totalVolume: roundMoney(row.salesRevenue + row.dueCollected),
      }))
      .sort((a, b) => b.totalVolume - a.totalVolume);
  }, [members, sales, duePayments, range, todayISO]);

  if (loading) {
    return (
      <div className="space-y-5">
        <KpiGridSkeleton count={4} />
        <div className="ql-card rounded-3xl p-6">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="mt-4 h-72 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  const hasChartData = staffPerformance.some(
    (r) => r.salesRevenue > 0 || r.dueCollected > 0 || r.invoicesCreated > 0
  );

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className="ql-card relative overflow-hidden rounded-2xl p-4">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-emerald-500" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Admins
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="tabular-nums mt-2.5 font-display text-2xl font-extrabold text-slate-900">
            {kpis.activeAdmins}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-slate-500">
            {members.length} total members
          </p>
        </div>

        <div className="ql-card relative overflow-hidden rounded-2xl p-4">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-rose-500" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Disabled Accounts
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <ShieldBan className="h-4 w-4" />
            </span>
          </div>
          <p className="tabular-nums mt-2.5 font-display text-2xl font-extrabold text-slate-900">
            {kpis.disabledAccounts}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {kpis.disabledAccounts === 0
              ? "All accounts active"
              : "Suspended from access"}
          </p>
        </div>

        <div className="ql-card relative overflow-hidden rounded-2xl p-4">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-sky-500" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Invites
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <KeyRound className="h-4 w-4" />
            </span>
          </div>
          <p className="tabular-nums mt-2.5 font-display text-2xl font-extrabold text-slate-900">
            {kpis.activeInvites}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Unredeemed codes
          </p>
        </div>

        <div className="ql-card relative overflow-hidden rounded-2xl p-4">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-amber-500" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Actions Today
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <p className="tabular-nums mt-2.5 font-display text-2xl font-extrabold text-slate-900">
            {canAccessAudit ? kpis.actionsToday : "—"}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {canAccessAudit ? "Audit events today" : "Super Admin only"}
          </p>
        </div>

        <div className="ql-card relative col-span-2 overflow-hidden rounded-2xl p-4 sm:col-span-2 xl:col-span-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-slate-900" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Today&apos;s Volume
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="tabular-nums mt-2.5 font-display text-xl font-extrabold text-slate-900">
            {formatCurrency(kpis.todayCombinedVolume, currency)}
          </p>
          <p className="tabular-nums mt-0.5 text-xs text-slate-500">
            Sales {formatCurrency(kpis.todaySalesVolume, currency)} · Due{" "}
            {formatCurrency(kpis.todayDueVolume, currency)}
          </p>
        </div>
      </section>

      {/* Quick Action Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={onQuickCreateAdmin}
          disabled={!canManageTeam}
          className="ql-card-interactive flex min-h-[76px] items-center gap-3.5 rounded-2xl p-4 text-left disabled:cursor-not-allowed disabled:opacity-55"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
            <UserPlus className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">+ Create Admin</p>
            <p className="truncate text-xs text-slate-500">
              {canManageTeam
                ? "Direct login via SecondaryApp"
                : "Super Admin required"}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onQuickGenerateInvite}
          disabled={!canManageTeam}
          className="ql-card-interactive flex min-h-[76px] items-center gap-3.5 rounded-2xl p-4 text-left disabled:cursor-not-allowed disabled:opacity-55"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-200/70">
            <KeyRound className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">
              Generate Invite Code
            </p>
            <p className="truncate text-xs text-slate-500">
              {canManageTeam
                ? "Single-use onboarding code"
                : "Super Admin required"}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onQuickExportBackup}
          className="ql-card-interactive flex min-h-[76px] items-center gap-3.5 rounded-2xl p-4 text-left"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
            <Download className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">
              Export Shop Backup
            </p>
            <p className="truncate text-xs text-slate-500">
              JSON, Excel &amp; CSV spreadsheets
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onQuickViewAuditLog}
          className="ql-card-interactive flex min-h-[76px] items-center gap-3.5 rounded-2xl p-4 text-left"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/70">
            <ScrollText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">View Audit Log</p>
            <p className="truncate text-xs text-slate-500">
              {canAccessAudit
                ? `${auditLogs.length} immutable events`
                : "Super Admin restricted"}
            </p>
          </div>
        </button>
      </section>

      {/* Staff Activity Chart (Recharts) */}
      <section className="ql-card rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-tight text-slate-900">
                Staff Operational Activity
              </h2>
              <p className="text-xs text-slate-500">
                Sales revenue, invoices created, and due collections grouped by
                team member.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 text-xs select-none"
              role="group"
              aria-label="Staff performance date range"
            >
              {(
                [
                  { id: "daily", label: "Daily" },
                  { id: "7d", label: "7-Day" },
                  { id: "30d", label: "30-Day" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={cn(
                    "ql-tap min-h-[34px] rounded-lg px-3 py-1 font-semibold transition",
                    range === opt.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 text-xs select-none">
              <button
                type="button"
                onClick={() => setChartType("bar")}
                className={cn(
                  "ql-tap min-h-[34px] rounded-lg px-2.5 py-1 font-semibold transition",
                  chartType === "bar"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                Bar
              </button>
              <button
                type="button"
                onClick={() => setChartType("area")}
                className={cn(
                  "ql-tap min-h-[34px] rounded-lg px-2.5 py-1 font-semibold transition",
                  chartType === "area"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                Area
              </button>
            </div>
          </div>
        </div>

        {!hasChartData ? (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-12 text-center">
            <Users className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2.5 text-sm font-semibold text-slate-700">
              No staff activity recorded in this window
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try switching to 30-Day or record a sale / due collection to see
              per-member breakdowns.
            </p>
          </div>
        ) : (
          <div className="mt-5 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === "bar" ? (
                <BarChart
                  data={staffPerformance}
                  margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e2e8f0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#e2e8f0" }}
                  />
                  <YAxis
                    tickFormatter={formatCompactAxis}
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    content={<StaffChartTooltip currency={currency} />}
                    cursor={{ fill: "rgba(15, 23, 42, 0.04)" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="salesRevenue"
                    name="Sales Revenue"
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="dueCollected"
                    name="Due Collected"
                    fill="#0284c7"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              ) : (
                <AreaChart
                  data={staffPerformance}
                  margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                >
                  <defs>
                    <linearGradient
                      id="staffSalesFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient
                      id="staffDueFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#0284c7" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e2e8f0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "#e2e8f0" }}
                  />
                  <YAxis
                    tickFormatter={formatCompactAxis}
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    content={<StaffChartTooltip currency={currency} />}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Area
                    type="monotone"
                    dataKey="salesRevenue"
                    name="Sales Revenue"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fill="url(#staffSalesFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="dueCollected"
                    name="Due Collected"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="url(#staffDueFill)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {/* Staff Breakdown Table */}
        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Team Member</th>
                  <th className="px-4 py-3 text-right">Invoices</th>
                  <th className="px-4 py-3 text-right">Sales Revenue</th>
                  <th className="px-4 py-3 text-right">Due Collected</th>
                  <th className="px-4 py-3 text-right">Combined Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {staffPerformance.map((row) => (
                  <tr key={row.uid} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{row.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.roleLabel}
                      </p>
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-slate-700">
                      {row.invoicesCreated}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatCurrency(row.salesRevenue, currency)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-sky-700">
                      {formatCurrency(row.dueCollected, currency)}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-bold text-slate-900">
                      {formatCurrency(row.totalVolume, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
