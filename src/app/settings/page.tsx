"use client";

import React, { useState } from "react";
import {
  Check,
  Database,
  Fish,
  Info,
  Loader2,
  LogOut,
  Pill,
  Save,
  ShoppingBasket,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RoleBadge } from "@/components/RoleBadge";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { ShopLogoUpload } from "@/components/ShopLogoUpload";
import { useAuth } from "@/context/AuthContext";
import { BUSINESS_TYPE_OPTIONS, shopPaths } from "@/lib/shop-service";
import { cn, formatBytes } from "@/lib/utils";
import type { BusinessType, Shop } from "@/types";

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

function SettingsForm({ shop }: { shop: Shop }) {
  const { user, role, canManageTeam, updateShop, signOut } = useAuth();
  const canEditShopProfile = canManageTeam;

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

  const currentLogoBytes = logoBase64 ? new Blob([logoBase64]).size : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditShopProfile) {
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
      await updateShop({
        name: trimmedName,
        businessType,
        customBusinessType:
          businessType === "custom" ? customBusinessType.trim() : "",
        logoBase64: logoBase64 ?? null,
        currency,
        phone,
        address,
      });
      toast.success("Shop profile updated.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save settings.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Shop Profile &amp; Settings
            </h1>
            <RoleBadge role={role} />
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            Update your shop name, business category, logo, and contact info.
          </p>
        </div>
        <SettingsNav />
      </div>

      {!canEditShopProfile && (
        <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-sm text-sky-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <div>
            <p className="font-semibold">View-only shop profile</p>
            <p className="mt-0.5 text-xs text-sky-800/90">
              As an <strong>Admin</strong>, you can view and edit operational
              data (stock, sales, customers, due collection). Only the{" "}
              <strong>Super Admin</strong> can update shop profile settings.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <form
        onSubmit={handleSave}
        className="ql-card space-y-6 rounded-3xl p-5 sm:p-7 lg:col-span-7"
      >
        {/* Shop Logo */}
        <div>
          <span className="mb-2 block text-sm font-semibold text-slate-800">
            Shop Logo
          </span>
          <ShopLogoUpload
            value={logoBase64}
            onChange={setLogoBase64}
            disabled={saving}
            sizeLabel={
              currentLogoBytes > 0
                ? `Saved size: ${formatBytes(currentLogoBytes)}`
                : undefined
            }
          />
        </div>

        <hr className="border-slate-100" />

        {/* Shop Name */}
        <div>
          <label
            htmlFor="settings-shop-name"
            className="block text-sm font-semibold text-slate-800"
          >
            Shop Name <span className="text-rose-500">*</span>
          </label>
          <input
            id="settings-shop-name"
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
          />
        </div>

        {/* Business Type */}
        <div>
          <span className="block text-sm font-semibold text-slate-800">
            Business Type
          </span>
          <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {BUSINESS_TYPE_OPTIONS.map((option) => {
              const Icon = BUSINESS_ICONS[option.value];
              const selected = businessType === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setBusinessType(option.value)}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border p-3 text-left transition",
                    selected
                      ? "border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  )}
                >
                  <div
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                      selected
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900">
                      {option.label}
                    </span>
                  </div>
                  {selected && (
                    <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  )}
                </button>
              );
            })}
          </div>

          {businessType === "custom" && (
            <div className="mt-3">
              <label
                htmlFor="settings-custom-type"
                className="block text-xs font-semibold text-slate-700"
              >
                Custom Business Type <span className="text-rose-500">*</span>
              </label>
              <input
                id="settings-custom-type"
                type="text"
                required
                maxLength={50}
                value={customBusinessType}
                onChange={(e) => setCustomBusinessType(e.target.value)}
                placeholder="e.g., Hardware Store"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
              />
            </div>
          )}
        </div>

        {/* Currency & Contact */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-currency"
              className="block text-sm font-semibold text-slate-800"
            >
              Currency
            </label>
            <select
              id="settings-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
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
              htmlFor="settings-phone"
              className="block text-sm font-semibold text-slate-800"
            >
              Shop Phone{" "}
              <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              id="settings-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+880 1XXX-XXXXXX"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="settings-address"
            className="block text-sm font-semibold text-slate-800"
          >
            Shop Address{" "}
            <span className="font-normal text-slate-400">(Optional)</span>
          </label>
          <textarea
            id="settings-address"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, Market, City"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !canEditShopProfile}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Changes
              </>
            )}
          </button>
        </div>
      </form>

      {/* Workspace & Account Card */}
      <section className="ql-card rounded-3xl p-5 sm:p-7 lg:col-span-5">
        <h2 className="font-display text-base font-bold text-slate-900">
          Account &amp; Storage Details
        </h2>
        <div className="mt-4 space-y-3 text-sm">
          <div className="flex flex-col justify-between gap-1 rounded-2xl bg-slate-50/90 p-3.5">
            <span className="text-xs font-medium text-slate-500">Signed-in Email</span>
            <span className="truncate font-semibold text-slate-900">{user?.email}</span>
          </div>
          <div className="flex flex-col justify-between gap-1 rounded-2xl bg-slate-50/90 p-3.5">
            <span className="text-xs font-medium text-slate-500">Tenant Root Path</span>
            <code className="truncate rounded bg-white px-2 py-1 font-mono text-xs text-slate-700">
              {shopPaths.shop(shop.id)}
            </code>
          </div>
          <div className="flex flex-col justify-between gap-1 rounded-2xl bg-slate-50/90 p-3.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Database className="h-4 w-4 text-emerald-600" />
              Logo Storage Mode
            </span>
            <span className="font-semibold text-emerald-700">
              {shop.logoStorageType === "base64"
                ? "Base64 in Firestore (Free Tier)"
                : "Firebase Storage"}
            </span>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => signOut()}
            className="ql-tap inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </section>
      </div>
    </div>
  );
}

function SettingsContent() {
  const { shop } = useAuth();
  if (!shop) return null;
  return <SettingsForm key={shop.id} shop={shop} />;
}

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsContent />
    </AppShell>
  );
}
