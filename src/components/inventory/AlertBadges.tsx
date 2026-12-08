"use client";

import React from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, PackageX } from "lucide-react";
import { getProductAlerts, type ProductAlerts } from "@/lib/alerts";
import { cn } from "@/lib/utils";
import type { Product } from "@/types";

interface AlertBadgesProps {
  product: Pick<Product, "quantity" | "lowStockThreshold" | "expiryDate">;
  alerts?: ProductAlerts;
  showHealthy?: boolean;
  compact?: boolean;
}

export function AlertBadges({
  product,
  alerts: precomputedAlerts,
  showHealthy = false,
  compact = false,
}: AlertBadgesProps) {
  const alerts = precomputedAlerts ?? getProductAlerts(product);
  const { stock, expiry } = alerts;

  const badgeSize = compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {stock.status === "out_of_stock" && (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 font-semibold text-rose-700",
            badgeSize
          )}
        >
          <PackageX className="h-3 w-3 shrink-0" />
          Out of Stock
        </span>
      )}

      {stock.status === "low_stock" && (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 font-semibold text-amber-800",
            badgeSize
          )}
        >
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Low Stock
        </span>
      )}

      {expiry.status === "expired" && (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 font-semibold text-rose-700",
            badgeSize
          )}
        >
          <CalendarClock className="h-3 w-3 shrink-0" />
          Expired
        </span>
      )}

      {expiry.status === "expiring_soon" && (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 font-semibold text-amber-800",
            badgeSize
          )}
          title={
            expiry.daysUntilExpiry === 0
              ? "Expires today"
              : `Expires in ${expiry.daysUntilExpiry} day${expiry.daysUntilExpiry === 1 ? "" : "s"}`
          }
        >
          <CalendarClock className="h-3 w-3 shrink-0" />
          Expiring Soon
          {expiry.daysUntilExpiry !== null && !compact && (
            <span className="font-normal text-amber-700">
              ({expiry.daysUntilExpiry === 0 ? "Today" : `${expiry.daysUntilExpiry}d`})
            </span>
          )}
        </span>
      )}

      {showHealthy && !alerts.hasAnyAlert && (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 font-medium text-emerald-700",
            badgeSize
          )}
        >
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Healthy
        </span>
      )}
    </div>
  );
}
