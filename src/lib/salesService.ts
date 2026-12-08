import {
  collection,
  doc,
  onSnapshot,
  runTransaction,
  setDoc,
  type DocumentReference,
  type DocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { getTodayISODate } from "@/lib/alerts";
import { getFirebaseDb } from "@/lib/firebase";
import { normalizeMemberRecord, shopPaths } from "@/lib/shop-service";
import { roundMoney } from "@/lib/utils";
import type {
  Customer,
  PaymentMethod,
  PaymentStatus,
  Product,
  Sale,
  SaleItem,
  StockHistory,
} from "@/types";

export const WALK_IN_CUSTOMER_NAME = "Walk-in Customer";

export const PAYMENT_METHOD_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
}> = [
  { value: "cash", label: "Cash" },
  { value: "mobile_banking", label: "Mobile Banking" },
  { value: "card", label: "Card" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "credit", label: "Credit / Due" },
];

export interface SaleLineInput {
  productId: string;
  quantity: number;
  sellingPriceAtSale?: number;
}

export interface SaveSaleInput {
  saleDate: string;
  customerId?: string;
  items: SaleLineInput[];
  paidAmount: number;
  paymentMethod?: PaymentMethod;
  notes?: string;
}

export interface QuickCustomerInput {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export interface SaleTotalsSummary {
  totalRevenue: number;
  totalCost: number;
  netProfit: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: PaymentStatus;
}

/**
 * Computes live remaining stock value across all products:
 * `sum(product.quantity * product.costPrice)`.
 */
export function calculateRemainingStockValue(
  products: ReadonlyArray<Pick<Product, "quantity" | "costPrice">>
): number {
  const total = products.reduce((sum, product) => {
    const qty = Math.max(0, Number(product.quantity) || 0);
    const cost = Math.max(0, Number(product.costPrice) || 0);
    return sum + qty * cost;
  }, 0);
  return roundMoney(total);
}

/**
 * Pure calculation helper for sale revenue, cost, net profit, due, and status.
 */
export function calculateSaleTotals(
  items: ReadonlyArray<{
    quantity: number;
    costPriceAtSale: number;
    sellingPriceAtSale: number;
  }>,
  rawPaidAmount: number
): SaleTotalsSummary {
  let totalRevenue = 0;
  let totalCost = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const sell = Math.max(0, Number(item.sellingPriceAtSale) || 0);
    const cost = Math.max(0, Number(item.costPriceAtSale) || 0);
    totalRevenue += roundMoney(qty * sell);
    totalCost += roundMoney(qty * cost);
  }

  totalRevenue = roundMoney(totalRevenue);
  totalCost = roundMoney(totalCost);

  const safePaid = roundMoney(Math.max(0, Number(rawPaidAmount) || 0));
  const dueAmount = roundMoney(totalRevenue - safePaid);
  const netProfit = roundMoney(totalRevenue - totalCost);

  const paymentStatus: PaymentStatus =
    dueAmount <= 0 ? "paid" : safePaid > 0 ? "partial" : "due";

  return {
    totalRevenue,
    totalCost,
    netProfit,
    paidAmount: safePaid,
    dueAmount,
    paymentStatus,
  };
}

export function generateInvoiceNumber(saleDate?: string): string {
  const datePart = (saleDate || getTodayISODate()).replace(/-/g, "");
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `INV-${datePart}-${suffix}`;
}

export function normalizeCustomerRecord(
  raw: Record<string, unknown>,
  id: string,
  shopId: string
): Customer {
  const now = new Date().toISOString();
  const totalPurchased = roundMoney(
    Number(raw.totalPurchased ?? raw.totalPurchases ?? 0)
  );
  const currentDue = roundMoney(
    Number(raw.currentDue ?? raw.totalDue ?? 0)
  );
  const totalPaid = roundMoney(Number(raw.totalPaid ?? 0));

  return {
    id,
    shopId: String(raw.shopId ?? shopId),
    name: String(raw.name ?? ""),
    ...(typeof raw.phone === "string" && raw.phone ? { phone: raw.phone } : {}),
    ...(typeof raw.email === "string" && raw.email ? { email: raw.email } : {}),
    ...(typeof raw.address === "string" && raw.address
      ? { address: raw.address }
      : {}),
    totalPurchased,
    currentDue,
    totalPaid,
    ...(typeof raw.notes === "string" && raw.notes ? { notes: raw.notes } : {}),
    createdAt: String(raw.createdAt ?? now),
    updatedAt: String(raw.updatedAt ?? now),
  };
}

export function normalizeSaleRecord(
  raw: Record<string, unknown>,
  id: string,
  shopId: string
): Sale {
  const now = new Date().toISOString();
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: SaleItem[] = rawItems.map((entry) => {
    const item = entry as Record<string, unknown>;
    const quantity = Number(item.quantity ?? 0);
    const costPriceAtSale = roundMoney(
      Number(item.costPriceAtSale ?? item.costPrice ?? 0)
    );
    const sellingPriceAtSale = roundMoney(
      Number(item.sellingPriceAtSale ?? item.unitPrice ?? 0)
    );
    const subtotal = roundMoney(
      Number(item.subtotal ?? quantity * sellingPriceAtSale)
    );
    return {
      productId: String(item.productId ?? ""),
      productName: String(item.productName ?? ""),
      ...(typeof item.unit === "string" && item.unit ? { unit: item.unit } : {}),
      quantity,
      costPriceAtSale,
      sellingPriceAtSale,
      subtotal,
    };
  });

  const computedTotalCost = roundMoney(
    items.reduce((s, item) => s + item.quantity * item.costPriceAtSale, 0)
  );
  const totalRevenue = roundMoney(
    Number(raw.totalRevenue ?? raw.totalAmount ?? 0)
  );
  const totalCost = roundMoney(Number(raw.totalCost ?? computedTotalCost));
  const netProfit = roundMoney(
    Number(raw.netProfit ?? totalRevenue - totalCost)
  );
  const paidAmount = roundMoney(Number(raw.paidAmount ?? 0));
  const dueAmount = roundMoney(
    Number(raw.dueAmount ?? Math.max(0, totalRevenue - paidAmount))
  );
  const customerId =
    typeof raw.customerId === "string" && raw.customerId
      ? raw.customerId
      : undefined;
  const isWalkIn =
    typeof raw.isWalkIn === "boolean" ? raw.isWalkIn : !customerId;

  return {
    id,
    shopId: String(raw.shopId ?? shopId),
    invoiceNumber: String(raw.invoiceNumber ?? id.slice(0, 8).toUpperCase()),
    saleDate: String(
      raw.saleDate ??
        (typeof raw.createdAt === "string"
          ? raw.createdAt.slice(0, 10)
          : getTodayISODate())
    ),
    ...(customerId ? { customerId } : {}),
    customerName: String(
      raw.customerName || (isWalkIn ? WALK_IN_CUSTOMER_NAME : "Customer")
    ),
    isWalkIn,
    items,
    totalRevenue,
    totalCost,
    netProfit,
    paidAmount,
    dueAmount,
    paymentMethod: (raw.paymentMethod as PaymentMethod) ?? "cash",
    paymentStatus:
      (raw.paymentStatus as PaymentStatus) ??
      (dueAmount <= 0 ? "paid" : paidAmount > 0 ? "partial" : "due"),
    ...(typeof raw.notes === "string" && raw.notes ? { notes: raw.notes } : {}),
    createdBy: String(raw.createdBy ?? ""),
    ...(typeof raw.createdByName === "string" && raw.createdByName
      ? { createdByName: raw.createdByName }
      : {}),
    ...(typeof raw.updatedBy === "string" && raw.updatedBy
      ? { updatedBy: raw.updatedBy }
      : {}),
    createdAt: String(raw.createdAt ?? now),
    updatedAt: String(raw.updatedAt ?? now),
  };
}

export function subscribeSales(
  shopId: string,
  onData: (sales: Sale[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const ref = collection(db, shopPaths.sales(shopId));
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

export function subscribeCustomers(
  shopId: string,
  onData: (customers: Customer[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const ref = collection(db, shopPaths.customers(shopId));
  return onSnapshot(
    ref,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        normalizeCustomerRecord(
          d.data() as Record<string, unknown>,
          d.id,
          shopId
        )
      );
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function createQuickCustomer(
  shopId: string,
  input: QuickCustomerInput
): Promise<Customer> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Customer name is required.");
  }

  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const customerRef = doc(collection(db, shopPaths.customers(shopId)));

  const phone = input.phone?.trim() || "";
  const email = input.email?.trim() || "";
  const address = input.address?.trim() || "";
  const notes = input.notes?.trim() || "";

  const customer: Customer = {
    id: customerRef.id,
    shopId,
    name: trimmedName,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    ...(address ? { address } : {}),
    totalPurchased: 0,
    currentDue: 0,
    totalPaid: 0,
    ...(notes ? { notes } : {}),
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(customerRef, customer);
  return customer;
}

function mergeSaleLineInputs(items: SaleLineInput[]): SaleLineInput[] {
  const merged = new Map<string, SaleLineInput>();
  for (const raw of items) {
    if (!raw.productId) continue;
    const qty = Number(raw.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error("Each sale item must have a quantity greater than 0.");
    }
    const existing = merged.get(raw.productId);
    if (existing) {
      existing.quantity = roundMoney(existing.quantity + qty);
      if (raw.sellingPriceAtSale !== undefined) {
        existing.sellingPriceAtSale = raw.sellingPriceAtSale;
      }
    } else {
      merged.set(raw.productId, {
        productId: raw.productId,
        quantity: qty,
        ...(raw.sellingPriceAtSale !== undefined
          ? { sellingPriceAtSale: raw.sellingPriceAtSale }
          : {}),
      });
    }
  }
  return Array.from(merged.values());
}

function validateSaleInputPrechecks(input: SaveSaleInput): {
  items: SaleLineInput[];
  paidAmount: number;
  saleDate: string;
  customerId?: string;
} {
  const items = mergeSaleLineInputs(input.items);
  if (items.length === 0) {
    throw new Error("Add at least one product to complete a sale.");
  }

  const paidAmount = roundMoney(Number(input.paidAmount));
  if (!Number.isFinite(paidAmount) || paidAmount < 0) {
    throw new Error("Paid amount must be 0 or greater.");
  }

  const saleDate = input.saleDate?.trim() || getTodayISODate();
  const customerId = input.customerId?.trim() || undefined;

  return { items, paidAmount, saleDate, customerId };
}

export function assertAuthorizedMember(
  memberSnap: DocumentSnapshot,
  userId: string
): void {
  if (!memberSnap.exists()) {
    throw new Error("Your active shop membership could not be verified.");
  }
  const member = normalizeMemberRecord(
    memberSnap.data() as Record<string, unknown>
  );
  if (
    member.status !== "active" ||
    (member.role !== "admin" && member.role !== "super_admin")
  ) {
    throw new Error(
      `Only active Admin or Super Admin members can modify sales (uid: ${userId}).`
    );
  }
}

export interface CreateSaleParams {
  shopId: string;
  userId: string;
  userDisplayName?: string;
  input: SaveSaleInput;
}

/**
 * Atomically records a sale in `shops/{shopId}/sales`, deducts product quantities
 * from `shops/{shopId}/products`, snapshots `costPriceAtSale` & `sellingPriceAtSale`,
 * logs stock history entries, and updates linked customer `totalPurchased` & `currentDue`.
 */
export async function createSaleTransaction({
  shopId,
  userId,
  userDisplayName,
  input,
}: CreateSaleParams): Promise<Sale> {
  if (!userId) {
    throw new Error("You must be signed in to record a sale.");
  }

  const { items: lineInputs, paidAmount, saleDate, customerId } =
    validateSaleInputPrechecks(input);

  const db = getFirebaseDb();
  const saleRef = doc(collection(db, shopPaths.sales(shopId)));
  const memberRef = doc(db, shopPaths.member(shopId, userId));
  const customerRef = customerId
    ? doc(db, shopPaths.customers(shopId), customerId)
    : null;
  const productRefs = lineInputs.map((item) =>
    doc(db, shopPaths.products(shopId), item.productId)
  );

  return runTransaction(db, async (tx) => {
    // 1. Perform ALL reads before any writes
    const [memberSnap, customerSnap, ...productSnaps] = await Promise.all([
      tx.get(memberRef),
      customerRef ? tx.get(customerRef) : Promise.resolve(null),
      ...productRefs.map((ref) => tx.get(ref)),
    ]);

    assertAuthorizedMember(memberSnap, userId);

    let linkedCustomer: Customer | null = null;
    if (customerRef) {
      if (!customerSnap || !customerSnap.exists()) {
        throw new Error("Selected customer no longer exists.");
      }
      linkedCustomer = normalizeCustomerRecord(
        customerSnap.data() as Record<string, unknown>,
        customerSnap.id,
        shopId
      );
    }

    const now = new Date().toISOString();
    const invoiceNumber = generateInvoiceNumber(saleDate);
    const saleItems: SaleItem[] = [];
    const productUpdates: Array<{
      ref: DocumentReference;
      newQty: number;
      prevQty: number;
      soldQty: number;
      productName: string;
      costPriceAtSale: number;
      sellingPriceAtSale: number;
    }> = [];

    for (let i = 0; i < lineInputs.length; i += 1) {
      const line = lineInputs[i];
      const snap = productSnaps[i];
      if (!snap.exists()) {
        throw new Error("One of the selected products no longer exists.");
      }

      const product = snap.data() as Product;
      const availableQty = Math.max(0, Number(product.quantity ?? 0));
      if (line.quantity > availableQty) {
        throw new Error(
          `Insufficient stock for "${product.name}". Available: ${availableQty}, requested: ${line.quantity}.`
        );
      }

      const costPriceAtSale = roundMoney(Math.max(0, Number(product.costPrice ?? 0)));
      const rawSelling =
        line.sellingPriceAtSale !== undefined
          ? Number(line.sellingPriceAtSale)
          : Number(product.sellingPrice ?? 0);
      if (!Number.isFinite(rawSelling) || rawSelling < 0) {
        throw new Error(`Invalid selling price for "${product.name}".`);
      }
      const sellingPriceAtSale = roundMoney(rawSelling);
      const subtotal = roundMoney(line.quantity * sellingPriceAtSale);

      saleItems.push({
        productId: snap.id,
        productName: product.name,
        ...(product.unit ? { unit: product.unit } : {}),
        quantity: line.quantity,
        costPriceAtSale,
        sellingPriceAtSale,
        subtotal,
      });

      productUpdates.push({
        ref: productRefs[i],
        prevQty: availableQty,
        newQty: roundMoney(availableQty - line.quantity),
        soldQty: line.quantity,
        productName: product.name,
        costPriceAtSale,
        sellingPriceAtSale,
      });
    }

    const totals = calculateSaleTotals(saleItems, paidAmount);

    if (totals.paidAmount > totals.totalRevenue) {
      throw new Error("Paid amount cannot exceed the Grand Total.");
    }

    if (totals.dueAmount > 0 && !linkedCustomer) {
      throw new Error(
        "Due sales require linking a customer profile. Walk-in customers must pay in full."
      );
    }

    const paymentMethod: PaymentMethod =
      input.paymentMethod ??
      (totals.dueAmount > 0 && totals.paidAmount === 0 ? "credit" : "cash");
    const trimmedNotes = input.notes?.trim() || "";

    const sale: Sale = {
      id: saleRef.id,
      shopId,
      invoiceNumber,
      saleDate,
      ...(linkedCustomer ? { customerId: linkedCustomer.id } : {}),
      customerName: linkedCustomer ? linkedCustomer.name : WALK_IN_CUSTOMER_NAME,
      isWalkIn: !linkedCustomer,
      items: saleItems,
      totalRevenue: totals.totalRevenue,
      totalCost: totals.totalCost,
      netProfit: totals.netProfit,
      paidAmount: totals.paidAmount,
      dueAmount: totals.dueAmount,
      paymentMethod,
      paymentStatus: totals.paymentStatus,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      createdBy: userId,
      ...(userDisplayName ? { createdByName: userDisplayName } : {}),
      createdAt: now,
      updatedAt: now,
    };

    // 2. Perform ALL writes atomically
    for (const upd of productUpdates) {
      tx.update(upd.ref, {
        quantity: upd.newQty,
        updatedAt: now,
      });

      const historyRef = doc(collection(db, shopPaths.stockHistory(shopId)));
      const historyEntry: StockHistory = {
        id: historyRef.id,
        shopId,
        productId: upd.ref.id,
        productName: upd.productName,
        type: "sale",
        quantityAdded: -upd.soldQty,
        costPrice: upd.costPriceAtSale,
        totalCost: -roundMoney(upd.soldQty * upd.costPriceAtSale),
        date: saleDate,
        previousQuantity: upd.prevQty,
        newQuantity: upd.newQty,
        sellingPrice: upd.sellingPriceAtSale,
        referenceId: saleRef.id,
        note: `Sale ${invoiceNumber}`,
        createdBy: userId,
        createdAt: now,
      };
      tx.set(historyRef, historyEntry);
    }

    tx.set(saleRef, sale);

    if (customerRef && linkedCustomer) {
      tx.update(customerRef, {
        totalPurchased: roundMoney(
          linkedCustomer.totalPurchased + totals.totalRevenue
        ),
        currentDue: roundMoney(linkedCustomer.currentDue + totals.dueAmount),
        totalPaid: roundMoney(
          (linkedCustomer.totalPaid ?? 0) + totals.paidAmount
        ),
        updatedAt: now,
      });
    }

    return sale;
  });
}

export interface UpdateSaleParams {
  shopId: string;
  saleId: string;
  userId: string;
  input: SaveSaleInput;
}

/**
 * Atomically edits a past sale (accessible to both `admin` and `super_admin`),
 * reversing and recalculating inventory quantities and customer due balances.
 */
export async function updateSaleTransaction({
  shopId,
  saleId,
  userId,
  input,
}: UpdateSaleParams): Promise<Sale> {
  if (!userId) {
    throw new Error("You must be signed in to edit a sale.");
  }

  const { items: newLineInputs, paidAmount, saleDate, customerId: newCustomerId } =
    validateSaleInputPrechecks(input);

  const db = getFirebaseDb();
  const saleRef = doc(db, shopPaths.sales(shopId), saleId);
  const memberRef = doc(db, shopPaths.member(shopId, userId));

  return runTransaction(db, async (tx) => {
    const [memberSnap, saleSnap] = await Promise.all([
      tx.get(memberRef),
      tx.get(saleRef),
    ]);

    assertAuthorizedMember(memberSnap, userId);

    if (!saleSnap.exists()) {
      throw new Error("Sale record no longer exists.");
    }

    const oldSale = normalizeSaleRecord(
      saleSnap.data() as Record<string, unknown>,
      saleSnap.id,
      shopId
    );

    // Collect all unique product IDs across old and new items
    const oldItemByProduct = new Map<string, SaleItem>();
    for (const oldItem of oldSale.items) {
      const existing = oldItemByProduct.get(oldItem.productId);
      if (existing) {
        existing.quantity = roundMoney(existing.quantity + oldItem.quantity);
        existing.subtotal = roundMoney(existing.subtotal + oldItem.subtotal);
      } else {
        oldItemByProduct.set(oldItem.productId, { ...oldItem });
      }
    }

    const newLineByProduct = new Map<string, SaleLineInput>();
    for (const line of newLineInputs) {
      newLineByProduct.set(line.productId, line);
    }

    const allProductIds = Array.from(
      new Set([...oldItemByProduct.keys(), ...newLineByProduct.keys()])
    );
    const productRefs = allProductIds.map((pid) =>
      doc(db, shopPaths.products(shopId), pid)
    );

    const oldCustomerId = oldSale.customerId || undefined;
    const customerIdsToRead = Array.from(
      new Set(
        [oldCustomerId, newCustomerId].filter((id): id is string => Boolean(id))
      )
    );
    const customerRefs = customerIdsToRead.map((cid) =>
      doc(db, shopPaths.customers(shopId), cid)
    );

    // Read all products and customers before any writes
    const [productSnaps, customerSnaps] = await Promise.all([
      Promise.all(productRefs.map((ref) => tx.get(ref))),
      Promise.all(customerRefs.map((ref) => tx.get(ref))),
    ]);

    const productSnapMap = new Map<string, DocumentSnapshot>();
    allProductIds.forEach((pid, idx) => {
      productSnapMap.set(pid, productSnaps[idx]);
    });

    const customerMap = new Map<
      string,
      { ref: DocumentReference; data: Customer }
    >();
    customerIdsToRead.forEach((cid, idx) => {
      const snap = customerSnaps[idx];
      if (snap.exists()) {
        customerMap.set(cid, {
          ref: customerRefs[idx],
          data: normalizeCustomerRecord(
            snap.data() as Record<string, unknown>,
            snap.id,
            shopId
          ),
        });
      }
    });

    let newLinkedCustomer: { ref: DocumentReference; data: Customer } | null =
      null;
    if (newCustomerId) {
      const found = customerMap.get(newCustomerId);
      if (!found) {
        throw new Error("Selected customer no longer exists.");
      }
      newLinkedCustomer = found;
    }

    const now = new Date().toISOString();
    const updatedSaleItems: SaleItem[] = [];

    // Build updated sale items (preserving historical costPriceAtSale for items already in this sale)
    for (const line of newLineInputs) {
      const prodSnap = productSnapMap.get(line.productId);
      const oldItem = oldItemByProduct.get(line.productId);

      if (!prodSnap || !prodSnap.exists()) {
        throw new Error(
          `Product "${oldItem?.productName ?? line.productId}" no longer exists in inventory.`
        );
      }

      const product = prodSnap.data() as Product;
      const costPriceAtSale = oldItem
        ? roundMoney(oldItem.costPriceAtSale)
        : roundMoney(Math.max(0, Number(product.costPrice ?? 0)));

      const rawSelling =
        line.sellingPriceAtSale !== undefined
          ? Number(line.sellingPriceAtSale)
          : oldItem
            ? oldItem.sellingPriceAtSale
            : Number(product.sellingPrice ?? 0);

      if (!Number.isFinite(rawSelling) || rawSelling < 0) {
        throw new Error(`Invalid selling price for "${product.name}".`);
      }

      const sellingPriceAtSale = roundMoney(rawSelling);
      const subtotal = roundMoney(line.quantity * sellingPriceAtSale);

      updatedSaleItems.push({
        productId: prodSnap.id,
        productName: product.name,
        ...(product.unit ? { unit: product.unit } : {}),
        quantity: line.quantity,
        costPriceAtSale,
        sellingPriceAtSale,
        subtotal,
      });
    }

    // Validate & compute stock deltas for every touched product
    const stockMutations: Array<{
      ref: DocumentReference;
      productId: string;
      productName: string;
      prevQty: number;
      newQty: number;
      delta: number;
      costPrice: number;
    }> = [];

    for (const pid of allProductIds) {
      const oldQty = oldItemByProduct.get(pid)?.quantity ?? 0;
      const newQty = newLineByProduct.get(pid)?.quantity ?? 0;
      const delta = roundMoney(oldQty - newQty);
      if (delta === 0) continue;

      const prodSnap = productSnapMap.get(pid);
      if (!prodSnap || !prodSnap.exists()) {
        // Product removed from catalog and also removed from this sale; skip stock write
        continue;
      }

      const product = prodSnap.data() as Product;
      const currentStock = Math.max(0, Number(product.quantity ?? 0));
      const resultingStock = roundMoney(currentStock + delta);

      if (resultingStock < 0) {
        throw new Error(
          `Insufficient stock for "${product.name}". Max editable quantity: ${roundMoney(currentStock + oldQty)}, requested: ${newQty}.`
        );
      }

      const costForLog =
        oldItemByProduct.get(pid)?.costPriceAtSale ??
        roundMoney(Math.max(0, Number(product.costPrice ?? 0)));

      stockMutations.push({
        ref: doc(db, shopPaths.products(shopId), pid),
        productId: pid,
        productName: product.name,
        prevQty: currentStock,
        newQty: resultingStock,
        delta,
        costPrice: costForLog,
      });
    }

    const totals = calculateSaleTotals(updatedSaleItems, paidAmount);

    if (totals.paidAmount > totals.totalRevenue) {
      throw new Error("Paid amount cannot exceed the Grand Total.");
    }

    if (totals.dueAmount > 0 && !newLinkedCustomer) {
      throw new Error(
        "Due sales require linking a customer profile. Walk-in customers must pay in full."
      );
    }

    const paymentMethod: PaymentMethod =
      input.paymentMethod ?? oldSale.paymentMethod ?? "cash";
    const trimmedNotes = input.notes?.trim() || "";

    const updatedSale: Sale = {
      id: oldSale.id,
      shopId,
      invoiceNumber: oldSale.invoiceNumber,
      saleDate,
      ...(newLinkedCustomer ? { customerId: newLinkedCustomer.data.id } : {}),
      customerName: newLinkedCustomer
        ? newLinkedCustomer.data.name
        : WALK_IN_CUSTOMER_NAME,
      isWalkIn: !newLinkedCustomer,
      items: updatedSaleItems,
      totalRevenue: totals.totalRevenue,
      totalCost: totals.totalCost,
      netProfit: totals.netProfit,
      paidAmount: totals.paidAmount,
      dueAmount: totals.dueAmount,
      paymentMethod,
      paymentStatus: totals.paymentStatus,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      createdBy: oldSale.createdBy,
      ...(oldSale.createdByName
        ? { createdByName: oldSale.createdByName }
        : {}),
      updatedBy: userId,
      createdAt: oldSale.createdAt,
      updatedAt: now,
    };

    // Perform ALL writes atomically
    for (const mut of stockMutations) {
      tx.update(mut.ref, {
        quantity: mut.newQty,
        updatedAt: now,
      });

      const historyRef = doc(collection(db, shopPaths.stockHistory(shopId)));
      const historyEntry: StockHistory = {
        id: historyRef.id,
        shopId,
        productId: mut.productId,
        productName: mut.productName,
        type: mut.delta > 0 ? "return" : "sale",
        quantityAdded: mut.delta,
        costPrice: mut.costPrice,
        totalCost: roundMoney(mut.delta * mut.costPrice),
        date: saleDate,
        previousQuantity: mut.prevQty,
        newQuantity: mut.newQty,
        referenceId: oldSale.id,
        note: `Sale edited (${oldSale.invoiceNumber})`,
        createdBy: userId,
        createdAt: now,
      };
      tx.set(historyRef, historyEntry);
    }

    // Update customer ledger balances
    if (oldCustomerId && newLinkedCustomer && oldCustomerId === newLinkedCustomer.data.id) {
      const c = newLinkedCustomer.data;
      tx.update(newLinkedCustomer.ref, {
        totalPurchased: Math.max(
          0,
          roundMoney(c.totalPurchased - oldSale.totalRevenue + totals.totalRevenue)
        ),
        currentDue: Math.max(
          0,
          roundMoney(c.currentDue - oldSale.dueAmount + totals.dueAmount)
        ),
        totalPaid: Math.max(
          0,
          roundMoney((c.totalPaid ?? 0) - oldSale.paidAmount + totals.paidAmount)
        ),
        updatedAt: now,
      });
    } else {
      if (oldCustomerId) {
        const oldCust = customerMap.get(oldCustomerId);
        if (oldCust) {
          tx.update(oldCust.ref, {
            totalPurchased: Math.max(
              0,
              roundMoney(oldCust.data.totalPurchased - oldSale.totalRevenue)
            ),
            currentDue: Math.max(
              0,
              roundMoney(oldCust.data.currentDue - oldSale.dueAmount)
            ),
            totalPaid: Math.max(
              0,
              roundMoney((oldCust.data.totalPaid ?? 0) - oldSale.paidAmount)
            ),
            updatedAt: now,
          });
        }
      }
      if (newLinkedCustomer) {
        const nc = newLinkedCustomer.data;
        tx.update(newLinkedCustomer.ref, {
          totalPurchased: roundMoney(nc.totalPurchased + totals.totalRevenue),
          currentDue: roundMoney(nc.currentDue + totals.dueAmount),
          totalPaid: roundMoney((nc.totalPaid ?? 0) + totals.paidAmount),
          updatedAt: now,
        });
      }
    }

    // Replace full sale document so removed optional fields (e.g. customerId / notes) are cleared cleanly
    tx.set(saleRef, updatedSale);

    return updatedSale;
  });
}

export interface DeleteSaleParams {
  shopId: string;
  saleId: string;
  userId: string;
}

/**
 * Atomically deletes a past sale (accessible to both `admin` and `super_admin`),
 * restoring inventory quantities and reversing linked customer purchase & due totals.
 */
export async function deleteSaleTransaction({
  shopId,
  saleId,
  userId,
}: DeleteSaleParams): Promise<void> {
  if (!userId) {
    throw new Error("You must be signed in to delete a sale.");
  }

  const db = getFirebaseDb();
  const saleRef = doc(db, shopPaths.sales(shopId), saleId);
  const memberRef = doc(db, shopPaths.member(shopId, userId));

  await runTransaction(db, async (tx) => {
    const [memberSnap, saleSnap] = await Promise.all([
      tx.get(memberRef),
      tx.get(saleRef),
    ]);

    assertAuthorizedMember(memberSnap, userId);

    if (!saleSnap.exists()) {
      throw new Error("Sale record no longer exists.");
    }

    const sale = normalizeSaleRecord(
      saleSnap.data() as Record<string, unknown>,
      saleSnap.id,
      shopId
    );

    const qtyByProduct = new Map<string, { qty: number; item: SaleItem }>();
    for (const item of sale.items) {
      const existing = qtyByProduct.get(item.productId);
      if (existing) {
        existing.qty = roundMoney(existing.qty + item.quantity);
      } else {
        qtyByProduct.set(item.productId, { qty: item.quantity, item });
      }
    }

    const productEntries = Array.from(qtyByProduct.entries());
    const productRefs = productEntries.map(([pid]) =>
      doc(db, shopPaths.products(shopId), pid)
    );
    const customerRef = sale.customerId
      ? doc(db, shopPaths.customers(shopId), sale.customerId)
      : null;

    const [customerSnap, ...productSnaps] = await Promise.all([
      customerRef ? tx.get(customerRef) : Promise.resolve(null),
      ...productRefs.map((ref) => tx.get(ref)),
    ]);

    const now = new Date().toISOString();

    // Restore stock for products that still exist
    for (let i = 0; i < productEntries.length; i += 1) {
      const [pid, { qty, item }] = productEntries[i];
      const snap = productSnaps[i];
      if (!snap.exists()) continue;

      const product = snap.data() as Product;
      const currentQty = Math.max(0, Number(product.quantity ?? 0));
      const restoredQty = roundMoney(currentQty + qty);

      tx.update(productRefs[i], {
        quantity: restoredQty,
        updatedAt: now,
      });

      const historyRef = doc(collection(db, shopPaths.stockHistory(shopId)));
      const historyEntry: StockHistory = {
        id: historyRef.id,
        shopId,
        productId: pid,
        productName: product.name,
        type: "return",
        quantityAdded: qty,
        costPrice: item.costPriceAtSale,
        totalCost: roundMoney(qty * item.costPriceAtSale),
        date: sale.saleDate,
        previousQuantity: currentQty,
        newQuantity: restoredQty,
        referenceId: sale.id,
        note: `Sale deleted (${sale.invoiceNumber})`,
        createdBy: userId,
        createdAt: now,
      };
      tx.set(historyRef, historyEntry);
    }

    // Reverse customer purchase & due balance if linked
    if (customerRef && customerSnap && customerSnap.exists()) {
      const customer = normalizeCustomerRecord(
        customerSnap.data() as Record<string, unknown>,
        customerSnap.id,
        shopId
      );
      tx.update(customerRef, {
        totalPurchased: Math.max(
          0,
          roundMoney(customer.totalPurchased - sale.totalRevenue)
        ),
        currentDue: Math.max(
          0,
          roundMoney(customer.currentDue - sale.dueAmount)
        ),
        totalPaid: Math.max(
          0,
          roundMoney((customer.totalPaid ?? 0) - sale.paidAmount)
        ),
        updatedAt: now,
      });
    }

    tx.delete(saleRef);
  });
}
