"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Database,
  DatabaseBackup,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderCheck,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { collection, onSnapshot } from "firebase/firestore";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RoleBadge } from "@/components/RoleBadge";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { useAuth } from "@/context/AuthContext";
import { getTodayISODate } from "@/lib/alerts";
import { safeRecordAuditLog } from "@/lib/audit-service";
import {
  evaluateResetPermission,
  executeShopReset,
  exportShopBackup,
  fetchShopCollectionCounts,
  type BackupExportResult,
  type BackupFormat,
  type ResetExecutionResult,
  type ResetMode,
  type ResetProgressUpdate,
  type ShopCollectionCounts,
} from "@/lib/backupService";
import { getFirebaseDb } from "@/lib/firebase";
import { normalizeMemberRecord, shopPaths } from "@/lib/shop-service";
import { sortMembers } from "@/lib/team-service";
import { cn } from "@/lib/utils";
import type { Shop, ShopMember } from "@/types";

const BACKUP_FORMAT_OPTIONS: Array<{
  value: BackupFormat;
  label: string;
  description: string;
  badge?: string;
}> = [
  {
    value: "both",
    label: "Excel + JSON (Bundled)",
    description:
      "Downloads both the multi-sheet .xlsx workbook and the full .json archive.",
    badge: "Recommended",
  },
  {
    value: "excel",
    label: "Excel Only (.xlsx)",
    description:
      "Downloads a multi-sheet QuiteLedger_Backup_YYYY-MM-DD.xlsx workbook (1 tab per collection).",
  },
  {
    value: "json",
    label: "JSON Only (.json)",
    description:
      "Downloads a complete QuiteLedger_Backup_YYYY-MM-DD.json archive with full raw fields.",
  },
];

const COLLECTION_CARDS: Array<{
  key: keyof ShopCollectionCounts;
  label: string;
  sublabel: string;
}> = [
  { key: "shopProfile", label: "shopProfile", sublabel: "Shop profile" },
  { key: "categories", label: "categories", sublabel: "Product groups" },
  { key: "products", label: "products", sublabel: "Inventory items" },
  { key: "stockHistory", label: "stockHistory", sublabel: "Stock logs" },
  { key: "sales", label: "sales", sublabel: "Invoices & POS" },
  { key: "customers", label: "customers", sublabel: "Customer ledger" },
  { key: "duePayments", label: "duePayments", sublabel: "Due collections" },
];

function getBackupFormatDescription(format: BackupFormat, dateStr: string): string {
  if (format === "both") {
    return `QuiteLedger_Backup_${dateStr}.xlsx & QuiteLedger_Backup_${dateStr}.json`;
  }
  if (format === "excel") {
    return `QuiteLedger_Backup_${dateStr}.xlsx`;
  }
  return `QuiteLedger_Backup_${dateStr}.json`;
}

function ResetDataContent({ shop }: { shop: Shop }) {
  const { user, member, role, hasPermission } = useAuth();
  const canExportReports = hasPermission("canExportReports");

  const [members, setMembers] = useState<ShopMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);

  const [counts, setCounts] = useState<ShopCollectionCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);

  const [backupFormat, setBackupFormat] = useState<BackupFormat>("both");
  const [backingUp, setBackingUp] = useState(false);
  const [lastBackup, setLastBackup] = useState<BackupExportResult | null>(null);

  // Confirmation modal state
  const [pendingMode, setPendingMode] = useState<ResetMode | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetProgress, setResetProgress] =
    useState<ResetProgressUpdate | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [lastResetResult, setLastResetResult] =
    useState<ResetExecutionResult | null>(null);

  // Live subscription to shop members so access control reacts immediately
  useEffect(() => {
    const db = getFirebaseDb();
    const membersCol = collection(db, shopPaths.members(shop.id));

    const unsubscribe = onSnapshot(
      membersCol,
      (snap) => {
        const list = snap.docs.map((d) =>
          normalizeMemberRecord(d.data() as Record<string, unknown>, shop)
        );
        setMembers(sortMembers(list));
        setMembersLoading(false);
      },
      (err) => {
        console.error("Failed to load shop members:", err);
        setMembersLoading(false);
      }
    );

    return () => unsubscribe();
  }, [shop]);

  const loadCounts = useCallback(async () => {
    setCountsLoading(true);
    try {
      const nextCounts = await fetchShopCollectionCounts(shop.id);
      setCounts(nextCounts);
    } catch (err) {
      console.error("Failed to fetch collection counts:", err);
      toast.error("Could not load live collection counts.");
    } finally {
      setCountsLoading(false);
    }
  }, [shop.id]);

  useEffect(() => {
    let cancelled = false;
    fetchShopCollectionCounts(shop.id)
      .then((nextCounts) => {
        if (!cancelled) {
          setCounts(nextCounts);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("Failed to fetch collection counts:", err);
          toast.error("Could not load live collection counts.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCountsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  const permission = useMemo(
    () => evaluateResetPermission(members, member, user?.uid),
    [members, member, user?.uid]
  );

  const todayDate = getTodayISODate();

  const handleManualBackup = async () => {
    if (!canExportReports) {
      toast.error("Your role does not have permission to export backups.");
      return;
    }
    setBackingUp(true);
    try {
      const result = await exportShopBackup(shop.id, backupFormat);
      if (!result.cancelled) {
        setLastBackup(result);
        if (user) {
          safeRecordAuditLog({
            shopId: shop.id,
            action: "data.exported",
            actorUid: user.uid,
            actorName: member?.displayName || user.displayName || user.email || "Admin",
            actorRole: role,
            targetLabel: result.filesDownloaded.join(", "),
            summary: `Exported ${backupFormat.toUpperCase()} full shop backup.`,
            metadata: {
              format: backupFormat,
              products: result.counts.products,
              sales: result.counts.sales,
            },
          });
        }
        toast.success(
          `Backup ready: ${result.filesDownloaded.join(" & ")}`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to export backup.";
      toast.error(msg);
    } finally {
      setBackingUp(false);
    }
  };

  const openResetDialog = (mode: ResetMode) => {
    if (!permission.allowed || membersLoading) {
      toast.error(
        permission.reason || "You do not have permission to reset data."
      );
      return;
    }
    setPendingMode(mode);
    setConfirmText("");
    setResetError(null);
    setResetProgress(null);
  };

  const closeResetDialog = () => {
    if (resetting) return;
    setPendingMode(null);
    setConfirmText("");
    setResetError(null);
    setResetProgress(null);
  };

  const handleConfirmReset = async () => {
    if (!pendingMode || !user) return;
    if (confirmText !== "RESET") {
      toast.error('Please type "RESET" exactly to confirm.');
      return;
    }

    setResetting(true);
    setResetError(null);
    setResetProgress({
      step: "verifying",
      message: "Starting safeguarded reset...",
    });

    try {
      const result = await executeShopReset({
        shop,
        currentUid: user.uid,
        currentMember: member,
        mode: pendingMode,
        backupFormat,
        onProgress: setResetProgress,
      });

      setLastBackup(result.backup);
      setLastResetResult(result);
      setPendingMode(null);
      setConfirmText("");
      setResetProgress(null);

      toast.success(
        result.mode === "factory"
          ? "Full Factory Reset complete. Backup was downloaded first."
          : "Operational Reset complete. Categories & customer profiles preserved."
      );

      await loadCounts();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Reset failed unexpectedly.";
      setResetError(msg);
      toast.error(msg);
    } finally {
      setResetting(false);
    }
  };

  const canTriggerReset = !membersLoading && permission.allowed && !resetting;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header + Settings Tabs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Backup &amp; Reset Data
            </h1>
            <RoleBadge role={role} />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Export full Excel &amp; JSON backups or safely reset operational data
            for <span className="font-medium text-slate-700">{shop.name}</span>.
          </p>
        </div>
        <SettingsNav />
      </div>

      {/* Access Control Status Banner */}
      {membersLoading ? (
        <div className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-white p-4 text-sm text-slate-600 shadow-xs">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          Verifying admin role and reset permissions...
        </div>
      ) : !permission.allowed ? (
        <div
          role="alert"
          className="flex items-start gap-3.5 rounded-3xl border border-rose-200 bg-rose-50/90 p-5 text-sm text-rose-950 shadow-xs"
        >
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div className="space-y-1">
            <p className="font-bold text-rose-900">
              {permission.hasSuperAdmin
                ? "Super Admin Required — Reset Locked"
                : "Data Reset Restricted"}
            </p>
            <p className="text-xs leading-relaxed text-rose-800">
              {permission.reason}
            </p>
            <p className="text-xs font-medium text-rose-700">
              You can still download a full backup of your shop data below, but
              all reset actions are disabled for your account.
            </p>
          </div>
        </div>
      ) : role === "admin" && !permission.hasSuperAdmin ? (
        <div className="flex items-start gap-3 rounded-3xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Sole Admin Authorization Active
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-900/90">
              This shop currently has only <strong>1 active admin</strong> and
              no <strong>Super Admin</strong> exists yet, so you are authorized
              to perform backups and resets. Once another admin joins, only the
              Super Admin will be allowed to reset data.
            </p>
          </div>
        </div>
      ) : null}

      {/* Recent Reset Completion Summary */}
      {lastResetResult && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5 text-sm text-emerald-950 shadow-xs">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-emerald-900">
                  {lastResetResult.mode === "factory"
                    ? "Full Factory Reset Completed"
                    : "Operational Reset Completed"}
                </p>
                <button
                  type="button"
                  onClick={() => setLastResetResult(null)}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
              <p className="text-xs text-emerald-800">
                Mandatory backup downloaded first:{" "}
                <span className="font-semibold">
                  {lastResetResult.backup.filesDownloaded.join(", ")}
                </span>
              </p>
              <div className="flex flex-wrap gap-2 pt-1 text-xs">
                <span className="rounded-xl bg-white px-2.5 py-1 font-medium text-slate-700">
                  Products deleted: {lastResetResult.deletedCounts.products}
                </span>
                <span className="rounded-xl bg-white px-2.5 py-1 font-medium text-slate-700">
                  Stock logs deleted:{" "}
                  {lastResetResult.deletedCounts.stockHistory}
                </span>
                <span className="rounded-xl bg-white px-2.5 py-1 font-medium text-slate-700">
                  Sales deleted: {lastResetResult.deletedCounts.sales}
                </span>
                <span className="rounded-xl bg-white px-2.5 py-1 font-medium text-slate-700">
                  Due payments deleted:{" "}
                  {lastResetResult.deletedCounts.duePayments}
                </span>
                {lastResetResult.mode === "factory" ? (
                  <>
                    <span className="rounded-xl bg-white px-2.5 py-1 font-medium text-slate-700">
                      Categories deleted:{" "}
                      {lastResetResult.deletedCounts.categories}
                    </span>
                    <span className="rounded-xl bg-white px-2.5 py-1 font-medium text-slate-700">
                      Customers deleted:{" "}
                      {lastResetResult.deletedCounts.customers}
                    </span>
                  </>
                ) : (
                  <span className="rounded-xl bg-white px-2.5 py-1 font-medium text-emerald-700">
                    Customer balances reset to 0:{" "}
                    {lastResetResult.updatedCustomers}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Shop Snapshot Overview */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Database className="h-5 w-5 text-emerald-600" />
              Current Shop Data Snapshot
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              All 7 Firestore collections included in every full backup export.
            </p>
          </div>
          <button
            type="button"
            onClick={loadCounts}
            disabled={countsLoading}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", countsLoading && "animate-spin")}
            />
            Refresh Counts
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {COLLECTION_CARDS.map((item) => (
            <div
              key={item.key}
              className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3"
            >
              <p className="truncate font-mono text-[11px] font-semibold text-slate-600">
                {item.label}
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {countsLoading ? "—" : (counts?.[item.key] ?? 0)}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {item.sublabel}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 1: Mandatory / Manual Backup Engine */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <DatabaseBackup className="h-5 w-5 text-emerald-600" />
              Full Shop Backup Engine
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Exports <code>shopProfile</code>, <code>categories</code>,{" "}
              <code>products</code>, <code>stockHistory</code>,{" "}
              <code>sales</code>, <code>customers</code>, and{" "}
              <code>duePayments</code>.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            SheetJS (.xlsx) + JSON
          </span>
        </div>

        {/* Format Selector */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {BACKUP_FORMAT_OPTIONS.map((opt) => {
            const selected = backupFormat === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setBackupFormat(opt.value)}
                className={cn(
                  "flex flex-col items-start rounded-2xl border p-4 text-left transition",
                  selected
                    ? "border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/15"
                    : "border-slate-200 bg-white hover:border-slate-300"
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    {opt.value === "json" ? (
                      <FileJson className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    )}
                    {opt.label}
                  </span>
                  {opt.badge && (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {opt.badge}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">
              Output file(s):{" "}
              <code className="font-mono text-emerald-700">
                {getBackupFormatDescription(backupFormat, todayDate)}
              </code>
            </p>
            {lastBackup && (
              <p className="mt-1 text-slate-500">
                Last exported at{" "}
                {new Date(lastBackup.exportedAt).toLocaleTimeString()} (
                {lastBackup.filesDownloaded.join(", ")})
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleManualBackup}
            disabled={backingUp || resetting || !canExportReports}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {backingUp ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Exporting Backup...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Download Full Backup
              </>
            )}
          </button>
        </div>
      </section>

      {/* Section 2: Safeguarded Reset Modes */}
      <section className="rounded-3xl border border-rose-200/80 bg-white p-5 shadow-xs sm:p-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-rose-950">
              <AlertOctagon className="h-5 w-5 text-rose-600" />
              Data Reset Modes (Danger Zone)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Choose how much data to wipe. Large collections are deleted in
              safe batches of up to 450 operations per commit.
            </p>
          </div>
          {!permission.allowed && !membersLoading && (
            <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
              <Lock className="h-3.5 w-3.5" />
              Locked
            </span>
          )}
        </div>

        {/* Mandatory Auto-Backup Rule Callout */}
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <p className="leading-relaxed">
            <strong>Mandatory Auto-Backup Guarantee:</strong> Triggering either
            reset automatically generates and downloads{" "}
            <strong>
              {getBackupFormatDescription(backupFormat, todayDate)}
            </strong>{" "}
            <em>first</em>. Firestore deletion only begins after backup
            generation succeeds — if the export fails, the reset is completely
            aborted.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Mode 1: Full Factory Reset */}
          <div className="flex flex-col justify-between rounded-2xl border border-rose-200 bg-rose-50/30 p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                  Mode 1
                </span>
                <span className="text-[11px] font-semibold text-rose-700">
                  Wipes All Business Data
                </span>
              </div>
              <h3 className="mt-2.5 text-base font-bold text-slate-900">
                Full Factory Reset
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Clears all operational and master records so the shop starts
                completely blank, while keeping your shop profile and admin
                login intact.
              </p>

              <div className="mt-4 space-y-2.5 text-xs">
                <div className="rounded-xl border border-rose-200/70 bg-white p-3">
                  <p className="font-bold text-rose-800">
                    Will be permanently deleted:
                  </p>
                  <ul className="mt-1.5 space-y-1 text-slate-700">
                    <li>
                      • <code>products</code> ({counts?.products ?? "—"})
                    </li>
                    <li>
                      • <code>stockHistory</code> ({counts?.stockHistory ?? "—"}
                      )
                    </li>
                    <li>
                      • <code>sales</code> ({counts?.sales ?? "—"})
                    </li>
                    <li>
                      • <code>duePayments</code> ({counts?.duePayments ?? "—"})
                    </li>
                    <li>
                      • <code>categories</code> ({counts?.categories ?? "—"})
                    </li>
                    <li>
                      • <code>customers</code> ({counts?.customers ?? "—"})
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-emerald-200/70 bg-white p-3">
                  <p className="font-bold text-emerald-800">
                    Will be kept intact:
                  </p>
                  <ul className="mt-1.5 space-y-1 text-slate-700">
                    <li>
                      • <code>shopProfile</code> (Name, logo, settings)
                    </li>
                    <li>• Admin &amp; Super Admin logins (members)</li>
                  </ul>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!canTriggerReset}
              onClick={() => openResetDialog("factory")}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Run Full Factory Reset
            </button>
          </div>

          {/* Mode 2: Operational Reset */}
          <div className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-amber-50/30 p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                  Mode 2
                </span>
                <span className="text-[11px] font-semibold text-amber-800">
                  Keep Categories &amp; Customers
                </span>
              </div>
              <h3 className="mt-2.5 text-base font-bold text-slate-900">
                Operational Reset
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Clears inventory, stock logs, sales, and due payments, and zeros
                out customer balances while preserving your categories and
                customer directory.
              </p>

              <div className="mt-4 space-y-2.5 text-xs">
                <div className="rounded-xl border border-amber-200/70 bg-white p-3">
                  <p className="font-bold text-rose-800">
                    Will be permanently deleted:
                  </p>
                  <ul className="mt-1.5 space-y-1 text-slate-700">
                    <li>
                      • <code>products</code> ({counts?.products ?? "—"})
                    </li>
                    <li>
                      • <code>stockHistory</code> ({counts?.stockHistory ?? "—"}
                      )
                    </li>
                    <li>
                      • <code>sales</code> ({counts?.sales ?? "—"})
                    </li>
                    <li>
                      • <code>duePayments</code> ({counts?.duePayments ?? "—"})
                    </li>
                  </ul>
                  <p className="mt-2 font-bold text-amber-800">
                    Will be updated to zero:
                  </p>
                  <ul className="mt-1 space-y-1 text-slate-700">
                    <li>
                      • <code>customers</code> ({counts?.customers ?? "—"}):{" "}
                      <code>currentDue: 0</code>,{" "}
                      <code>totalPurchased: 0</code>
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-emerald-200/70 bg-white p-3">
                  <p className="font-bold text-emerald-800">
                    Will be kept intact:
                  </p>
                  <ul className="mt-1.5 space-y-1 text-slate-700">
                    <li>
                      • <code>categories</code> ({counts?.categories ?? "—"})
                    </li>
                    <li>
                      • <code>customers</code> profiles (names, phones,
                      addresses)
                    </li>
                    <li>
                      • <code>shopProfile</code> &amp; admin logins
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!canTriggerReset}
              onClick={() => openResetDialog("operational")}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              Run Operational Reset
            </button>
          </div>
        </div>
      </section>

      {/* Confirmation Dialog Modal */}
      {pendingMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-confirm-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                    pendingMode === "factory"
                      ? "bg-rose-100 text-rose-600"
                      : "bg-amber-100 text-amber-700"
                  )}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="reset-confirm-title"
                    className="text-lg font-bold text-slate-900"
                  >
                    {pendingMode === "factory"
                      ? "Confirm Full Factory Reset"
                      : "Confirm Operational Reset"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Shop: <strong className="text-slate-700">{shop.name}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={resetting}
                onClick={closeResetDialog}
                className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                aria-label="Close confirmation dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Auto-backup prerequisite notice */}
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
              <Download className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="font-bold">Step 1: Mandatory Auto-Backup</p>
                <p className="mt-0.5 leading-relaxed text-emerald-900">
                  Will download{" "}
                  <code>
                    {getBackupFormatDescription(backupFormat, todayDate)}
                  </code>{" "}
                  before deleting any records. If backup fails, reset aborts.
                </p>
              </div>
            </div>

            {/* Exact Wiped vs Kept Breakdown */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-3.5 text-xs">
                <p className="flex items-center gap-1.5 font-bold text-rose-900">
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  Will Be Wiped / Reset
                </p>
                <ul className="mt-2 space-y-1 text-rose-950">
                  <li>
                    • <code>products</code> ({counts?.products ?? 0} docs)
                  </li>
                  <li>
                    • <code>stockHistory</code> ({counts?.stockHistory ?? 0}{" "}
                    docs)
                  </li>
                  <li>
                    • <code>sales</code> ({counts?.sales ?? 0} docs)
                  </li>
                  <li>
                    • <code>duePayments</code> ({counts?.duePayments ?? 0} docs)
                  </li>
                  {pendingMode === "factory" ? (
                    <>
                      <li>
                        • <code>categories</code> ({counts?.categories ?? 0}{" "}
                        docs)
                      </li>
                      <li>
                        • <code>customers</code> ({counts?.customers ?? 0}{" "}
                        docs)
                      </li>
                    </>
                  ) : (
                    <li className="pt-1 font-medium text-amber-900">
                      • <code>customers</code> ({counts?.customers ?? 0} docs):
                      set <code>currentDue = 0</code> &amp;{" "}
                      <code>totalPurchased = 0</code>
                    </li>
                  )}
                </ul>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs">
                <p className="flex items-center gap-1.5 font-bold text-emerald-900">
                  <FolderCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Will Be Kept Intact
                </p>
                <ul className="mt-2 space-y-1 text-emerald-950">
                  <li>
                    • <code>shopProfile</code> (Shop details &amp; logo)
                  </li>
                  <li>• Admin &amp; Super Admin logins (members)</li>
                  {pendingMode === "operational" && (
                    <>
                      <li>
                        • <code>categories</code> ({counts?.categories ?? 0}{" "}
                        docs)
                      </li>
                      <li>
                        • <code>customers</code> profiles (
                        {counts?.customers ?? 0} docs)
                      </li>
                    </>
                  )}
                </ul>
              </div>
            </div>

            {/* Live Progress or Error Feedback */}
            {resetProgress && (
              <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-800">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-600" />
                <span>{resetProgress.message}</span>
              </div>
            )}

            {resetError && (
              <div
                role="alert"
                className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
              >
                {resetError}
              </div>
            )}

            {/* Type RESET Confirmation Input */}
            <div className="mt-4">
              <label
                htmlFor="confirm-reset-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Type{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-rose-700">
                  RESET
                </code>{" "}
                below to permanently proceed:
              </label>
              <input
                id="confirm-reset-input"
                type="text"
                autoComplete="off"
                disabled={resetting}
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="Type RESET"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-mono text-sm font-semibold tracking-wider text-slate-900 outline-none transition focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10 disabled:bg-slate-50"
              />
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={resetting}
                onClick={closeResetDialog}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmText !== "RESET" || resetting}
                onClick={handleConfirmReset}
                className={cn(
                  "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50",
                  pendingMode === "factory"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-amber-600 hover:bg-amber-700"
                )}
              >
                {resetting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Backing Up &amp; Resetting...
                  </>
                ) : (
                  <>
                    {pendingMode === "factory" ? (
                      <Trash2 className="h-4 w-4" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    Backup &amp;{" "}
                    {pendingMode === "factory"
                      ? "Factory Reset"
                      : "Operational Reset"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ResetSettingsPage() {
  const { shop } = useAuth();

  return (
    <AppShell>
      {shop ? <ResetDataContent key={shop.id} shop={shop} /> : null}
    </AppShell>
  );
}
