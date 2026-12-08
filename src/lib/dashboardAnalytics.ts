import {
  getProductAlerts,
  getTodayISODate,
  getUrgentRestockProducts,
  parseLocalDate,
  type ExpiryAlertInfo,
  type StockAlertInfo,
} from "@/lib/alerts";
import { toLocalCalendarDate } from "@/lib/customerService";
import { CATEGORY_COLOR_PRESETS } from "@/lib/inventory-service";
import { calculateRemainingStockValue } from "@/lib/salesService";
import { roundMoney } from "@/lib/utils";
import type {
  Category,
  DuePayment,
  Product,
  Sale,
  StockHistory,
} from "@/types";

export type DashboardViewMode = "daily" | "monthly";

export interface DashboardKPIs {
  stockAddedCost: number;
  stockAddedUnits: number;
  stockAddedCount: number;
  remainingStockValue: number;
  totalProducts: number;
  totalInventoryUnits: number;
  salesRevenue: number;
  salesCost: number;
  salesCount: number;
  netProfit: number;
  profitMarginPct: number;
  newDueGenerated: number;
  newDueInvoicesCount: number;
  dueCollected: number;
  dueCollectionsCount: number;
  totalOutstandingDue: number;
  customersWithDueCount: number;
}

export interface MonthlyChartPoint {
  day: string;
  dayNum: number;
  date: string;
  label: string;
  sales: number;
  netProfit: number;
  due: number;
  invoiceCount: number;
}

export interface CategorySalesBreakdownPoint {
  categoryId: string;
  categoryName: string;
  color: string;
  revenue: number;
  profit: number;
  units: number;
  sharePct: number;
}

export interface ExpiringAlertItem {
  product: Product;
  expiry: ExpiryAlertInfo;
}

export interface LowStockAlertItem {
  product: Product;
  stock: StockAlertInfo;
}

export type ActivityItem =
  | {
      kind: "sale";
      id: string;
      date: string;
      sortTimestamp: number;
      sale: Sale;
    }
  | {
      kind: "stock_in";
      id: string;
      date: string;
      sortTimestamp: number;
      entry: StockHistory;
    }
  | {
      kind: "due_collection";
      id: string;
      date: string;
      sortTimestamp: number;
      payment: DuePayment;
    };

export type ActivityTypeFilter = "all" | "sale" | "stock_in" | "due_collection";

export function getCurrentMonthISO(referenceDate: Date = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getDaysInMonth(monthISO: string): number {
  const match = monthISO.match(/^(\d{4})-(\d{2})$/);
  if (!match) return 30;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return new Date(year, month, 0).getDate();
}

export function formatMonthLabel(monthISO: string): string {
  const match = monthISO.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthISO;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function shiftMonthISO(monthISO: string, deltaMonths: number): string {
  const match = monthISO.match(/^(\d{4})-(\d{2})$/);
  if (!match) return getCurrentMonthISO();
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1 + deltaMonths,
    1
  );
  return getCurrentMonthISO(date);
}

export function shiftDayISO(dayISO: string, deltaDays: number): string {
  const parsed = parseLocalDate(dayISO) ?? new Date();
  const next = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate() + deltaDays
  );
  return getTodayISODate(next);
}

export function matchesSelectedPeriod(
  rawDate: string | undefined | null,
  mode: DashboardViewMode,
  selectedDate: string,
  selectedMonth: string
): boolean {
  if (!rawDate) return false;
  const localDate = toLocalCalendarDate(rawDate);
  if (mode === "daily") {
    return localDate === selectedDate;
  }
  return localDate.slice(0, 7) === selectedMonth;
}

export function computeDashboardKPIs(params: {
  products: Product[];
  sales: Sale[];
  stockHistory: StockHistory[];
  duePayments: DuePayment[];
  totalOutstandingDue: number;
  customersWithDueCount: number;
  mode: DashboardViewMode;
  selectedDate: string;
  selectedMonth: string;
}): DashboardKPIs {
  const {
    products,
    sales,
    stockHistory,
    duePayments,
    totalOutstandingDue,
    customersWithDueCount,
    mode,
    selectedDate,
    selectedMonth,
  } = params;

  const remainingStockValue = calculateRemainingStockValue(products);
  let totalInventoryUnits = 0;
  for (const p of products) {
    totalInventoryUnits += Math.max(0, Number(p.quantity) || 0);
  }

  let stockAddedCost = 0;
  let stockAddedUnits = 0;
  let stockAddedCount = 0;

  for (const entry of stockHistory) {
    const isStockIn =
      (entry.type === "initial" || entry.type === "restock") &&
      entry.quantityAdded > 0;
    if (!isStockIn) continue;
    if (!matchesSelectedPeriod(entry.date, mode, selectedDate, selectedMonth)) {
      continue;
    }
    stockAddedCost += Math.max(0, Number(entry.totalCost) || 0);
    stockAddedUnits += Math.max(0, Number(entry.quantityAdded) || 0);
    stockAddedCount += 1;
  }

  let salesRevenue = 0;
  let salesCost = 0;
  let netProfit = 0;
  let salesCount = 0;
  let newDueGenerated = 0;
  let newDueInvoicesCount = 0;

  for (const sale of sales) {
    if (
      !matchesSelectedPeriod(sale.saleDate, mode, selectedDate, selectedMonth)
    ) {
      continue;
    }
    salesRevenue += Number(sale.totalRevenue) || 0;
    salesCost += Number(sale.totalCost) || 0;
    netProfit += Number(sale.netProfit) || 0;
    salesCount += 1;
    if (sale.dueAmount > 0) {
      newDueGenerated += Number(sale.dueAmount) || 0;
      newDueInvoicesCount += 1;
    }
  }

  let dueCollected = 0;
  let dueCollectionsCount = 0;
  for (const payment of duePayments) {
    if (
      !matchesSelectedPeriod(payment.paidAt, mode, selectedDate, selectedMonth)
    ) {
      continue;
    }
    dueCollected += Math.max(0, Number(payment.amount) || 0);
    dueCollectionsCount += 1;
  }

  const safeRevenue = roundMoney(salesRevenue);
  const safeProfit = roundMoney(netProfit);
  const profitMarginPct =
    safeRevenue > 0 ? roundMoney((safeProfit / safeRevenue) * 100) : 0;

  return {
    stockAddedCost: roundMoney(stockAddedCost),
    stockAddedUnits: roundMoney(stockAddedUnits),
    stockAddedCount,
    remainingStockValue,
    totalProducts: products.length,
    totalInventoryUnits: roundMoney(totalInventoryUnits),
    salesRevenue: safeRevenue,
    salesCost: roundMoney(salesCost),
    salesCount,
    netProfit: safeProfit,
    profitMarginPct,
    newDueGenerated: roundMoney(newDueGenerated),
    newDueInvoicesCount,
    dueCollected: roundMoney(dueCollected),
    dueCollectionsCount,
    totalOutstandingDue: roundMoney(totalOutstandingDue),
    customersWithDueCount,
  };
}

export function buildMonthlyChartData(params: {
  sales: Sale[];
  monthISO: string;
}): MonthlyChartPoint[] {
  const { sales, monthISO } = params;
  const daysInMonth = getDaysInMonth(monthISO);
  const match = monthISO.match(/^(\d{4})-(\d{2})$/);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const monthIdx = match ? Number(match[2]) - 1 : new Date().getMonth();

  const buckets = new Map<
    string,
    { sales: number; netProfit: number; due: number; invoiceCount: number }
  >();

  for (const sale of sales) {
    const localDate = toLocalCalendarDate(sale.saleDate);
    if (localDate.slice(0, 7) !== monthISO) continue;
    const existing = buckets.get(localDate) ?? {
      sales: 0,
      netProfit: 0,
      due: 0,
      invoiceCount: 0,
    };
    existing.sales += Number(sale.totalRevenue) || 0;
    existing.netProfit += Number(sale.netProfit) || 0;
    existing.due += Number(sale.dueAmount) || 0;
    existing.invoiceCount += 1;
    buckets.set(localDate, existing);
  }

  const points: MonthlyChartPoint[] = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dayStr = String(d).padStart(2, "0");
    const isoDate = `${monthISO}-${dayStr}`;
    const dateObj = new Date(year, monthIdx, d);
    const label = dateObj.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    const bucket = buckets.get(isoDate);
    points.push({
      day: String(d),
      dayNum: d,
      date: isoDate,
      label,
      sales: roundMoney(bucket?.sales ?? 0),
      netProfit: roundMoney(bucket?.netProfit ?? 0),
      due: roundMoney(bucket?.due ?? 0),
      invoiceCount: bucket?.invoiceCount ?? 0,
    });
  }

  return points;
}

const FALLBACK_CHART_COLORS = [
  ...CATEGORY_COLOR_PRESETS,
  "#2563eb",
  "#9333ea",
  "#db2777",
];

export function buildDailyCategoryBreakdown(params: {
  sales: Sale[];
  products: Product[];
  categories: Category[];
  selectedDate: string;
}): CategorySalesBreakdownPoint[] {
  const { sales, products, categories, selectedDate } = params;

  const productById = new Map<string, Product>();
  for (const p of products) {
    productById.set(p.id, p);
  }

  const categoryColorById = new Map<string, string>();
  const categoryColorByName = new Map<string, string>();
  categories.forEach((cat, idx) => {
    const color =
      cat.color || FALLBACK_CHART_COLORS[idx % FALLBACK_CHART_COLORS.length];
    categoryColorById.set(cat.id, color);
    categoryColorByName.set(cat.name.toLowerCase(), color);
  });

  const aggregated = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      color?: string;
      revenue: number;
      profit: number;
      units: number;
    }
  >();

  let totalRevenue = 0;

  for (const sale of sales) {
    if (toLocalCalendarDate(sale.saleDate) !== selectedDate) continue;
    for (const item of sale.items) {
      const prod = productById.get(item.productId);
      const categoryId = prod?.categoryId || "__uncategorized__";
      const categoryName = prod?.categoryName?.trim() || "Uncategorized";
      const key = `${categoryId}::${categoryName.toLowerCase()}`;

      const itemRevenue = Number(item.subtotal) || 0;
      const itemCost =
        (Number(item.quantity) || 0) * (Number(item.costPriceAtSale) || 0);
      const itemProfit = itemRevenue - itemCost;
      const itemUnits = Number(item.quantity) || 0;

      totalRevenue += itemRevenue;

      const existing = aggregated.get(key) ?? {
        categoryId,
        categoryName,
        color:
          (prod?.categoryId && categoryColorById.get(prod.categoryId)) ||
          categoryColorByName.get(categoryName.toLowerCase()),
        revenue: 0,
        profit: 0,
        units: 0,
      };
      existing.revenue += itemRevenue;
      existing.profit += itemProfit;
      existing.units += itemUnits;
      aggregated.set(key, existing);
    }
  }

  const list = Array.from(aggregated.values()).sort(
    (a, b) => b.revenue - a.revenue
  );

  return list.map((row, idx) => {
    const rev = roundMoney(row.revenue);
    return {
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      color:
        row.color || FALLBACK_CHART_COLORS[idx % FALLBACK_CHART_COLORS.length],
      revenue: rev,
      profit: roundMoney(row.profit),
      units: roundMoney(row.units),
      sharePct: totalRevenue > 0 ? roundMoney((rev / totalRevenue) * 100) : 0,
    };
  });
}

export function buildDashboardAlertLists(products: Product[]): {
  lowStockItems: LowStockAlertItem[];
  lowStockCount: number;
  outOfStockCount: number;
  expiringItems: ExpiringAlertItem[];
  expiredCount: number;
  expiringSoonCount: number;
} {
  const urgentRestock = getUrgentRestockProducts(products);
  const lowStockItems: LowStockAlertItem[] = urgentRestock.map((product) => ({
    product,
    stock: getProductAlerts(product).stock,
  }));

  const outOfStockCount = lowStockItems.filter(
    (item) => item.stock.status === "out_of_stock"
  ).length;
  const lowStockCount = lowStockItems.length - outOfStockCount;

  const expiringItems: ExpiringAlertItem[] = [];
  let expiredCount = 0;
  let expiringSoonCount = 0;

  for (const product of products) {
    const { expiry } = getProductAlerts(product);
    if (expiry.status === "expired") {
      expiredCount += 1;
      expiringItems.push({ product, expiry });
    } else if (expiry.status === "expiring_soon") {
      expiringSoonCount += 1;
      expiringItems.push({ product, expiry });
    }
  }

  expiringItems.sort((a, b) => {
    const daysA = a.expiry.daysUntilExpiry ?? Number.MAX_SAFE_INTEGER;
    const daysB = b.expiry.daysUntilExpiry ?? Number.MAX_SAFE_INTEGER;
    if (daysA !== daysB) return daysA - daysB;
    return a.product.name.localeCompare(b.product.name);
  });

  return {
    lowStockItems,
    lowStockCount,
    outOfStockCount,
    expiringItems,
    expiredCount,
    expiringSoonCount,
  };
}

function resolveSortTimestamp(
  calendarDate: string,
  isoTimestamp?: string
): number {
  if (isoTimestamp) {
    const parsed = new Date(isoTimestamp);
    if (!Number.isNaN(parsed.getTime())) {
      if (getTodayISODate(parsed) === calendarDate) {
        return parsed.getTime();
      }
    }
  }
  const local = parseLocalDate(calendarDate);
  return local ? local.getTime() : 0;
}

export function buildRecentActivityFeed(params: {
  sales: Sale[];
  stockHistory: StockHistory[];
  duePayments: DuePayment[];
  mode: DashboardViewMode;
  selectedDate: string;
  selectedMonth: string;
  onlySelectedPeriod: boolean;
  typeFilter: ActivityTypeFilter;
  limit?: number;
}): ActivityItem[] {
  const {
    sales,
    stockHistory,
    duePayments,
    mode,
    selectedDate,
    selectedMonth,
    onlySelectedPeriod,
    typeFilter,
    limit = 20,
  } = params;

  const items: ActivityItem[] = [];

  if (typeFilter === "all" || typeFilter === "sale") {
    for (const sale of sales) {
      const date = toLocalCalendarDate(sale.saleDate);
      if (
        onlySelectedPeriod &&
        !matchesSelectedPeriod(date, mode, selectedDate, selectedMonth)
      ) {
        continue;
      }
      items.push({
        kind: "sale",
        id: `sale-${sale.id}`,
        date,
        sortTimestamp: resolveSortTimestamp(date, sale.createdAt),
        sale,
      });
    }
  }

  if (typeFilter === "all" || typeFilter === "stock_in") {
    for (const entry of stockHistory) {
      const isStockIn =
        (entry.type === "initial" || entry.type === "restock") &&
        entry.quantityAdded > 0;
      if (!isStockIn) continue;
      const date = toLocalCalendarDate(entry.date);
      if (
        onlySelectedPeriod &&
        !matchesSelectedPeriod(date, mode, selectedDate, selectedMonth)
      ) {
        continue;
      }
      items.push({
        kind: "stock_in",
        id: `stock-${entry.id}`,
        date,
        sortTimestamp: resolveSortTimestamp(date, entry.createdAt),
        entry,
      });
    }
  }

  if (typeFilter === "all" || typeFilter === "due_collection") {
    for (const payment of duePayments) {
      const date = toLocalCalendarDate(payment.paidAt);
      if (
        onlySelectedPeriod &&
        !matchesSelectedPeriod(date, mode, selectedDate, selectedMonth)
      ) {
        continue;
      }
      items.push({
        kind: "due_collection",
        id: `due-${payment.id}`,
        date,
        sortTimestamp: resolveSortTimestamp(date, payment.paidAt),
        payment,
      });
    }
  }

  items.sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.sortTimestamp - a.sortTimestamp;
  });

  return items.slice(0, limit);
}
