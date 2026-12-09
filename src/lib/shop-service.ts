import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Query,
  type QuerySnapshot,
} from "firebase/firestore";
import {
  doc as liteDoc,
  getDoc as liteGetDoc,
} from "firebase/firestore/lite";
import { getFirebaseDb, getFirebaseDbLite } from "@/lib/firebase";
import type {
  BusinessType,
  MemberPermissions,
  MemberRole,
  PermissionKey,
  Shop,
  ShopMember,
  UserProfile,
} from "@/types";

const FIRESTORE_READ_TIMEOUT_MS = 6000;

interface SimpleDocSnapshot<T = DocumentData> {
  exists(): boolean;
  data(): T | undefined;
}

function normalizeFirestoreReadError(err: unknown): Error {
  const message = err instanceof Error ? err.message : String(err);
  if (message.toLowerCase().includes("permission denied on the service")) {
    return new Error(
      "Cloud Firestore API is denied or disabled for this Firebase project (Permission denied on the service). Enable Cloud Firestore API and check API key restrictions in Google Cloud / Firebase Console."
    );
  }
  return err instanceof Error ? err : new Error(message);
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

async function getDocWithCacheFallback<T>(
  ref: DocumentReference<T>,
  timeoutMs = FIRESTORE_READ_TIMEOUT_MS
): Promise<SimpleDocSnapshot<T>> {
  try {
    return await withTimeout(
      getDoc(ref),
      timeoutMs,
      "Connection timed out while loading your account. Please check your internet and try again."
    );
  } catch (err) {
    try {
      const cached = await getDocFromCache(ref);
      if (cached.exists()) {
        return cached;
      }
    } catch {
      // Cache miss or persistence unavailable
    }

    try {
      const liteSnap = await withTimeout(
        liteGetDoc(liteDoc(getFirebaseDbLite(), ref.path)),
        timeoutMs,
        "Connection timed out while loading your account. Please check your internet and try again."
      );
      return {
        exists: () => liteSnap.exists(),
        data: () => liteSnap.data() as T | undefined,
      };
    } catch (liteErr) {
      const normalized = normalizeFirestoreReadError(liteErr);
      if (normalized !== liteErr) {
        throw normalized;
      }
    }

    throw normalizeFirestoreReadError(err);
  }
}

async function getDocsWithCacheFallback<T>(
  q: Query<T>,
  timeoutMs = FIRESTORE_READ_TIMEOUT_MS
): Promise<QuerySnapshot<T>> {
  try {
    return await withTimeout(
      getDocs(q),
      timeoutMs,
      "Connection timed out while loading your shop. Please check your internet and try again."
    );
  } catch (err) {
    try {
      const cached = await getDocsFromCache(q);
      if (!cached.empty) {
        return cached;
      }
    } catch {
      // Cache miss or persistence unavailable
    }
    throw normalizeFirestoreReadError(err);
  }
}

export const BUSINESS_TYPE_OPTIONS: Array<{
  value: BusinessType;
  label: string;
  description: string;
}> = [
  {
    value: "grocery",
    label: "Grocery",
    description: "Supermarkets, mini-marts & daily essentials",
  },
  {
    value: "pharmacy",
    label: "Pharmacy / Medicine",
    description: "Chemists, medical stores & healthcare supplies",
  },
  {
    value: "aquarium",
    label: "Aquarium",
    description: "Ornamental fish, tanks, plants & accessories",
  },
  {
    value: "custom",
    label: "Custom",
    description: "Any retail, hardware, fashion or service shop",
  },
];

export function getBusinessTypeLabel(
  businessType: BusinessType,
  customBusinessType?: string
): string {
  if (businessType === "custom" && customBusinessType?.trim()) {
    return customBusinessType.trim();
  }
  const match = BUSINESS_TYPE_OPTIONS.find((opt) => opt.value === businessType);
  return match?.label ?? "Shop";
}

/**
 * Multi-tenant path helpers so all shop data stays strictly isolated under `shops/{shopId}/...`.
 */
export const shopPaths = {
  shop: (shopId: string) => `shops/${shopId}`,
  members: (shopId: string) => `shops/${shopId}/members`,
  member: (shopId: string, uid: string) => `shops/${shopId}/members/${uid}`,
  invites: () => "shopInvites",
  invite: (code: string) => `shopInvites/${code}`,
  categories: (shopId: string) => `shops/${shopId}/categories`,
  products: (shopId: string) => `shops/${shopId}/products`,
  stockHistory: (shopId: string) => `shops/${shopId}/stockHistory`,
  sales: (shopId: string) => `shops/${shopId}/sales`,
  customers: (shopId: string) => `shops/${shopId}/customers`,
  duePayments: (shopId: string) => `shops/${shopId}/duePayments`,
  auditLogs: (shopId: string) => `shops/${shopId}/auditLogs`,
};

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const db = getFirebaseDb();
  const snap = await getDocWithCacheFallback(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return snap.data() as UserProfile;
}

export async function createInitialUserProfile(params: {
  uid: string;
  email: string;
  displayName?: string;
}): Promise<UserProfile> {
  const db = getFirebaseDb();
  const userRef = doc(db, "users", params.uid);
  const now = new Date().toISOString();
  const trimmedName = params.displayName?.trim().slice(0, 100);
  const profile: UserProfile = {
    uid: params.uid,
    email: params.email,
    ...(trimmedName ? { displayName: trimmedName } : {}),
    shopIds: [],
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(userRef, profile);
  return profile;
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName?: string
): Promise<UserProfile> {
  const db = getFirebaseDb();
  const userRef = doc(db, "users", uid);
  const snap = await getDocWithCacheFallback(userRef);

  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  return createInitialUserProfile({ uid, email, displayName });
}

export async function getShopById(shopId: string): Promise<Shop | null> {
  const db = getFirebaseDb();
  const snap = await getDocWithCacheFallback(doc(db, "shops", shopId));
  if (!snap.exists()) return null;
  return snap.data() as Shop;
}

const PERMISSION_KEYS: PermissionKey[] = [
  "canCreateSales",
  "canEditSales",
  "canDeleteProducts",
  "canRestockInventory",
  "canManageCustomers",
  "canCollectDue",
  "canExportReports",
];

function normalizePermissionsMap(
  rawPerms: unknown
): Partial<MemberPermissions> | undefined {
  if (!rawPerms || typeof rawPerms !== "object" || Array.isArray(rawPerms)) {
    return undefined;
  }
  const source = rawPerms as Record<string, unknown>;
  const cleaned: Partial<MemberPermissions> = {};
  let hasAny = false;
  for (const key of PERMISSION_KEYS) {
    if (typeof source[key] === "boolean") {
      cleaned[key] = source[key];
      hasAny = true;
    }
  }
  return hasAny ? cleaned : undefined;
}

export function normalizeMemberRecord(
  raw: Record<string, unknown>,
  shop?: Shop | null
): ShopMember {
  const rawRole = raw.role as string | undefined;
  const uid = String(raw.uid ?? raw.id ?? "");
  const isOriginalOwner =
    typeof raw.isOriginalOwner === "boolean"
      ? raw.isOriginalOwner
      : Boolean(shop && shop.ownerId === uid) || rawRole === "owner";

  const role: MemberRole =
    rawRole === "super_admin"
      ? "super_admin"
      : rawRole === "admin"
        ? "admin"
        : "admin";

  const permissions = normalizePermissionsMap(raw.permissions);

  return {
    id: String(raw.id ?? uid),
    shopId: String(raw.shopId ?? shop?.id ?? ""),
    uid,
    email: String(raw.email ?? ""),
    ...(typeof raw.displayName === "string" && raw.displayName
      ? { displayName: raw.displayName }
      : {}),
    role,
    isOriginalOwner,
    status: (raw.status as ShopMember["status"]) ?? "active",
    ...(typeof raw.inviteCode === "string" && raw.inviteCode
      ? { inviteCode: raw.inviteCode }
      : {}),
    ...(permissions ? { permissions } : {}),
    joinedAt: String(raw.joinedAt ?? new Date().toISOString()),
    updatedAt: String(raw.updatedAt ?? new Date().toISOString()),
  };
}

export async function getShopMember(
  shopId: string,
  uid: string,
  shop?: Shop | null
): Promise<ShopMember | null> {
  const db = getFirebaseDb();
  const snap = await getDocWithCacheFallback(
    doc(db, shopPaths.member(shopId, uid))
  );
  if (!snap.exists()) return null;
  return normalizeMemberRecord(snap.data() as Record<string, unknown>, shop);
}

/**
 * Ensures legacy owner accounts (created before role-based admin panels)
 * have `role: 'admin' | 'super_admin'`, `isOriginalOwner: true`, and
 * `users/{uid}` lookup fields (`shopId`, `role`) populated.
 */
export async function syncLegacyOwnerMembership(params: {
  shop: Shop;
  uid: string;
  email: string;
  displayName?: string;
  existingMemberRaw?: Record<string, unknown>;
  existingProfile?: UserProfile | null;
}): Promise<ShopMember | null> {
  const db = getFirebaseDb();
  const { shop, uid, email, displayName, existingMemberRaw, existingProfile } =
    params;
  const memberRef = doc(db, shopPaths.member(shop.id, uid));

  let raw = existingMemberRaw;
  if (!raw) {
    const memberSnap = await getDocWithCacheFallback(memberRef);
    if (!memberSnap.exists()) {
      return null;
    }
    raw = memberSnap.data() as Record<string, unknown>;
  }

  const rawRole = raw.role as string | undefined;
  const isOwner = shop.ownerId === uid;
  const normalized = normalizeMemberRecord(raw, shop);

  let userData: Partial<UserProfile> | undefined = existingProfile ?? undefined;
  if (!userData) {
    const userSnap = await getDocWithCacheFallback(doc(db, "users", uid));
    userData = userSnap.exists()
      ? (userSnap.data() as Partial<UserProfile>)
      : undefined;
  }

  const needsMigration =
    rawRole === "owner" ||
    typeof raw.isOriginalOwner !== "boolean" ||
    userData?.shopId !== shop.id ||
    userData?.role !== normalized.role;

  if (needsMigration && isOwner) {
    let memberCount = 1;
    try {
      const membersSnap = await getDocsWithCacheFallback(
        collection(db, shopPaths.members(shop.id))
      );
      memberCount = membersSnap.size;
    } catch {
      memberCount = 1;
    }
    const targetRole: MemberRole =
      rawRole === "super_admin" || memberCount > 1 ? "super_admin" : "admin";
    const now = new Date().toISOString();

    const batch = writeBatch(db);
    batch.set(
      memberRef,
      {
        role: targetRole,
        isOriginalOwner: true,
        updatedAt: now,
      },
      { merge: true }
    );
    batch.set(
      doc(db, "users", uid),
      {
        uid,
        email,
        ...(displayName ? { displayName } : {}),
        shopId: shop.id,
        role: targetRole,
        defaultShopId: shop.id,
        shopIds: arrayUnion(shop.id),
        updatedAt: now,
      },
      { merge: true }
    );
    await batch.commit();

    return {
      ...normalized,
      role: targetRole,
      isOriginalOwner: true,
      updatedAt: now,
    };
  }

  return normalized;
}

export async function getPrimaryShopForUser(
  uid: string,
  existingProfile?: UserProfile | null
): Promise<Shop | null> {
  const result = await resolvePrimaryShopAndMember(uid, existingProfile);
  return result?.shop ?? null;
}

async function resolvePrimaryShopAndMember(
  uid: string,
  existingProfile?: UserProfile | null
): Promise<{
  shop: Shop;
  memberRaw: Record<string, unknown> | null;
  member: ShopMember | null;
} | null> {
  const db = getFirebaseDb();
  const profile =
    existingProfile !== undefined ? existingProfile : await getUserProfile(uid);

  const candidateShopIds = Array.from(
    new Set(
      [
        profile?.shopId,
        profile?.defaultShopId,
        ...(profile?.shopIds ?? []),
      ].filter((id): id is string => Boolean(id))
    )
  );

  let disabledFallback: {
    shop: Shop;
    memberRaw: Record<string, unknown> | null;
    member: ShopMember | null;
  } | null = null;

  for (const candidateId of candidateShopIds) {
    const [shopSnap, memberSnap] = await Promise.all([
      getDocWithCacheFallback(doc(db, "shops", candidateId)),
      getDocWithCacheFallback(doc(db, shopPaths.member(candidateId, uid))),
    ]);

    if (!shopSnap.exists() || !memberSnap.exists()) continue;

    const shop = shopSnap.data() as Shop;
    const memberRaw = memberSnap.data() as Record<string, unknown>;
    const member = normalizeMemberRecord(memberRaw, shop);
    if (member.status === "active") {
      return { shop, memberRaw, member };
    }
    if (member.status === "disabled" && !disabledFallback) {
      disabledFallback = { shop, memberRaw, member };
    }
  }

  if (disabledFallback) {
    return disabledFallback;
  }

  // Fallback query in case user profile wasn't linked yet
  const shopsQuery = query(
    collection(db, "shops"),
    where("ownerId", "==", uid),
    limit(1)
  );
  const querySnap = await getDocsWithCacheFallback(shopsQuery);
  if (!querySnap.empty) {
    const shop = querySnap.docs[0].data() as Shop;
    const memberSnap = await getDocWithCacheFallback(
      doc(db, shopPaths.member(shop.id, uid))
    );
    const memberRaw = memberSnap.exists()
      ? (memberSnap.data() as Record<string, unknown>)
      : null;
    const member = memberRaw ? normalizeMemberRecord(memberRaw, shop) : null;
    return { shop, memberRaw, member };
  }

  return null;
}

export async function resolveUserShopContext(params: {
  uid: string;
  email: string;
  displayName?: string;
}): Promise<{
  profile: UserProfile;
  shop: Shop | null;
  member: ShopMember | null;
}> {
  const { uid, email, displayName } = params;
  const profile = await ensureUserProfile(uid, email, displayName);
  const resolved = await resolvePrimaryShopAndMember(uid, profile);

  if (!resolved) {
    return { profile, shop: null, member: null };
  }

  if (resolved.member?.status === "disabled") {
    return {
      profile,
      shop: resolved.shop,
      member: resolved.member,
    };
  }

  const syncedMember = await syncLegacyOwnerMembership({
    shop: resolved.shop,
    uid,
    email,
    displayName,
    existingMemberRaw: resolved.memberRaw ?? undefined,
    existingProfile: profile,
  });

  return {
    profile,
    shop: resolved.shop,
    member: syncedMember ?? resolved.member,
  };
}

export interface CreateShopInput {
  uid: string;
  email: string;
  displayName?: string;
  name: string;
  businessType: BusinessType;
  customBusinessType?: string;
  logoBase64?: string;
  currency?: string;
}

export async function createShopForUser(input: CreateShopInput): Promise<Shop> {
  const db = getFirebaseDb();
  const now = new Date().toISOString();

  const shopRef = doc(collection(db, "shops"));
  const shopId = shopRef.id;

  const shop: Shop = {
    id: shopId,
    name: input.name.trim(),
    businessType: input.businessType,
    ...(input.businessType === "custom" && input.customBusinessType?.trim()
      ? { customBusinessType: input.customBusinessType.trim() }
      : {}),
    ...(input.logoBase64 ? { logoBase64: input.logoBase64 } : {}),
    logoStorageType: "base64",
    ownerId: input.uid,
    currency: input.currency ?? "BDT",
    createdAt: now,
    updatedAt: now,
  };

  const member: ShopMember = {
    id: input.uid,
    shopId,
    uid: input.uid,
    email: input.email,
    ...(input.displayName ? { displayName: input.displayName } : {}),
    role: "admin",
    isOriginalOwner: true,
    status: "active",
    joinedAt: now,
    updatedAt: now,
  };

  const userRef = doc(db, "users", input.uid);
  const memberRef = doc(db, shopPaths.members(shopId), input.uid);
  const existingUserSnap = await getDocWithCacheFallback(userRef).catch(
    () => null
  );

  const batch = writeBatch(db);
  batch.set(shopRef, shop);
  batch.set(memberRef, member);
  batch.set(
    userRef,
    {
      uid: input.uid,
      email: input.email,
      ...(input.displayName ? { displayName: input.displayName } : {}),
      shopId,
      role: "admin",
      defaultShopId: shopId,
      shopIds: arrayUnion(shopId),
      ...(!existingUserSnap?.exists() ? { createdAt: now } : {}),
      updatedAt: now,
    },
    { merge: true }
  );

  await batch.commit();
  return shop;
}

export interface UpdateShopProfileInput {
  name?: string;
  businessType?: BusinessType;
  customBusinessType?: string;
  logoBase64?: string | null;
  phone?: string;
  address?: string;
  currency?: string;
}

export async function updateShopProfile(
  shopId: string,
  updates: UpdateShopProfileInput
): Promise<Shop> {
  const db = getFirebaseDb();
  const shopRef = doc(db, "shops", shopId);
  const now = new Date().toISOString();

  const payload: Record<string, unknown> = {
    updatedAt: now,
  };

  if (updates.name !== undefined) {
    payload.name = updates.name.trim();
  }
  if (updates.businessType !== undefined) {
    payload.businessType = updates.businessType;
    if (updates.businessType !== "custom") {
      payload.customBusinessType = "";
    }
  }
  if (updates.customBusinessType !== undefined) {
    payload.customBusinessType = updates.customBusinessType.trim();
  }
  if (updates.logoBase64 !== undefined) {
    payload.logoBase64 = updates.logoBase64 ?? "";
    payload.logoStorageType = "base64";
  }
  if (updates.phone !== undefined) {
    payload.phone = updates.phone.trim();
  }
  if (updates.address !== undefined) {
    payload.address = updates.address.trim();
  }
  if (updates.currency !== undefined) {
    payload.currency = updates.currency;
  }

  await updateDoc(shopRef, payload);

  const updated = await getShopById(shopId);
  if (!updated) {
    throw new Error("Updated shop could not be loaded.");
  }
  return updated;
}
