"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { BrandIcon } from "@/components/BrandLogo";
import { mapFirebaseAuthError, useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { LAMP_THEMES, type LampTheme } from "./lampThemes";

export type AuthMode = "signin" | "signup";

export interface LampAuthCardProps {
  /** Active lamp theme driving rim lighting, focus rings, and CTA styling. */
  theme?: LampTheme;
  /** Whether the paired desk lamp is currently switched on. */
  isLampOn?: boolean;
  /** Initial auth mode when uncontrolled. */
  initialMode?: AuthMode;
  /** Optional controlled auth mode. */
  mode?: AuthMode;
  /** Optional callback invoked when the user switches between Sign In and Sign Up. */
  onModeChange?: (mode: AuthMode) => void;
  /** Optional container classes. */
  className?: string;
}

interface DarkFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: React.ReactNode;
  icon: LucideIcon;
  theme: LampTheme;
  rightSlot?: React.ReactNode;
}

function DarkField({
  id,
  label,
  icon: Icon,
  theme,
  rightSlot,
  className,
  onFocus,
  onBlur,
  ...inputProps
}: DarkFieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors duration-200"
          style={{
            color: focused ? theme.primary : "#64748b",
          }}
        />
        <input
          id={id}
          {...inputProps}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={{
            borderColor: focused ? theme.primary : "rgba(255, 255, 255, 0.1)",
            boxShadow: focused
              ? `0 0 0 3.5px ${theme.ringColor}, 0 0 18px -4px rgba(${theme.primaryRgb}, 0.25)`
              : "none",
          }}
          className={cn(
            "min-h-[46px] w-full rounded-xl border border-white/10 bg-[#191d26] py-3 pl-10 text-sm text-white outline-none transition-all duration-200 placeholder:text-slate-500",
            rightSlot ? "pr-11" : "pr-4",
            className
          )}
        />
        {rightSlot}
      </div>
    </div>
  );
}

/**
 * Sleek dark FinTech authentication card paired with InteractiveLamp.
 * Preserves QuiteLedger's Firebase email/password auth, validation, toasts, and redirects.
 */
export function LampAuthCard({
  theme = LAMP_THEMES[0],
  isLampOn = true,
  initialMode = "signin",
  mode: controlledMode,
  onModeChange,
  className,
}: LampAuthCardProps) {
  const router = useRouter();
  const baseId = useId();
  const {
    user,
    authLoading,
    shopLoading,
    isConfigured,
    signIn,
    signUp,
  } = useAuth();

  const [internalMode, setInternalMode] = useState<AuthMode>(initialMode);
  const mode = controlledMode ?? internalMode;
  const isSignUp = mode === "signup";

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ctaHovered, setCtaHovered] = useState(false);
  const didRedirectRef = useRef(false);

  useEffect(() => {
    if (
      isConfigured &&
      !authLoading &&
      !shopLoading &&
      user &&
      !submitting &&
      !didRedirectRef.current
    ) {
      didRedirectRef.current = true;
      router.replace("/");
    }
  }, [isConfigured, authLoading, shopLoading, user, submitting, router]);

  const handleModeSwitch = (nextMode: AuthMode) => {
    if (submitting || nextMode === mode) return;
    if (controlledMode === undefined) {
      setInternalMode(nextMode);
    }
    onModeChange?.(nextMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSignUp) {
      if (!email.trim()) {
        toast.error("Please enter your email address.");
        return;
      }
      if (password.length < 6) {
        toast.error("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        toast.error("Passwords do not match.");
        return;
      }

      setSubmitting(true);
      try {
        await signUp({
          email,
          password,
          displayName: displayName.trim() || undefined,
        });
        toast.success("Account created! Let's set up your shop.");
        didRedirectRef.current = true;
        router.replace("/");
      } catch (err) {
        toast.error(mapFirebaseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      toast.error("Please enter both email and password.");
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
      toast.success("Signed in successfully.");
      didRedirectRef.current = true;
      router.replace("/");
    } catch (err) {
      toast.error(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const rimAlpha = isLampOn ? 0.96 : 0.2;
  const spillAlpha = isLampOn ? 0.16 : 0.03;
  const edgeGlowAlpha = isLampOn ? 0.28 : 0.04;

  const passwordToggleButton = (
    <button
      type="button"
      onClick={() => setShowPassword((prev) => !prev)}
      className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
      aria-label={showPassword ? "Hide password" : "Show password"}
    >
      {showPassword ? (
        <EyeOff className="h-4 w-4" />
      ) : (
        <Eye className="h-4 w-4" />
      )}
    </button>
  );

  return (
    <div
      style={{
        colorScheme: "dark",
        borderColor: isLampOn
          ? `rgba(${theme.primaryRgb}, 0.22)`
          : "rgba(255, 255, 255, 0.08)",
        boxShadow: [
          "0 28px 64px -16px rgba(0, 0, 0, 0.78)",
          "0 8px 24px -8px rgba(0, 0, 0, 0.55)",
          `-14px 0 48px -12px rgba(${theme.primaryRgb}, ${edgeGlowAlpha})`,
          `inset 1.5px 0 0 rgba(${theme.bulbGlowRgb}, ${isLampOn ? 0.36 : 0.06})`,
        ].join(", "),
      }}
      className={cn(
        "relative w-full max-w-[430px] overflow-hidden rounded-3xl border bg-[#11141b]/90 p-5 backdrop-blur-xl transition-all duration-500 sm:p-8",
        className
      )}
    >
      {/* Left-edge specular core highlight illuminated by the lamp */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-5 left-0 w-[2px] rounded-full transition-all duration-500"
        style={{
          background: `linear-gradient(180deg, transparent 0%, rgba(${theme.bulbGlowRgb}, ${rimAlpha * 0.65}) 22%, rgba(255, 255, 255, ${isLampOn ? 0.88 : 0.14}) 38%, rgba(${theme.bulbGlowRgb}, ${rimAlpha}) 52%, rgba(${theme.primaryRgb}, ${rimAlpha * 0.8}) 74%, transparent 100%)`,
          boxShadow: isLampOn
            ? `0 0 16px 1px rgba(${theme.primaryRgb}, 0.6), 0 0 6px rgba(${theme.bulbGlowRgb}, 0.7)`
            : "none",
        }}
      />

      {/* Secondary soft beveled specular bloom along left edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-3 left-0 w-3 blur-[3px] transition-all duration-500"
        style={{
          opacity: isLampOn ? 0.85 : 0.15,
          background: `linear-gradient(180deg, transparent 0%, rgba(${theme.bulbGlowRgb}, 0.42) 38%, rgba(${theme.primaryRgb}, 0.32) 66%, transparent 100%)`,
        }}
      />

      {/* Soft ambient light spill across the left face of the card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 top-0 bottom-0 w-44 transition-all duration-500"
        style={{
          background: `radial-gradient(ellipse at 0% 42%, rgba(${theme.primaryRgb}, ${spillAlpha}) 0%, transparent 72%)`,
        }}
      />

      {/* Top-left corner catchlight & hairline sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px transition-all duration-500"
        style={{
          background: `linear-gradient(90deg, rgba(${theme.bulbGlowRgb}, ${isLampOn ? 0.62 : 0.12}) 0%, rgba(${theme.primaryRgb}, ${isLampOn ? 0.25 : 0.06}) 35%, rgba(255,255,255,0.06) 60%, transparent 100%)`,
        }}
      />

      <div className="relative z-10">
        {/* Compact QuiteLedger Header */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5 select-none">
            <BrandIcon
              className="h-9 w-9 shrink-0 rounded-xl shadow-md ring-1 ring-white/10"
              title="QuiteLedger"
            />
            <span className="truncate font-display text-[17px] font-bold tracking-tight">
              <span className="text-white">Quite</span>
              <span className="text-[#6ee7b7]">Ledger</span>
            </span>
          </div>

          <span
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors duration-300"
            title={`Active lamp mood: ${theme.name}`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full transition-all duration-300"
              style={{
                backgroundColor: isLampOn ? theme.primary : "#475569",
                boxShadow: isLampOn
                  ? `0 0 8px rgba(${theme.primaryRgb}, 0.85)`
                  : "none",
              }}
            />
            {theme.name}
          </span>
        </div>

        <div className="mt-5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            {isSignUp ? "Create account" : "Welcome back"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {isSignUp
              ? "Set up your QuiteLedger workspace in under a minute"
              : "Sign in to your QuiteLedger workspace"}
          </p>
        </div>

        {/* Segmented Mode Switch */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="relative mt-6 grid grid-cols-2 rounded-2xl border border-white/[0.07] bg-[#0b0d13]/90 p-1"
        >
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl border bg-[#191d26] transition-transform duration-300 ease-out",
              isSignUp ? "translate-x-full" : "translate-x-0"
            )}
            style={{
              borderColor: `rgba(${theme.primaryRgb}, 0.28)`,
              boxShadow: `0 2px 10px -2px rgba(0,0,0,0.6), 0 0 14px -6px rgba(${theme.primaryRgb}, 0.35)`,
            }}
          />
          {(
            [
              { key: "signin", label: "Sign In" },
              { key: "signup", label: "Sign Up" },
            ] as const
          ).map((tab) => {
            const active = mode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={submitting}
                onClick={() => handleModeSwitch(tab.key)}
                className={cn(
                  "relative z-10 rounded-xl py-2 text-xs font-semibold tracking-wide transition-colors duration-200 disabled:cursor-not-allowed",
                  active ? "text-white" : "text-slate-400 hover:text-slate-200"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {isSignUp && (
            <DarkField
              id={`${baseId}-name`}
              type="text"
              autoComplete="name"
              icon={User}
              theme={theme}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Rahim Ahmed"
              label={
                <>
                  Your Name{" "}
                  <span className="font-normal normal-case tracking-normal text-slate-500">
                    (Optional)
                  </span>
                </>
              }
            />
          )}

          <DarkField
            id={`${baseId}-email`}
            type="email"
            autoComplete="email"
            required
            icon={Mail}
            theme={theme}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@myshop.com"
            label={
              <>
                Email Address{" "}
                {isSignUp && <span className="text-rose-400">*</span>}
              </>
            }
          />

          <DarkField
            id={`${baseId}-password`}
            type={showPassword ? "text" : "password"}
            autoComplete={isSignUp ? "new-password" : "current-password"}
            required
            minLength={isSignUp ? 6 : undefined}
            icon={Lock}
            theme={theme}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              isSignUp ? "Minimum 6 characters" : "Enter your password"
            }
            rightSlot={passwordToggleButton}
            label={
              <>
                Password{" "}
                {isSignUp && <span className="text-rose-400">*</span>}
              </>
            }
          />

          {isSignUp && (
            <DarkField
              id={`${baseId}-confirm-password`}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={6}
              icon={Lock}
              theme={theme}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              label={
                <>
                  Confirm Password <span className="text-rose-400">*</span>
                </>
              }
            />
          )}

          <button
            type="submit"
            disabled={submitting || authLoading}
            onMouseEnter={() => setCtaHovered(true)}
            onMouseLeave={() => setCtaHovered(false)}
            style={{
              backgroundColor: ctaHovered
                ? theme.buttonHoverBg
                : theme.buttonBg,
              color: theme.buttonText,
              boxShadow: ctaHovered
                ? `0 12px 30px -6px rgba(${theme.primaryRgb}, 0.55), 0 0 0 1px rgba(${theme.bulbGlowRgb}, 0.28)`
                : `0 8px 22px -6px rgba(${theme.primaryRgb}, ${isLampOn ? 0.42 : 0.24})`,
            }}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {isSignUp ? "Creating account..." : "Signing in..."}
                </span>
              </>
            ) : (
              <>
                <span>{isSignUp ? "Create Account" : "Sign In"}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        {/* Clean Footer Mode Hint */}
        <div className="mt-6 border-t border-white/[0.07] pt-4 text-center text-xs text-slate-400">
          {isSignUp ? "Already have a workspace?" : "New to QuiteLedger?"}{" "}
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleModeSwitch(isSignUp ? "signin" : "signup")}
            style={{ color: theme.primary }}
            className="font-semibold transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSignUp ? "Sign in" : "Create an account"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default LampAuthCard;
