"use client";

import React from "react";
import {
  Activity,
  KeyRound,
  LayoutGrid,
  ScrollText,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type AdminSectionId =
  | "overview"
  | "team"
  | "invites"
  | "audit"
  | "controls";

export interface AdminNavBadges {
  activeMembers: number;
  disabledMembers: number;
  activeInvites: number;
  todayAuditCount: number;
}

interface AdminNavProps {
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  badges: AdminNavBadges;
  canAccessAudit: boolean;
}

const ADMIN_SECTIONS: Array<{
  id: AdminSectionId;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "overview",
    label: "Overview & Staff",
    shortLabel: "Overview",
    description: "KPIs & staff performance",
    icon: LayoutGrid,
  },
  {
    id: "team",
    label: "Team & Permissions",
    shortLabel: "Team",
    description: "Admins, status & access",
    icon: Users,
  },
  {
    id: "invites",
    label: "Invite Code Hub",
    shortLabel: "Invites",
    description: "One-time onboarding codes",
    icon: KeyRound,
  },
  {
    id: "audit",
    label: "Audit Log",
    shortLabel: "Audit Log",
    description: "Immutable activity trail",
    icon: ScrollText,
  },
  {
    id: "controls",
    label: "Shop & Backup",
    shortLabel: "Controls",
    description: "Branding, export & diagnostics",
    icon: SlidersHorizontal,
  },
];

export function AdminNav({
  activeSection,
  onSelectSection,
  badges,
  canAccessAudit,
}: AdminNavProps) {
  const getBadge = (id: AdminSectionId): string | number | null => {
    switch (id) {
      case "team":
        return badges.activeMembers + badges.disabledMembers;
      case "invites":
        return badges.activeInvites > 0 ? badges.activeInvites : null;
      case "audit":
        return canAccessAudit && badges.todayAuditCount > 0
          ? badges.todayAuditCount
          : null;
      default:
        return null;
    }
  };

  return (
    <>
      {/* Mobile / Tablet Horizontal Pill-Tab Bar (360px+ zero horizontal overflow) */}
      <div className="lg:hidden">
        <div
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs select-none"
          role="tablist"
          aria-label="Admin panel sections"
        >
          {ADMIN_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            const badge = getBadge(sec.id);
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectSection(sec.id)}
                className={cn(
                  "ql-tap inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition",
                  active
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-emerald-400" : "text-slate-400"
                  )}
                />
                <span className="whitespace-nowrap">{sec.shortLabel}</span>
                {badge !== null && (
                  <span
                    className={cn(
                      "tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                      active
                        ? "bg-white/20 text-white"
                        : "bg-emerald-50 text-emerald-700"
                    )}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Left Sub-Navigation Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">
        <div className="ql-card sticky top-20 space-y-1.5 rounded-3xl p-3">
          <div className="flex items-center gap-2 px-3 py-2">
            <Activity className="h-4 w-4 text-emerald-600" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Admin Workspace
            </span>
          </div>

          <nav aria-label="Admin panel sections" className="space-y-1">
            {ADMIN_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const active = activeSection === sec.id;
              const badge = getBadge(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => onSelectSection(sec.id)}
                  className={cn(
                    "ql-tap group flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-2xl px-3 py-2.5 text-left transition",
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-700 hover:bg-slate-50"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition",
                        active
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-100 text-slate-500 group-hover:bg-slate-200/70 group-hover:text-slate-800"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{sec.label}</p>
                      <p
                        className={cn(
                          "truncate text-[11px]",
                          active ? "text-slate-300" : "text-slate-400"
                        )}
                      >
                        {sec.description}
                      </p>
                    </div>
                  </div>
                  {badge !== null && (
                    <span
                      className={cn(
                        "tabular-nums shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold",
                        active
                          ? "bg-emerald-500 text-white"
                          : "bg-slate-100 text-slate-700"
                      )}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </aside>
    </>
  );
}
