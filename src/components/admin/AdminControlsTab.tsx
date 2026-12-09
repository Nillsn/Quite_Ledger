"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Check,
  Database,
  DatabaseBackup,
  Download,
  FileJson,
  FileSpreadsheet,
  Fish,
  Info,
  Loader2,
  Pill,
  Save,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Store,
  Table2,
} from "lucide-react";
import { toast } from "sonner";
import { ShopLogoUpload } from "@/components/ShopLogoUpload";
import { safeRecordAuditLog } from "@/lib/audit-service";
import {
  exportCollectionCsv,
  exportShopBackup,
  type CsvExportTarget,
} from "@/lib/backupService";
import { BUSINESS_TYPE_OPTIONS, shopPaths } from "@/lib/shop-service";
import type { UpdateShopProfileInput } from "@/lib/shop-service";
import { cn, formatBytes } from "@/lib/utils";
import type { BusinessType, MemberRole, Shop, ShopMember } from "@/types";

const BUSINESS_ICONS: Record<
  BusinessType,
  React.ComponentType<{ className?: string }>
> = {
  grocery: ShoppingBasket,
  pharmacy: Pill,
  aquarium: Fish,
  custom: Sparkles,
};

const CURRENCY_OPTIONS = ["BDT", "USD", "EUR", "GBP", "INR"];

const CSV_TARGETS: Array<{
  id: CsvExportTarget;
  label: string;
  description: string;
}> = [
  { id: "products", label: "Products CSV", description: "Catalog & stock" },
  { id: "customers", label: "Customers CSV", description: "Directory & dues" },
  { id: "sales", label: "Sales CSV", description: "Invoices & profit" },
  {
    id: "duePayments",
    label: "Due Payments CSV",
    description: "Collection history",
  },
  {
    id: "stockHistory",
    label: "Stock History CSV",
    description: "Batch & restock logs",
  },
];

interface AdminControlsTabProps {
  shop: Shop;
  members: ShopMember[];
  currentMember: ShopMember | null;
  canManageTeam: boolean;
  canExportReports: boolean;
  actorUid: string;
  actorName: string;
  actorRole: MemberRole | null;
  onUpdateShop: (updates: UpdateShopProfileInput) => Promise<Shop>;
}

export function AdminControlsTab({
  shop,
  members,
  currentMember,
  canManageTeam,
  canExportReports,
  actorUid,
  actorName,
  actorRole,
  onUpdateShop,
}: AdminControlsTabProps) {
  const [name, setName] = useState(shop.name);
  const [businessType, setBusinessType] = useState<BusinessType>(
    shop.businessType
  );
  const [customBusinessType, setCustomBusinessType] = useState(
    shop.customBusinessType ?? ""
  );
  const [logoBase64, setLogoBase64] = useState<string | undefined>(
    shop.logoBase64 || undefined
  );
  const [currency, setCurrency] = useState(shop.currency || "BDT");
  const [phone, setPhone] = useState(shop.phone ?? "");
  const [address, setAddress] = useState(shop.address ?? "");
  const [saving, setSaving] = useState(false);

  const [exportingFormat, setExportingFormat] = useState<
    "json" | "excel" | "both" | CsvExportTarget | null
  >(null);

  const currentLogoBytes = logoBase64 ? new Blob([logoBase64]).size : 0;

  const activeCount = members.filter((m) => m.status === "active").length;
  const disabledCount = members.filter((m) => m.status === "disabled").length;
  const roleSyncOk = Boolean(currentMember && currentMember.shopId === shop.id);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTeam) {
      toast.error("Only the Super Admin can edit shop profile settings.");
      return;
    }
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      toast.error("Shop name must be at least 2 characters.");
      return;
    }
    if (businessType === "custom" && customBusinessType.trim().length < 2) {
      toast.error("Please enter your custom business type.");
      return;
    }

    setSaving(true);
    try {
      await onUpdateShop({
        name: trimmedName,
        businessType,
        customBusinessType:
          businessType === "custom" ? customBusinessType.trim() : "",
        logoBase64: logoBase64 ?? null,
        currency,
        phone,
        address,
      });
      toast.success("Shop profile & branding updated.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save shop profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleBackup = async (format: "json" | "excel" | "both") => {
    if (!canExportReports) {
      toast.error("Your account does not have export permission.");
      return;
    }
    setExportingFormat(format);
    try {
      const result = await exportShopBackup(shop.id, format);
      if (!result.cancelled) {
        safeRecordAuditLog({
          shopId: shop.id,
          action: "data.exported",
          actorUid,
          actorName,
          actorRole,
          targetLabel: result.filesDownloaded.join(", "),
          summary: `Exported ${format.toUpperCase()} shop backup (${result.filesDownloaded.join(", ")}).`,
          metadata: {
            format,
            products: result.counts.products,
            sales: result.counts.sales,
            customers: result.counts.customers,
          },
        });
        toast.success(
          `Backup ready: ${result.filesDownloaded.join(" & ")}`
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to export backup."
      );
    } finally {
      setExportingFormat(null);
    }
  };

  const handleCsvExport = async (target: CsvExportTarget) => {
    if (!canExportReports) {
      toast.error("Your account does not have export permission.");
      return;
    }
    setExportingFormat(target);
    try {
      const result = await exportCollectionCsv(shop.id, target);
      if (!result.cancelled) {
        safeRecordAuditLog({
          shopId: shop.id,
          action: "data.exported",
          actorUid,
          actorName,
          actorRole,
          targetLabel: result.filename,
          summary: `Exported ${target} CSV (${result.rowCount} rows).`,
          metadata: {
            format: "csv",
            collection: target,
            rowCount: result.rowCount,
          },
        });
        toast.success(`Exported ${result.filename} (${result.rowCount} rows).`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : `Failed to export ${target} CSV.`
      );
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
        {/* Shop Profile & Branding Quick Editor */}
        <form
          onSubmit={handleSaveShop}
          className="ql-card space-y-5 rounded-3xl p-5 sm:p-6 xl:col-span-7"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                <Store className="h-5 w-5 text-emerald-600" />
                Shop Profile &amp; Branding
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Update shop identity, logo, currency, and receipt contact info.
              </p>
            </div>
            {!canManageTeam && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800">
                <Info className="h-3.5 w-3.5" />
                View Only
              </span>
            )}
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold text-slate-700">
              Shop Logo
            </span>
            <ShopLogoUpload
              value={logoBase64}
              onChange={setLogoBase64}
              disabled={saving || !canManageTeam}
              sizeLabel={
                currentLogoBytes > 0
                  ? `Saved size: ${formatBytes(currentLogoBytes)}`
                  : undefined
              }
            />
          </div>

          <div>
            <label
              htmlFor="admin-shop-name"
              className="block text-xs font-semibold text-slate-700"
            >
              Shop Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="admin-shop-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={saving || !canManageTeam}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Business Type
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {BUSINESS_TYPE_OPTIONS.map((opt) => {
                const Icon = BUSINESS_ICONS[opt.value];
                const selected = businessType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={saving || !canManageTeam}
                    onClick={() => setBusinessType(opt.value)}
                    className={cn(
                      "ql-tap flex min-h-[48px] items-center gap-2.5 rounded-2xl border p-2.5 text-left transition disabled:opacity-75",
                      selected
                        ? "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        selected
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-900">
                      {opt.label}
                    </span>
                    {selected && (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                  </button>
                );
              })}
            </div>

            {businessType === "custom" && (
              <input
                type="text"
                required
                maxLength={100}
                value={customBusinessType}
                onChange={(e) => setCustomBusinessType(e.target.value)}
                disabled={saving || !canManageTeam}
                placeholder="Custom business category"
                className="mt-2.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="admin-shop-currency"
                className="block text-xs font-semibold text-slate-700"
              >
                Currency
              </label>
              <select
                id="admin-shop-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                disabled={saving || !canManageTeam}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
              >
                {CURRENCY_OPTIONS.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="admin-shop-phone"
                className="block text-xs font-semibold text-slate-700"
              >
                Shop Phone
              </label>
              <input
                id="admin-shop-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={saving || !canManageTeam}
                placeholder="+880 1XXX-XXXXXX"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-shop-address"
              className="block text-xs font-semibold text-slate-700"
            >
              Shop Address
            </label>
            <textarea
              id="admin-shop-address"
              rows={2}
              maxLength={300}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              disabled={saving || !canManageTeam}
              placeholder="Street, Market, City"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !canManageTeam}
              className="ql-tap inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save Shop Branding
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right Column: Diagnostics + Backup Hub */}
        <div className="space-y-6 xl:col-span-5">
          {/* Workspace Diagnostics */}
          <section className="ql-card rounded-3xl p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
              <Database className="h-5 w-5 text-emerald-600" />
              Workspace Diagnostics
            </h2>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-500">Shop ID</span>
                <code className="truncate font-mono font-semibold text-slate-800">
                  {shop.id}
                </code>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-500">Tenant Path</span>
                <code className="truncate font-mono text-slate-700">
                  {shopPaths.shop(shop.id)}
                </code>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-500">
                  Active / Disabled
                </span>
                <span className="tabular-nums font-bold text-slate-900">
                  {activeCount} active · {disabledCount} disabled
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-500">Storage Mode</span>
                <span className="font-semibold text-emerald-700">
                  {shop.logoStorageType === "base64"
                    ? "Base64 in Firestore"
                    : "Firebase Storage"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-500">
                  Role Sync Status
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 font-bold",
                    roleSyncOk ? "text-emerald-700" : "text-amber-700"
                  )}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {roleSyncOk ? "Synced & Verified" : "Sync Pending"}
                </span>
              </div>
            </div>
          </section>

          {/* 1-Click Data Backup & Export */}
          <section className="ql-card rounded-3xl p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
              <DatabaseBackup className="h-5 w-5 text-emerald-600" />
              1-Click Data Backup &amp; Export
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Download full archives or individual collection spreadsheets
              directly on web &amp; Android APK.
            </p>

            {!canExportReports && (
              <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                Export actions are disabled for your permission profile.
              </p>
            )}

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={!canExportReports || exportingFormat !== null}
                onClick={() => void handleBackup("json")}
                className="ql-tap flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50"
              >
                {exportingFormat === "json" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileJson className="h-4 w-4 text-emerald-400" />
                )}
                Full JSON Backup
              </button>

              <button
                type="button"
                disabled={!canExportReports || exportingFormat !== null}
                onClick={() => void handleBackup("excel")}
                className="ql-tap flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
              >
                {exportingFormat === "excel" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                Full Excel (.xlsx)
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Individual CSV Spreadsheets
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CSV_TARGETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!canExportReports || exportingFormat !== null}
                    onClick={() => void handleCsvExport(item.id)}
                    className="ql-tap flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 py-2 text-left text-xs transition hover:bg-white disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {item.label}
                      </p>
                      <p className="truncate text-[10px] text-slate-500">
                        {item.description}
                      </p>
                    </div>
                    {exportingFormat === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600" />
                    ) : (
                      <Table2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <Link
                href="/settings/reset"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                Open Safeguarded Data Reset Console →
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
