import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  type Analytics,
} from "firebase/analytics";
import {
  deleteApp,
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
} from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut as firebaseSignOut,
  updateProfile,
  type Auth,
} from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import {
  getFirestore as getLiteFirestore,
  type Firestore as LiteFirestore,
} from "firebase/firestore/lite";

const isPlaceholder = (value: string) =>
  !value || value.startsWith("your_") || value.includes("your_project_id");

const measurementId = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ?? "";

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
  ...(!isPlaceholder(measurementId) ? { measurementId } : {}),
};

export const isFirebaseConfigured = Boolean(
  !isPlaceholder(firebaseConfig.apiKey) &&
    !isPlaceholder(firebaseConfig.authDomain) &&
    !isPlaceholder(firebaseConfig.projectId) &&
    !isPlaceholder(firebaseConfig.appId)
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let dbLite: LiteFirestore | null = null;
let analytics: Analytics | null = null;
let analyticsPromise: Promise<Analytics | null> | null = null;

export function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (typeof window === "undefined" || !app || !firebaseConfig.measurementId) {
    return Promise.resolve(null);
  }
  if (analytics) {
    return Promise.resolve(analytics);
  }
  if (!analyticsPromise) {
    const firebaseApp = app;
    analyticsPromise = isAnalyticsSupported()
      .then((supported) => {
        if (!supported) return null;
        analytics = getAnalytics(firebaseApp);
        return analytics;
      })
      .catch(() => null);
  }
  return analyticsPromise;
}

function initFirestore(firebaseApp: FirebaseApp): Firestore {
  try {
    return initializeFirestore(firebaseApp, {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    try {
      return initializeFirestore(firebaseApp, {
        experimentalForceLongPolling: true,
      });
    } catch {
      return getFirestore(firebaseApp);
    }
  }
}

if (typeof window !== "undefined" && isFirebaseConfigured) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = initFirestore(app);
  void getFirebaseAnalytics();
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    throw new Error(
      "Firebase Auth is not initialized. Check your NEXT_PUBLIC_FIREBASE_* environment variables."
    );
  }
  return auth;
}

export function getFirebaseDb(): Firestore {
  if (!db) {
    throw new Error(
      "Firestore is not initialized. Check your NEXT_PUBLIC_FIREBASE_* environment variables."
    );
  }
  return db;
}

export function getFirebaseDbLite(): LiteFirestore {
  if (!app) {
    throw new Error(
      "Firebase is not initialized. Check your NEXT_PUBLIC_FIREBASE_* environment variables."
    );
  }
  if (!dbLite) {
    dbLite = getLiteFirestore(app);
  }
  return dbLite;
}

export const SECONDARY_ADMIN_APP_NAME = "SecondaryAdminCreator";

/**
 * Creates a Firebase Auth user on an isolated secondary FirebaseApp instance so
 * the currently signed-in primary owner/super_admin session is never interrupted.
 */
export async function createSecondaryAuthUser(params: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<{ uid: string; email: string; displayName?: string }> {
  if (!isFirebaseConfigured) {
    throw new Error("Firebase is not configured.");
  }

  const existing = getApps().find(
    (item) => item.name === SECONDARY_ADMIN_APP_NAME
  );
  const secondaryApp =
    existing ?? initializeApp(firebaseConfig, SECONDARY_ADMIN_APP_NAME);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const trimmedEmail = params.email.trim();
    const trimmedName = params.displayName?.trim();

    const credential = await createUserWithEmailAndPassword(
      secondaryAuth,
      trimmedEmail,
      params.password
    );

    if (trimmedName) {
      await updateProfile(credential.user, { displayName: trimmedName });
    }

    const result = {
      uid: credential.user.uid,
      email: credential.user.email ?? trimmedEmail,
      ...(trimmedName ? { displayName: trimmedName } : {}),
    };

    await firebaseSignOut(secondaryAuth);
    return result;
  } finally {
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}

export { app, auth, db, analytics };
