"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Loader2,
  Lock,
  ShieldBan,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { RoleBadge } from "@/components/RoleBadge";
import { safeRecordAuditLog } from "@/lib/audit-service";
import {
  PERMISSION_DEFINITIONS,
  PERMISSION_PRESETS,
  resolveMemberPermissions,
  updateAdminMember,
} from "@/lib/team-service";
import { cn } from "@/lib/utils";
import type {
  MemberPermissions,
  MemberRole,
  MemberStatus,
  PermissionKey,
  Shop,
  ShopMember,
} from "@/types";

interface EditAdminDrawerProps {
  target: ShopMember | null;
  onClose: () => void;
  shop: Shop;
  actorUid: string;
  actorName: string;
  actorRole: MemberRole | null;
}

export function EditAdminDrawer({
  target,
  onClose,
  shop,
  actorUid,
  actorName,
  actorRole,
}: EditAdminDrawerProps) {
  const [displayName, setDisplayName] = useState(
    () => target?.displayName ?? ""
  );
  const [status, setStatus] = useState<"active" | "disabled">(() =>
    target?.status === "disabled" ? "disabled" : "active"
  );
  const [permissions, setPermissions] = useState<MemberPermissions>(() =>
    resolveMemberPermissions(target)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [target, saving, onClose]);

  if (!target) return null;

  const isProtected =
    target.role === "super_admin" || target.isOriginalOwner || target.uid === actorUid;

  const togglePerm = (key: PermissionKey) => {
    if (isProtected) return;
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (presetPerms: MemberPermissions) => {
    if (isProtected) return;
    setPermissions({ ...presetPerms });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProtected) return;

    setSaving(true);
    try {
      const prevStatus: MemberStatus = target.status;
      const prevPerms = resolveMemberPermissions(target);

      const updated = await updateAdminMember({
        shopId: shop.id,
        targetUid: target.uid,
        actorUid,
        displayName: displayName.trim(),
        status,
        permissions,
      });

      const changedPermKeys = PERMISSION_DEFINITIONS.filter(
        (d) => prevPerms[d.key] !== permissions[d.key]
      ).map((d) => `${d.key}:${permissions[d.key]}`);

      if (prevStatus !== status) {
        safeRecordAuditLog({
          shopId: shop.id,
          action: status === "disabled" ? "member.disabled" : "member.enabled",
          actorUid,
          actorName,
          actorRole,
          targetId: target.uid,
          targetLabel: updated.displayName || updated.email,
          summary:
            status === "disabled"
              ? `Suspended admin access for ${updated.displayName || updated.email}.`
              : `Reactivated admin access for ${updated.displayName || updated.email}.`,
          metadata: {
            previousStatus: prevStatus,
            nextStatus: status,
          },
        });
      }

      if (
        changedPermKeys.length > 0 ||
        (displayName.trim() !== (target.displayName ?? "") && prevStatus === status)
      ) {
        safeRecordAuditLog({
          shopId: shop.id,
          action: "member.permissions_updated",
          actorUid,
          actorName,
          actorRole,
          targetId: target.uid,
          targetLabel: updated.displayName || updated.email,
          summary: `Updated profile and permissions for ${updated.displayName || updated.email} (${Object.values(permissions).filter(Boolean).length}/7 enabled).`,
          metadata: {
            changedPermissions: changedPermKeys.join(", ") || "profile_only",
            enabledCount: Object.values(permissions).filter(Boolean).length,
          },
        });
      }

      toast.success(
        `Saved changes for ${updated.displayName || updated.email}.`
      );
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update admin."
      );
    } finally {
      setSaving(false);
    }
  };

  const enabledCount = Object.values(permissions).filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/45 backdrop-blur-[2px] animate-fade-in sm:items-stretch"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-admin-drawer-title"
    >
      <div className="animate-sheet-up flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-900/10 bg-white shadow-2xl sm:h-full sm:max-h-none sm:max-w-lg sm:rounded-none sm:rounded-l-3xl">
        {/* Mobile Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-slate-300/90" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="edit-admin-drawer-title"
                className="font-display text-base font-bold text-slate-900 sm:text-lg"
              >
                Edit Admin &amp; Permissions
              </h2>
              <RoleBadge role={target.role} size="sm" />
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {target.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !saving && onClose()}
            aria-label="Close drawer"
            className="ql-tap -mr-1.5 -mt-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          id="edit-admin-drawer-form"
          onSubmit={handleSave}
          className="flex-1 space-y-5 overflow-y-auto px-5 py-4"
        >
          {isProtected && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                Protected Owner / Super Admin account. Status and permission
                restrictions cannot be modified.
              </p>
            </div>
          )}

          {/* Display Name */}
          <div>
            <label
              htmlFor="edit-admin-display-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Display Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="edit-admin-display-name"
                type="text"
                minLength={2}
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={saving || isProtected}
                placeholder="Admin full name"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-50"
              />
            </div>
          </div>

          {/* Account Access Status */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Account Access Status
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={saving || isProtected}
                onClick={() => setStatus("active")}
                className={cn(
                  "ql-tap flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition",
                  status === "active"
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                <ShieldCheck className="h-4 w-4" />
                Active
              </button>
              <button
                type="button"
                disabled={saving || isProtected}
                onClick={() => setStatus("disabled")}
                className={cn(
                  "ql-tap flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold transition",
                  status === "disabled"
                    ? "border-rose-500 bg-rose-50 text-rose-800 ring-2 ring-rose-500/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                <ShieldBan className="h-4 w-4" />
                Disabled
              </button>
            </div>
            {status === "disabled" && (
              <p className="mt-1.5 text-[11px] text-rose-600">
                Disabled admins are immediately blocked in the app and denied
                all Firestore operational access while preserving history.
              </p>
            )}
          </div>

          {/* Granular Permission Matrix */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="block text-xs font-bold text-slate-800">
                  Granular Permission Matrix
                </span>
                <span className="text-[11px] text-slate-500">
                  {enabledCount} of {PERMISSION_DEFINITIONS.length} capabilities
                  enabled
                </span>
              </div>

              <div className="flex flex-wrap gap-1">
                {PERMISSION_PRESETS.slice(0, 3).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={saving || isProtected}
                    onClick={() => applyPreset(preset.permissions)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {preset.id === "full"
                      ? "All"
                      : preset.id === "cashier"
                        ? "Cashier"
                        : "Inventory"}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80">
              {PERMISSION_DEFINITIONS.map((perm) => {
                const enabled = permissions[perm.key];
                return (
                  <button
                    key={perm.key}
                    type="button"
                    disabled={saving || isProtected}
                    onClick={() => togglePerm(perm.key)}
                    role="switch"
                    aria-checked={enabled}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 bg-white px-4 py-3 text-left transition hover:bg-slate-50/70 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900">
                        {perm.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {perm.description}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                        enabled ? "bg-emerald-600" : "bg-slate-200"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow-xs transition-transform",
                          enabled ? "translate-x-5" : "translate-x-0.5"
                        )}
                      >
                        {enabled && (
                          <Check className="h-3 w-3 text-emerald-600" />
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="safe-area-bottom flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-100 bg-white px-5 py-3.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="ql-tap min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          {!isProtected && (
            <button
              type="submit"
              form="edit-admin-drawer-form"
              disabled={saving}
              className="ql-tap inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
