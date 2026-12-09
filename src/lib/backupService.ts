import {
  collection,
  doc,
  getDoc,
  getDocs,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { getTodayISODate } from "@/lib/alerts";
import {
  downloadFile,
  downloadFiles,
  type DownloadFileOptions,
  type FileDownloadResult,
} from "@/lib/fileDownload";
import { getFirebaseDb } from "@/lib/firebase";
import { shopPaths } from "@/lib/shop-service";
import { listShopMembers } from "@/lib/team-service";
import type { Shop, ShopMember } from "@/types";

export type BackupFormat = "both" | "excel" | "json";
export type ResetMode = "factory" | "operational";

export type BackupCollectionName =
  | "shopProfile"
  | "categories"
  | "products"
  | "stockHistory"
  | "sales"
  | "customers"
  | "duePayments";

export const BACKUP_COLLECTIONS: BackupCollectionName[] = [
  "shopProfile",
  "categories",
  "products",
  "stockHistory",
  "sales",
  "customers",
  "duePayments",
];

/**
 * Firestore writeBatch hard limit is 500 operations.
 * We chunk at 450 operations to stay safely below the limit.
 */
export const FIRESTORE_BATCH_CHUNK_SIZE = 450;

const MAX_EXCEL_CELL_CHARS = 32000;

const DEFAULT_SHEET_HEADERS: Record<BackupCollectionName, string[]> = {
  shopProfile: [
    "id",
    "name",
    "businessType",
    "customBusinessType",
    "currency",
    "phone",
    "address",
    "ownerId",
    "logoStorageType",
    "createdAt",
    "updatedAt",
  ],
  categories: [
    "id",
    "shopId",
    "name",
    "description",
    "color",
    "sortOrder",
    "createdAt",
    "updatedAt",
  ],
  products: [
    "id",
    "shopId",
    "name",
    "categoryId",
    "categoryName",
    "costPrice",
    "sellingPrice",
    "quantity",
    "lowStockThreshold",
    "unit",
    "sku",
    "barcode",
    "stockEntryDate",
    "expiryDate",
    "isActive",
    "notes",
    "createdAt",
    "updatedAt",
  ],
  stockHistory: [
    "id",
    "shopId",
    "productId",
    "productName",
    "type",
    "quantityAdded",
    "previousQuantity",
    "newQuantity",
    "costPrice",
    "totalCost",
    "sellingPrice",
    "date",
    "expiryDate",
    "referenceId",
    "note",
    "createdBy",
    "createdAt",
  ],
  sales: [
    "id",
    "shopId",
    "invoiceNumber",
    "saleDate",
    "customerId",
    "customerName",
    "isWalkIn",
    "itemsCount",
    "itemsSummary",
    "items",
    "totalRevenue",
    "totalCost",
    "netProfit",
    "paidAmount",
    "dueAmount",
    "paymentMethod",
    "paymentStatus",
    "notes",
    "createdBy",
    "createdByName",
    "createdAt",
    "updatedAt",
  ],
  customers: [
    "id",
    "shopId",
    "name",
    "phone",
    "email",
    "address",
    "totalPurchased",
    "currentDue",
    "totalPaid",
    "notes",
    "createdAt",
    "updatedAt",
  ],
  duePayments: [
    "id",
    "shopId",
    "customerId",
    "customerName",
    "saleId",
    "amount",
    "paymentMethod",
    "previousDue",
    "remainingDue",
    "note",
    "receivedBy",
    "paidAt",
    "createdAt",
  ],
};

export interface ShopCollectionCounts {
  shopProfile: number;
  categories: number;
  products: number;
  stockHistory: number;
  sales: number;
  customers: number;
  duePayments: number;
}

export interface ShopBackupPayload {
  metadata: {
    app: "QuiteLedger";
    version: "1.0";
    exportedAt: string;
    exportDate: string;
    shopId: string;
    shopName: string;
    counts: ShopCollectionCounts;
  };
  collections: {
    shopProfile: Record<string, unknown> | null;
    categories: Array<Record<string, unknown>>;
    products: Array<Record<string, unknown>>;
    stockHistory: Array<Record<string, unknown>>;
    sales: Array<Record<string, unknown>>;
    customers: Array<Record<string, unknown>>;
    duePayments: Array<Record<string, unknown>>;
  };
}

export interface BackupExportResult {
  exportDate: string;
  exportedAt: string;
  counts: ShopCollectionCounts;
  filesDownloaded: string[];
  cancelled?: boolean;
}

export interface ResetPermissionCheck {
  allowed: boolean;
  reason?: string;
  hasSuperAdmin: boolean;
  activeMemberCount: number;
  superAdmins: ShopMember[];
}

export interface ResetProgressUpdate {
  step:
    | "verifying"
    | "backing_up"
    | "deleting_products"
    | "deleting_stock_history"
    | "deleting_sales"
    | "deleting_due_payments"
    | "deleting_categories"
    | "deleting_customers"
    | "resetting_customers"
    | "completed";
  message: string;
}

export interface ResetExecutionResult {
  mode: ResetMode;
  backup: BackupExportResult;
  deletedCounts: {
    products: number;
    stockHistory: number;
    sales: number;
    duePayments: number;
    categories: number;
    customers: number;
  };
  updatedCustomers: number;
}

/**
 * Evaluates whether the current user is permitted to perform a shop data reset.
 * Allowed ONLY if:
 * - Current active member has role `'super_admin'`, OR
 * - Current active member has role `'admin'`, there is only 1 active admin, and NO `'super_admin'` exists yet.
 */
export function evaluateResetPermission(
  members: ShopMember[],
  currentMember: ShopMember | null,
  currentUid?: string
): ResetPermissionCheck {
  const activeMembers = members.filter((m) => m.status === "active");
  const superAdmins = activeMembers.filter((m) => m.role === "super_admin");
  const hasSuperAdmin = superAdmins.length > 0;

  const actor =
    activeMembers.find((m) => m.uid === currentUid) ??
    (currentMember && currentMember.status === "active" ? currentMember : null);

  if (!actor) {
    return {
      allowed: false,
      reason:
        "Your active shop membership could not be verified. Only an active Super Admin or sole Admin can reset shop data.",
      hasSuperAdmin,
      activeMemberCount: activeMembers.length,
      superAdmins,
    };
  }

  if (actor.role === "super_admin") {
    return {
      allowed: true,
      hasSuperAdmin: true,
      activeMemberCount: activeMembers.length,
      superAdmins,
    };
  }

  if (!hasSuperAdmin && activeMembers.length === 1) {
    return {
      allowed: true,
      hasSuperAdmin: false,
      activeMemberCount: 1,
      superAdmins,
    };
  }

  if (hasSuperAdmin) {
    const names = superAdmins
      .map((s) => s.displayName || s.email)
      .filter(Boolean)
      .join(", ");
    return {
      allowed: false,
      reason: `Access denied: This shop already has a Super Admin (${names || "super_admin"}). Non-super-admins are blocked from resetting shop data.`,
      hasSuperAdmin: true,
      activeMemberCount: activeMembers.length,
      superAdmins,
    };
  }

  return {
    allowed: false,
    reason:
      "Access denied: Multiple admins exist in this shop without a Super Admin. Only a Super Admin (or a sole Admin when no Super Admin exists) can reset shop data.",
    hasSuperAdmin: false,
    activeMemberCount: activeMembers.length,
    superAdmins,
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function toExcelSafeCell(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : "";

  let str: string;
  if (typeof value === "string") {
    str = value;
  } else {
    try {
      str = JSON.stringify(value);
    } catch {
      str = String(value);
    }
  }

  if (str.length > MAX_EXCEL_CELL_CHARS) {
    return `${str.slice(0, MAX_EXCEL_CELL_CHARS - 64)}... [TRUNCATED (${str.length} chars); FULL VALUE IN JSON BACKUP]`;
  }
  return str;
}

function normalizeRecordForExcel(
  collectionName: BackupCollectionName,
  record: Record<string, unknown>
): Record<string, string | number | boolean> {
  const row: Record<string, string | number | boolean> = {};

  if (collectionName === "sales") {
    const rawItems = Array.isArray(record.items) ? record.items : [];
    const summary = rawItems
      .map((entry) => {
        const item = entry as Record<string, unknown>;
        const name = String(item.productName ?? "Item");
        const qty = Number(item.quantity ?? 0);
        return `${name} x${qty}`;
      })
      .join(", ");

    row.itemsCount = rawItems.length;
    row.itemsSummary = toExcelSafeCell(summary);
  }

  for (const [key, val] of Object.entries(record)) {
    if (
      collectionName === "shopProfile" &&
      key === "logoBase64" &&
      typeof val === "string" &&
      val.length > MAX_EXCEL_CELL_CHARS
    ) {
      row[key] = `[Base64 logo omitted in Excel (${val.length} chars); preserved in JSON backup]`;
      continue;
    }
    row[key] = toExcelSafeCell(val);
  }

  return row;
}

function mapSnapshotDocs(
  docs: QueryDocumentSnapshot<DocumentData>[]
): Array<Record<string, unknown>> {
  return docs.map((d) => ({
    id: d.id,
    ...d.data(),
  }));
}

/**
 * Fetches all 7 shop collections fresh from Firestore for backup or count inspection.
 */
export async function fetchAllShopBackupData(
  shopId: string
): Promise<ShopBackupPayload> {
  const db = getFirebaseDb();
  const exportedAt = new Date().toISOString();
  const exportDate = getTodayISODate();

  const [
    shopSnap,
    categoriesSnap,
    productsSnap,
    stockHistorySnap,
    salesSnap,
    customersSnap,
    duePaymentsSnap,
  ] = await Promise.all([
    getDoc(doc(db, shopPaths.shop(shopId))),
    getDocs(collection(db, shopPaths.categories(shopId))),
    getDocs(collection(db, shopPaths.products(shopId))),
    getDocs(collection(db, shopPaths.stockHistory(shopId))),
    getDocs(collection(db, shopPaths.sales(shopId))),
    getDocs(collection(db, shopPaths.customers(shopId))),
    getDocs(collection(db, shopPaths.duePayments(shopId))),
  ]);

  const shopProfile = shopSnap.exists()
    ? ({ id: shopSnap.id, ...shopSnap.data() } as Record<string, unknown>)
    : null;

  const categories = mapSnapshotDocs(categoriesSnap.docs).sort((a, b) =>
    String(a.name ?? "").localeCompare(String(b.name ?? ""))
  );
  const products = mapSnapshotDocs(productsSnap.docs).sort((a, b) =>
    String(a.name ?? "").localeCompare(String(b.name ?? ""))
  );
  const stockHistory = mapSnapshotDocs(stockHistorySnap.docs).sort((a, b) =>
    String(b.date ?? b.createdAt ?? "").localeCompare(
      String(a.date ?? a.createdAt ?? "")
    )
  );
  const sales = mapSnapshotDocs(salesSnap.docs).sort((a, b) =>
    String(b.saleDate ?? b.createdAt ?? "").localeCompare(
      String(a.saleDate ?? a.createdAt ?? "")
    )
  );
  const customers = mapSnapshotDocs(customersSnap.docs).sort((a, b) =>
    String(a.name ?? "").localeCompare(String(b.name ?? ""))
  );
  const duePayments = mapSnapshotDocs(duePaymentsSnap.docs).sort((a, b) =>
    String(b.paidAt ?? b.createdAt ?? "").localeCompare(
      String(a.paidAt ?? a.createdAt ?? "")
    )
  );

  const counts: ShopCollectionCounts = {
    shopProfile: shopProfile ? 1 : 0,
    categories: categories.length,
    products: products.length,
    stockHistory: stockHistory.length,
    sales: sales.length,
    customers: customers.length,
    duePayments: duePayments.length,
  };

  const shopName =
    typeof shopProfile?.name === "string" && shopProfile.name
      ? shopProfile.name
      : "Shop";

  return {
    metadata: {
      app: "QuiteLedger",
      version: "1.0",
      exportedAt,
      exportDate,
      shopId,
      shopName,
      counts,
    },
    collections: {
      shopProfile,
      categories,
      products,
      stockHistory,
      sales,
      customers,
      duePayments,
    },
  };
}

/**
 * Fetches live document counts for all shop collections without downloading files.
 */
export async function fetchShopCollectionCounts(
  shopId: string
): Promise<ShopCollectionCounts> {
  const payload = await fetchAllShopBackupData(shopId);
  return payload.metadata.counts;
}

async function buildExcelBlob(payload: ShopBackupPayload): Promise<Blob> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();

  const sheetDataMap: Record<
    BackupCollectionName,
    Array<Record<string, unknown>>
  > = {
    shopProfile: payload.collections.shopProfile
      ? [payload.collections.shopProfile]
      : [],
    categories: payload.collections.categories,
    products: payload.collections.products,
    stockHistory: payload.collections.stockHistory,
    sales: payload.collections.sales,
    customers: payload.collections.customers,
    duePayments: payload.collections.duePayments,
  };

  for (const name of BACKUP_COLLECTIONS) {
    const records = sheetDataMap[name];
    let worksheet;

    if (records.length === 0) {
      worksheet = XLSX.utils.aoa_to_sheet([DEFAULT_SHEET_HEADERS[name]]);
      worksheet["!cols"] = DEFAULT_SHEET_HEADERS[name].map((h) => ({
        wch: Math.max(14, h.length + 4),
      }));
    } else {
      const normalizedRows = records.map((rec) =>
        normalizeRecordForExcel(name, rec)
      );
      worksheet = XLSX.utils.json_to_sheet(normalizedRows);

      const keys = Object.keys(normalizedRows[0] ?? {});
      worksheet["!cols"] = keys.map((key) => {
        const maxLen = normalizedRows.reduce((max, r) => {
          const valLen = String(r[key] ?? "").length;
          return Math.max(max, Math.min(valLen, 42));
        }, key.length);
        return { wch: Math.max(12, maxLen + 3) };
      });
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, name);
  }

  const xlsxArrayBuffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  }) as ArrayBuffer;

  const blob = new Blob([xlsxArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  if (blob.size === 0) {
    throw new Error("Failed to generate Excel workbook (empty output).");
  }

  return blob;
}

function buildJsonBlob(payload: ShopBackupPayload): Blob {
  const jsonContent = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonContent], {
    type: "application/json;charset=utf-8;",
  });

  if (blob.size === 0) {
    throw new Error("Failed to generate JSON backup (empty output).");
  }

  return blob;
}

/**
 * Mandatory backup engine: fetches ALL 7 shop collections and exports
 * `QuiteLedger_Backup_YYYY-MM-DD.xlsx` and/or `QuiteLedger_Backup_YYYY-MM-DD.json`.
 * Throws if any fetch, generation, or download trigger fails.
 */
export async function exportShopBackup(
  shopId: string,
  format: BackupFormat = "both"
): Promise<BackupExportResult> {
  const payload = await fetchAllShopBackupData(shopId);
  const { exportDate, exportedAt, counts } = payload.metadata;
  const filesDownloaded: string[] = [];

  const includeExcel = format === "both" || format === "excel";
  const includeJson = format === "both" || format === "json";

  // Build all requested artifacts BEFORE triggering downloads so partial failure aborts cleanly.
  const excelBlob = includeExcel ? await buildExcelBlob(payload) : null;
  const jsonBlob = includeJson ? buildJsonBlob(payload) : null;
  const downloadItems: DownloadFileOptions[] = [];

  if (excelBlob) {
    const xlsxFilename = `QuiteLedger_Backup_${exportDate}.xlsx`;
    downloadItems.push({
      filename: xlsxFilename,
      data: excelBlob,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      shareTitle: `QuiteLedger Excel Backup (${exportDate})`,
    });
  }

  if (jsonBlob) {
    const jsonFilename = `QuiteLedger_Backup_${exportDate}.json`;
    downloadItems.push({
      filename: jsonFilename,
      data: jsonBlob,
      mimeType: "application/json;charset=utf-8;",
      shareTitle: `QuiteLedger JSON Backup (${exportDate})`,
    });
  }

  if (downloadItems.length === 0) {
    throw new Error("No backup files were generated.");
  }

  const downloadResult = await downloadFiles(downloadItems, {
    shareTitle: `QuiteLedger Backup (${exportDate})`,
    shareDialogTitle: `Save or share QuiteLedger Backup (${exportDate})`,
  });

  filesDownloaded.push(...downloadResult.filenames);

  return {
    exportDate,
    exportedAt,
    counts,
    filesDownloaded,
    cancelled: downloadResult.cancelled,
  };
}

export type CsvExportTarget =
  | "products"
  | "customers"
  | "sales"
  | "duePayments"
  | "stockHistory";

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

/**
 * Exports a single shop collection as a formatted UTF-8 CSV spreadsheet.
 */
export async function exportCollectionCsv(
  shopId: string,
  target: CsvExportTarget
): Promise<FileDownloadResult & { rowCount: number }> {
  const payload = await fetchAllShopBackupData(shopId);
  const exportDate = payload.metadata.exportDate;
  const records = payload.collections[target];
  const headers = DEFAULT_SHEET_HEADERS[target];

  const lines: string[] = [headers.map(escapeCsvCell).join(",")];
  for (const rec of records) {
    const normalized = normalizeRecordForExcel(target, rec);
    lines.push(headers.map((h) => escapeCsvCell(normalized[h] ?? "")).join(","));
  }

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const filename = `QuiteLedger_${target}_${exportDate}.csv`;

  const result = await downloadFile({
    filename,
    data: csvContent,
    mimeType: "text/csv;charset=utf-8;",
    shareTitle: `${payload.metadata.shopName} ${target} (${exportDate})`,
  });

  return {
    ...result,
    rowCount: records.length,
  };
}

/**
 * Safely deletes every document in a Firestore subcollection using chunked
 * batches (max 450 ops per commit, staying safely below Firestore's 500-op cap).
 */
async function deleteCollectionInBatches(
  db: Firestore,
  collectionPath: string
): Promise<number> {
  const snap = await getDocs(collection(db, collectionPath));
  if (snap.empty) return 0;

  const refs: DocumentReference<DocumentData>[] = snap.docs.map((d) => d.ref);
  let deleted = 0;

  for (let i = 0; i < refs.length; i += FIRESTORE_BATCH_CHUNK_SIZE) {
    const chunk = refs.slice(i, i + FIRESTORE_BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
    deleted += chunk.length;
  }

  return deleted;
}

/**
 * Safely resets all customer financial balances (`currentDue: 0`, `totalPurchased: 0`,
 * and `totalPaid: 0`) in chunked batches while preserving customer profiles and
 * satisfying `firestore.rules` customer validators.
 */
async function resetCustomersBalancesInBatches(
  db: Firestore,
  shopId: string
): Promise<number> {
  const snap = await getDocs(collection(db, shopPaths.customers(shopId)));
  if (snap.empty) return 0;

  const docs = snap.docs;
  const now = new Date().toISOString();
  let updated = 0;

  for (let i = 0; i < docs.length; i += FIRESTORE_BATCH_CHUNK_SIZE) {
    const chunk = docs.slice(i, i + FIRESTORE_BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const docSnap of chunk) {
      const raw = docSnap.data() as Record<string, unknown>;
      const payload: Record<string, unknown> = {
        currentDue: 0,
        totalPurchased: 0,
        totalPaid: 0,
        updatedAt: now,
      };
      if ("totalPurchases" in raw) {
        payload.totalPurchases = 0;
      }
      if ("totalDue" in raw) {
        payload.totalDue = 0;
      }
      batch.update(docSnap.ref, payload);
    }

    await batch.commit();
    updated += chunk.length;
  }

  return updated;
}

/**
 * Executes a safeguarded shop data reset.
 *
 * CRITICAL RULE:
 * 1. Verifies live Firestore member permissions (`super_admin`, or sole `admin` when no `super_admin` exists).
 * 2. Executes and completes the full backup export FIRST.
 * 3. Only if backup generation & download trigger succeed does it proceed to chunked batch deletions/updates.
 */
export async function executeShopReset(params: {
  shop: Shop;
  currentUid: string;
  currentMember: ShopMember | null;
  mode: ResetMode;
  backupFormat?: BackupFormat;
  onProgress?: (update: ResetProgressUpdate) => void;
}): Promise<ResetExecutionResult> {
  const {
    shop,
    currentUid,
    currentMember,
    mode,
    backupFormat = "both",
    onProgress,
  } = params;

  onProgress?.({
    step: "verifying",
    message: "Verifying Super Admin reset permissions...",
  });

  const members = await listShopMembers(shop.id, shop);
  const permission = evaluateResetPermission(members, currentMember, currentUid);
  if (!permission.allowed) {
    throw new Error(
      permission.reason || "You do not have permission to reset this shop."
    );
  }

  // MANDATORY PRE-RESET BACKUP: Must succeed completely before any document is touched.
  onProgress?.({
    step: "backing_up",
    message: "Generating & downloading mandatory full backup...",
  });

  let backup: BackupExportResult;
  try {
    backup = await exportShopBackup(shop.id, backupFormat);
    if (backup.cancelled) {
      throw new Error("Backup save/share was cancelled before saving.");
    }
  } catch (err) {
    const detail =
      err instanceof Error ? err.message : "Unknown backup export failure.";
    throw new Error(
      `Reset aborted because mandatory backup export failed: ${detail}`
    );
  }

  // Allow browser download dispatch to settle before Firestore mutations begin.
  await delay(300);

  const db = getFirebaseDb();
  const deletedCounts = {
    products: 0,
    stockHistory: 0,
    sales: 0,
    duePayments: 0,
    categories: 0,
    customers: 0,
  };
  let updatedCustomers = 0;

  onProgress?.({
    step: "deleting_products",
    message: "Deleting products...",
  });
  deletedCounts.products = await deleteCollectionInBatches(
    db,
    shopPaths.products(shop.id)
  );

  onProgress?.({
    step: "deleting_stock_history",
    message: "Deleting stock history...",
  });
  deletedCounts.stockHistory = await deleteCollectionInBatches(
    db,
    shopPaths.stockHistory(shop.id)
  );

  onProgress?.({
    step: "deleting_sales",
    message: "Deleting sales records...",
  });
  deletedCounts.sales = await deleteCollectionInBatches(
    db,
    shopPaths.sales(shop.id)
  );

  onProgress?.({
    step: "deleting_due_payments",
    message: "Deleting due payment records...",
  });
  deletedCounts.duePayments = await deleteCollectionInBatches(
    db,
    shopPaths.duePayments(shop.id)
  );

  if (mode === "factory") {
    onProgress?.({
      step: "deleting_categories",
      message: "Deleting categories...",
    });
    deletedCounts.categories = await deleteCollectionInBatches(
      db,
      shopPaths.categories(shop.id)
    );

    onProgress?.({
      step: "deleting_customers",
      message: "Deleting customer profiles...",
    });
    deletedCounts.customers = await deleteCollectionInBatches(
      db,
      shopPaths.customers(shop.id)
    );
  } else {
    onProgress?.({
      step: "resetting_customers",
      message: "Resetting customer balances to zero (preserving profiles)...",
    });
    updatedCustomers = await resetCustomersBalancesInBatches(db, shop.id);
  }

  onProgress?.({
    step: "completed",
    message: "Reset completed successfully.",
  });

  return {
    mode,
    backup,
    deletedCounts,
    updatedCustomers,
  };
}
