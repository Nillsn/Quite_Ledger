import React from "react";
import { cn } from "@/lib/utils";

interface BrandIconProps {
  className?: string;
  title?: string;
}

/**
 * Official QuiteLedger squircle icon mark (emerald squircle with white Q ledger
 * glyph and mint diagonal accent).
 */
export function BrandIcon({ className, title }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      <rect width="512" height="512" rx="108" fill="#018C65" />
      <rect
        x="127"
        y="127"
        width="258"
        height="258"
        rx="56"
        stroke="#FFFFFF"
        strokeWidth="44"
      />
      <rect x="189" y="215" width="135" height="22" rx="4" fill="#FFFFFF" />
      <rect x="189" y="271" width="77" height="22" rx="4" fill="#FFFFFF" />
      <g transform="translate(359 364) rotate(45)">
        <rect x="-96" y="-32" width="192" height="64" rx="6" fill="#018C65" />
        <rect x="-93" y="-22" width="186" height="44" rx="4" fill="#7EEFC3" />
      </g>
    </svg>
  );
}

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  variant?: "horizontal" | "stacked";
  showText?: boolean;
  className?: string;
  iconClassName?: string;
  textClassName?: string;
}

const SIZE_STYLES = {
  sm: {
    icon: "h-8 w-8",
    text: "text-base",
    gap: "gap-2",
  },
  md: {
    icon: "h-9 w-9",
    text: "text-lg",
    gap: "gap-2.5",
  },
  lg: {
    icon: "h-14 w-14",
    text: "text-2xl",
    gap: "gap-3",
  },
} as const;

/**
 * Full QuiteLedger brand lockup pairing the squircle mark with the two-tone
 * QuiteLedger wordmark.
 */
export function BrandLogo({
  size = "md",
  variant = "horizontal",
  showText = true,
  className,
  iconClassName,
  textClassName,
}: BrandLogoProps) {
  const styles = SIZE_STYLES[size];

  return (
    <span
      className={cn(
        "inline-flex items-center select-none",
        variant === "stacked" ? "flex-col text-center" : "flex-row",
        styles.gap,
        className
      )}
    >
      <BrandIcon
        className={cn(styles.icon, "drop-shadow-xs", iconClassName)}
        title={showText ? undefined : "QuiteLedger"}
      />
      {showText && (
        <span
          className={cn(
            "font-bold tracking-tight leading-none",
            styles.text,
            textClassName
          )}
        >
          <span className="text-[#0F1628]">Quite</span>
          <span className="text-[#018C65]">Ledger</span>
        </span>
      )}
    </span>
  );
}
