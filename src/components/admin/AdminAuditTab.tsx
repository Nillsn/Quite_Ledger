"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  FileSpreadsheet,
  Loader2,
  Lock,
  ScrollText,
  Search,
  Shield,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { RoleBadge } from "@/components/RoleBadge";
import { ListRowsSkeleton } from "@/components/ui/Skeleton";
import { getTodayISODate } from "@/lib/alerts";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_CATEGORY_LABELS,
  exportAuditLogsCsv,
  safeRecordAuditLog,
} from "@/lib/audit-service";
import { toLocalCalendarDate } from "@/lib/customerService";
import { cn } from "@/lib/utils";
import type { AuditCategory, AuditLog, MemberRole, Shop } from "@/types";

interface AdminAuditTabProps {
  shop: Shop;
  logs: AuditLog[];
  loading: boolean;
  canAccessAudit: boolean;
  actorUid: string;
  actorName: string;
  actorRole: MemberRole | null;
}

const CATEGORY_OPTIONS: Array<{ id: "all" | AuditCategory; label: string }> = [
  { id: "all", label: "All Categories" },
  { id: "team", label: "Team" },
  { id: "invites", label: "Invites" },
  { id: "shop", label: "Shop" },
  { id: "sales", label: "Sales" },
  { id: "inventory", label: "Inventory" },
  { id: "dues", label: "Dues" },
  { id: "exports", label: "Exports" },
];

const CATEGORY_BADGE_STYLES: Record<AuditCategory, string> = {
  team: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
  invites: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/70",
  shop: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/70",
  sales: "bg-teal-50 text-teal-700 ring-1 ring-teal-200/70",
  inventory: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70",
  dues: "bg-orange-50 text-orange-800 ring-1 ring-orange-200/70",
  exports: "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80",
};

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function AdminAuditTab({
  shop,
  logs,
  loading,
  canAccessAudit,
  actorUid,
  actorName,
  actorRole,
}: AdminAuditTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | AuditCategory>(
    "all"
  );
  const [actorFilter, setActorFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!selectedLog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedLog(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedLog]);

  const actorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of logs) {
      if (!map.has(log.actorUid)) {
        map.set(log.actorUid, log.actorName || log.actorUid);
      }
    }
    return Array.from(map.entries()).map(([uid, name]) => ({ uid, name }));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (categoryFilter !== "all" && log.category !== categoryFilter) {
        return false;
      }
      if (actorFilter !== "all" && log.actorUid !== actorFilter) {
        return false;
      }
      const logDate = toLocalCalendarDate(log.createdAt);
      if (startDate && logDate < startDate) return false;
      if (endDate && logDate > endDate) return false;

      if (q) {
        const haystack = [
          log.summary,
          log.actorName,
          log.action,
          log.targetLabel ?? "",
          log.targetId ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [logs, searchQuery, categoryFilter, actorFilter, startDate, endDate]);

  const handleExportCsv = async () => {
    if (filteredLogs.length === 0) {
      toast.error("No audit events match your current filters.");
      return;
    }
    setExporting(true);
    try {
      const result = await exportAuditLogsCsv(shop, filteredLogs);
      if (!result.cancelled) {
        safeRecordAuditLog({
          shopId: shop.id,
          action: "data.exported",
          actorUid,
          actorName,
          actorRole,
          targetLabel: result.filename,
          summary: `Exported ${filteredLogs.length} audit log events to CSV.`,
          metadata: {
            format: "csv",
            collection: "auditLogs",
            rowCount: filteredLogs.length,
          },
        });
        toast.success(
          result.platform === "native"
            ? "Audit Log CSV ready to save or share."
            : "Audit Log CSV downloaded."
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to export audit log CSV."
      );
    } finally {
      setExporting(false);
    }
  };

  if (!canAccessAudit) {
    return (
      <div className="ql-card rounded-3xl border-amber-200/80 bg-amber-50/40 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
          Audit Log Restricted
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
          The immutable shop audit trail is enforced by{" "}
          <code>firestore.rules</code> to be readable only by the{" "}
          <strong>Super Admin</strong> or original owner.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="ql-card flex flex-col gap-4 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
            <ScrollText className="h-5 w-5 text-emerald-600" />
            Immutable Audit Log
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Append-only log stored at <code>shops/{shop.id}/auditLogs</code>.
            Updates and deletions are blocked in <code>firestore.rules</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExportCsv()}
          disabled={exporting || filteredLogs.length === 0}
          className="ql-tap inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-50"
        >
          {exporting ? (
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          ) : (
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          )}
          Export CSV ({filteredLogs.length})
        </button>
      </section>

      {/* Filter Bar */}
      <section className="ql-card space-y-3 rounded-2xl p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search summary, actor, target..."
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            aria-label="Filter by actor"
            className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="all">All Actors</option>
            {actorOptions.map((a) => (
              <option key={a.uid} value={a.uid}>
                {a.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="date"
              value={startDate}
              max={endDate || getTodayISODate()}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Audit start date"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-8 pr-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                max={getTodayISODate()}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="Audit end date"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-8 pr-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            {(startDate || endDate || searchQuery || actorFilter !== "all" || categoryFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("all");
                  setActorFilter("all");
                  setStartDate("");
                  setEndDate("");
                }}
                className="min-h-[42px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-0.5 select-none">
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={cn(
                "ql-tap min-h-[36px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                categoryFilter === cat.id
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </section>

      {/* Audit Feed */}
      {loading ? (
        <ListRowsSkeleton rows={6} />
      ) : filteredLogs.length === 0 ? (
        <div className="ql-card rounded-3xl border-dashed p-10 text-center">
          <ScrollText className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            No audit events found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Critical admin, team, invite, edit, and export actions appear here
            automatically.
          </p>
        </div>
      ) : (
        <div className="ql-card divide-y divide-slate-100 overflow-hidden rounded-3xl">
          {filteredLogs.map((log) => (
            <button
              key={log.id}
              type="button"
              onClick={() => setSelectedLog(log)}
              className="flex w-full flex-col gap-2 bg-white p-4 text-left transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                      CATEGORY_BADGE_STYLES[log.category]
                    )}
                  >
                    {AUDIT_CATEGORY_LABELS[log.category]}
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                  </span>
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                    {log.action}
                  </code>
                </div>

                <p className="text-xs leading-relaxed text-slate-700">
                  {log.summary}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                    <User className="h-3 w-3 text-slate-400" />
                    {log.actorName}
                  </span>
                  <span>·</span>
                  <span className="capitalize">
                    {log.actorRole.replace("_", " ")}
                  </span>
                  {log.targetLabel && (
                    <>
                      <span>·</span>
                      <span className="truncate font-medium text-slate-600">
                        Target: {log.targetLabel}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 sm:shrink-0 sm:flex-col sm:items-end">
                <span className="tabular-nums text-[11px] font-medium text-slate-500">
                  {formatTimestamp(log.createdAt)}
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  Inspect →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Slide-over Event Details Drawer */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/45 backdrop-blur-[2px] animate-fade-in sm:items-stretch"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedLog(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-detail-title"
        >
          <div className="animate-sheet-up flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-900/10 bg-white shadow-2xl sm:h-full sm:max-h-none sm:max-w-md sm:rounded-none sm:rounded-l-3xl">
            <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden">
              <span className="h-1 w-10 rounded-full bg-slate-300/90" aria-hidden="true" />
            </div>

            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <span
                  className={cn(
                    "inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                    CATEGORY_BADGE_STYLES[selectedLog.category]
                  )}
                >
                  {AUDIT_CATEGORY_LABELS[selectedLog.category]}
                </span>
                <h3
                  id="audit-detail-title"
                  className="mt-1.5 font-display text-base font-bold text-slate-900"
                >
                  {AUDIT_ACTION_LABELS[selectedLog.action] ?? selectedLog.action}
                </h3>
                <p className="tabular-nums mt-0.5 text-xs text-slate-500">
                  {formatTimestamp(selectedLog.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Close event details"
                className="ql-tap -mr-1.5 -mt-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Summary
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {selectedLog.summary}
                </p>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Event ID</span>
                  <code className="font-mono text-[11px] text-slate-800">
                    {selectedLog.id}
                  </code>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Action Key</span>
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">
                    {selectedLog.action}
                  </code>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Actor</span>
                  <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                    {selectedLog.actorName}
                    <RoleBadge role={selectedLog.actorRole} size="sm" />
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Actor UID</span>
                  <code className="truncate font-mono text-[11px] text-slate-600">
                    {selectedLog.actorUid}
                  </code>
                </div>
                {selectedLog.targetLabel && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Target</span>
                    <span className="font-semibold text-slate-900">
                      {selectedLog.targetLabel}
                    </span>
                  </div>
                )}
                {selectedLog.targetId && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Target ID</span>
                    <code className="truncate font-mono text-[11px] text-slate-600">
                      {selectedLog.targetId}
                    </code>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    <Shield className="h-3.5 w-3.5" />
                    Metadata Snapshot
                  </span>
                </div>
                <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-slate-200">
                  {selectedLog.metadata
                    ? JSON.stringify(selectedLog.metadata, null, 2)
                    : "// No additional metadata"}
                </pre>
              </div>
            </div>

            <div className="safe-area-bottom border-t border-slate-100 bg-white px-5 py-3.5">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="ql-tap min-h-[44px] w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
