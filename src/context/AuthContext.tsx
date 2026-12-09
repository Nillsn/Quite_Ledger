"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { doc, onSnapshot } from "firebase/firestore";
import {
  auth,
  getFirebaseAuth,
  getFirebaseDb,
  isFirebaseConfigured,
} from "@/lib/firebase";
import {
  createInitialUserProfile,
  createShopForUser,
  ensureUserProfile,
  getShopMember,
  normalizeMemberRecord,
  resolveUserShopContext,
  shopPaths,
  updateShopProfile,
  withTimeout,
  type CreateShopInput,
  type UpdateShopProfileInput,
} from "@/lib/shop-service";
import {
  canManageTeam as checkCanManageTeam,
  memberHasPermission,
  redeemShopInviteCode,
} from "@/lib/team-service";
import { safeRecordAuditLog } from "@/lib/audit-service";
import type {
  MemberRole,
  PermissionKey,
  Shop,
  ShopMember,
  UserProfile,
} from "@/types";

interface AuthContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  shop: Shop | null;
  member: ShopMember | null;
  role: MemberRole | null;
  isSuperAdmin: boolean;
  isOriginalOwner: boolean;
  isSuspended: boolean;
  canManageTeam: boolean;
  hasPermission: (key: PermissionKey) => boolean;
  authLoading: boolean;
  shopLoading: boolean;
  shopLoadError: string | null;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  createShop: (
    input: Omit<CreateShopInput, "uid" | "email" | "displayName">
  ) => Promise<Shop>;
  joinShopWithInvite: (code: string) => Promise<Shop>;
  updateShop: (updates: UpdateShopProfileInput) => Promise<Shop>;
  refreshShop: () => Promise<void>;
  retryLoadShop: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Invalid email or password. Please check and try again.";
      case "auth/email-already-in-use":
        return "An account with this email already exists.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/weak-password":
        return "Password should be at least 6 characters long.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      case "auth/network-request-failed":
        return "Network error. Check your internet connection and try again.";
      default:
        return error.message || "Authentication failed. Please try again.";
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "An unexpected error occurred.";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [member, setMember] = useState<ShopMember | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [shopLoading, setShopLoading] = useState<boolean>(isFirebaseConfigured);
  const [shopLoadError, setShopLoadError] = useState<string | null>(null);

  const signingUpRef = useRef(false);
  const lastUidRef = useRef<string | null>(null);
  const authEpochRef = useRef(0);
  const inFlightLoadRef = useRef<{
    uid: string;
    epoch: number;
    promise: Promise<void>;
  } | null>(null);

  const loadUserAndShop = useCallback(async (firebaseUser: User) => {
    const epoch = authEpochRef.current;
    const inFlight = inFlightLoadRef.current;
    if (inFlight && inFlight.uid === firebaseUser.uid && inFlight.epoch === epoch) {
      return inFlight.promise;
    }

    setShopLoading(true);
    setShopLoadError(null);

    const promise = (async () => {
      try {
        const result = await resolveUserShopContext({
          uid: firebaseUser.uid,
          email: firebaseUser.email ?? "",
          displayName: firebaseUser.displayName ?? undefined,
        });

        if (authEpochRef.current !== epoch) {
          return;
        }

        setUserProfile(result.profile);
        setShop(result.shop);
        setMember(result.member);
        setShopLoadError(null);
      } catch (err) {
        if (authEpochRef.current !== epoch) {
          return;
        }
        console.error("Failed to load user shop:", err);
        const message =
          err instanceof Error
            ? err.message
            : "Could not load your shop. Please check your connection and try again.";
        setShopLoadError(message);
      } finally {
        if (
          inFlightLoadRef.current?.uid === firebaseUser.uid &&
          inFlightLoadRef.current?.epoch === epoch
        ) {
          inFlightLoadRef.current = null;
        }
        if (authEpochRef.current === epoch) {
          setShopLoading(false);
        }
      }
    })();

    inFlightLoadRef.current = { uid: firebaseUser.uid, epoch, promise };
    return promise;
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const nextUid = firebaseUser?.uid ?? null;
      if (nextUid !== lastUidRef.current) {
        lastUidRef.current = nextUid;
        authEpochRef.current += 1;
        inFlightLoadRef.current = null;
      }

      setUser(firebaseUser);
      setAuthLoading(false);

      if (firebaseUser) {
        if (signingUpRef.current) {
          return;
        }
        await loadUserAndShop(firebaseUser);
      } else {
        setUserProfile(null);
        setShop(null);
        setMember(null);
        setShopLoadError(null);
        setShopLoading(false);
      }
    });

    return () => unsubscribe();
  }, [loadUserAndShop]);

  useEffect(() => {
    if (!isFirebaseConfigured || !user || !shop) return;

    const db = getFirebaseDb();
    const memberRef = doc(db, shopPaths.member(shop.id, user.uid));

    const unsubscribe = onSnapshot(
      memberRef,
      (snap) => {
        if (snap.exists()) {
          const normalized = normalizeMemberRecord(
            snap.data() as Record<string, unknown>,
            shop
          );
          setMember(normalized);
          setUserProfile((prev) =>
            prev ? { ...prev, shopId: shop.id, role: normalized.role } : prev
          );
        } else {
          setMember(null);
          setShop(null);
        }
      },
      (err) => {
        console.error("Membership listener error:", err);
      }
    );

    return () => unsubscribe();
  }, [user, shop]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const firebaseAuth = getFirebaseAuth();
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        email.trim(),
        password
      );
      if (credential.user.uid !== lastUidRef.current) {
        lastUidRef.current = credential.user.uid;
        authEpochRef.current += 1;
        inFlightLoadRef.current = null;
      }
      setUser(credential.user);
      setAuthLoading(false);
      await loadUserAndShop(credential.user);
    },
    [loadUserAndShop]
  );

  const signUp = useCallback(
    async ({
      email,
      password,
      displayName,
    }: {
      email: string;
      password: string;
      displayName?: string;
    }) => {
      const firebaseAuth = getFirebaseAuth();
      const trimmedEmail = email.trim();
      const trimmedName = displayName?.trim().slice(0, 100);

      signingUpRef.current = true;
      try {
        const credential = await createUserWithEmailAndPassword(
          firebaseAuth,
          trimmedEmail,
          password
        );

        lastUidRef.current = credential.user.uid;
        authEpochRef.current += 1;
        inFlightLoadRef.current = null;

        const [profile] = await Promise.all([
          withTimeout(
            createInitialUserProfile({
              uid: credential.user.uid,
              email: credential.user.email ?? trimmedEmail,
              displayName: trimmedName || undefined,
            }),
            8000,
            "Initial profile write timed out."
          ).catch((err) => {
            console.warn("Initial profile write delayed or failed:", err);
            const now = new Date().toISOString();
            return {
              uid: credential.user.uid,
              email: credential.user.email ?? trimmedEmail,
              ...(trimmedName ? { displayName: trimmedName } : {}),
              shopIds: [],
              createdAt: now,
              updatedAt: now,
            } as UserProfile;
          }),
          trimmedName
            ? updateProfile(credential.user, { displayName: trimmedName }).catch(
                (err) => {
                  console.warn("updateProfile failed:", err);
                }
              )
            : Promise.resolve(),
        ]);

        setUser(credential.user);
        setUserProfile(profile);
        setShop(null);
        setMember(null);
        setShopLoadError(null);
        setAuthLoading(false);
        setShopLoading(false);
      } finally {
        signingUpRef.current = false;
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    const firebaseAuth = getFirebaseAuth();
    authEpochRef.current += 1;
    lastUidRef.current = null;
    inFlightLoadRef.current = null;
    await firebaseSignOut(firebaseAuth);
    setUser(null);
    setShop(null);
    setMember(null);
    setUserProfile(null);
    setShopLoadError(null);
    setShopLoading(false);
  }, []);

  const createShop = useCallback(
    async (input: Omit<CreateShopInput, "uid" | "email" | "displayName">) => {
      if (!user) {
        throw new Error("You must be signed in to create a shop.");
      }
      const created = await createShopForUser({
        ...input,
        uid: user.uid,
        email: user.email ?? "",
        displayName: user.displayName ?? undefined,
      });
      setShop(created);
      setShopLoadError(null);
      const [updatedProfile, createdMember] = await Promise.all([
        ensureUserProfile(
          user.uid,
          user.email ?? "",
          user.displayName ?? undefined
        ),
        getShopMember(created.id, user.uid, created),
      ]);
      setUserProfile(updatedProfile);
      setMember(createdMember);
      return created;
    },
    [user]
  );

  const joinShopWithInvite = useCallback(
    async (code: string) => {
      if (!user) {
        throw new Error("You must be signed in to join a shop.");
      }
      const { shop: joinedShop, member: joinedMember } =
        await redeemShopInviteCode({
          code,
          uid: user.uid,
          email: user.email ?? "",
          displayName: user.displayName ?? undefined,
        });
      setShop(joinedShop);
      setMember(joinedMember);
      setShopLoadError(null);
      const updatedProfile = await ensureUserProfile(
        user.uid,
        user.email ?? "",
        user.displayName ?? undefined
      );
      setUserProfile(updatedProfile);
      return joinedShop;
    },
    [user]
  );

  const updateShop = useCallback(
    async (updates: UpdateShopProfileInput) => {
      if (!shop) {
        throw new Error("No active shop found to update.");
      }
      const updated = await updateShopProfile(shop.id, updates);
      setShop(updated);
      if (user) {
        safeRecordAuditLog({
          shopId: shop.id,
          action: "shop.updated",
          actorUid: user.uid,
          actorName:
            member?.displayName ||
            userProfile?.displayName ||
            user.displayName ||
            user.email ||
            "Admin",
          actorRole: member?.role ?? userProfile?.role ?? "admin",
          targetId: shop.id,
          targetLabel: updated.name,
          summary: `Updated shop profile settings for ${updated.name}.`,
          metadata: {
            name: updated.name,
            businessType: updated.businessType,
            currency: updated.currency,
            phone: updated.phone ?? "",
            address: updated.address ?? "",
            logoUpdated: updates.logoBase64 !== undefined,
          },
        });
      }
      return updated;
    },
    [shop, user, member, userProfile]
  );

  const refreshShop = useCallback(async () => {
    if (!user) return;
    await loadUserAndShop(user);
  }, [user, loadUserAndShop]);

  const retryLoadShop = useCallback(async () => {
    if (!user) return;
    inFlightLoadRef.current = null;
    await loadUserAndShop(user);
  }, [user, loadUserAndShop]);

  const role: MemberRole | null = member?.role ?? userProfile?.role ?? null;
  const isSuperAdmin = role === "super_admin";
  const isOriginalOwner = Boolean(
    member?.isOriginalOwner || (shop && user && shop.ownerId === user.uid)
  );
  const isSuspended = member?.status === "disabled";
  const canManageTeam = checkCanManageTeam(member, shop, user?.uid);
  const hasPermission = useCallback(
    (key: PermissionKey) => memberHasPermission(member, key),
    [member]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      userProfile,
      shop,
      member,
      role,
      isSuperAdmin,
      isOriginalOwner,
      isSuspended,
      canManageTeam,
      hasPermission,
      authLoading,
      shopLoading,
      shopLoadError,
      isConfigured: isFirebaseConfigured,
      signIn,
      signUp,
      signOut,
      createShop,
      joinShopWithInvite,
      updateShop,
      refreshShop,
      retryLoadShop,
    }),
    [
      user,
      userProfile,
      shop,
      member,
      role,
      isSuperAdmin,
      isOriginalOwner,
      isSuspended,
      canManageTeam,
      hasPermission,
      authLoading,
      shopLoading,
      shopLoadError,
      signIn,
      signUp,
      signOut,
      createShop,
      joinShopWithInvite,
      updateShop,
      refreshShop,
      retryLoadShop,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }
  return ctx;
}
