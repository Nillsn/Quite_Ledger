"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DatabaseBackup, LayoutGrid, ShieldCheck, Store } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/settings", label: "Shop Profile", icon: Store },
  { href: "/settings/team", label: "Team & Admins", icon: ShieldCheck },
  { href: "/settings/reset", label: "Backup & Reset", icon: DatabaseBackup },
  { href: "/admin", label: "Admin Panel", icon: LayoutGrid },
];

export function SettingsNav() {
  const pathname = usePathname() || "/settings";
  const cleanPath =
    pathname.endsWith("/") && pathname.length > 1
      ? pathname.slice(0, -1)
      : pathname;

  return (
    <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-xs">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = cleanPath === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition",
              active
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">{tab.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
