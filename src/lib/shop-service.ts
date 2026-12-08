import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import type {
  BusinessType,
  MemberRole,
  Shop,
  ShopMember,
  UserProfile,
} from "@/types";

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
};

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return snap.data() as UserProfile;
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName?: string
): Promise<UserProfile> {
  const db = getFirebaseDb();
  const userRef = doc(db, "users", uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  const now = new Date().toISOString();
  const profile: UserProfile = {
    uid,
    email,
    ...(displayName ? { displayName } : {}),
    shopIds: [],
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(userRef, profile);
  return profile;
}

export async function getShopById(shopId: string): Promise<Shop | null> {
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "shops", shopId));
  if (!snap.exists()) return null;
  return snap.data() as Shop;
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
  const snap = await getDoc(doc(db, shopPaths.member(shopId, uid)));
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
}): Promise<ShopMember | null> {
  const db = getFirebaseDb();
  const { shop, uid, email, displayName } = params;
  const memberRef = doc(db, shopPaths.member(shop.id, uid));
  const memberSnap = await getDoc(memberRef);

  if (!memberSnap.exists()) {
    return null;
  }

  const raw = memberSnap.data() as Record<string, unknown>;
  const rawRole = raw.role as string | undefined;
  const isOwner = shop.ownerId === uid;
  const normalized = normalizeMemberRecord(raw, shop);

  const userSnap = await getDoc(doc(db, "users", uid));
  const userData = userSnap.exists()
    ? (userSnap.data() as Partial<UserProfile>)
    : undefined;

  const needsMigration =
    rawRole === "owner" ||
    typeof raw.isOriginalOwner !== "boolean" ||
    userData?.shopId !== shop.id ||
    userData?.role !== normalized.role;

  if (needsMigration && isOwner) {
    let memberCount = 1;
    try {
      const membersSnap = await getDocs(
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

export async function getPrimaryShopForUser(uid: string): Promise<Shop | null> {
  const db = getFirebaseDb();
  const profile = await getUserProfile(uid);

  const candidateShopIds = [
    profile?.shopId,
    profile?.defaultShopId,
    ...(profile?.shopIds ?? []),
  ].filter((id): id is string => Boolean(id));

  for (const candidateId of candidateShopIds) {
    const shop = await getShopById(candidateId);
    if (!shop) continue;
    const member = await getShopMember(shop.id, uid, shop);
    if (member && member.status === "active") {
      return shop;
    }
  }

  // Fallback query in case user profile wasn't linked yet
  const shopsQuery = query(
    collection(db, "shops"),
    where("ownerId", "==", uid),
    limit(1)
  );
  const querySnap = await getDocs(shopsQuery);
  if (!querySnap.empty) {
    return querySnap.docs[0].data() as Shop;
  }

  return null;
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
