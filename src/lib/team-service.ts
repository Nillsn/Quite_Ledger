import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { createSecondaryAuthUser, getFirebaseDb } from "@/lib/firebase";
import { normalizeMemberRecord, shopPaths } from "@/lib/shop-service";
import type { Shop, ShopInvite, ShopMember } from "@/types";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRandomInviteCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let chars = "";
  for (let i = 0; i < length; i += 1) {
    chars += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `QL-${chars}`;
}

export function canManageTeam(
  member: ShopMember | null,
  shop: Shop | null,
  uid?: string
): boolean {
  if (!member || member.status !== "active") return false;
  if (member.role === "super_admin") return true;
  if (member.role === "admin" && (member.isOriginalOwner || shop?.ownerId === uid)) {
    return true;
  }
  return false;
}

export function canRemoveAdmin(
  actor: ShopMember | null,
  target: ShopMember,
  actorUid?: string
): boolean {
  if (!actor || actor.status !== "active") return false;
  if (actor.role !== "super_admin") return false;
  if (target.uid === actorUid) return false;
  if (target.role === "super_admin" || target.isOriginalOwner) return false;
  return true;
}

export function sortMembers(members: ShopMember[]): ShopMember[] {
  return [...members].sort((a, b) => {
    if (a.role === "super_admin" && b.role !== "super_admin") return -1;
    if (a.role !== "super_admin" && b.role === "super_admin") return 1;
    if (a.isOriginalOwner && !b.isOriginalOwner) return -1;
    if (!a.isOriginalOwner && b.isOriginalOwner) return 1;
    return a.joinedAt.localeCompare(b.joinedAt);
  });
}

export async function listShopMembers(
  shopId: string,
  shop?: Shop | null
): Promise<ShopMember[]> {
  const db = getFirebaseDb();
  const snap = await getDocs(collection(db, shopPaths.members(shopId)));
  const items = snap.docs.map((docSnap) =>
    normalizeMemberRecord(docSnap.data() as Record<string, unknown>, shop)
  );
  return sortMembers(items);
}

export async function createAdminViaSecondaryApp(params: {
  shop: Shop;
  email: string;
  password: string;
  displayName: string;
}): Promise<{ member: ShopMember; autoPromoted: boolean }> {
  const { shop, email, password, displayName } = params;
  const trimmedName = displayName.trim();
  const trimmedEmail = email.trim();

  if (trimmedName.length < 2) {
    throw new Error("Admin name must be at least 2 characters.");
  }
  if (!trimmedEmail) {
    throw new Error("Please enter a valid email address.");
  }
  if (password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }

  const createdAuth = await createSecondaryAuthUser({
    email: trimmedEmail,
    password,
    displayName: trimmedName,
  });

  const db = getFirebaseDb();
  const now = new Date().toISOString();

  return runTransaction(db, async (tx) => {
    const shopRef = doc(db, shopPaths.shop(shop.id));
    const shopSnap = await tx.get(shopRef);
    if (!shopSnap.exists()) {
      throw new Error("Shop not found.");
    }
    const shopData = shopSnap.data() as Shop;
    const ownerUid = shopData.ownerId;

    const ownerMemberRef = doc(db, shopPaths.member(shop.id, ownerUid));
    const ownerUserRef = doc(db, "users", ownerUid);
    const newMemberRef = doc(db, shopPaths.member(shop.id, createdAuth.uid));
    const newUserRef = doc(db, "users", createdAuth.uid);

    const [ownerMemberSnap, ownerUserSnap, newMemberSnap, newUserSnap] =
      await Promise.all([
        tx.get(ownerMemberRef),
        tx.get(ownerUserRef),
        tx.get(newMemberRef),
        tx.get(newUserRef),
      ]);

    if (newMemberSnap.exists()) {
      throw new Error("This user is already a member of the shop.");
    }

    const newMember: ShopMember = {
      id: createdAuth.uid,
      shopId: shop.id,
      uid: createdAuth.uid,
      email: createdAuth.email,
      ...(createdAuth.displayName
        ? { displayName: createdAuth.displayName }
        : {}),
      role: "admin",
      isOriginalOwner: false,
      status: "active",
      joinedAt: now,
      updatedAt: now,
    };

    tx.set(newMemberRef, newMember);

    if (newUserSnap.exists()) {
      tx.update(newUserRef, {
        uid: createdAuth.uid,
        email: createdAuth.email,
        ...(createdAuth.displayName
          ? { displayName: createdAuth.displayName }
          : {}),
        shopId: shop.id,
        role: "admin",
        defaultShopId: shop.id,
        shopIds: arrayUnion(shop.id),
        updatedAt: now,
      });
    } else {
      tx.set(newUserRef, {
        uid: createdAuth.uid,
        email: createdAuth.email,
        ...(createdAuth.displayName
          ? { displayName: createdAuth.displayName }
          : {}),
        shopId: shop.id,
        role: "admin",
        defaultShopId: shop.id,
        shopIds: [shop.id],
        createdAt: now,
        updatedAt: now,
      });
    }

    // AUTO-PROMOTION RULE: Adding an additional admin guarantees total admins > 1,
    // so automatically promote the original creator from 'admin' to 'super_admin'.
    let autoPromoted = false;
    if (ownerMemberSnap.exists()) {
      const ownerData = normalizeMemberRecord(
        ownerMemberSnap.data() as Record<string, unknown>,
        shopData
      );
      if (ownerData.role !== "super_admin") {
        tx.update(ownerMemberRef, {
          role: "super_admin",
          updatedAt: now,
        });
        if (ownerUserSnap.exists()) {
          tx.update(ownerUserRef, {
            role: "super_admin",
            updatedAt: now,
          });
        } else {
          tx.set(
            ownerUserRef,
            {
              uid: ownerUid,
              email: ownerData.email,
              shopId: shop.id,
              role: "super_admin",
              defaultShopId: shop.id,
              shopIds: [shop.id],
              createdAt: now,
              updatedAt: now,
            },
            { merge: true }
          );
        }
        autoPromoted = true;
      }
    }

    return { member: newMember, autoPromoted };
  });
}

export async function generateShopInviteCode(params: {
  shop: Shop;
  createdByUid: string;
  createdByEmail: string;
  expiresInDays?: number;
}): Promise<ShopInvite> {
  const db = getFirebaseDb();
  const { shop, createdByUid, createdByEmail, expiresInDays = 7 } = params;

  let code = generateRandomInviteCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDoc(doc(db, shopPaths.invite(code)));
    if (!existing.exists()) break;
    code = generateRandomInviteCode();
  }

  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + expiresInDays * 24 * 60 * 60 * 1000
  );

  const invite: ShopInvite = {
    code,
    shopId: shop.id,
    shopName: shop.name,
    createdBy: createdByUid,
    createdByEmail,
    role: "admin",
    status: "active",
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  await setDoc(doc(db, shopPaths.invite(code)), invite);
  return invite;
}

export async function listShopInvites(shopId: string): Promise<ShopInvite[]> {
  const db = getFirebaseDb();
  const invitesQuery = query(
    collection(db, shopPaths.invites()),
    where("shopId", "==", shopId)
  );
  const snap = await getDocs(invitesQuery);
  const items = snap.docs.map((d) => d.data() as ShopInvite);
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function revokeShopInvite(code: string): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, shopPaths.invite(code)), {
    status: "revoked",
  });
}

export async function redeemShopInviteCode(params: {
  code: string;
  uid: string;
  email: string;
  displayName?: string;
}): Promise<{ shop: Shop; member: ShopMember; autoPromotedOwner: boolean }> {
  const db = getFirebaseDb();
  const normalizedCode = params.code.trim().toUpperCase();
  if (!normalizedCode) {
    throw new Error("Please enter a valid invite code.");
  }

  const now = new Date().toISOString();

  return runTransaction(db, async (tx) => {
    const inviteRef = doc(db, shopPaths.invite(normalizedCode));
    const inviteSnap = await tx.get(inviteRef);

    if (!inviteSnap.exists()) {
      throw new Error("Invite code not found. Please check and try again.");
    }

    const invite = inviteSnap.data() as ShopInvite;
    if (invite.status !== "active") {
      throw new Error(
        invite.status === "used"
          ? "This invite code has already been used."
          : "This invite code has been revoked."
      );
    }

    if (new Date(invite.expiresAt).getTime() <= Date.now()) {
      throw new Error("This invite code has expired. Ask the owner for a new one.");
    }

    const shopRef = doc(db, shopPaths.shop(invite.shopId));
    const shopSnap = await tx.get(shopRef);
    if (!shopSnap.exists()) {
      throw new Error("The shop for this invite code no longer exists.");
    }

    const shop = shopSnap.data() as Shop;
    const ownerUid = shop.ownerId;

    const newMemberRef = doc(db, shopPaths.member(shop.id, params.uid));
    const newUserRef = doc(db, "users", params.uid);
    const ownerMemberRef = doc(db, shopPaths.member(shop.id, ownerUid));
    const ownerUserRef = doc(db, "users", ownerUid);

    const [newMemberSnap, newUserSnap, ownerMemberSnap, ownerUserSnap] =
      await Promise.all([
        tx.get(newMemberRef),
        tx.get(newUserRef),
        tx.get(ownerMemberRef),
        tx.get(ownerUserRef),
      ]);

    if (newMemberSnap.exists()) {
      throw new Error("You are already a member of this shop.");
    }

    const newMember: ShopMember = {
      id: params.uid,
      shopId: shop.id,
      uid: params.uid,
      email: params.email,
      ...(params.displayName ? { displayName: params.displayName } : {}),
      role: "admin",
      isOriginalOwner: false,
      status: "active",
      inviteCode: normalizedCode,
      joinedAt: now,
      updatedAt: now,
    };

    tx.set(newMemberRef, newMember);

    if (newUserSnap.exists()) {
      tx.update(newUserRef, {
        uid: params.uid,
        email: params.email,
        ...(params.displayName ? { displayName: params.displayName } : {}),
        shopId: shop.id,
        role: "admin",
        defaultShopId: shop.id,
        shopIds: arrayUnion(shop.id),
        updatedAt: now,
      });
    } else {
      tx.set(newUserRef, {
        uid: params.uid,
        email: params.email,
        ...(params.displayName ? { displayName: params.displayName } : {}),
        shopId: shop.id,
        role: "admin",
        defaultShopId: shop.id,
        shopIds: [shop.id],
        createdAt: now,
        updatedAt: now,
      });
    }

    tx.update(inviteRef, {
      status: "used",
      usedBy: params.uid,
      usedByEmail: params.email,
      usedAt: now,
    });

    // AUTO-PROMOTION RULE: Joining as an additional admin puts total admins > 1,
    // so automatically promote the original shop creator from 'admin' to 'super_admin'.
    let autoPromotedOwner = false;
    if (ownerMemberSnap.exists() && ownerUid !== params.uid) {
      const ownerData = normalizeMemberRecord(
        ownerMemberSnap.data() as Record<string, unknown>,
        shop
      );
      if (ownerData.role !== "super_admin") {
        tx.update(ownerMemberRef, {
          role: "super_admin",
          updatedAt: now,
        });
        if (ownerUserSnap.exists()) {
          tx.update(ownerUserRef, {
            role: "super_admin",
            updatedAt: now,
          });
        }
        autoPromotedOwner = true;
      }
    }

    return { shop, member: newMember, autoPromotedOwner };
  });
}

export async function removeAdminMember(params: {
  shopId: string;
  targetUid: string;
  actorUid: string;
}): Promise<void> {
  const db = getFirebaseDb();
  const { shopId, targetUid, actorUid } = params;
  const now = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const actorMemberRef = doc(db, shopPaths.member(shopId, actorUid));
    const targetMemberRef = doc(db, shopPaths.member(shopId, targetUid));
    const targetUserRef = doc(db, "users", targetUid);

    const [actorSnap, targetSnap, targetUserSnap] = await Promise.all([
      tx.get(actorMemberRef),
      tx.get(targetMemberRef),
      tx.get(targetUserRef),
    ]);

    if (!actorSnap.exists()) {
      throw new Error("Your membership record could not be verified.");
    }
    const actor = normalizeMemberRecord(
      actorSnap.data() as Record<string, unknown>
    );
    if (actor.role !== "super_admin") {
      throw new Error("Only a Super Admin can remove team admins.");
    }

    if (!targetSnap.exists()) {
      throw new Error("Team member not found.");
    }
    const target = normalizeMemberRecord(
      targetSnap.data() as Record<string, unknown>
    );
    if (target.uid === actorUid) {
      throw new Error("You cannot remove yourself.");
    }
    if (target.role === "super_admin" || target.isOriginalOwner) {
      throw new Error("A Super Admin account cannot be removed or demoted.");
    }

    tx.delete(targetMemberRef);

    if (targetUserSnap.exists()) {
      tx.update(targetUserRef, {
        shopId: deleteField(),
        defaultShopId: deleteField(),
        role: deleteField(),
        shopIds: arrayRemove(shopId),
        updatedAt: now,
      });
    }
  });
}
