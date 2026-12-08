import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  query,
  runTransaction,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { getTodayISODate, parseLocalDate } from "@/lib/alerts";
import { getFirebaseDb } from "@/lib/firebase";
import {
  assertAuthorizedMember,
  createQuickCustomer,
  normalizeCustomerRecord,
  normalizeSaleRecord,
  PAYMENT_METHOD_OPTIONS,
} from "@/lib/salesService";
import { shopPaths } from "@/lib/shop-service";
import { roundMoney } from "@/lib/utils";
import type { Customer, DuePayment, DuePaymentMethod, PaymentMethod, Sale } from "@/types";

export const DUE_PAYMENT_METHOD_OPTIONS: Array<{
  value: DuePaymentMethod;
  label: string;
}> = PAYMENT_METHOD_OPTIONS.filter(
  (opt): opt is { value: DuePaymentMethod; label: string } =>
    opt.value !== "credit"
);

const PAYMENT_METHOD_LABEL_MAP = new Map<PaymentMethod, string>(
  PAYMENT_METHOD_OPTIONS.map((opt) => [opt.value, opt.label])
);

export function getPaymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABEL_MAP.get(method) ?? method;
}

/**
 * Converts either a calendar date (`YYYY-MM-DD`) or full ISO timestamp
 * into a local calendar `YYYY-MM-DD` string.
 */
export function toLocalCalendarDate(isoOrDate?: string | null): string {
  if (!isoOrDate) return getTodayISODate();
  const trimmed = isoOrDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    const fallback = parseLocalDate(trimmed);
    return fallback ? getTodayISODate(fallback) : getTodayISODate();
  }
  return getTodayISODate(parsed);
}

/**
 * Computes a sortable epoch timestamp (ms) for a calendar date + optional ISO createdAt.
 */
function getChronologicalTimestamp(
  calendarDate: string,
  isoTimestamp?: string
): number {
  if (isoTimestamp) {
    const tsDate = new Date(isoTimestamp);
    if (!Number.isNaN(tsDate.getTime())) {
      if (getTodayISODate(tsDate) === calendarDate) {
        return tsDate.getTime();
      }
    }
  }
  const local = parseLocalDate(calendarDate);
  return local ? local.getTime() : 0;
}

/**
 * Builds an ISO 8601 datetime string from a user-selected `YYYY-MM-DD` date.
 * Preserves the exact time when today is selected, or anchors to noon UTC
 * so the calendar date stays stable across timezones.
 */
function toPaymentPaidAtISO(paymentDate: string): string {
  const cleanDate = paymentDate.trim() || getTodayISODate();
  if (cleanDate === getTodayISODate()) {
    return new Date().toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return `${cleanDate}T12:00:00.000Z`;
  }
  const parsed = new Date(cleanDate);
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString()
    : parsed.toISOString();
}

function normalizeDuePaymentRecord(
  raw: Record<string, unknown>,
  id: string,
  shopId: string
): DuePayment {
  const now = new Date().toISOString();
  return {
    id,
    shopId: String(raw.shopId ?? shopId),
    customerId: String(raw.customerId ?? ""),
    ...(typeof raw.customerName === "string" && raw.customerName
      ? { customerName: raw.customerName }
      : {}),
    ...(typeof raw.saleId === "string" && raw.saleId
      ? { saleId: raw.saleId }
      : {}),
    amount: roundMoney(Number(raw.amount ?? 0)),
    paymentMethod: (raw.paymentMethod as DuePaymentMethod) ?? "cash",
    previousDue: roundMoney(Number(raw.previousDue ?? 0)),
    remainingDue: roundMoney(Number(raw.remainingDue ?? 0)),
    ...(typeof raw.note === "string" && raw.note ? { note: raw.note } : {}),
    receivedBy: String(raw.receivedBy ?? ""),
    paidAt: String(raw.paidAt ?? raw.createdAt ?? now),
    createdAt: String(raw.createdAt ?? now),
  };
}

/**
 * Subscribes to a single customer document under `shops/{shopId}/customers/{customerId}`.
 */
export function subscribeCustomerById(
  shopId: string,
  customerId: string,
  onData: (customer: Customer | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const ref = doc(db, shopPaths.customers(shopId), customerId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(
        normalizeCustomerRecord(
          snap.data() as Record<string, unknown>,
          snap.id,
          shopId
        )
      );
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Subscribes to all sales linked to a specific customer under `shops/{shopId}/sales`.
 */
export function subscribeCustomerSales(
  shopId: string,
  customerId: string,
  onData: (sales: Sale[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const ref = query(
    collection(db, shopPaths.sales(shopId)),
    where("customerId", "==", customerId)
  );
  return onSnapshot(
    ref,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        normalizeSaleRecord(d.data() as Record<string, unknown>, d.id, shopId)
      );
      items.sort((a, b) => {
        const dateCmp = b.saleDate.localeCompare(a.saleDate);
        if (dateCmp !== 0) return dateCmp;
        return b.createdAt.localeCompare(a.createdAt);
      });
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Subscribes to due payment records under `shops/{shopId}/duePayments`,
 * optionally filtered by `customerId`.
 */
export function subscribeDuePayments(
  shopId: string,
  onData: (payments: DuePayment[]) => void,
  onError?: (error: Error) => void,
  customerId?: string
): Unsubscribe {
  const db = getFirebaseDb();
  const baseCol = collection(db, shopPaths.duePayments(shopId));
  const ref = customerId
    ? query(baseCol, where("customerId", "==", customerId))
    : baseCol;

  return onSnapshot(
    ref,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        normalizeDuePaymentRecord(
          d.data() as Record<string, unknown>,
          d.id,
          shopId
        )
      );
      items.sort((a, b) => {
        const dateA = toLocalCalendarDate(a.paidAt);
        const dateB = toLocalCalendarDate(b.paidAt);
        const dateCmp = dateB.localeCompare(dateA);
        if (dateCmp !== 0) return dateCmp;
        return b.paidAt.localeCompare(a.paidAt);
      });
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export interface CustomerProfileInput {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

/**
 * Creates a new customer document under `shops/{shopId}/customers`.
 */
export async function createCustomer(
  shopId: string,
  input: CustomerProfileInput
): Promise<Customer> {
  return createQuickCustomer(shopId, input);
}

/**
 * Updates editable contact/profile fields on an existing customer without mutating
 * accounting totals (`totalPurchased`, `currentDue`, `totalPaid`).
 */
export async function updateCustomer(
  shopId: string,
  customerId: string,
  input: CustomerProfileInput
): Promise<void> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Customer name is required.");
  }

  const trimmedEmail = input.email?.trim() || "";
  if (
    trimmedEmail &&
    !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmedEmail)
  ) {
    throw new Error("Please enter a valid email address.");
  }

  const db = getFirebaseDb();
  const customerRef = doc(db, shopPaths.customers(shopId), customerId);
  const now = new Date().toISOString();

  await updateDoc(customerRef, {
    name: trimmedName,
    phone: input.phone?.trim() ? input.phone.trim() : deleteField(),
    email: trimmedEmail ? trimmedEmail : deleteField(),
    address: input.address?.trim() ? input.address.trim() : deleteField(),
    notes: input.notes?.trim() ? input.notes.trim() : deleteField(),
    updatedAt: now,
  });
}

export interface CollectDueInput {
  shopId: string;
  customerId: string;
  amount: number;
  paymentDate: string;
  paymentMethod?: DuePaymentMethod;
  note?: string;
  userId: string;
}

export interface CollectDueResult {
  payment: DuePayment;
  customer: Customer;
}

/**
 * Atomically logs a due collection payment in `shops/{shopId}/duePayments` and
 * decrements the customer's `currentDue` (while incrementing `totalPaid`) inside a Firestore transaction.
 */
export async function collectDueTransaction({
  shopId,
  customerId,
  amount: rawAmount,
  paymentDate,
  paymentMethod = "cash",
  note,
  userId,
}: CollectDueInput): Promise<CollectDueResult> {
  if (!userId) {
    throw new Error("You must be signed in to collect due payments.");
  }
  if (!customerId) {
    throw new Error("Please select a customer.");
  }

  const amount = roundMoney(Number(rawAmount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Amount collected must be greater than 0.");
  }

  const db = getFirebaseDb();
  const memberRef = doc(db, shopPaths.member(shopId, userId));
  const customerRef = doc(db, shopPaths.customers(shopId), customerId);
  const paymentRef = doc(collection(db, shopPaths.duePayments(shopId)));

  return runTransaction(db, async (tx) => {
    const [memberSnap, customerSnap] = await Promise.all([
      tx.get(memberRef),
      tx.get(customerRef),
    ]);

    assertAuthorizedMember(memberSnap, userId);

    if (!customerSnap.exists()) {
      throw new Error("Selected customer no longer exists.");
    }

    const customer = normalizeCustomerRecord(
      customerSnap.data() as Record<string, unknown>,
      customerSnap.id,
      shopId
    );

    const previousDue = roundMoney(Math.max(0, customer.currentDue));
    if (previousDue <= 0) {
      throw new Error(`"${customer.name}" has no outstanding due balance.`);
    }
    if (amount > previousDue) {
      throw new Error(
        `Amount (${amount}) cannot exceed current due (${previousDue}).`
      );
    }

    const remainingDue = Math.max(0, roundMoney(previousDue - amount));
    const newTotalPaid = roundMoney((customer.totalPaid ?? 0) + amount);
    const now = new Date().toISOString();
    const paidAt = toPaymentPaidAtISO(paymentDate);
    const trimmedNote = note?.trim() || "";

    const payment: DuePayment = {
      id: paymentRef.id,
      shopId,
      customerId: customer.id,
      customerName: customer.name,
      amount,
      paymentMethod,
      previousDue,
      remainingDue,
      ...(trimmedNote ? { note: trimmedNote } : {}),
      receivedBy: userId,
      paidAt,
      createdAt: now,
    };

    tx.set(paymentRef, payment);
    tx.update(customerRef, {
      currentDue: remainingDue,
      totalPaid: newTotalPaid,
      updatedAt: now,
    });

    return {
      payment,
      customer: {
        ...customer,
        currentDue: remainingDue,
        totalPaid: newTotalPaid,
        updatedAt: now,
      },
    };
  });
}

export interface UpdateDuePaymentInput {
  shopId: string;
  paymentId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: DuePaymentMethod;
  note?: string;
  userId: string;
}

/**
 * Atomically updates a due collection payment record and recalculates the
 * customer's `currentDue` and `totalPaid` balances inside a Firestore transaction.
 */
export async function updateDuePaymentTransaction({
  shopId,
  paymentId,
  amount: rawAmount,
  paymentDate,
  paymentMethod,
  note,
  userId,
}: UpdateDuePaymentInput): Promise<void> {
  if (!userId) {
    throw new Error("You must be signed in to edit a due payment.");
  }

  const newAmount = roundMoney(Number(rawAmount));
  if (!Number.isFinite(newAmount) || newAmount <= 0) {
    throw new Error("Payment amount must be greater than 0.");
  }

  const db = getFirebaseDb();
  const memberRef = doc(db, shopPaths.member(shopId, userId));
  const paymentRef = doc(db, shopPaths.duePayments(shopId), paymentId);

  await runTransaction(db, async (tx) => {
    const [memberSnap, paymentSnap] = await Promise.all([
      tx.get(memberRef),
      tx.get(paymentRef),
    ]);

    assertAuthorizedMember(memberSnap, userId);

    if (!paymentSnap.exists()) {
      throw new Error("Due payment record no longer exists.");
    }

    const oldPayment = normalizeDuePaymentRecord(
      paymentSnap.data() as Record<string, unknown>,
      paymentSnap.id,
      shopId
    );

    const customerRef = doc(db, shopPaths.customers(shopId), oldPayment.customerId);
    const customerSnap = await tx.get(customerRef);

    if (!customerSnap.exists()) {
      throw new Error("Associated customer no longer exists.");
    }

    const customer = normalizeCustomerRecord(
      customerSnap.data() as Record<string, unknown>,
      customerSnap.id,
      shopId
    );

    const delta = roundMoney(newAmount - oldPayment.amount);
    const maxAllowedAmount = roundMoney(customer.currentDue + oldPayment.amount);

    if (newAmount > maxAllowedAmount) {
      throw new Error(
        `Amount cannot exceed customer's available due balance (${maxAllowedAmount}).`
      );
    }

    const newCurrentDue = Math.max(0, roundMoney(customer.currentDue - delta));
    const newTotalPaid = Math.max(
      0,
      roundMoney((customer.totalPaid ?? 0) + delta)
    );
    const effectivePreviousDue = Math.max(
      oldPayment.previousDue,
      maxAllowedAmount,
      newAmount
    );
    const newRemainingDue = Math.max(
      0,
      roundMoney(effectivePreviousDue - newAmount)
    );

    const now = new Date().toISOString();
    const paidAt = toPaymentPaidAtISO(paymentDate);
    const trimmedNote = note?.trim() || "";

    tx.update(customerRef, {
      currentDue: newCurrentDue,
      totalPaid: newTotalPaid,
      updatedAt: now,
    });

    tx.update(paymentRef, {
      amount: newAmount,
      paymentMethod,
      paidAt,
      previousDue: effectivePreviousDue,
      remainingDue: newRemainingDue,
      note: trimmedNote ? trimmedNote : deleteField(),
    });
  });
}

export type CustomerTimelineEntry =
  | {
      kind: "sale";
      id: string;
      date: string;
      sortTimestamp: number;
      sale: Sale;
    }
  | {
      kind: "due_payment";
      id: string;
      date: string;
      sortTimestamp: number;
      payment: DuePayment;
    };

/**
 * Merges customer purchases and due payment records into a unified reverse-chronological timeline.
 */
export function buildCustomerTimeline(params: {
  sales: Sale[];
  duePayments: DuePayment[];
}): CustomerTimelineEntry[] {
  const entries: CustomerTimelineEntry[] = [];

  for (const sale of params.sales) {
    const date = toLocalCalendarDate(sale.saleDate);
    entries.push({
      kind: "sale",
      id: `sale-${sale.id}`,
      date,
      sortTimestamp: getChronologicalTimestamp(date, sale.createdAt),
      sale,
    });
  }

  for (const payment of params.duePayments) {
    const date = toLocalCalendarDate(payment.paidAt);
    entries.push({
      kind: "due_payment",
      id: `payment-${payment.id}`,
      date,
      sortTimestamp: getChronologicalTimestamp(date, payment.paidAt),
      payment,
    });
  }

  entries.sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.sortTimestamp - a.sortTimestamp;
  });

  return entries;
}

export interface LedgerEntryRow {
  id: string;
  date: string;
  sortTimestamp: number;
  kind: "sale" | "due_payment";
  particulars: string;
  reference: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface CustomerLedgerResult {
  rows: LedgerEntryRow[];
  hasOpeningBalance: boolean;
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
  closingBalance: number;
}

function formatSaleParticulars(sale: Sale): string {
  const itemsText = sale.items
    .map((item) => {
      const unitPart = item.unit ? ` ${item.unit}` : "";
      return `${item.productName} (${item.quantity}${unitPart} x ${item.sellingPriceAtSale})`;
    })
    .join(", ");

  const prefix = `Invoice ${sale.invoiceNumber}`;
  return itemsText ? `${prefix} — ${itemsText}` : prefix;
}

/**
 * Builds an accounting-style chronological ledger statement (`Debit = Billed`, `Credit = Paid`)
 * with accurate opening balance and running balance across optional Start/End date filters.
 */
export function buildCustomerLedger(params: {
  sales: Sale[];
  duePayments: DuePayment[];
  startDate?: string;
  endDate?: string;
}): CustomerLedgerResult {
  const rawEvents: Array<{
    id: string;
    date: string;
    sortTimestamp: number;
    kind: "sale" | "due_payment";
    particulars: string;
    reference: string;
    debit: number;
    credit: number;
  }> = [];

  for (const sale of params.sales) {
    const date = toLocalCalendarDate(sale.saleDate);
    rawEvents.push({
      id: `sale-${sale.id}`,
      date,
      sortTimestamp: getChronologicalTimestamp(date, sale.createdAt),
      kind: "sale",
      particulars: formatSaleParticulars(sale),
      reference: sale.invoiceNumber,
      debit: roundMoney(sale.totalRevenue),
      credit: roundMoney(sale.paidAmount),
    });
  }

  for (const payment of params.duePayments) {
    const date = toLocalCalendarDate(payment.paidAt);
    const methodLabel = getPaymentMethodLabel(payment.paymentMethod);
    const noteSuffix = payment.note ? ` — ${payment.note}` : "";
    rawEvents.push({
      id: `payment-${payment.id}`,
      date,
      sortTimestamp: getChronologicalTimestamp(date, payment.paidAt),
      kind: "due_payment",
      particulars: `Due Collection (${methodLabel})${noteSuffix}`,
      reference: `PAY-${payment.id.slice(0, 6).toUpperCase()}`,
      debit: 0,
      credit: roundMoney(payment.amount),
    });
  }

  // Chronological ascending order for accounting running balance
  rawEvents.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.sortTimestamp - b.sortTimestamp;
  });

  const start = params.startDate?.trim() || "";
  const end = params.endDate?.trim() || "";

  let openingBalance = 0;
  let hasPriorEntries = false;
  const filtered: typeof rawEvents = [];

  for (const ev of rawEvents) {
    if (start && ev.date < start) {
      openingBalance = roundMoney(openingBalance + ev.debit - ev.credit);
      hasPriorEntries = true;
      continue;
    }
    if (end && ev.date > end) {
      continue;
    }
    filtered.push(ev);
  }

  let running = openingBalance;
  let periodDebit = 0;
  let periodCredit = 0;

  const rows: LedgerEntryRow[] = filtered.map((ev) => {
    running = roundMoney(running + ev.debit - ev.credit);
    periodDebit = roundMoney(periodDebit + ev.debit);
    periodCredit = roundMoney(periodCredit + ev.credit);
    return {
      ...ev,
      runningBalance: running,
    };
  });

  return {
    rows,
    hasOpeningBalance: Boolean(start) && hasPriorEntries,
    openingBalance,
    periodDebit,
    periodCredit,
    closingBalance: running,
  };
}
