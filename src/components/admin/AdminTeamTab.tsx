"use client";

import React, { useMemo, useState } from "react";
import {
  Loader2,
  Lock,
  Pencil,
  Search,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { RoleBadge } from "@/components/RoleBadge";
import { ListRowsSkeleton } from "@/components/ui/Skeleton";
import { safeRecordAuditLog } from "@/lib/audit-service";
import {
  canEditAdmin,
  canRemoveAdmin,
  PERMISSION_DEFINITIONS,
  resolveMemberPermissions,
  updateAdminMember,
} from "@/lib/team-service";
import { cn, formatDisplayDate } from "@/lib/utils";
import type { MemberRole, Shop, ShopMember } from "@/types";

type MemberFilter = "all" | "super_admin" | "admin" | "active" | "disabled";

interface AdminTeamTabProps {
  shop: Shop;
  members: ShopMember[];
  loading: boolean;
  currentMember: ShopMember | null;
  currentUid: string;
  actorName: string;
  actorRole: MemberRole | null;
  canManageTeam: boolean;
  onOpenCreateAdmin: () => void;
  onEditMember: (member: ShopMember) => void;
  onRemoveMember: (member: ShopMember) => void;
}

function getInitials(name?: string, email?: string): string {
  const source = (name?.trim() || email?.trim() || "U").toUpperCase();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2);
}

export function AdminTeamTab({
  shop,
  members,
  loading,
  currentMember,
  currentUid,
  actorName,
  actorRole,
  canManageTeam,
  onOpenCreateAdmin,
  onEditMember,
  onRemoveMember,
}: AdminTeamTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<MemberFilter>("all");
  const [togglingUid, setTogglingUid] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      all: members.length,
      super_admin: members.filter((m) => m.role === "super_admin").length,
      admin: members.filter((m) => m.role === "admin").length,
      active: members.filter((m) => m.status === "active").length,
      disabled: members.filter((m) => m.status === "disabled").length,
    };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (filter === "super_admin" && m.role !== "super_admin") return false;
      if (filter === "admin" && m.role !== "admin") return false;
      if (filter === "active" && m.status !== "active") return false;
      if (filter === "disabled" && m.status !== "disabled") return false;
      if (q) {
        const nameMatch = (m.displayName || "").toLowerCase().includes(q);
        const emailMatch = m.email.toLowerCase().includes(q);
        if (!nameMatch && !emailMatch) return false;
      }
      return true;
    });
  }, [members, filter, searchQuery]);

  const handleToggleStatus = async (target: ShopMember) => {
    if (!canEditAdmin(currentMember, target, currentUid)) {
      toast.error("You do not have permission to change this account's status.");
      return;
    }

    const nextStatus = target.status === "disabled" ? "active" : "disabled";
    setTogglingUid(target.uid);
    try {
      await updateAdminMember({
        shopId: shop.id,
        targetUid: target.uid,
        actorUid: currentUid,
        status: nextStatus,
      });

      safeRecordAuditLog({
        shopId: shop.id,
        action: nextStatus === "disabled" ? "member.disabled" : "member.enabled",
        actorUid: currentUid,
        actorName,
        actorRole,
        targetId: target.uid,
        targetLabel: target.displayName || target.email,
        summary:
          nextStatus === "disabled"
            ? `Suspended admin access for ${target.displayName || target.email}.`
            : `Reactivated admin access for ${target.displayName || target.email}.`,
        metadata: {
          previousStatus: target.status,
          nextStatus,
        },
      });

      toast.success(
        nextStatus === "disabled"
          ? `${target.displayName || target.email} has been suspended.`
          : `${target.displayName || target.email} is now active.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update status."
      );
    } finally {
      setTogglingUid(null);
    }
  };

  const showAutoPromotionBanner =
    currentMember?.isOriginalOwner &&
    currentMember.role === "admin" &&
    members.length <= 1;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="ql-card flex flex-col gap-4 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
            <Users className="h-5 w-5 text-emerald-600" />
            Team &amp; Access Lifecycle
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Create admin accounts via <code>SecondaryAdminCreator</code>, toggle
            live suspension, and configure granular module permissions.
          </p>
        </div>

        {canManageTeam ? (
          <button
            type="button"
            onClick={onOpenCreateAdmin}
            className="ql-tap inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700"
          >
            <UserPlus className="h-4 w-4" />
            Create Admin
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800">
            <ShieldAlert className="h-3.5 w-3.5" />
            Read-Only View
          </span>
        )}
      </div>

      {showAutoPromotionBanner && (
        <div className="flex items-start gap-3 rounded-3xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Sole Owner Mode &mdash; Auto-Promotion Ready
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-900/90">
              As the original creator, adding your first teammate automatically
              promotes your account from <strong>Admin</strong> to{" "}
              <strong>Super Admin</strong> in one atomic transaction.
            </p>
          </div>
        </div>
      )}

      {/* Search + Filter Pills */}
      <div className="ql-card flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search members by name or email..."
            aria-label="Search team members"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 select-none">
          {(
            [
              { id: "all", label: "All", count: counts.all },
              { id: "super_admin", label: "Super Admin", count: counts.super_admin },
              { id: "admin", label: "Admin", count: counts.admin },
              { id: "active", label: "Active", count: counts.active },
              { id: "disabled", label: "Disabled", count: counts.disabled },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "ql-tap inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                filter === tab.id
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                  filter === tab.id
                    ? "bg-white/20 text-white"
                    : "bg-white text-slate-700"
                )}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Member Cards / Table */}
      {loading ? (
        <ListRowsSkeleton rows={4} />
      ) : filteredMembers.length === 0 ? (
        <div className="ql-card rounded-3xl border-dashed p-10 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            No matching team members
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or selecting the &ldquo;All&rdquo; filter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMembers.map((m) => {
            const isSelf = m.uid === currentUid;
            const isProtected = m.role === "super_admin" || m.isOriginalOwner;
            const editable = canEditAdmin(currentMember, m, currentUid);
            const removable = canRemoveAdmin(currentMember, m, currentUid);
            const isDisabled = m.status === "disabled";
            const perms = resolveMemberPermissions(m);
            const enabledPerms = PERMISSION_DEFINITIONS.filter(
              (d) => perms[d.key]
            );
            const isAllPerms =
              enabledPerms.length === PERMISSION_DEFINITIONS.length;

            return (
              <div
                key={m.uid}
                className={cn(
                  "ql-card rounded-2xl p-4 transition sm:p-5",
                  isDisabled && "border-rose-200/80 bg-rose-50/20"
                )}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Identity + Permission Pills */}
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold",
                        isDisabled
                          ? "bg-rose-100 text-rose-700"
                          : m.role === "super_admin"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-800"
                      )}
                    >
                      {getInitials(m.displayName, m.email)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {m.displayName || m.email}
                        </p>
                        <RoleBadge role={m.role} size="sm" />
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            isDisabled
                              ? "bg-rose-100 text-rose-700"
                              : "bg-emerald-50 text-emerald-700"
                          )}
                        >
                          {isDisabled ? (
                            <>
                              <ShieldBan className="h-3 w-3" />
                              Disabled
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3" />
                              Active
                            </>
                          )}
                        </span>
                        {isSelf && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            You
                          </span>
                        )}
                        {m.isOriginalOwner && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Original Owner
                          </span>
                        )}
                      </div>

                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {m.email} ·{" "}
                        <span className="tabular-nums">
                          Joined {formatDisplayDate(m.joinedAt)}
                        </span>
                      </p>

                      {/* Permission Pills */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {isProtected ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            <ShieldCheck className="h-3 w-3" />
                            All 7 Privileges (Unrestricted)
                          </span>
                        ) : isAllPerms ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <ShieldCheck className="h-3 w-3" />
                            Full Operational Access (7/7)
                          </span>
                        ) : (
                          PERMISSION_DEFINITIONS.map((def) => {
                            const active = perms[def.key];
                            return (
                              <span
                                key={def.key}
                                className={cn(
                                  "rounded-lg px-2 py-0.5 text-[10px] font-semibold",
                                  active
                                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70"
                                    : "bg-slate-100 text-slate-400 line-through"
                                )}
                              >
                                {def.shortLabel}
                              </span>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    {isProtected ? (
                      <span
                        title="Super Admin & Original Owner accounts cannot be disabled, edited, or removed"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-500"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Protected Owner
                      </span>
                    ) : (
                      <>
                        {editable && (
                          <button
                            type="button"
                            disabled={togglingUid === m.uid}
                            onClick={() => void handleToggleStatus(m)}
                            className={cn(
                              "ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60",
                              isDisabled
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            )}
                          >
                            {togglingUid === m.uid ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : isDisabled ? (
                              <UserCheck className="h-3.5 w-3.5" />
                            ) : (
                              <ShieldBan className="h-3.5 w-3.5" />
                            )}
                            {isDisabled ? "Reactivate" : "Suspend"}
                          </button>
                        )}

                        {editable && (
                          <button
                            type="button"
                            onClick={() => onEditMember(m)}
                            className="ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit Access
                          </button>
                        )}

                        {removable && (
                          <button
                            type="button"
                            onClick={() => onRemoveMember(m)}
                            className="ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
