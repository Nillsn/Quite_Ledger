"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Check,
  Fish,
  KeyRound,
  Loader2,
  LogOut,
  Pill,
  ShieldCheck,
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

const TOPOGRAPHIC_WAVES = [
  {
    d: "M -40 420 C 120 340, 260 210, 480 140 C 610 98, 700 45, 810 -15",
    stroke: "#10b981",
    opacity: 0.08,
  },
  {
    d: "M 0 430 C 155 352, 290 228, 505 156 C 630 114, 718 62, 820 5",
    stroke: "#34d399",
    opacity: 0.14,
  },
  {
    d: "M 42 435 C 190 364, 322 246, 530 174 C 650 132, 735 80, 825 28",
    stroke: "#10b981",
    opacity: 0.2,
  },
  {
    d: "M 86 438 C 225 375, 355 264, 555 192 C 670 150, 750 100, 830 52",
    stroke: "#34d399",
    opacity: 0.24,
  },
  {
    d: "M 132 440 C 265 384, 390 282, 580 212 C 690 170, 765 122, 835 78",
    stroke: "#10b981",
    opacity: 0.18,
  },
  {
    d: "M 178 442 C 304 392, 424 300, 606 232 C 708 192, 778 145, 840 104",
    stroke: "#34d399",
    opacity: 0.14,
  },
  {
    d: "M 226 444 C 344 400, 458 318, 632 252 C 728 214, 792 170, 845 132",
    stroke: "#10b981",
    opacity: 0.11,
  },
  {
    d: "M 276 446 C 386 408, 492 336, 658 274 C 748 238, 804 196, 850 160",
    stroke: "#34d399",
    opacity: 0.09,
  },
  {
    d: "M 326 448 C 428 414, 528 354, 684 296 C 766 264, 816 224, 855 190",
    stroke: "#10b981",
    opacity: 0.07,
  },
  {
    d: "M -70 390 C 90 308, 226 178, 448 108 C 584 65, 680 18, 790 -36",
    stroke: "#34d399",
    opacity: 0.06,
  },
  {
    d: "M 378 450 C 472 420, 565 372, 710 318 C 784 288, 828 252, 860 220",
    stroke: "#10b981",
    opacity: 0.06,
  },
  {
    d: "M -18 408 C 138 328, 275 196, 492 126 C 620 84, 708 34, 808 -22",
    stroke: "#10b981",
    opacity: 0.12,
  },
] as const;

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
    <div className="flex min-h-screen flex-col bg-[#f8fafc]">
      {/* Top Dark Hero Band */}
      <header className="relative min-h-[300px] overflow-hidden bg-[#040b14] px-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-28 text-white sm:min-h-[360px] sm:px-6 sm:pt-[calc(env(safe-area-inset-top,0px)+2rem)] sm:pb-32">
        {/* Layer 1: Base Mesh Gradient */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(125deg, #030712 0%, #040b14 46%, #071a21 100%)",
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 88% 12%, rgba(16, 185, 129, 0.34), rgba(5, 150, 105, 0.12) 38%, transparent 70%)",
          }}
          aria-hidden="true"
        />

        {/* Layer 2: Subtle Dot-Matrix Overlay */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
            maskImage:
              "radial-gradient(ellipse 90% 85% at 50% 42%, black 35%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 90% 85% at 50% 42%, black 35%, transparent 100%)",
          }}
          aria-hidden="true"
        />

        {/* Layer 3: Inline SVG Flowing Topographic Wave Mesh */}
        <svg
          className="pointer-events-none absolute top-0 right-0 h-full w-[65%]"
          viewBox="0 0 780 400"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {TOPOGRAPHIC_WAVES.map((wave, index) => (
            <path
              key={index}
              d={wave.d}
              fill="none"
              stroke={wave.stroke}
              strokeOpacity={wave.opacity}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>

        {/* Top Navigation Bar */}
        <div className="relative z-10 mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandIcon className="h-10 w-10 rounded-xl shadow-[0_0_24px_rgba(16,185,129,0.4)]" />
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold tracking-tight leading-tight">
                <span className="text-white">Quite</span>
                <span className="text-[#34d399]">Ledger</span>
              </h1>
              <p className="truncate text-xs text-slate-400">
                Signed in as {user?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOut()}
            className="ql-tap inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 backdrop-blur-md transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>

        {/* Hero Copy */}
        <div className="relative z-10 mx-auto mt-6 max-w-2xl sm:mt-8">
          <span className="inline-flex rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            Workspace Setup
          </span>
          <h2 className="font-display mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {mode === "create"
              ? "Set up your shop ledger"
              : "Join an existing shop"}
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-300/90">
            {mode === "create"
              ? "Your inventory, POS sales, and customer dues are isolated inside your own secure workspace."
              : "Enter a one-time Shop Invite Code shared by a shop owner to join their team as an Admin."}
          </p>
        </div>
      </header>

      {/* Bottom Light Canvas with Architectural Dot Grid */}
      <main
        className="flex-1 bg-[#f8fafc] px-4 pb-12 sm:px-6 sm:pb-16"
        style={{
          backgroundImage:
            "radial-gradient(rgba(15, 23, 42, 0.09) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      >
        {/* Floating Main Setup Card */}
        <div className="relative z-10 mx-auto -mt-20 w-full max-w-2xl rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.14),0_4px_16px_-4px_rgba(15,23,42,0.06)] sm:-mt-24 sm:p-8">
          {/* Segmented Mode Switch */}
          <div
            role="tablist"
            aria-label="Onboarding mode"
            className="mb-6 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100/90 p-1.5 select-none"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "create"}
              onClick={() => setMode("create")}
              className={cn(
                "ql-tap flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs transition sm:gap-2 sm:px-3 sm:text-sm",
                mode === "create"
                  ? "bg-white font-semibold text-emerald-700 shadow-xs ring-1 ring-slate-200/60"
                  : "font-medium text-slate-600 hover:text-slate-900"
              )}
            >
              <Store
                className={cn(
                  "h-4 w-4 shrink-0",
                  mode === "create" ? "text-emerald-600" : "text-slate-500"
                )}
              />
              <span className="truncate">Create New Shop</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "join"}
              onClick={() => setMode("join")}
              className={cn(
                "ql-tap flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs transition sm:gap-2 sm:px-3 sm:text-sm",
                mode === "join"
                  ? "bg-white font-semibold text-emerald-700 shadow-xs ring-1 ring-slate-200/60"
                  : "font-medium text-slate-600 hover:text-slate-900"
              )}
            >
              <KeyRound
                className={cn(
                  "h-4 w-4 shrink-0",
                  mode === "join" ? "text-emerald-600" : "text-slate-500"
                )}
              />
              <span className="truncate">Join with Code</span>
            </button>
          </div>

          {mode === "create" ? (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Shop Name Field */}
              <div>
                <label
                  htmlFor="shop-name"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
                >
                  Shop Name <span className="text-rose-500">*</span>
                </label>
                <div className="group relative mt-1.5">
                  <Store className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-emerald-600" />
                  <input
                    id="shop-name"
                    type="text"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Green Valley Grocery or Blue Reef Aquarium"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white py-3 pr-4 pl-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/12"
                  />
                </div>
              </div>

              {/* Business Type 2x2 Selector Grid */}
              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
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
                        aria-pressed={selected}
                        className={cn(
                          "ql-tap relative flex min-h-[78px] items-start gap-3.5 rounded-2xl border p-4 text-left transition-all duration-200",
                          selected
                            ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/20"
                            : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                        )}
                      >
                        <div
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-200",
                            selected
                              ? "bg-emerald-600 text-white shadow-xs"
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
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600/10 text-emerald-600">
                                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                            {option.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {businessType === "custom" && (
                  <div className="animate-fade-in mt-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/35 p-3.5">
                    <label
                      htmlFor="custom-business-type"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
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
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/12"
                    />
                  </div>
                )}
              </div>

              {/* Shop Logo Upload Section */}
              <div>
                <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Shop Logo{" "}
                  <span className="font-medium normal-case tracking-normal text-slate-400">
                    (Optional)
                  </span>
                </span>
                <ShopLogoUpload
                  value={logoBase64}
                  onChange={setLogoBase64}
                  disabled={submitting}
                />
              </div>

              {/* Primary CTA Button */}
              <button
                type="submit"
                disabled={submitting}
                className="group flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-[0_6px_20px_-4px_rgba(5,150,105,0.45)] transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating your shop...</span>
                  </>
                ) : (
                  <>
                    <span>Create Shop &amp; Enter Dashboard</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-6">
              <div>
                <label
                  htmlFor="shop-invite-code"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
                >
                  One-Time Shop Invite Code{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="group relative mt-1.5">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-emerald-600" />
                  <input
                    id="shop-invite-code"
                    type="text"
                    required
                    maxLength={24}
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g., QL-7X9K2M"
                    className="min-h-[50px] w-full rounded-xl border border-slate-200 bg-white py-3 px-10 text-center font-mono text-base font-semibold uppercase tracking-[0.2em] text-slate-900 outline-none transition placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/12"
                  />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  Ask the shop owner or Super Admin to generate a one-time invite
                  code from{" "}
                  <strong className="font-semibold text-slate-700">
                    Settings &rarr; Team &amp; Admins
                  </strong>
                  .
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/50 p-4 text-xs text-emerald-950">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    Joining as Shop Admin
                  </p>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    You will be added with the{" "}
                    <strong className="font-semibold text-slate-800">
                      Admin
                    </strong>{" "}
                    role to manage stock, sales, customers, and due collections.
                    Invite codes are single-use.
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="group flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-[0_6px_20px_-4px_rgba(5,150,105,0.45)] transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Joining shop...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Redeem Code &amp; Join Shop</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
