"use client";

import React, { useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { safeRecordAuditLog } from "@/lib/audit-service";
import { removeAdminMember } from "@/lib/team-service";
import type { MemberRole, Shop, ShopMember } from "@/types";

interface RemoveAdminModalProps {
  target: ShopMember | null;
  onClose: () => void;
  shop: Shop;
  actorUid: string;
  actorName: string;
  actorRole: MemberRole | null;
}

export function RemoveAdminModal({
  target,
  onClose,
  shop,
  actorUid,
  actorName,
  actorRole,
}: RemoveAdminModalProps) {
  const [confirmInput, setConfirmInput] = useState("");
  const [removing, setRemoving] = useState(false);

  if (!target) return null;

  const expectedEmail = target.email.trim().toLowerCase();
  const expectedName = target.displayName?.trim().toLowerCase();
  const normalizedTyped = confirmInput.trim().toLowerCase();
  const isConfirmed =
    normalizedTyped === expectedEmail ||
    (Boolean(expectedName) && normalizedTyped === expectedName);

  const handleConfirmRemove = async () => {
    if (!isConfirmed) {
      toast.error(
        `Please type "${target.email}" to confirm permanent removal.`
      );
      return;
    }

    setRemoving(true);
    try {
      await removeAdminMember({
        shopId: shop.id,
        targetUid: target.uid,
        actorUid,
      });

      safeRecordAuditLog({
        shopId: shop.id,
        action: "member.removed",
        actorUid,
        actorName,
        actorRole,
        targetId: target.uid,
        targetLabel: target.displayName || target.email,
        summary: `Removed admin ${target.displayName || target.email} from ${shop.name}.`,
        metadata: {
          removedEmail: target.email,
          previousStatus: target.status,
        },
      });

      toast.success(
        `${target.displayName ?? target.email} was removed from ${shop.name}.`
      );
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove admin."
      );
    } finally {
      setRemoving(false);
    }
  };

  return (
    <ModalSheet
      open={Boolean(target)}
      onClose={() => !removing && onClose()}
      maxWidthClass="sm:max-w-md"
      title={
        <span className="flex items-center gap-2 text-rose-700">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <Trash2 className="h-4 w-4" />
          </span>
          Remove Admin Permanently?
        </span>
      }
      subtitle={`Revokes access and detaches ${shop.name} from their user profile.`}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={removing}
            onClick={onClose}
            className="ql-tap min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={removing || !isConfirmed}
            onClick={() => void handleConfirmRemove()}
            className="ql-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {removing && <Loader2 className="h-4 w-4 animate-spin" />}
            Remove Admin
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <p className="leading-relaxed">
            <strong>{target.displayName || target.email}</strong> will lose all
            access to <strong>{shop.name}</strong> immediately. Consider{" "}
            <strong>Disabling</strong> their account instead if you want to
            temporarily suspend access.
          </p>
        </div>

        <div>
          <label
            htmlFor="confirm-remove-admin-input"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Type{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-rose-700">
              {target.email}
            </code>
            {target.displayName ? (
              <>
                {" "}
                or{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
                  {target.displayName}
                </code>
              </>
            ) : null}{" "}
            to confirm:
          </label>
          <input
            id="confirm-remove-admin-input"
            type="text"
            value={confirmInput}
            onChange={(e) => setConfirmInput(e.target.value)}
            placeholder={target.email}
            disabled={removing}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
          />
        </div>
      </div>
    </ModalSheet>
  );
}
