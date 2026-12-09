"use client";

import React, { useState } from "react";
import {
  Check,
  Fish,
  KeyRound,
  Loader2,
  LogOut,
  Pill,
  ShoppingBasket,
  Sparkles,
  Store,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { BUSINESS_TYPE_OPTIONS } from "@/lib/shop-service";
import { BrandIcon } from "@/components/BrandLogo";
import { ShopLogoUpload } from "@/components/ShopLogoUpload";
import { cn } from "@/lib/utils";
import type { BusinessType } from "@/types";

const BUSINESS_ICONS: Record<BusinessType, React.ComponentType<{ className?: string }>> = {
  grocery: ShoppingBasket,
  pharmacy: Pill,
  aquarium: Fish,
  custom: Sparkles,
};

export function ShopOnboarding() {
  const { user, createShop, joinShopWithInvite, signOut } = useAuth();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType>("grocery");
  const [customBusinessType, setCustomBusinessType] = useState("");
  const [logoBase64, setLogoBase64] = useState<string | undefined>(undefined);
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      toast.error("Please enter a shop name (at least 2 characters).");
      return;
    }
    if (businessType === "custom" && customBusinessType.trim().length < 2) {
      toast.error("Please specify your custom business type.");
      return;
    }

    setSubmitting(true);
    try {
      await createShop({
        name: trimmedName,
        businessType,
        customBusinessType:
          businessType === "custom" ? customBusinessType.trim() : undefined,
        logoBase64,
      });
      toast.success(`Welcome to ${trimmedName}! Your shop ledger is ready.`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not create your shop.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      toast.error("Please enter a valid Shop Invite Code.");
      return;
    }

    setSubmitting(true);
    try {
      const joinedShop = await joinShopWithInvite(cleaned);
      toast.success(`Joined ${joinedShop.name} as Admin!`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not redeem invite code.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandIcon className="h-10 w-10 drop-shadow-xs" />
            <div>
              <h1 className="text-lg font-bold tracking-tight">
                <span className="text-[#0F1628]">Quite</span>
                <span className="text-[#018C65]">Ledger</span>
              </h1>
              <p className="text-xs text-slate-500">
                Signed in as {user?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              First-Time Setup
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
              {mode === "create"
                ? "Set up your shop"
                : "Join an existing shop"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === "create"
                ? "Your inventory, sales, and customer dues are isolated inside your own business workspace."
                : "Enter a one-time Shop Invite Code shared by a shop owner to join their team as an Admin."}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="mb-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
            <button
              type="button"
              onClick={() => setMode("create")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                mode === "create"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Store className="h-4 w-4 text-emerald-600" />
              Create New Shop
            </button>
            <button
              type="button"
              onClick={() => setMode("join")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                mode === "join"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <KeyRound className="h-4 w-4 text-emerald-600" />
              Join with Invite Code
            </button>
          </div>

          {mode === "create" ? (
            <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="shop-name"
                className="block text-sm font-semibold text-slate-800"
              >
                Shop Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="shop-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Green Valley Grocery or Blue Reef Aquarium"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
              />
            </div>

            <div>
              <span className="block text-sm font-semibold text-slate-800">
                Business Type <span className="text-rose-500">*</span>
              </span>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {BUSINESS_TYPE_OPTIONS.map((option) => {
                  const Icon = BUSINESS_ICONS[option.value];
                  const selected = businessType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setBusinessType(option.value)}
                      className={cn(
                        "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all",
                        selected
                          ? "border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                      )}
                    >
                      <div
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                          selected
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {option.label}
                          </span>
                          {selected && (
                            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {option.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {businessType === "custom" && (
                <div className="mt-3">
                  <label
                    htmlFor="custom-business-type"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Custom Business Type <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="custom-business-type"
                    type="text"
                    required
                    maxLength={50}
                    value={customBusinessType}
                    onChange={(e) => setCustomBusinessType(e.target.value)}
                    placeholder="e.g., Electronics, Pet Store, Hardware"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                  />
                </div>
              )}
            </div>

            <div>
              <span className="mb-2 block text-sm font-semibold text-slate-800">
                Shop Logo{" "}
                <span className="font-normal text-slate-400">(Optional)</span>
              </span>
              <ShopLogoUpload
                value={logoBase64}
                onChange={setLogoBase64}
                disabled={submitting}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating your shop...
                </>
              ) : (
                "Create Shop & Enter Dashboard"
              )}
            </button>
          </form>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="shop-invite-code"
                  className="block text-sm font-semibold text-slate-800"
                >
                  One-Time Shop Invite Code{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative mt-1.5">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="shop-invite-code"
                    type="text"
                    required
                    maxLength={24}
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g., QL-7X9K2M"
                    className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 font-mono text-sm uppercase tracking-wider text-slate-900 outline-none transition placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Ask the shop owner or Super Admin to generate a one-time invite
                  code from <strong>Settings &rarr; Team &amp; Admins</strong>.
                </p>
              </div>

              <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 p-4 text-xs text-sky-900">
                <p className="font-semibold">Joining as Shop Admin</p>
                <p className="mt-1 text-sky-800/90">
                  You will be added with the <strong>Admin</strong> role to
                  manage stock, sales, customers, and due collections. Invite
                  codes are single-use.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Joining shop...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Redeem Code &amp; Join Shop
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
