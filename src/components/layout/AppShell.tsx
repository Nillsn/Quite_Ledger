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
  Plus,
  ReceiptText,
  RefreshCw,
  Settings,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useDueCollection } from "@/context/DueCollectionContext";
import { getBusinessTypeLabel } from "@/lib/shop-service";
import { cn } from "@/lib/utils";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { RoleBadge } from "@/components/RoleBadge";
import { BrandLogo } from "@/components/BrandLogo";

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "operations" | "ledger";
  isPrimaryAction?: boolean;
  desktopOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    mobileLabel: "Home",
    icon: LayoutDashboard,
    group: "operations",
  },
  {
    href: "/inventory",
    label: "Inventory",
    mobileLabel: "Stock",
    icon: Package,
    group: "operations",
  },
  {
    href: "/sales",
    label: "POS & Sales",
    mobileLabel: "POS",
    icon: ReceiptText,
    group: "operations",
    isPrimaryAction: true,
  },
  {
    href: "/restock",
    label: "Restock",
    mobileLabel: "Restock",
    icon: RefreshCw,
    group: "operations",
  },
  {
    href: "/customers",
    label: "Customers & Dues",
    mobileLabel: "Dues",
    icon: Users,
    group: "ledger",
  },
  {
    href: "/admin",
    label: "Admin Panel",
    mobileLabel: "Admin",
    icon: ShieldCheck,
    group: "ledger",
    desktopOnly: true,
  },
  {
    href: "/settings",
    label: "Settings",
    mobileLabel: "Settings",
    icon: Settings,
    group: "ledger",
  },
];

function isRouteActive(pathname: string, href: string): boolean {
  const cleanPath =
    pathname.endsWith("/") && pathname.length > 1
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
          "shrink-0 overflow-hidden border border-slate-200/90 bg-white p-0.5 shadow-2xs"
        )}
      >
        <Image
          src={src}
          alt={`${shopName} logo`}
          width={40}
          height={40}
          unoptimized
          className="h-full w-full rounded-lg object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        dims,
        "flex shrink-0 items-center justify-center bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-xs"
      )}
    >
      <Store className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
    </div>
  );
}

function getInitials(email?: string | null, displayName?: string | null): string {
  const source = (displayName || email || "QL").trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { user, userProfile, shop, role, hasPermission, signOut } = useAuth();
  const { customersWithDueCount, openCollectDueModal } = useDueCollection();
  const [collapsed, setCollapsed] = useState(false);
  const canCollectDue = hasPermission("canCollectDue");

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

  const operationsNav = NAV_ITEMS.filter((item) => item.group === "operations");
  const ledgerNav = NAV_ITEMS.filter((item) => item.group === "ledger");

  return (
    <div className="flex min-h-screen bg-[#f6f8fa] text-slate-900">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden select-none md:flex md:flex-col md:sticky md:top-0 md:h-screen md:shrink-0 border-r border-slate-900/8 bg-white transition-all duration-200",
          collapsed ? "md:w-[78px]" : "md:w-64"
        )}
      >
        {/* Brand + Collapse Toggle */}
        <div
          className={cn(
            "flex h-16 items-center border-b border-slate-100 px-3.5",
            collapsed ? "justify-center" : "justify-between"
          )}
        >
          {!collapsed && (
            <Link href="/" className="flex items-center pl-0.5">
              <BrandLogo size="sm" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="ql-tap flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-800"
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

        {/* Active Shop Card */}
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
                "ql-tap flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/80 p-2.5 hover:border-slate-300/80 hover:bg-slate-100/80",
                collapsed && "justify-center border-transparent bg-transparent p-1"
              )}
            >
              <ShopAvatar
                logoBase64={shop.logoBase64}
                logoUrl={shop.logoUrl}
                shopName={shop.name}
              />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-bold text-slate-900">
                    {shop.name}
                  </p>
                  <p className="truncate text-[11px] font-semibold text-emerald-700">
                    {businessLabel}
                  </p>
                </div>
              )}
            </Link>
          </div>
        )}

        {/* Desktop Nav Links */}
        <nav
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
          aria-label="Main navigation"
        >
          <div>
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Operations
              </p>
            )}
            <div className="space-y-1">
              {operationsNav.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "ql-tap group relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                      collapsed && "justify-center px-0",
                      active
                        ? "bg-emerald-50/90 font-semibold text-emerald-800"
                        : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                    )}
                  >
                    {active && !collapsed && (
                      <span
                        className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-600"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={cn(
                        "h-[18px] w-[18px] shrink-0 transition-colors",
                        active
                          ? "text-emerald-600"
                          : "text-slate-400 group-hover:text-slate-600"
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>

          <div>
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Ledger &amp; System
              </p>
            )}
            <div className="space-y-1">
              {ledgerNav.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "ql-tap group relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                      collapsed && "justify-center px-0",
                      active
                        ? "bg-emerald-50/90 font-semibold text-emerald-800"
                        : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                    )}
                  >
                    {active && !collapsed && (
                      <span
                        className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-600"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={cn(
                        "h-[18px] w-[18px] shrink-0 transition-colors",
                        active
                          ? "text-emerald-600"
                          : "text-slate-400 group-hover:text-slate-600"
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>

        {/* Compact User Profile Footer */}
        <div className="border-t border-slate-100 p-3">
          {!collapsed && (
            <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-slate-50/90 px-2.5 py-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
                {getInitials(user?.email, userProfile?.displayName)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-800">
                  {userProfile?.displayName || user?.email?.split("@")[0] || "Account"}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {user?.email}
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            className={cn(
              "ql-tap flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700",
              collapsed && "justify-center px-0"
            )}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Header */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b border-slate-900/8 bg-white/85 px-6 backdrop-blur-md select-none md:flex">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="truncate font-display text-sm font-bold text-slate-900">
              {shop?.name ?? "QuiteLedger"}
            </span>
            {shop && (
              <span className="rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                {businessLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {shop && canCollectDue && (
              <button
                type="button"
                onClick={() => openCollectDueModal()}
                className="ql-tap inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
              >
                <Banknote className="h-4 w-4" />
                <span>Collect Due</span>
                {customersWithDueCount > 0 && (
                  <span className="tabular-nums rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold leading-none">
                    {customersWithDueCount}
                  </span>
                )}
              </button>
            )}
            <Link
              href="/admin"
              title="Open Admin Control Center"
              className="ql-tap inline-flex items-center rounded-full hover:opacity-85"
            >
              <RoleBadge role={role} size="sm" />
            </Link>
            <Link
              href="/admin"
              className="ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Admin
            </Link>
          </div>
        </header>

        {/* Mobile Sticky Frosted-Glass Header */}
        <header className="safe-area-top sticky top-0 z-30 border-b border-slate-900/8 bg-white/85 backdrop-blur-md select-none md:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            {shop ? (
              <Link
                href="/settings"
                className="ql-tap flex min-h-[44px] min-w-0 items-center gap-2.5"
              >
                <ShopAvatar
                  logoBase64={shop.logoBase64}
                  logoUrl={shop.logoUrl}
                  shopName={shop.name}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-bold text-slate-900">
                    {shop.name}
                  </p>
                  <p className="truncate text-[11px] font-semibold text-emerald-700">
                    {businessLabel}
                  </p>
                </div>
              </Link>
            ) : (
              <Link href="/" className="flex items-center">
                <BrandLogo size="sm" />
              </Link>
            )}

            <div className="flex shrink-0 items-center gap-1.5">
              {shop && canCollectDue && (
                <button
                  type="button"
                  onClick={() => openCollectDueModal()}
                  className="ql-tap inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                >
                  <Banknote className="h-3.5 w-3.5" />
                  <span>Collect</span>
                  {customersWithDueCount > 0 && (
                    <span className="tabular-nums rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-bold leading-none">
                      {customersWithDueCount}
                    </span>
                  )}
                </button>
              )}
              <Link
                href="/admin"
                className="ql-tap flex min-h-[38px] shrink-0 items-center"
                aria-label="Open Admin Control Center"
              >
                {role ? (
                  <RoleBadge role={role} size="sm" />
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    Admin
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:py-7 md:pb-10">
          {children}
        </main>
      </div>

      {/* Native-Style Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="safe-area-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-900/8 bg-white/95 shadow-[0_-4px_24px_rgba(15,23,42,0.06)] backdrop-blur-md select-none md:hidden"
      >
        <div className="grid h-16 grid-cols-6 items-end pb-1.5">
          {NAV_ITEMS.filter((item) => !item.desktopOnly).map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);

            if (item.isPrimaryAction) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="ql-tap flex flex-col items-center justify-end gap-0.5 px-0.5"
                >
                  <span
                    className={cn(
                      "-mt-4 flex h-11 w-11 items-center justify-center rounded-2xl shadow-md transition-all",
                      active
                        ? "bg-emerald-700 text-white ring-4 ring-emerald-100 shadow-emerald-700/30"
                        : "bg-emerald-600 text-white shadow-emerald-600/25"
                    )}
                  >
                    <Plus className="h-5 w-5 stroke-[2.5]" />
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-bold tracking-tight",
                      active ? "text-emerald-700" : "text-slate-700"
                    )}
                  >
                    {item.mobileLabel}
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "ql-tap flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] transition-colors",
                  active
                    ? "font-bold text-emerald-700"
                    : "font-medium text-slate-500 active:text-slate-900"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                    active && "bg-emerald-50"
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="max-w-full truncate">{item.mobileLabel}</span>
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
      <AppShellInner>{children}</AppShellInner>
    </ProtectedRoute>
  );
}
