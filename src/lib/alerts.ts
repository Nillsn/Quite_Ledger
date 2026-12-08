import type { Product } from "@/types";

export type StockAlertStatus = "out_of_stock" | "low_stock" | "in_stock";
export type ExpiryAlertStatus = "expired" | "expiring_soon" | "valid" | "none";
export type AlertTone = "red" | "amber" | "emerald" | "slate";

export interface StockAlertInfo {
  status: StockAlertStatus;
  label: string | null;
  tone: AlertTone;
  isLowOrOut: boolean;
}

export interface ExpiryAlertInfo {
  status: ExpiryAlertStatus;
  label: string | null;
  tone: AlertTone;
  daysUntilExpiry: number | null;
}

export interface ProductAlerts {
  stock: StockAlertInfo;
  expiry: ExpiryAlertInfo;
  hasAnyAlert: boolean;
  urgencyScore: number;
}

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;
export const EXPIRY_WARNING_DAYS = 30;

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Returns today's local calendar date formatted as `YYYY-MM-DD`.
 */
export function getTodayISODate(referenceDate: Date = new Date()): string {
  return `${referenceDate.getFullYear()}-${pad2(referenceDate.getMonth() + 1)}-${pad2(referenceDate.getDate())}`;
}

/**
 * Returns the first day of the current local month formatted as `YYYY-MM-DD`.
 */
export function getStartOfMonthISODate(referenceDate: Date = new Date()): string {
  return `${referenceDate.getFullYear()}-${pad2(referenceDate.getMonth() + 1)}-01`;
}

/**
 * Parses an ISO date string (`YYYY-MM-DD` or full ISO timestamp) into local midnight
 * so date-only comparisons never drift due to UTC timezone offsets.
 */
export function parseLocalDate(isoDate?: string | null): Date | null {
  if (!isoDate) return null;
  const trimmed = isoDate.trim();
  if (!trimmed) return null;

  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const parsed = new Date(year, month - 1, day);
    if (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    ) {
      return parsed;
    }
    return null;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Evaluates Low Stock (`quantity > 0 && quantity <= lowStockThreshold`)
 * and Out of Stock (`quantity === 0`) status for a product.
 */
export function getStockAlert(
  quantity: number,
  lowStockThreshold: number = DEFAULT_LOW_STOCK_THRESHOLD
): StockAlertInfo {
  const safeQty = Number.isFinite(quantity) ? quantity : 0;
  const threshold = Number.isFinite(lowStockThreshold)
    ? lowStockThreshold
    : DEFAULT_LOW_STOCK_THRESHOLD;

  if (safeQty <= 0) {
    return {
      status: "out_of_stock",
      label: "Out of Stock",
      tone: "red",
      isLowOrOut: true,
    };
  }

  if (safeQty > 0 && safeQty <= threshold) {
    return {
      status: "low_stock",
      label: "Low Stock",
      tone: "amber",
      isLowOrOut: true,
    };
  }

  return {
    status: "in_stock",
    label: null,
    tone: "emerald",
    isLowOrOut: false,
  };
}

/**
 * Evaluates Expiry status:
 * - Past today -> "Expired" (red)
 * - Within next 30 days (0..30 days) -> "Expiring Soon" (amber)
 * - Beyond 30 days -> "valid"
 * - No expiryDate -> "none"
 */
export function getExpiryAlert(
  expiryDate?: string | null,
  referenceDate: Date = new Date()
): ExpiryAlertInfo {
  const parsedExpiry = parseLocalDate(expiryDate);
  if (!parsedExpiry) {
    return {
      status: "none",
      label: null,
      tone: "slate",
      daysUntilExpiry: null,
    };
  }

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const daysUntilExpiry = Math.round(
    (parsedExpiry.getTime() - todayMidnight.getTime()) / MS_PER_DAY
  );

  if (daysUntilExpiry < 0) {
    return {
      status: "expired",
      label: "Expired",
      tone: "red",
      daysUntilExpiry,
    };
  }

  if (daysUntilExpiry <= EXPIRY_WARNING_DAYS) {
    return {
      status: "expiring_soon",
      label: "Expiring Soon",
      tone: "amber",
      daysUntilExpiry,
    };
  }

  return {
    status: "valid",
    label: null,
    tone: "slate",
    daysUntilExpiry,
  };
}

/**
 * Computes combined stock and expiry alerts plus an urgency score (higher = more urgent).
 */
export function getProductAlerts(
  product: Pick<Product, "quantity" | "lowStockThreshold" | "expiryDate">,
  referenceDate: Date = new Date()
): ProductAlerts {
  const stock = getStockAlert(product.quantity, product.lowStockThreshold);
  const expiry = getExpiryAlert(product.expiryDate, referenceDate);

  let urgencyScore = 0;
  if (stock.status === "out_of_stock") {
    urgencyScore += 1000;
  } else if (stock.status === "low_stock") {
    const threshold = Math.max(product.lowStockThreshold || DEFAULT_LOW_STOCK_THRESHOLD, 1);
    const ratioPenalty = Math.max(0, 1 - product.quantity / threshold);
    urgencyScore += 500 + Math.round(ratioPenalty * 200) - Math.min(product.quantity, 99);
  }

  if (expiry.status === "expired") {
    urgencyScore += 150;
  } else if (expiry.status === "expiring_soon") {
    urgencyScore += 75;
  }

  return {
    stock,
    expiry,
    hasAnyAlert:
      stock.isLowOrOut ||
      expiry.status === "expired" ||
      expiry.status === "expiring_soon",
    urgencyScore,
  };
}

/**
 * Filters and sorts Out-of-Stock and Low-Stock products by urgency (most urgent first).
 */
export function getUrgentRestockProducts(
  products: Product[],
  referenceDate: Date = new Date()
): Product[] {
  return products
    .filter((product) => {
      const { stock } = getProductAlerts(product, referenceDate);
      return stock.isLowOrOut;
    })
    .sort((a, b) => {
      const alertA = getProductAlerts(a, referenceDate);
      const alertB = getProductAlerts(b, referenceDate);
      if (alertB.urgencyScore !== alertA.urgencyScore) {
        return alertB.urgencyScore - alertA.urgencyScore;
      }
      if (a.quantity !== b.quantity) {
        return a.quantity - b.quantity;
      }
      return a.name.localeCompare(b.name);
    });
}
