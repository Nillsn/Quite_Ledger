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

const BUSINESS_ICONS: Record<
  BusinessType,
  React.ComponentType<{ className?: string }>
> = {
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
    <div className="min-h-screen bg-[#f6f8fa]">
      {/* Top Dark-Slate Brand Strip */}
      <div className="safe-area-top relative overflow-hidden bg-[#0f172a] px-4 pt-6 pb-20 text-white sm:px-6 sm:pt-8 sm:pb-24">
        <div
          className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative z-10 mx-auto flex max-w-2xl items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandIcon className="h-10 w-10 rounded-xl shadow-md" />
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight">
                <span className="text-white">Quite</span>
                <span className="text-[#6ee7b7]">Ledger</span>
              </h1>
              <p className="text-xs text-slate-300">
                Signed in as {user?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOut()}
            className="ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/15"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        <div className="relative z-10 mx-auto mt-6 max-w-2xl">
          <span className="inline-flex items-center rounded-full border border-emerald-400/25 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-[#6ee7b7]">
            Workspace Setup
          </span>
          <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {mode === "create"
              ? "Set up your shop ledger"
              : "Join an existing shop"}
          </h2>
          <p className="mt-1.5 max-w-xl text-sm text-slate-300">
            {mode === "create"
              ? "Your inventory, POS sales, and customer dues are isolated inside your own secure workspace."
              : "Enter a one-time Shop Invite Code shared by a shop owner to join their team as an Admin."}
          </p>
        </div>
      </div>

      {/* Main Card */}
      <div className="mx-auto -mt-12 max-w-2xl px-4 pb-12 sm:px-6">
        <div className="ql-card rounded-3xl p-5 sm:p-8">
          {/* Mode Toggle */}
          <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1.5 select-none">
            <button
              type="button"
              onClick={() => setMode("create")}
              className={cn(
                "ql-tap flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition",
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
                "ql-tap flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition",
                mode === "join"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <KeyRound className="h-4 w-4 text-emerald-600" />
              Join with Code
            </button>
          </div>

          {mode === "create" ? (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label
                  htmlFor="shop-name"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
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
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                          "ql-tap flex min-h-[68px] items-start gap-3 rounded-2xl border p-3.5 text-left transition-all",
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
                      Custom Business Type{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="custom-business-type"
                      type="text"
                      required
                      maxLength={50}
                      value={customBusinessType}
                      onChange={(e) => setCustomBusinessType(e.target.value)}
                      placeholder="e.g., Electronics, Pet Store, Hardware"
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                )}
              </div>

              <div>
                <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Shop Logo{" "}
                  <span className="font-normal normal-case text-slate-400">
                    (Optional)
                  </span>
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
                className="ql-tap flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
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
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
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
                    className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/50 py-3 pl-10 pr-4 font-mono text-sm uppercase tracking-wider text-slate-900 outline-none transition placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Ask the shop owner or Super Admin to generate a one-time invite
                  code from <strong>Settings &rarr; Team &amp; Admins</strong>.
                </p>
              </div>

              <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 p-4 text-xs text-sky-900">
                <p className="font-semibold">Joining as Shop Admin</p>
                <p className="mt-1 leading-relaxed text-sky-800/90">
                  You will be added with the <strong>Admin</strong> role to
                  manage stock, sales, customers, and due collections. Invite
                  codes are single-use.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="ql-tap flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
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
