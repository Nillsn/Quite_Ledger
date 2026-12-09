"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, PieChart, Plus, TrendingUp } from "lucide-react";
import type {
  CategorySalesBreakdownPoint,
  MonthlyChartPoint,
} from "@/lib/dashboardAnalytics";
import { cn, formatCurrency, formatDisplayDate } from "@/lib/utils";

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
  payload?: Record<string, unknown>;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  currency: string;
}

function MonthlyTooltip({ active, payload, currency }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as MonthlyChartPoint | undefined;
  if (!point) return null;

  return (
    <div className="min-w-[196px] rounded-2xl border border-slate-900/10 bg-white/95 p-3.5 text-xs shadow-xl backdrop-blur-md">
      <div className="mb-2 flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
        <span className="font-display font-bold text-slate-900">
          {point.label}
        </span>
        <span className="tabular-nums rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
          {point.invoiceCount}{" "}
          {point.invoiceCount === 1 ? "invoice" : "invoices"}
        </span>
      </div>
      <div className="space-y-1.5">
        {payload.map((entry) => (
          <div
            key={String(entry.dataKey ?? entry.name)}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-slate-600">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || "#059669" }}
              />
              {entry.name}
            </span>
            <span className="tabular-nums font-bold text-slate-900">
              {formatCurrency(Number(entry.value ?? 0), currency)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CategoryTooltip({ active, payload, currency }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as CategorySalesBreakdownPoint | undefined;
  if (!point) return null;

  return (
    <div className="min-w-[196px] rounded-2xl border border-slate-900/10 bg-white/95 p-3.5 text-xs shadow-xl backdrop-blur-md">
      <div className="mb-2 flex items-center gap-2 border-b border-slate-100 pb-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: point.color }}
        />
        <span className="font-display font-bold text-slate-900">
          {point.categoryName}
        </span>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">Revenue</span>
          <span className="tabular-nums font-bold text-slate-900">
            {formatCurrency(point.revenue, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">Net Profit</span>
          <span
            className={cn(
              "tabular-nums font-bold",
              point.profit >= 0 ? "text-emerald-700" : "text-rose-600"
            )}
          >
            {formatCurrency(point.profit, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">Units Sold</span>
          <span className="tabular-nums font-semibold text-slate-800">
            {point.units}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">Share</span>
          <span className="tabular-nums font-semibold text-slate-700">
            {point.sharePct}%
          </span>
        </div>
      </div>
    </div>
  );
}

function formatCompactAxisValue(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  }
  return String(value);
}

interface MonthlyPerformanceChartProps {
  data: MonthlyChartPoint[];
  monthLabel: string;
  currency: string;
}

export function MonthlyPerformanceChart({
  data,
  monthLabel,
  currency,
}: MonthlyPerformanceChartProps) {
  const [chartType, setChartType] = useState<"bar" | "area">("bar");

  const hasAnySales = data.some(
    (d) => d.sales > 0 || d.netProfit !== 0 || d.due > 0
  );

  return (
    <section className="ql-card rounded-3xl p-4 sm:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-tight text-slate-900">
                Daily Sales, Profit &amp; Due · {monthLabel}
              </h2>
              <p className="text-xs text-slate-500">
                Day-by-day comparison of revenue, net profit, and credit due.
              </p>
            </div>
          </div>
        </div>

        <div
          className="inline-flex self-start rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 select-none sm:self-auto"
          role="group"
          aria-label="Chart visualization type"
        >
          <button
            type="button"
            onClick={() => setChartType("bar")}
            className={cn(
              "ql-tap inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition",
              chartType === "bar"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Bar
          </button>
          <button
            type="button"
            onClick={() => setChartType("area")}
            className={cn(
              "ql-tap inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition",
              chartType === "area"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            )}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Area
          </button>
        </div>
      </div>

      {!hasAnySales ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center">
          <BarChart3 className="h-8 w-8 text-slate-300" />
          <p className="mt-2.5 text-sm font-semibold text-slate-700">
            No sales recorded for {monthLabel}
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Sales, net profit, and due bars will appear here automatically as
            invoices are created.
          </p>
          <Link
            href="/sales"
            className="ql-tap mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Sale
          </Link>
        </div>
      ) : (
        <div className="h-72 w-full min-w-0 sm:h-80">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {chartType === "bar" ? (
              <BarChart
                data={data}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="4 4"
                  vertical={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: "#64748b", fontWeight: 500 }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatCompactAxisValue}
                />
                <Tooltip
                  cursor={{ fill: "rgba(241, 245, 249, 0.75)" }}
                  content={<MonthlyTooltip currency={currency} />}
                />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }}
                  iconType="circle"
                  iconSize={8}
                />
                <Bar
                  dataKey="sales"
                  name="Sales Revenue"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={18}
                />
                <Bar
                  dataKey="netProfit"
                  name="Net Profit"
                  fill="#0284c7"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={18}
                />
                <Bar
                  dataKey="due"
                  name="New Due"
                  fill="#e11d48"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={18}
                />
              </BarChart>
            ) : (
              <AreaChart
                data={data}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="dueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e11d48" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#e11d48" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="4 4"
                  vertical={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: "#64748b", fontWeight: 500 }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatCompactAxisValue}
                />
                <Tooltip content={<MonthlyTooltip currency={currency} />} />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }}
                  iconType="circle"
                  iconSize={8}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales Revenue"
                  stroke="#059669"
                  strokeWidth={2.25}
                  fill="url(#salesFill)"
                />
                <Area
                  type="monotone"
                  dataKey="netProfit"
                  name="Net Profit"
                  stroke="#0284c7"
                  strokeWidth={2.25}
                  fill="url(#profitFill)"
                />
                <Area
                  type="monotone"
                  dataKey="due"
                  name="New Due"
                  stroke="#e11d48"
                  strokeWidth={2.25}
                  fill="url(#dueFill)"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

interface DailyCategoryChartProps {
  data: CategorySalesBreakdownPoint[];
  selectedDate: string;
  currency: string;
}

export function DailyCategoryChart({
  data,
  selectedDate,
  currency,
}: DailyCategoryChartProps) {
  const formattedDate = formatDisplayDate(selectedDate);

  return (
    <section className="ql-card rounded-3xl p-4 sm:p-6">
      <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-sky-200/70">
            <PieChart className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold tracking-tight text-slate-900">
              Category-wise Sales Breakdown · {formattedDate}
            </h2>
            <p className="text-xs text-slate-500">
              Revenue and net profit split by product category for the selected
              day.
            </p>
          </div>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-60 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center">
          <PieChart className="h-8 w-8 text-slate-300" />
          <p className="mt-2.5 text-sm font-semibold text-slate-700">
            No category sales on {formattedDate}
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Select another day or record a new POS sale to inspect category
            revenue distribution.
          </p>
          <Link
            href="/sales"
            className="ql-tap mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Sale
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-64 w-full min-w-0 sm:h-72 lg:col-span-7">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={data}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="4 4"
                  horizontal={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                  tickFormatter={formatCompactAxisValue}
                />
                <YAxis
                  type="category"
                  dataKey="categoryName"
                  width={110}
                  tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(241, 245, 249, 0.75)" }}
                  content={<CategoryTooltip currency={currency} />}
                />
                <Bar
                  dataKey="revenue"
                  name="Sales Revenue"
                  radius={[0, 8, 8, 0]}
                  maxBarSize={26}
                >
                  {data.map((entry) => (
                    <Cell key={entry.categoryId} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2.5 lg:col-span-5">
            {data.map((cat) => (
              <div
                key={`${cat.categoryId}-${cat.categoryName}`}
                className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate text-xs font-bold text-slate-900">
                      {cat.categoryName}
                    </span>
                  </div>
                  <span className="tabular-nums shrink-0 text-xs font-bold text-slate-900">
                    {formatCurrency(cat.revenue, currency)}
                  </span>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(2, cat.sharePct))}%`,
                      backgroundColor: cat.color,
                    }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="tabular-nums">
                    {cat.units} {cat.units === 1 ? "unit" : "units"} ·{" "}
                    {cat.sharePct}% share
                  </span>
                  <span
                    className={cn(
                      "tabular-nums font-semibold",
                      cat.profit >= 0 ? "text-emerald-700" : "text-rose-600"
                    )}
                  >
                    Profit: {formatCurrency(cat.profit, currency)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
