"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  createShopForUser,
  ensureUserProfile,
  getPrimaryShopForUser,
  getShopMember,
  normalizeMemberRecord,
  shopPaths,
  syncLegacyOwnerMembership,
  updateShopProfile,
  type CreateShopInput,
  type UpdateShopProfileInput,
} from "@/lib/shop-service";
import {
  canManageTeam as checkCanManageTeam,
  redeemShopInviteCode,
} from "@/lib/team-service";
import type { MemberRole, Shop, ShopMember, UserProfile } from "@/types";

interface AuthContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  shop: Shop | null;
  member: ShopMember | null;
  role: MemberRole | null;
  isSuperAdmin: boolean;
  canManageTeam: boolean;
  authLoading: boolean;
  shopLoading: boolean;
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

  const loadUserAndShop = useCallback(async (firebaseUser: User) => {
    setShopLoading(true);
    try {
      const profile = await ensureUserProfile(
        firebaseUser.uid,
        firebaseUser.email ?? "",
        firebaseUser.displayName ?? undefined
      );
      setUserProfile(profile);

      const primaryShop = await getPrimaryShopForUser(firebaseUser.uid);
      setShop(primaryShop);

      if (primaryShop) {
        const syncedMember = await syncLegacyOwnerMembership({
          shop: primaryShop,
          uid: firebaseUser.uid,
          email: firebaseUser.email ?? "",
          displayName: firebaseUser.displayName ?? undefined,
        });
        setMember(
          syncedMember ??
            (await getShopMember(
              primaryShop.id,
              firebaseUser.uid,
              primaryShop
            ))
        );
      } else {
        setMember(null);
      }
    } catch (err) {
      console.error("Failed to load user shop:", err);
      setShop(null);
      setMember(null);
    } finally {
      setShopLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);

      if (firebaseUser) {
        await loadUserAndShop(firebaseUser);
      } else {
        setUserProfile(null);
        setShop(null);
        setMember(null);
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

  const signIn = useCallback(async (email: string, password: string) => {
    const firebaseAuth = getFirebaseAuth();
    await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
  }, []);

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
      const credential = await createUserWithEmailAndPassword(
        firebaseAuth,
        email.trim(),
        password
      );
      const trimmedName = displayName?.trim();
      if (trimmedName) {
        await updateProfile(credential.user, { displayName: trimmedName });
      }
      await ensureUserProfile(
        credential.user.uid,
        credential.user.email ?? email.trim(),
        trimmedName
      );
    },
    []
  );

  const signOut = useCallback(async () => {
    const firebaseAuth = getFirebaseAuth();
    await firebaseSignOut(firebaseAuth);
    setShop(null);
    setMember(null);
    setUserProfile(null);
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
      return updated;
    },
    [shop]
  );

  const refreshShop = useCallback(async () => {
    if (!user) return;
    await loadUserAndShop(user);
  }, [user, loadUserAndShop]);

  const role: MemberRole | null = member?.role ?? userProfile?.role ?? null;
  const isSuperAdmin = role === "super_admin";
  const canManageTeam = checkCanManageTeam(member, shop, user?.uid);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      userProfile,
      shop,
      member,
      role,
      isSuperAdmin,
      canManageTeam,
      authLoading,
      shopLoading,
      isConfigured: isFirebaseConfigured,
      signIn,
      signUp,
      signOut,
      createShop,
      joinShopWithInvite,
      updateShop,
      refreshShop,
    }),
    [
      user,
      userProfile,
      shop,
      member,
      role,
      isSuperAdmin,
      canManageTeam,
      authLoading,
      shopLoading,
      signIn,
      signUp,
      signOut,
      createShop,
      joinShopWithInvite,
      updateShop,
      refreshShop,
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
