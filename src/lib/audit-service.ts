import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { getTodayISODate } from "@/lib/alerts";
import { downloadFile, type FileDownloadResult } from "@/lib/fileDownload";
import { getFirebaseDb } from "@/lib/firebase";
import { shopPaths } from "@/lib/shop-service";
import type {
  AuditAction,
  AuditCategory,
  AuditLog,
  MemberRole,
  Shop,
} from "@/types";

export const AUDIT_CATEGORY_MAP: Record<AuditAction, AuditCategory> = {
  "member.created": "team",
  "member.disabled": "team",
  "member.enabled": "team",
  "member.permissions_updated": "team",
  "member.removed": "team",
  "invite.created": "invites",
  "invite.revoked": "invites",
  "invite.redeemed": "invites",
  "shop.updated": "shop",
  "sale.edited": "sales",
  "stock.edited": "inventory",
  "due.edited": "dues",
  "data.exported": "exports",
};

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  "member.created": "Admin Created",
  "member.disabled": "Access Suspended",
  "member.enabled": "Access Restored",
  "member.permissions_updated": "Permissions Updated",
  "member.removed": "Admin Removed",
  "invite.created": "Invite Generated",
  "invite.revoked": "Invite Revoked",
  "invite.redeemed": "Invite Redeemed",
  "shop.updated": "Shop Profile Updated",
  "sale.edited": "Sale Edited",
  "stock.edited": "Stock Entry Edited",
  "due.edited": "Due Collection Edited",
  "data.exported": "Data Exported",
};

export const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  team: "Team",
  invites: "Invites",
  shop: "Shop",
  sales: "Sales",
  inventory: "Inventory",
  dues: "Dues",
  exports: "Exports",
};

export interface RecordAuditLogInput {
  shopId: string;
  action: AuditAction;
  category?: AuditCategory;
  actorUid: string;
  actorName?: string;
  actorRole?: MemberRole | null;
  targetId?: string;
  targetLabel?: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null | undefined>;
}

function sanitizeMetadata(
  raw?: Record<string, string | number | boolean | null | undefined>
): Record<string, string | number | boolean | null> | undefined {
  if (!raw) return undefined;
  const cleaned: Record<string, string | number | boolean | null> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw)) {
    if (count >= 20) break;
    if (val === undefined) continue;
    if (
      val === null ||
      typeof val === "string" ||
      typeof val === "number" ||
      typeof val === "boolean"
    ) {
      cleaned[key.slice(0, 60)] =
        typeof val === "string" ? val.slice(0, 300) : val;
      count += 1;
    }
  }
  return count > 0 ? cleaned : undefined;
}

export function buildAuditLogPayload(
  id: string,
  input: RecordAuditLogInput
): AuditLog {
  const now = new Date().toISOString();
  const category = input.category ?? AUDIT_CATEGORY_MAP[input.action];
  const actorName = (input.actorName?.trim() || input.actorUid).slice(0, 120);
  const actorRole: MemberRole =
    input.actorRole === "super_admin" ? "super_admin" : "admin";
  const targetId = input.targetId?.trim().slice(0, 128);
  const targetLabel = input.targetLabel?.trim().slice(0, 200);
  const summary = (input.summary.trim() || AUDIT_ACTION_LABELS[input.action]).slice(
    0,
    500
  );
  const metadata = sanitizeMetadata(input.metadata);

  return {
    id,
    shopId: input.shopId,
    action: input.action,
    category,
    actorUid: input.actorUid,
    actorName,
    actorRole,
    ...(targetId ? { targetId } : {}),
    ...(targetLabel ? { targetLabel } : {}),
    summary,
    ...(metadata ? { metadata } : {}),
    createdAt: now,
  };
}

export async function recordAuditLog(
  input: RecordAuditLogInput
): Promise<AuditLog> {
  const db = getFirebaseDb();
  const logRef = doc(collection(db, shopPaths.auditLogs(input.shopId)));
  const entry = buildAuditLogPayload(logRef.id, input);
  await setDoc(logRef, entry);
  return entry;
}

/**
 * Non-blocking audit log writer so operational mutations never fail if a secondary
 * audit write encounters a transient network hiccup.
 */
export function safeRecordAuditLog(input: RecordAuditLogInput): void {
  if (!input.shopId || !input.actorUid) return;
  void recordAuditLog(input).catch((err) => {
    console.warn("Audit log write skipped:", err);
  });
}

export function subscribeAuditLogs(
  shopId: string,
  onData: (logs: AuditLog[]) => void,
  onError?: (error: Error) => void,
  maxItems = 300
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, shopPaths.auditLogs(shopId)),
    orderBy("createdAt", "desc"),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as AuditLog),
        id: d.id,
      }));
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

function escapeCsvCell(value: unknown): string {
  const str =
    value === null || value === undefined
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function exportAuditLogsCsv(
  shop: Shop,
  logs: AuditLog[]
): Promise<FileDownloadResult> {
  const headers = [
    "Timestamp (ISO)",
    "Category",
    "Action",
    "Actor Name",
    "Actor Role",
    "Actor UID",
    "Target Label",
    "Target ID",
    "Summary",
    "Metadata",
  ];
  const lines: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const log of logs) {
    lines.push(
      [
        log.createdAt,
        log.category,
        log.action,
        log.actorName,
        log.actorRole,
        log.actorUid,
        log.targetLabel ?? "",
        log.targetId ?? "",
        log.summary,
        log.metadata ? JSON.stringify(log.metadata) : "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const dateStr = getTodayISODate();
  return downloadFile({
    filename: `QuiteLedger_AuditLog_${dateStr}.csv`,
    data: csvContent,
    mimeType: "text/csv;charset=utf-8;",
    shareTitle: `${shop.name} Audit Log (${dateStr})`,
  });
}
