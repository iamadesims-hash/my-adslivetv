import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  documentId,
} from "firebase/firestore";
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from "./firebase";

export interface SyncedAdReceiptInput {
  slotId: string;
  network: "ADSENSE" | "GAM" | "HYBRID";
  format:
    | "DISPLAY"
    | "IN_FEED"
    | "IN_ARTICLE"
    | "MULTIPLEX"
    | "ANCHOR"
    | "REWARDED"
    | "VIDEO_PREROLL"
    | "INTERSTITIAL";
  eventType: "IMPRESSION" | "VIEWABLE" | "CLICK" | "REWARDED_COMPLETE";
  userShareNgn: number;
  coinsEarned: number;
  receiptRef: string;
}

export interface SyncedAdReceiptRecord extends SyncedAdReceiptInput {
  id: string;
  ownerId: string;
  createdAt?: unknown;
}

export interface FirebaseContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  firestoreConnected: boolean;
  authError: string | null;
  syncedReceipts: SyncedAdReceiptRecord[];
  signInWithGoogle: () => Promise<User | null>;
  signOutFirebase: () => Promise<void>;
  syncAdReceiptToFirestore: (receipt: SyncedAdReceiptInput) => Promise<void>;
  mirrorAdConfigToFirestore: (config: {
    configId?: string;
    adsenseEnabled: boolean;
    adsensePublisherId: string;
    autoAdsEnabled: boolean;
    gamEnabled: boolean;
    gamNetworkCode: string;
    anchorAdsEnabled: boolean;
    vignetteAdsEnabled: boolean;
    rewardedAdsEnabled: boolean;
    usdToNgnRate: number;
    userRevenueSharePct: number;
  }) => Promise<void>;
  refreshSyncedReceipts: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function sanitizeId(raw: string, maxLen = 64): string {
  return String(raw || "unknown")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, maxLen) || "unknown";
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firestoreConnected, setFirestoreConnected] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncedReceipts, setSyncedReceipts] = useState<SyncedAdReceiptRecord[]>([]);

  const ensureUserDocs = useCallback(async (user: User) => {
    const uid = sanitizeId(user.uid, 128);
    const userPath = `users/${uid}`;
    const privatePath = `users/${uid}/private/info`;
    const displayName = String(user.displayName || "AdSLiveTv Member").slice(0, 80);
    const photoURL = String(user.photoURL || "").slice(0, 512);

    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (!snap.exists()) {
        await setDoc(doc(db, "users", uid), {
          ownerId: uid,
          displayName,
          ...(photoURL ? { photoURL } : {}),
          role: "USER",
          adImpressionsCount: 0,
          adClicksCount: 0,
          adEarningsTotalNgn: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (user.email) {
        const privSnap = await getDoc(doc(db, "users", uid, "private", "info"));
        if (!privSnap.exists()) {
          await setDoc(doc(db, "users", uid, "private", "info"), {
            ownerId: uid,
            email: String(user.email).slice(0, 160),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      // Surface cleanly through console without crashing the entire app on startup
      try {
        handleFirestoreError(err, OperationType.WRITE, `${userPath} | ${privatePath}`);
      } catch {
        // Logged by handleFirestoreError
      }
    }
  }, []);

  const refreshSyncedReceipts = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid || !auth.currentUser?.emailVerified) {
      setSyncedReceipts([]);
      return;
    }
    const path = `users/${uid}/adEvents`;
    try {
      const q = query(
        collection(db, path),
        where("ownerId", "==", uid),
        orderBy("createdAt", "desc"),
        orderBy(documentId(), "desc"),
        limit(20)
      );
      const snap = await getDocs(q);
      const rows: SyncedAdReceiptRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SyncedAdReceiptRecord, "id">),
      }));
      setSyncedReceipts(rows);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Non-fatal UI fetch fallback
      }
    }
  }, []);

  useEffect(() => {
    void testConnection().then((ok) => setFirestoreConnected(ok));
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        void ensureUserDocs(user).then(() => refreshSyncedReceipts());
      } else {
        setSyncedReceipts([]);
      }
    });
    return unsub;
  }, [ensureUserDocs, refreshSyncedReceipts]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user && cred.user.emailVerified) {
        await ensureUserDocs(cred.user);
        await refreshSyncedReceipts();
      }
      return cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google Sign-In failed.";
      setAuthError(msg);
      return null;
    }
  }, [ensureUserDocs, refreshSyncedReceipts]);

  const signOutFirebase = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      setSyncedReceipts([]);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign out failed.");
    }
  }, []);

  const syncAdReceiptToFirestore = useCallback(
    async (receipt: SyncedAdReceiptInput) => {
      const user = auth.currentUser;
      if (!user || !user.emailVerified) return;
      const uid = sanitizeId(user.uid, 128);
      const eventId = sanitizeId(receipt.receiptRef, 64);
      const eventPath = `users/${uid}/adEvents/${eventId}`;

      const safeShare = Math.min(500, Math.max(0, Number(receipt.userShareNgn || 0)));
      const safeCoins = Math.min(500, Math.max(0, Math.round(Number(receipt.coinsEarned || 0))));

      try {
        await setDoc(doc(db, "users", uid, "adEvents", eventId), {
          ownerId: uid,
          slotId: sanitizeId(receipt.slotId, 64),
          network: receipt.network,
          format: receipt.format,
          eventType: receipt.eventType,
          userShareNgn: safeShare,
          coinsEarned: safeCoins,
          receiptRef: eventId,
          createdAt: serverTimestamp(),
        });

        const userSnap = await getDoc(doc(db, "users", uid));
        if (userSnap.exists()) {
          const prev = userSnap.data();
          const incImp =
            receipt.eventType === "IMPRESSION" ||
            receipt.eventType === "VIEWABLE" ||
            receipt.eventType === "REWARDED_COMPLETE"
              ? 1
              : 0;
          const incClick = receipt.eventType === "CLICK" ? 1 : 0;
          await updateDoc(doc(db, "users", uid), {
            adImpressionsCount: Math.min(10000000, Number(prev.adImpressionsCount || 0) + incImp),
            adClicksCount: Math.min(1000000, Number(prev.adClicksCount || 0) + incClick),
            adEarningsTotalNgn: Number(
              (Number(prev.adEarningsTotalNgn || 0) + safeShare).toFixed(2)
            ),
            updatedAt: serverTimestamp(),
          });
        }

        setSyncedReceipts((prev) =>
          [
            {
              id: eventId,
              ownerId: uid,
              ...receipt,
              userShareNgn: safeShare,
              coinsEarned: safeCoins,
            },
            ...prev,
          ].slice(0, 20)
        );
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, eventPath);
        } catch {
          // Do not disrupt playback if sync fails
        }
      }
    },
    []
  );

  const mirrorAdConfigToFirestore = useCallback(
    async (cfg: {
      configId?: string;
      adsenseEnabled: boolean;
      adsensePublisherId: string;
      autoAdsEnabled: boolean;
      gamEnabled: boolean;
      gamNetworkCode: string;
      anchorAdsEnabled: boolean;
      vignetteAdsEnabled: boolean;
      rewardedAdsEnabled: boolean;
      usdToNgnRate: number;
      userRevenueSharePct: number;
    }) => {
      const configId = sanitizeId(cfg.configId || "global", 64);
      const path = `adConfig/${configId}`;
      try {
        await setDoc(doc(db, "adConfig", configId), {
          configId,
          adsenseEnabled: Boolean(cfg.adsenseEnabled),
          adsensePublisherId: String(cfg.adsensePublisherId || "").slice(0, 64),
          autoAdsEnabled: Boolean(cfg.autoAdsEnabled),
          gamEnabled: Boolean(cfg.gamEnabled),
          gamNetworkCode: String(cfg.gamNetworkCode || "").slice(0, 32),
          anchorAdsEnabled: Boolean(cfg.anchorAdsEnabled),
          vignetteAdsEnabled: Boolean(cfg.vignetteAdsEnabled),
          rewardedAdsEnabled: Boolean(cfg.rewardedAdsEnabled),
          usdToNgnRate: Math.min(10000, Math.max(100, Number(cfg.usdToNgnRate || 1580))),
          userRevenueSharePct: Math.min(95, Math.max(0, Number(cfg.userRevenueSharePct || 35))),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    []
  );

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        firebaseUser,
        firestoreConnected,
        authError,
        syncedReceipts,
        signInWithGoogle,
        signOutFirebase,
        syncAdReceiptToFirestore,
        mirrorAdConfigToFirestore,
        refreshSyncedReceipts,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error("useFirebase must be used inside <FirebaseProvider>.");
  }
  return ctx;
}
