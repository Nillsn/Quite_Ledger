"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RoleBadge } from "@/components/RoleBadge";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { mapFirebaseAuthError, useAuth } from "@/context/AuthContext";
import { safeRecordAuditLog } from "@/lib/audit-service";
import { getFirebaseDb } from "@/lib/firebase";
import { normalizeMemberRecord, shopPaths } from "@/lib/shop-service";
import {
  canRemoveAdmin,
  createAdminViaSecondaryApp,
  generateShopInviteCode,
  revokeShopInvite,
  removeAdminMember,
  sortMembers,
} from "@/lib/team-service";
import { cn } from "@/lib/utils";
import type { Shop, ShopInvite, ShopMember } from "@/types";

function getInitials(name?: string, email?: string): string {
  const source = (name?.trim() || email?.trim() || "U").toUpperCase();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`;
  }
  return source.slice(0, 2);
}

function formatDate(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function TeamAdminContent({ shop }: { shop: Shop }) {
  const { user, member, role, canManageTeam, refreshShop } = useAuth();

  const [members, setMembers] = useState<ShopMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [invites, setInvites] = useState<ShopInvite[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [addMode, setAddMode] = useState<"direct" | "invite">("direct");

  // Direct creation form (SecondaryAdminCreator)
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  // Invite code generation & actions
  const [generatingInvite, setGeneratingInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [revokingCode, setRevokingCode] = useState<string | null>(null);

  // Removal confirmation
  const [pendingRemoveMember, setPendingRemoveMember] =
    useState<ShopMember | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);

  // Real-time subscription to shops/{shopId}/members
  useEffect(() => {
    const db = getFirebaseDb();
    const membersCol = collection(db, shopPaths.members(shop.id));

    const unsubscribe = onSnapshot(
      membersCol,
      (snap) => {
        const list = snap.docs.map((docSnap) =>
          normalizeMemberRecord(
            docSnap.data() as Record<string, unknown>,
            shop
          )
        );
        setMembers(sortMembers(list));
        setMembersLoading(false);
      },
      (err) => {
        console.error("Failed to subscribe to shop members:", err);
        setMembersLoading(false);
      }
    );

    return () => unsubscribe();
  }, [shop]);

  // Real-time subscription to shopInvites for this shop
  useEffect(() => {
    const db = getFirebaseDb();
    const invitesQuery = query(
      collection(db, shopPaths.invites()),
      where("shopId", "==", shop.id)
    );

    const unsubscribe = onSnapshot(
      invitesQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as ShopInvite)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setInvites(items);
        setNowMs(Date.now());
        setInvitesLoading(false);
      },
      (err) => {
        console.error("Failed to subscribe to invites:", err);
        setInvitesLoading(false);
      }
    );

    return () => unsubscribe();
  }, [shop.id]);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTeam) {
      toast.error("Only the Super Admin or original owner can add admins.");
      return;
    }

    setCreatingAdmin(true);
    try {
      const { member: created, autoPromoted } =
        await createAdminViaSecondaryApp({
          shop,
          displayName: adminName,
          email: adminEmail,
          password: adminPassword,
        });

      setAdminName("");
      setAdminEmail("");
      setAdminPassword("");

      if (user) {
        safeRecordAuditLog({
          shopId: shop.id,
          action: "member.created",
          actorUid: user.uid,
          actorName: member?.displayName || user.displayName || user.email || "Admin",
          actorRole: autoPromoted ? "super_admin" : role,
          targetId: created.uid,
          targetLabel: created.displayName || created.email,
          summary: `Created admin account for ${created.displayName || created.email}.`,
          metadata: { email: created.email, autoPromotedOwner: autoPromoted },
        });
      }

      if (autoPromoted) {
        toast.success(
          `${created.displayName ?? created.email} added as Admin. Your account has been promoted to Super Admin!`
        );
        await refreshShop();
      } else {
        toast.success(
          `${created.displayName ?? created.email} added as Admin.`
        );
      }
    } catch (err) {
      const message = mapFirebaseAuthError(err);
      if (message.includes("already exists")) {
        toast.error(
          "An account with this email already exists. Generate a one-time Invite Code for them to join during onboarding."
        );
      } else {
        toast.error(message);
      }
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleGenerateInvite = async () => {
    if (!user || !canManageTeam) {
      toast.error("Only the Super Admin or original owner can create invites.");
      return;
    }

    setGeneratingInvite(true);
    try {
      const invite = await generateShopInviteCode({
        shop,
        createdByUid: user.uid,
        createdByEmail: user.email ?? "",
      });
      safeRecordAuditLog({
        shopId: shop.id,
        action: "invite.created",
        actorUid: user.uid,
        actorName: member?.displayName || user.displayName || user.email || "Admin",
        actorRole: role,
        targetId: invite.code,
        targetLabel: invite.code,
        summary: `Generated single-use invite code ${invite.code}.`,
        metadata: { code: invite.code, expiresAt: invite.expiresAt },
      });
      toast.success(`Invite code ${invite.code} generated.`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to generate invite code.";
      toast.error(message);
    } finally {
      setGeneratingInvite(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(`Copied ${code}`);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleRevokeInvite = async (code: string) => {
    setRevokingCode(code);
    try {
      await revokeShopInvite(code);
      if (user) {
        safeRecordAuditLog({
          shopId: shop.id,
          action: "invite.revoked",
          actorUid: user.uid,
          actorName: member?.displayName || user.displayName || user.email || "Admin",
          actorRole: role,
          targetId: code,
          targetLabel: code,
          summary: `Revoked active invite code ${code}.`,
          metadata: { code },
        });
      }
      toast.success(`Invite code ${code} revoked.`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to revoke invite code.";
      toast.error(message);
    } finally {
      setRevokingCode(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!pendingRemoveMember || !user) return;
    setRemovingUid(pendingRemoveMember.uid);
    try {
      await removeAdminMember({
        shopId: shop.id,
        targetUid: pendingRemoveMember.uid,
        actorUid: user.uid,
      });
      safeRecordAuditLog({
        shopId: shop.id,
        action: "member.removed",
        actorUid: user.uid,
        actorName: member?.displayName || user.displayName || user.email || "Admin",
        actorRole: role,
        targetId: pendingRemoveMember.uid,
        targetLabel: pendingRemoveMember.displayName || pendingRemoveMember.email,
        summary: `Removed admin ${pendingRemoveMember.displayName || pendingRemoveMember.email} from ${shop.name}.`,
        metadata: { removedEmail: pendingRemoveMember.email },
      });
      toast.success(
        `${pendingRemoveMember.displayName ?? pendingRemoveMember.email} was removed from the shop.`
      );
      setPendingRemoveMember(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to remove admin.";
      toast.error(message);
    } finally {
      setRemovingUid(null);
    }
  };

  const showAutoPromotionBanner =
    member?.isOriginalOwner &&
    member.role === "admin" &&
    members.length <= 1;

  const activeInvitesCount = invites.filter(
    (inv) =>
      inv.status === "active" &&
      new Date(inv.expiresAt).getTime() > nowMs
  ).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Team &amp; Admin Panel
            </h1>
            <RoleBadge role={role} />
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            Manage shop admins, invite codes, and role-based access for{" "}
            <span className="font-semibold text-slate-700">{shop.name}</span>.
          </p>
        </div>
        <SettingsNav />
      </div>

      {/* Upgrade Callout to Full Admin Control Center */}
      <div className="flex flex-col gap-3 rounded-3xl border border-emerald-200/80 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="font-display text-sm font-bold text-slate-900">
            New: Full Admin Control Center Available
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Access Staff Performance analytics, Granular Permissions, Live
            Suspend toggles, Immutable Audit Logs, and 1-Click CSV/JSON Backups.
          </p>
        </div>
        <Link
          href="/admin"
          className="ql-tap inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
        >
          Open Admin Panel
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Auto-Promotion Explainer for Sole Original Owner */}
      {showAutoPromotionBanner && (
        <div className="flex items-start gap-3 rounded-3xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950 sm:p-5">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Sole Owner Mode &mdash; Auto-Promotion Ready
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
              As the original shop creator, your initial role is{" "}
              <strong>Admin</strong> (<code>isOriginalOwner: true</code>). The
              moment you add or invite at least one additional admin (total
              admins &gt; 1), your account is automatically promoted to{" "}
              <strong>Super Admin</strong> in a single Firestore transaction.
            </p>
          </div>
        </div>
      )}

      {/* Add Additional Admins Section */}
      {canManageTeam ? (
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <UserPlus className="h-5 w-5 text-emerald-600" />
                Add Additional Admin
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Create a new admin login directly without signing out, or
                generate a one-time invite code.
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setAddMode("direct")}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  addMode === "direct"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => setAddMode("invite")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  addMode === "invite"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                Invite Code
                {activeInvitesCount > 0 && (
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    {activeInvitesCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {addMode === "direct" ? (
            <form onSubmit={handleCreateAdmin} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="new-admin-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="new-admin-name"
                      type="text"
                      required
                      minLength={2}
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="e.g., Karim Uddin"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="new-admin-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="new-admin-email"
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="manager@myshop.com"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="new-admin-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Temporary Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="new-admin-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-500">
                  Uses an isolated secondary Firebase session (
                  <code>SecondaryAdminCreator</code>) so you remain signed in.
                </p>
                <button
                  type="submit"
                  disabled={creatingAdmin}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {creatingAdmin ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating Admin...
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Create Admin Account
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    One-Time Shop Invite Codes
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Share a single-use code with a registered user so they can
                    enter it during onboarding to join as <strong>Admin</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateInvite}
                  disabled={generatingInvite}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {generatingInvite ? (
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

              {invitesLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                  Loading invite codes...
                </div>
              ) : invites.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                  No invite codes generated yet. Click &ldquo;Generate Invite
                  Code&rdquo; above.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80">
                  {invites.map((invite) => {
                    const isExpired =
                      invite.status === "active" &&
                      new Date(invite.expiresAt).getTime() <= nowMs;
                    const effectiveStatus = isExpired
                      ? "expired"
                      : invite.status;

                    return (
                      <div
                        key={invite.code}
                        className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-slate-900">
                              {invite.code}
                            </code>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize",
                                effectiveStatus === "active" &&
                                  "bg-emerald-50 text-emerald-700",
                                effectiveStatus === "used" &&
                                  "bg-sky-50 text-sky-700",
                                (effectiveStatus === "revoked" ||
                                  effectiveStatus === "expired") &&
                                  "bg-slate-100 text-slate-500"
                              )}
                            >
                              {effectiveStatus}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {effectiveStatus === "used" && invite.usedByEmail
                              ? `Redeemed by ${invite.usedByEmail} on ${formatDate(invite.usedAt)}`
                              : `Created ${formatDate(invite.createdAt)} · Expires ${formatDate(invite.expiresAt)}`}
                          </p>
                        </div>

                        {effectiveStatus === "active" && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyCode(invite.code)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              {copiedCode === invite.code ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  Copy
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={revokingCode === invite.code}
                              onClick={() => handleRevokeInvite(invite.code)}
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                            >
                              {revokingCode === invite.code ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <X className="h-3.5 w-3.5" />
                              )}
                              Revoke
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <div className="flex items-start gap-3 rounded-3xl border border-slate-200 bg-white p-5 text-sm text-slate-700 shadow-xs">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
          <div>
            <p className="font-semibold text-slate-900">
              Admin Operational Access
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              You are signed in as an <strong>Admin</strong>. You can view and
              edit operational data (stock, sales, customers, and due
              collections). Only the shop&rsquo;s <strong>Super Admin</strong>{" "}
              can add or remove team admins.
            </p>
          </div>
        </div>
      )}

      {/* Team Members List */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Users className="h-5 w-5 text-emerald-600" />
              Team Members
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Stored in <code>{shopPaths.members(shop.id)}</code> and synced
              with <code>users/&#123;uid&#125;</code>.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            {members.length} {members.length === 1 ? "Member" : "Members"}
          </span>
        </div>

        {membersLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            Loading team members...
          </div>
        ) : members.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No team members found.
          </p>
        ) : (
          <div className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200/80">
            {members.map((m) => {
              const isSelf = m.uid === user?.uid;
              const removable = canRemoveAdmin(member, m, user?.uid);
              const isProtectedSuperAdmin =
                m.role === "super_admin" || m.isOriginalOwner;

              return (
                <div
                  key={m.uid}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold",
                        m.role === "super_admin"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      )}
                    >
                      {getInitials(m.displayName, m.email)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {m.displayName || m.email}
                        </p>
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
                      <p className="truncate text-xs text-slate-500">
                        {m.email} &middot; Joined {formatDate(m.joinedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
                    <RoleBadge role={m.role} />

                    {isProtectedSuperAdmin ? (
                      <span
                        title="Super Admin cannot be removed, edited, or demoted"
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500"
                      >
                        <Lock className="h-3 w-3" />
                        Protected
                      </span>
                    ) : removable ? (
                      <button
                        type="button"
                        onClick={() => setPendingRemoveMember(m)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Permissions Matrix Card */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-7">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
          Role Permissions Matrix
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Enforced in both the application UI and{" "}
          <code>firestore.rules</code> multi-tenant security rules.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-bold text-amber-950">Super Admin</h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-amber-950/90">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                View &amp; edit all operational data (stock, sales, customers,
                due collections)
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                Edit shop profile, branding, and workspace settings
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                Create additional admins, generate/revoke invite codes, and
                remove any <strong>Admin</strong>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-4">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-bold text-sky-950">Admin</h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-sky-950/90">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                View &amp; edit operational data (stock, sales, customers, due
                collections)
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                View team members and role assignments
              </li>
              <li className="flex items-start gap-2">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                Cannot remove, edit, or demote the{" "}
                <strong>Super Admin</strong>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Confirmation Modal for Removing an Admin */}
      {pendingRemoveMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-admin-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <Trash2 className="h-5 w-5" />
            </div>
            <h3
              id="remove-admin-title"
              className="mt-4 text-lg font-bold text-slate-900"
            >
              Remove Admin Access?
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Are you sure you want to remove{" "}
              <span className="font-semibold text-slate-900">
                {pendingRemoveMember.displayName || pendingRemoveMember.email}
              </span>{" "}
              from <strong>{shop.name}</strong>? They will immediately lose
              access to all shop stock, sales, and customer records.
            </p>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={Boolean(removingUid)}
                onClick={() => setPendingRemoveMember(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(removingUid)}
                onClick={handleConfirmRemove}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                {removingUid ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Removing...
                  </>
                ) : (
                  "Remove Admin"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TeamSettingsPage() {
  const { shop } = useAuth();

  return (
    <AppShell>
      {shop ? <TeamAdminContent key={shop.id} shop={shop} /> : null}
    </AppShell>
  );
}
