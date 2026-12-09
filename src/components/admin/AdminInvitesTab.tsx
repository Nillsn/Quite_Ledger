"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  MessageSquareShare,
  ShieldAlert,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ListRowsSkeleton } from "@/components/ui/Skeleton";
import { safeRecordAuditLog } from "@/lib/audit-service";
import {
  formatInviteShareMessage,
  generateShopInviteCode,
  revokeShopInvite,
} from "@/lib/team-service";
import { cn, formatDisplayDate } from "@/lib/utils";
import type { MemberRole, Shop, ShopInvite } from "@/types";

type InviteFilter = "all" | "active" | "used" | "revoked" | "expired";

const EXPIRY_OPTIONS = [
  { days: 1, label: "24 hours" },
  { days: 3, label: "3 days" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
] as const;

interface AdminInvitesTabProps {
  shop: Shop;
  invites: ShopInvite[];
  loading: boolean;
  nowMs: number;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  actorRole: MemberRole | null;
  canManageTeam: boolean;
}

function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminInvitesTab({
  shop,
  invites,
  loading,
  nowMs,
  actorUid,
  actorEmail,
  actorName,
  actorRole,
  canManageTeam,
}: AdminInvitesTabProps) {
  const [expiryDays, setExpiryDays] = useState<number>(7);
  const [filter, setFilter] = useState<InviteFilter>("all");
  const [generating, setGenerating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revokingCode, setRevokingCode] = useState<string | null>(null);

  const enriched = useMemo(() => {
    return invites.map((inv) => {
      const isExpired =
        inv.status === "active" && new Date(inv.expiresAt).getTime() <= nowMs;
      const effectiveStatus: Exclude<InviteFilter, "all"> = isExpired
        ? "expired"
        : inv.status;
      return { invite: inv, effectiveStatus };
    });
  }, [invites, nowMs]);

  const counts = useMemo(() => {
    return {
      all: enriched.length,
      active: enriched.filter((e) => e.effectiveStatus === "active").length,
      used: enriched.filter((e) => e.effectiveStatus === "used").length,
      revoked: enriched.filter((e) => e.effectiveStatus === "revoked").length,
      expired: enriched.filter((e) => e.effectiveStatus === "expired").length,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    if (filter === "all") return enriched;
    return enriched.filter((e) => e.effectiveStatus === filter);
  }, [enriched, filter]);

  const handleGenerate = async () => {
    if (!canManageTeam) {
      toast.error("Only the Super Admin or original owner can create invites.");
      return;
    }
    setGenerating(true);
    try {
      const invite = await generateShopInviteCode({
        shop,
        createdByUid: actorUid,
        createdByEmail: actorEmail,
        expiresInDays: expiryDays,
      });

      safeRecordAuditLog({
        shopId: shop.id,
        action: "invite.created",
        actorUid,
        actorName,
        actorRole,
        targetId: invite.code,
        targetLabel: invite.code,
        summary: `Generated single-use invite code ${invite.code} (valid ${expiryDays === 1 ? "24 hours" : `${expiryDays} days`}).`,
        metadata: {
          code: invite.code,
          expiresInDays: expiryDays,
          expiresAt: invite.expiresAt,
        },
      });

      toast.success(`Invite code ${invite.code} generated.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate invite code."
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(label);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleRevoke = async (code: string) => {
    if (!canManageTeam) return;
    setRevokingCode(code);
    try {
      await revokeShopInvite(code);

      safeRecordAuditLog({
        shopId: shop.id,
        action: "invite.revoked",
        actorUid,
        actorName,
        actorRole,
        targetId: code,
        targetLabel: code,
        summary: `Revoked active invite code ${code}.`,
        metadata: { code },
      });

      toast.success(`Invite code ${code} revoked.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to revoke invite code."
      );
    } finally {
      setRevokingCode(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Generator Card */}
      <section className="ql-card rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
              <KeyRound className="h-5 w-5 text-emerald-600" />
              One-Time Invite Code Hub
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Generate single-use invite codes with custom expiration and copy
              ready-to-send WhatsApp/SMS onboarding messages.
            </p>
          </div>

          {!canManageTeam && (
            <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800">
              <ShieldAlert className="h-3.5 w-3.5" />
              Super Admin Only
            </span>
          )}
        </div>

        {canManageTeam && (
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Clock className="h-3.5 w-3.5 text-emerald-600" />
                Expiry Duration
              </span>
              <div className="flex flex-wrap gap-1.5">
                {EXPIRY_OPTIONS.map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setExpiryDays(opt.days)}
                    className={cn(
                      "ql-tap min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                      expiryDays === opt.days
                        ? "bg-slate-900 text-white shadow-xs"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generating}
              className="ql-tap inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Generate Invite Code
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {/* Filter Tabs */}
      <div className="ql-card rounded-2xl p-3">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto select-none">
          {(
            [
              { id: "all", label: "All", count: counts.all },
              { id: "active", label: "Active", count: counts.active },
              { id: "used", label: "Used", count: counts.used },
              { id: "revoked", label: "Revoked", count: counts.revoked },
              { id: "expired", label: "Expired", count: counts.expired },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "ql-tap inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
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

      {/* Invite List */}
      {loading ? (
        <ListRowsSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <div className="ql-card rounded-3xl border-dashed p-10 text-center">
          <KeyRound className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            {invites.length === 0
              ? "No invite codes created yet"
              : `No ${filter} invite codes`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {canManageTeam
              ? "Generate a single-use code above to onboard an existing user."
              : "Invite codes created by your Super Admin appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ invite, effectiveStatus }) => {
            const shareText = formatInviteShareMessage(shop.name, invite);
            return (
              <div
                key={invite.code}
                className="ql-card rounded-2xl p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-sm font-extrabold tracking-wider text-slate-900">
                        {invite.code}
                      </code>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize",
                          effectiveStatus === "active" &&
                            "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
                          effectiveStatus === "used" &&
                            "bg-sky-50 text-sky-700 ring-1 ring-sky-200/70",
                          effectiveStatus === "revoked" &&
                            "bg-rose-50 text-rose-700 ring-1 ring-rose-200/70",
                          effectiveStatus === "expired" &&
                            "bg-slate-100 text-slate-500"
                        )}
                      >
                        {effectiveStatus}
                      </span>
                    </div>

                    <div className="tabular-nums text-xs text-slate-500">
                      <span>
                        Created {formatDisplayDate(invite.createdAt)} by{" "}
                        <span className="font-medium text-slate-700">
                          {invite.createdByEmail}
                        </span>
                      </span>
                      {" · "}
                      <span>
                        Expires {formatDateTime(invite.expiresAt)}
                      </span>
                    </div>

                    {effectiveStatus === "used" && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50/80 px-2.5 py-1 text-xs text-sky-900">
                        <UserCheck className="h-3.5 w-3.5 text-sky-600" />
                        <span>
                          Redeemed by{" "}
                          <strong>
                            {invite.usedByEmail || invite.usedBy || "User"}
                          </strong>{" "}
                          on{" "}
                          <span className="tabular-nums">
                            {formatDateTime(invite.usedAt)}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>

                  {effectiveStatus === "active" && (
                    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            `code:${invite.code}`,
                            invite.code,
                            `Copied code ${invite.code}`
                          )
                        }
                        className="ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {copiedKey === `code:${invite.code}` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copy Code
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            `msg:${invite.code}`,
                            shareText,
                            "Formatted invite message copied for WhatsApp/SMS!"
                          )
                        }
                        className="ql-tap inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        {copiedKey === `msg:${invite.code}` ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <MessageSquareShare className="h-3.5 w-3.5" />
                        )}
                        Copy Invite Message
                      </button>

                      {canManageTeam && (
                        <button
                          type="button"
                          disabled={revokingCode === invite.code}
                          onClick={() => void handleRevoke(invite.code)}
                          className="ql-tap inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                        >
                          {revokingCode === invite.code ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <X className="h-3.5 w-3.5" />
                          )}
                          Revoke
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
