"use client";

import React from "react";
import { Crown, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MemberRole } from "@/types";

interface RoleBadgeProps {
  role: MemberRole | null | undefined;
  size?: "sm" | "md";
  className?: string;
}

export function RoleBadge({ role, size = "md", className }: RoleBadgeProps) {
  if (!role) return null;

  const isSuperAdmin = role === "super_admin";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap select-none",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        isSuperAdmin
          ? "border-amber-200/90 bg-amber-50/90 text-amber-800"
          : "border-sky-200/90 bg-sky-50/90 text-sky-700",
        className
      )}
    >
      {isSuperAdmin ? (
        <Crown
          className={
            size === "sm"
              ? "h-3 w-3 text-amber-600"
              : "h-3.5 w-3.5 text-amber-600"
          }
        />
      ) : (
        <ShieldCheck
          className={
            size === "sm" ? "h-3 w-3 text-sky-600" : "h-3.5 w-3.5 text-sky-600"
          }
        />
      )}
      {isSuperAdmin ? "Super Admin" : "Admin"}
    </span>
  );
}
