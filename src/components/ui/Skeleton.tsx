"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("ql-skeleton rounded-xl", className)} />;
}

export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="ql-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-20 rounded-md" />
            <Skeleton className="h-8 w-8 rounded-xl" />
          </div>
          <Skeleton className="mt-3 h-7 w-28 rounded-lg" />
          <Skeleton className="mt-2.5 h-3 w-24 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export function ListRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="ql-card flex items-center justify-between gap-3 rounded-2xl p-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-40 max-w-full rounded-md" />
              <Skeleton className="h-3 w-28 rounded-md" />
            </div>
          </div>
          <Skeleton className="h-6 w-20 shrink-0 rounded-lg" />
        </div>
      ))}
    </div>
  );
}
