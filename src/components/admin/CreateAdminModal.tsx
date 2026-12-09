"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { ModalSheet } from "@/components/ui/ModalSheet";
import { mapFirebaseAuthError } from "@/context/AuthContext";
import { safeRecordAuditLog } from "@/lib/audit-service";
import {
  createAdminViaSecondaryApp,
  DEFAULT_MEMBER_PERMISSIONS,
  generateTempPassword,
  PERMISSION_DEFINITIONS,
  PERMISSION_PRESETS,
} from "@/lib/team-service";
import { cn } from "@/lib/utils";
import type {
  MemberPermissions,
  MemberRole,
  PermissionKey,
  Shop,
  ShopMember,
} from "@/types";

interface CreateAdminModalProps {
  open: boolean;
  onClose: () => void;
  shop: Shop;
  actorUid: string;
  actorName: string;
  actorRole: MemberRole | null;
  onCreated?: (result: { member: ShopMember; autoPromoted: boolean }) => void;
}

export function CreateAdminModal({
  open,
  onClose,
  shop,
  actorUid,
  actorName,
  actorRole,
  onCreated,
}: CreateAdminModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPwd, setCopiedPwd] = useState(false);
  const [presetId, setPresetId] = useState<string>("full");
  const [permissions, setPermissions] = useState<MemberPermissions>({
    ...DEFAULT_MEMBER_PERMISSIONS,
  });
  const [creating, setCreating] = useState(false);

  const handleSelectPreset = (id: string) => {
    setPresetId(id);
    const preset = PERMISSION_PRESETS.find((p) => p.id === id);
    if (preset) {
      setPermissions({ ...preset.permissions });
    }
  };

  const handleTogglePermission = (key: PermissionKey) => {
    setPresetId("custom");
    setPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleGeneratePassword = () => {
    const generated = generateTempPassword(12);
    setPassword(generated);
    setShowPassword(true);
    toast.success("Generated strong temporary password.");
  };

  const handleCopyPassword = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopiedPwd(true);
      toast.success("Temporary password copied.");
      setTimeout(() => setCopiedPwd(false), 1800);
    } catch {
      toast.error("Could not copy password.");
    }
  };

  const resetForm = () => {
    setName("");
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setPresetId("full");
    setPermissions({ ...DEFAULT_MEMBER_PERMISSIONS });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const result = await createAdminViaSecondaryApp({
        shop,
        displayName: name,
        email,
        password,
        permissions,
      });

      safeRecordAuditLog({
        shopId: shop.id,
        action: "member.created",
        actorUid,
        actorName,
        actorRole: result.autoPromoted ? "super_admin" : actorRole,
        targetId: result.member.uid,
        targetLabel: result.member.displayName || result.member.email,
        summary: `Created admin account for ${result.member.displayName || result.member.email} (${presetId} preset).`,
        metadata: {
          email: result.member.email,
          preset: presetId,
          autoPromotedOwner: result.autoPromoted,
        },
      });

      if (result.autoPromoted) {
        toast.success(
          `${result.member.displayName ?? result.member.email} added! Your account is now Super Admin.`
        );
      } else {
        toast.success(
          `${result.member.displayName ?? result.member.email} added as Admin.`
        );
      }

      onCreated?.(result);
      resetForm();
      onClose();
    } catch (err) {
      const message = mapFirebaseAuthError(err);
      if (message.includes("already exists")) {
        toast.error(
          "An account with this email already exists. Use the Invite Code Hub so they can join with a single-use code."
        );
      } else {
        toast.error(message);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={() => !creating && onClose()}
      maxWidthClass="sm:max-w-xl"
      title={
        <span className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <UserPlus className="h-4 w-4" />
          </span>
          Create Shop Admin
        </span>
      }
      subtitle="Uses isolated SecondaryAdminCreator session so your login stays active."
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={creating}
            onClick={onClose}
            className="ql-tap min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-admin-form"
            disabled={creating}
            className="ql-tap inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
          >
            {creating && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Admin Account
          </button>
        </div>
      }
    >
      <form
        id="create-admin-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="create-admin-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Full Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="create-admin-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Karim Uddin"
                disabled={creating}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="create-admin-email"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Email Address <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="create-admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@shop.com"
                disabled={creating}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>
        </div>

        {/* Temporary Password + Generator */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="create-admin-password"
              className="block text-xs font-semibold text-slate-700"
            >
              Temporary Password <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-2">
              {password && (
                <button
                  type="button"
                  onClick={handleCopyPassword}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                >
                  {copiedPwd ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedPwd ? "Copied" : "Copy"}
                </button>
              )}
              <button
                type="button"
                onClick={handleGeneratePassword}
                disabled={creating}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <RefreshCw className="h-3 w-3" />
                Generate
              </button>
            </div>
          </div>

          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="create-admin-password"
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              disabled={creating}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-11 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Permission Preset */}
        <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Initial Permission Preset
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              {Object.values(permissions).filter(Boolean).length}/7 enabled
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PERMISSION_PRESETS.map((preset) => {
              const selected = presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id)}
                  className={cn(
                    "ql-tap rounded-xl border p-2.5 text-left transition",
                    selected
                      ? "border-emerald-500 bg-white ring-2 ring-emerald-500/20"
                      : "border-slate-200/90 bg-white/70 hover:border-slate-300"
                  )}
                >
                  <p className="text-xs font-bold text-slate-900">
                    {preset.label}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Granular Overrides */}
          <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2">
            {PERMISSION_DEFINITIONS.map((perm) => {
              const enabled = permissions[perm.key];
              return (
                <label
                  key={perm.key}
                  className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white px-3 py-1.5 text-xs hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-800">
                    {perm.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => handleTogglePermission(perm.key)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>
              );
            })}
          </div>
        </div>
      </form>
    </ModalSheet>
  );
}
