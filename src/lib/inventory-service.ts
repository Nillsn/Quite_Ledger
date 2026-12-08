import {
  collection,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { DEFAULT_LOW_STOCK_THRESHOLD, getTodayISODate } from "@/lib/alerts";
import { getFirebaseDb } from "@/lib/firebase";
import { shopPaths } from "@/lib/shop-service";
import { roundMoney } from "@/lib/utils";
import type { Category, Product, StockHistory } from "@/types";

export const CATEGORY_COLOR_PRESETS = [
  "#059669", // Emerald
  "#0284c7", // Sky
  "#d97706", // Amber
  "#e11d48", // Rose
  "#7c3aed", // Violet
  "#0d9488", // Teal
  "#475569", // Slate
];

export const SUGGESTED_CATEGORIES_BY_TYPE: Record<string, string[]> = {
  grocery: ["Spices", "Grains & Rice", "Cooking Oil", "Snacks & Beverages", "Dairy"],
  pharmacy: ["Medicine/Tablets", "Syrups & Drops", "First Aid", "Vitamins", "Personal Care"],
  aquarium: ["Fish Food", "Aquarium Filters", "Live Fish", "Water Conditioners", "Plants & Decor"],
  custom: ["Spices", "Medicine/Tablets", "Fish Food", "Aquarium Filters"],
};

export function subscribeCategories(
  shopId: string,
  onData: (categories: Category[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const ref = collection(db, shopPaths.categories(shopId));
  return onSnapshot(
    ref,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as Category),
        id: d.id,
      }));
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeProducts(
  shopId: string,
  onData: (products: Product[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const ref = collection(db, shopPaths.products(shopId));
  return onSnapshot(
    ref,
    (snapshot) => {
      const items = snapshot.docs.map((d) => {
        const raw = d.data() as Partial<Product>;
        return {
          ...raw,
          id: d.id,
          shopId: raw.shopId ?? shopId,
          name: raw.name ?? "",
          categoryId: raw.categoryId ?? "",
          categoryName: raw.categoryName ?? "Uncategorized",
          costPrice: Number(raw.costPrice ?? 0),
          sellingPrice: Number(raw.sellingPrice ?? 0),
          quantity: Number(raw.quantity ?? 0),
          lowStockThreshold: Number(
            raw.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD
          ),
          stockEntryDate: raw.stockEntryDate ?? getTodayISODate(),
          createdAt: raw.createdAt ?? raw.updatedAt ?? new Date().toISOString(),
          updatedAt: raw.updatedAt ?? new Date().toISOString(),
        } as Product;
      });
      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeStockHistory(
  shopId: string,
  onData: (entries: StockHistory[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const ref = collection(db, shopPaths.stockHistory(shopId));
  return onSnapshot(
    ref,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as StockHistory),
        id: d.id,
      }));
      items.sort((a, b) => {
        const dateCmp = b.date.localeCompare(a.date);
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

export interface CategoryInput {
  name: string;
  description?: string;
  color?: string;
}

export async function createCategory(
  shopId: string,
  input: CategoryInput
): Promise<Category> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Category name is required.");
  }

  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const catRef = doc(collection(db, shopPaths.categories(shopId)));

  const category: Category = {
    id: catRef.id,
    shopId,
    name: trimmedName,
    ...(input.description?.trim()
      ? { description: input.description.trim() }
      : {}),
    color: input.color || CATEGORY_COLOR_PRESETS[0],
    createdAt: now,
    updatedAt: now,
  };

  const batch = writeBatch(db);
  batch.set(catRef, category);
  await batch.commit();
  return category;
}

export async function updateCategory(
  shopId: string,
  categoryId: string,
  input: CategoryInput
): Promise<void> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Category name is required.");
  }

  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const catRef = doc(db, shopPaths.categories(shopId), categoryId);

  const productsQuery = query(
    collection(db, shopPaths.products(shopId)),
    where("categoryId", "==", categoryId)
  );
  const matchingProducts = await getDocs(productsQuery);

  const batch = writeBatch(db);
  batch.update(catRef, {
    name: trimmedName,
    description: input.description?.trim() ? input.description.trim() : deleteField(),
    ...(input.color ? { color: input.color } : {}),
    updatedAt: now,
  });

  matchingProducts.docs.forEach((productDoc) => {
    batch.update(productDoc.ref, {
      categoryName: trimmedName,
      updatedAt: now,
    });
  });

  await batch.commit();
}

export async function deleteCategory(
  shopId: string,
  categoryId: string
): Promise<void> {
  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const catRef = doc(db, shopPaths.categories(shopId), categoryId);

  const productsQuery = query(
    collection(db, shopPaths.products(shopId)),
    where("categoryId", "==", categoryId)
  );
  const matchingProducts = await getDocs(productsQuery);

  const batch = writeBatch(db);
  batch.delete(catRef);

  matchingProducts.docs.forEach((productDoc) => {
    batch.update(productDoc.ref, {
      categoryId: "",
      categoryName: "Uncategorized",
      updatedAt: now,
    });
  });

  await batch.commit();
}

export interface ProductInput {
  name: string;
  categoryId: string;
  categoryName: string;
  costPrice: number;
  sellingPrice: number;
  quantity: number;
  lowStockThreshold: number;
  expiryDate?: string;
  stockEntryDate: string;
}

export async function addProductWithInitialStock(
  shopId: string,
  input: ProductInput,
  userId?: string
): Promise<Product> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Product name is required.");
  }

  const costPrice = roundMoney(Math.max(0, Number(input.costPrice)));
  const sellingPrice = roundMoney(Math.max(0, Number(input.sellingPrice)));
  const quantity = Math.max(0, Math.floor(Number(input.quantity)));
  const lowStockThreshold = Math.max(
    0,
    Math.floor(Number(input.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD))
  );
  const entryDate = input.stockEntryDate?.trim() || getTodayISODate();
  const expiryDate = input.expiryDate?.trim() || "";

  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const productRef = doc(collection(db, shopPaths.products(shopId)));
  const historyRef = doc(collection(db, shopPaths.stockHistory(shopId)));

  const product: Product = {
    id: productRef.id,
    shopId,
    name: trimmedName,
    categoryId: input.categoryId,
    categoryName: input.categoryName || "Uncategorized",
    costPrice,
    sellingPrice,
    quantity,
    lowStockThreshold,
    ...(expiryDate ? { expiryDate } : {}),
    stockEntryDate: entryDate,
    createdAt: now,
    updatedAt: now,
  };

  const historyEntry: StockHistory = {
    id: historyRef.id,
    shopId,
    productId: productRef.id,
    productName: trimmedName,
    type: "initial",
    quantityAdded: quantity,
    costPrice,
    totalCost: roundMoney(quantity * costPrice),
    date: entryDate,
    previousQuantity: 0,
    newQuantity: quantity,
    sellingPrice,
    ...(expiryDate ? { expiryDate } : {}),
    ...(userId ? { createdBy: userId } : {}),
    createdAt: now,
  };

  const batch = writeBatch(db);
  batch.set(productRef, product);
  batch.set(historyRef, historyEntry);
  await batch.commit();

  return product;
}

export async function updateProduct(
  shopId: string,
  productId: string,
  input: ProductInput
): Promise<void> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Product name is required.");
  }

  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const productRef = doc(db, shopPaths.products(shopId), productId);
  const expiryDate = input.expiryDate?.trim() || "";

  await updateDoc(productRef, {
    name: trimmedName,
    categoryId: input.categoryId,
    categoryName: input.categoryName || "Uncategorized",
    costPrice: roundMoney(Math.max(0, Number(input.costPrice))),
    sellingPrice: roundMoney(Math.max(0, Number(input.sellingPrice))),
    quantity: Math.max(0, Math.floor(Number(input.quantity))),
    lowStockThreshold: Math.max(
      0,
      Math.floor(Number(input.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD))
    ),
    expiryDate: expiryDate ? expiryDate : deleteField(),
    stockEntryDate: input.stockEntryDate?.trim() || getTodayISODate(),
    updatedAt: now,
  });
}

export async function deleteProduct(
  shopId: string,
  productId: string
): Promise<void> {
  const db = getFirebaseDb();
  const productRef = doc(db, shopPaths.products(shopId), productId);
  const batch = writeBatch(db);
  batch.delete(productRef);
  await batch.commit();
}

export interface RestockInput {
  productId: string;
  incomingQuantity: number;
  updatedCostPrice: number;
  updatedSellingPrice?: number;
  newExpiryDate?: string;
  date?: string;
}

export async function restockProductTransaction(
  shopId: string,
  input: RestockInput,
  userId?: string
): Promise<{ newQuantity: number; historyId: string }> {
  const incomingQuantity = Math.floor(Number(input.incomingQuantity));
  if (!Number.isFinite(incomingQuantity) || incomingQuantity <= 0) {
    throw new Error("Incoming quantity must be greater than 0.");
  }

  const updatedCostPrice = roundMoney(Number(input.updatedCostPrice));
  if (!Number.isFinite(updatedCostPrice) || updatedCostPrice < 0) {
    throw new Error("Updated cost price must be 0 or greater.");
  }

  let updatedSellingPrice: number | undefined;
  if (
    input.updatedSellingPrice !== undefined &&
    Number.isFinite(Number(input.updatedSellingPrice))
  ) {
    updatedSellingPrice = roundMoney(Math.max(0, Number(input.updatedSellingPrice)));
  }

  const newExpiryDate = input.newExpiryDate?.trim() || "";
  const restockDate = input.date?.trim() || getTodayISODate();

  const db = getFirebaseDb();
  const productRef = doc(db, shopPaths.products(shopId), input.productId);
  const historyRef = doc(collection(db, shopPaths.stockHistory(shopId)));

  return runTransaction(db, async (transaction) => {
    const productSnap = await transaction.get(productRef);
    if (!productSnap.exists()) {
      throw new Error("Product no longer exists.");
    }

    const current = productSnap.data() as Product;
    const previousQuantity = Math.max(0, Number(current.quantity ?? 0));
    const newQuantity = previousQuantity + incomingQuantity;
    const now = new Date().toISOString();

    const productUpdates: Record<string, unknown> = {
      quantity: newQuantity,
      costPrice: updatedCostPrice,
      updatedAt: now,
    };

    if (updatedSellingPrice !== undefined) {
      productUpdates.sellingPrice = updatedSellingPrice;
    }

    if (newExpiryDate) {
      productUpdates.expiryDate = newExpiryDate;
    }

    const effectiveExpiry = newExpiryDate || current.expiryDate;

    const historyEntry: StockHistory = {
      id: historyRef.id,
      shopId,
      productId: productSnap.id,
      productName: current.name,
      type: "restock",
      quantityAdded: incomingQuantity,
      costPrice: updatedCostPrice,
      totalCost: roundMoney(incomingQuantity * updatedCostPrice),
      date: restockDate,
      previousQuantity,
      newQuantity,
      sellingPrice: updatedSellingPrice ?? current.sellingPrice,
      ...(effectiveExpiry ? { expiryDate: effectiveExpiry } : {}),
      ...(userId ? { createdBy: userId } : {}),
      createdAt: now,
    };

    transaction.update(productRef, productUpdates);
    transaction.set(historyRef, historyEntry);

    return {
      newQuantity,
      historyId: historyRef.id,
    };
  });
}

export interface UpdateStockHistoryInput {
  historyId: string;
  quantityAdded: number;
  costPrice: number;
  date: string;
  expiryDate?: string;
  note?: string;
}

/**
 * Atomically edits an `initial` or `restock` StockHistory record and adjusts the
 * corresponding product's live quantity by the quantity delta.
 */
export async function updateStockHistoryEntryTransaction(
  shopId: string,
  input: UpdateStockHistoryInput
): Promise<void> {
  const newQtyAdded = Math.floor(Number(input.quantityAdded));
  if (!Number.isFinite(newQtyAdded) || newQtyAdded <= 0) {
    throw new Error("Added quantity must be greater than 0.");
  }

  const newCostPrice = roundMoney(Number(input.costPrice));
  if (!Number.isFinite(newCostPrice) || newCostPrice < 0) {
    throw new Error("Cost price must be 0 or greater.");
  }

  const cleanDate = input.date?.trim() || getTodayISODate();
  const cleanExpiry = input.expiryDate?.trim() || "";
  const cleanNote = input.note?.trim() || "";

  const db = getFirebaseDb();
  const historyRef = doc(db, shopPaths.stockHistory(shopId), input.historyId);

  await runTransaction(db, async (transaction) => {
    const historySnap = await transaction.get(historyRef);
    if (!historySnap.exists()) {
      throw new Error("Stock entry record no longer exists.");
    }

    const oldEntry = historySnap.data() as StockHistory;
    if (oldEntry.type !== "initial" && oldEntry.type !== "restock") {
      throw new Error("Only initial or restock entries can be edited here.");
    }

    const productRef = doc(db, shopPaths.products(shopId), oldEntry.productId);
    const productSnap = await transaction.get(productRef);

    const delta = newQtyAdded - Number(oldEntry.quantityAdded ?? 0);
    const now = new Date().toISOString();

    if (productSnap.exists()) {
      const product = productSnap.data() as Product;
      const currentQty = Math.max(0, Number(product.quantity ?? 0));
      const nextQty = currentQty + delta;
      if (nextQty < 0) {
        throw new Error(
          `Cannot reduce stock-in by ${Math.abs(delta)} units because only ${currentQty} units remain in inventory.`
        );
      }

      const productUpdates: Record<string, unknown> = {
        quantity: nextQty,
        updatedAt: now,
      };
      if (newCostPrice !== Number(oldEntry.costPrice ?? 0)) {
        productUpdates.costPrice = newCostPrice;
      }
      if (cleanExpiry) {
        productUpdates.expiryDate = cleanExpiry;
      }
      transaction.update(productRef, productUpdates);
    }

    const updatedNewQuantity =
      oldEntry.previousQuantity !== undefined
        ? Math.max(0, Number(oldEntry.previousQuantity) + newQtyAdded)
        : oldEntry.newQuantity !== undefined
          ? Math.max(0, Number(oldEntry.newQuantity) + delta)
          : undefined;

    const historyUpdates: Record<string, unknown> = {
      quantityAdded: newQtyAdded,
      costPrice: newCostPrice,
      totalCost: roundMoney(newQtyAdded * newCostPrice),
      date: cleanDate,
      expiryDate: cleanExpiry ? cleanExpiry : deleteField(),
      note: cleanNote ? cleanNote : deleteField(),
    };
    if (updatedNewQuantity !== undefined) {
      historyUpdates.newQuantity = updatedNewQuantity;
    }

    transaction.update(historyRef, historyUpdates);
  });
}
