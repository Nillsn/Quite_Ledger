"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Banknote,
  LayoutDashboard,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  RefreshCw,
  Settings,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import {
  DueCollectionProvider,
  useDueCollection,
} from "@/context/DueCollectionContext";
import { getBusinessTypeLabel } from "@/lib/shop-service";
import { cn } from "@/lib/utils";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { RoleBadge } from "@/components/RoleBadge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inventory", label: "Inventory", icon: Package },
  { href: "/restock", label: "Restock", icon: RefreshCw },
  { href: "/sales", label: "Sales", icon: ReceiptText },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isRouteActive(pathname: string, href: string): boolean {
  const cleanPath = pathname.endsWith("/") && pathname.length > 1
    ? pathname.slice(0, -1)
    : pathname;
  if (href === "/") {
    return cleanPath === "/";
  }
  return cleanPath === href || cleanPath.startsWith(`${href}/`);
}

function ShopAvatar({
  logoBase64,
  logoUrl,
  shopName,
  size = "md",
}: {
  logoBase64?: string;
  logoUrl?: string;
  shopName: string;
  size?: "sm" | "md";
}) {
  const src = logoBase64 || logoUrl;
  const dims = size === "sm" ? "h-9 w-9 rounded-xl" : "h-10 w-10 rounded-xl";

  if (src) {
    return (
      <div
        className={cn(
          dims,
          "shrink-0 overflow-hidden border border-slate-200 bg-white p-0.5"
        )}
      >
        <Image
          src={src}
          alt={`${shopName} logo`}
          width={40}
          height={40}
          unoptimized
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        dims,
        "flex shrink-0 items-center justify-center bg-emerald-600 text-white shadow-xs"
      )}
    >
      <Store className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
    </div>
  );
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { user, shop, role, signOut } = useAuth();
  const { customersWithDueCount, openCollectDueModal } = useDueCollection();
  const [collapsed, setCollapsed] = useState(false);

  const businessLabel = shop
    ? getBusinessTypeLabel(shop.businessType, shop.customBusinessType)
    : "Shop";

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success("Signed out.");
    } catch {
      toast.error("Failed to sign out.");
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden md:flex md:flex-col md:sticky md:top-0 md:h-screen md:shrink-0 border-r border-slate-200/80 bg-white transition-all duration-200",
          collapsed ? "md:w-20" : "md:w-64"
        )}
      >
        {/* Brand + Collapse Toggle */}
        <div
          className={cn(
            "flex h-16 items-center border-b border-slate-100 px-4",
            collapsed ? "justify-center" : "justify-between"
          )}
        >
          {!collapsed && (
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <Store className="h-4 w-4" />
              </div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                QuiteLedger
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-5 w-5" />
            ) : (
              <PanelLeftClose className="h-5 w-5" />
            )}
          </button>
        </div>

        {/* Active Shop Summary */}
        {shop && (
          <div
            className={cn(
              "border-b border-slate-100 p-3",
              collapsed && "flex justify-center"
            )}
          >
            <Link
              href="/settings"
              title={shop.name}
              className={cn(
                "flex items-center gap-3 rounded-2xl bg-slate-50 p-2.5 transition hover:bg-slate-100",
                collapsed && "justify-center p-1.5"
              )}
            >
              <ShopAvatar
                logoBase64={shop.logoBase64}
                logoUrl={shop.logoUrl}
                shopName={shop.name}
              />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {shop.name}
                  </p>
                  <p className="truncate text-xs font-medium text-emerald-700">
                    {businessLabel}
                  </p>
                </div>
              )}
            </Link>
          </div>
        )}

        {/* Desktop Nav Links */}
        <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  collapsed && "justify-center px-0",
                  active
                    ? "bg-emerald-50 text-emerald-700 font-semibold"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    active ? "text-emerald-600" : "text-slate-400"
                  )}
                />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* User / Sign Out Footer */}
        <div className="border-t border-slate-100 p-3">
          {!collapsed && user?.email && (
            <p className="mb-2 truncate px-2 text-xs text-slate-400">
              {user.email}
            </p>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700",
              collapsed && "justify-center px-0"
            )}
          >
            <LogOut className="h-5 w-5 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Header */}
        <header className="sticky top-0 z-20 hidden h-14 items-center justify-between border-b border-slate-200/80 bg-white/95 px-6 backdrop-blur md:flex">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="truncate text-sm font-semibold text-slate-800">
              {shop?.name ?? "QuiteLedger"}
            </span>
            {shop && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                {businessLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {shop && (
              <button
                type="button"
                onClick={() => openCollectDueModal()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <Banknote className="h-3.5 w-3.5" />
                <span>Collect Due</span>
                {customersWithDueCount > 0 && (
                  <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold leading-none">
                    {customersWithDueCount}
                  </span>
                )}
              </button>
            )}
            {user?.email && (
              <span className="hidden truncate text-xs text-slate-500 lg:inline">
                {user.email}
              </span>
            )}
            <Link
              href="/settings/team"
              title="Manage team & admin roles"
              className="inline-flex items-center gap-2 rounded-full transition hover:opacity-85"
            >
              <RoleBadge role={role} size="sm" />
            </Link>
            <Link
              href="/settings/team"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Team
            </Link>
          </div>
        </header>

        {/* Mobile Sticky Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur md:hidden">
          {shop ? (
            <Link href="/settings" className="flex min-w-0 items-center gap-2.5">
              <ShopAvatar
                logoBase64={shop.logoBase64}
                logoUrl={shop.logoUrl}
                shopName={shop.name}
                size="sm"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">
                  {shop.name}
                </p>
                <p className="truncate text-[11px] font-medium text-emerald-700">
                  {businessLabel}
                </p>
              </div>
            </Link>
          ) : (
            <span className="text-sm font-bold text-slate-900">
              QuiteLedger
            </span>
          )}

          <div className="flex shrink-0 items-center gap-2">
            {shop && (
              <button
                type="button"
                onClick={() => openCollectDueModal()}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs transition active:bg-emerald-700"
              >
                <Banknote className="h-3.5 w-3.5" />
                <span>Collect Due</span>
              </button>
            )}
            <Link
              href="/settings/team"
              className="shrink-0"
              aria-label="View role and team settings"
            >
              {role ? (
                <RoleBadge role={role} size="sm" />
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                  QuiteLedger
                </span>
              )}
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 md:py-8 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid h-16 grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium transition-colors",
                  active
                    ? "text-emerald-600 font-semibold"
                    : "text-slate-500 active:text-slate-800"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                    active && "bg-emerald-50"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <DueCollectionProvider>
        <AppShellInner>{children}</AppShellInner>
      </DueCollectionProvider>
    </ProtectedRoute>
  );
}
