import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ARMOR_VESTS,
  ArmorVestId,
  HELMETS,
  HelmetId,
  OUTFITS,
  OutfitId,
  SKINS,
  SkinId,
} from '../shared/catalog';
import { DEFAULT_AVATAR_ID, sanitizeAvatarId, sanitizeCustomAvatar } from '../shared/avatars';
import {
  OperationType,
  auth,
  db,
  facebookProvider,
  googleProvider,
  handleFirestoreError,
  tiktokProvider,
} from '../firebase';

export interface UserProfileDoc {
  uid: string;
  playerName: string;
  nameConfirmed: boolean;
  avatarId: string;
  customAvatarData: string;
  coins: number;
  xp: number;
  kills: number;
  assists: number;
  wins: number;
  matches: number;
  equippedOutfitId: OutfitId;
  equippedHelmetId: HelmetId;
  equippedArmorId: ArmorVestId;
  equippedWeaponSkinId: SkinId;
  equippedGrenadeSkinId: SkinId;
  equippedSmokeSkinId: SkinId;
  equippedMolotovSkinId: SkinId;
}

export type EquippedSlotField =
  | 'equippedOutfitId'
  | 'equippedHelmetId'
  | 'equippedArmorId'
  | 'equippedWeaponSkinId'
  | 'equippedGrenadeSkinId'
  | 'equippedSmokeSkinId'
  | 'equippedMolotovSkinId';

export type InventoryItemType = 'outfit' | 'helmet' | 'armor' | 'skin';

interface FirebaseAuthContextValue {
  user: User | null;
  authLoading: boolean;
  profile: UserProfileDoc | null;
  profileLoading: boolean;
  ownedIds: Set<string>;
  authError: string | null;
  clearAuthError: () => void;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithFacebook: () => Promise<void>;
  signInWithTikTok: () => Promise<void>;
  logout: () => Promise<void>;
  updatePlayerName: (name: string, markConfirmed?: boolean) => Promise<void>;
  updateIdentity: (
    name: string,
    avatarId: string,
    customAvatarData: string,
    markConfirmed?: boolean,
  ) => Promise<void>;
  equipCosmetic: (field: EquippedSlotField, itemId: string) => Promise<void>;
  purchaseItem: (
    itemType: InventoryItemType,
    itemId: string,
    price: number,
    equipField: EquippedSlotField,
  ) => Promise<boolean>;
  spendCoins: (amount: number) => Promise<boolean>;
  unlockItemInInventory: (itemType: InventoryItemType, itemId: string) => Promise<void>;
  grantMatchRewards: (deltas: {
    coinsDelta: number;
    xpDelta: number;
    killsDelta: number;
    assistsDelta?: number;
    winsDelta: number;
    matchesDelta: number;
  }) => Promise<void>;
}

const STARTER_FREE_IDS = new Set<string>([
  ...OUTFITS.filter((o) => o.price === 0 && !o.unlockHintAr).map((o) => o.id),
  ...HELMETS.filter((h) => h.price === 0).map((h) => h.id),
  ...ARMOR_VESTS.filter((a) => a.price === 0).map((a) => a.id),
  ...SKINS.filter((s) => s.price === 0).map((s) => s.id),
]);

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || '').replace(/[<>]/g, '').trim().slice(0, 24);
  if (cleaned.length >= 2) return cleaned;
  return 'مقاتل الساحة';
}

function mapAuthErrorToArabic(err: unknown, providerLabel: string): string {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('popup-closed-by-user') || message.includes('cancelled-popup-request')) {
    return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
  }
  if (message.includes('popup-blocked')) {
    return 'المتصفح حظر نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة ثم حاول مجدداً.';
  }
  if (message.includes('operation-not-allowed') || message.includes('provider-already-linked')) {
    return `تسجيل الدخول عبر ${providerLabel} غير مفعّل بعد في إعدادات مشروع Firebase Console.`;
  }
  if (message.includes('account-exists-with-different-credential')) {
    return 'هذا البريد مسجل بطريقة دخول أخرى. استخدم الطريقة السابقة أو البريد وكلمة المرور.';
  }
  if (message.includes('email-already-in-use')) {
    return 'هذا البريد الإلكتروني مستخدم بالفعل. يمكنك تسجيل الدخول مباشرة.';
  }
  if (message.includes('invalid-email')) {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  if (message.includes('weak-password')) {
    return 'كلمة المرور ضعيفة جداً — استخدم 6 أحرف على الأقل.';
  }
  if (
    message.includes('invalid-credential') ||
    message.includes('wrong-password') ||
    message.includes('user-not-found')
  ) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (message.includes('too-many-requests')) {
    return 'محاولات كثيرة متتالية. يرجى الانتظار لحظات والمحاولة مجدداً.';
  }
  if (message.includes('unauthorized-domain')) {
    return `النطاق الحالي غير مضاف في Authorized Domains لمزود ${providerLabel} في Firebase.`;
  }
  return `تعذر تسجيل الدخول عبر ${providerLabel}. تأكد من البيانات أو حاول بطريقة أخرى.`;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export const FirebaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [dbOwnedIds, setDbOwnedIds] = useState<Set<string>>(() => new Set());
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingSignupNameRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (!nextUser) {
        setProfile(null);
        setDbOwnedIds(new Set());
        setProfileLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setProfileLoading(true);
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    const privateRef = doc(db, 'users', user.uid, 'private', 'account');

    const ensureProfile = async () => {
      try {
        const snap = await getDocFromServer(userRef);
        if (!snap.exists() && !cancelled) {
          const initialName = sanitizeDisplayName(pendingSignupNameRef.current || user.displayName);
          pendingSignupNameRef.current = null;
          const batch = writeBatch(db);
          batch.set(userRef, {
            uid: user.uid,
            playerName: initialName,
            nameConfirmed: false,
            avatarId: DEFAULT_AVATAR_ID,
            customAvatarData: '',
            coins: 600,
            xp: 0,
            kills: 0,
            assists: 0,
            wins: 0,
            matches: 0,
            equippedOutfitId: 'desert_phantom',
            equippedHelmetId: 'helmet_starter_cap',
            equippedArmorId: 'armor_starter_light',
            equippedWeaponSkinId: 'skin_weapon_default',
            equippedGrenadeSkinId: 'skin_grenade_default',
            equippedSmokeSkinId: 'skin_smoke_default',
            equippedMolotovSkinId: 'skin_molotov_default',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(privateRef, {
            uid: user.uid,
            email: user.email || `${user.uid}@saha.local`,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } else if (snap.exists() && !cancelled) {
          const existing = snap.data();
          if (
            existing.avatarId === undefined ||
            existing.customAvatarData === undefined ||
            existing.assists === undefined
          ) {
            await updateDoc(userRef, {
              avatarId: sanitizeAvatarId(existing.avatarId),
              customAvatarData: sanitizeCustomAvatar(existing.customAvatarData),
              assists: Number(existing.assists) || 0,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          handleFirestoreError(err, OperationType.WRITE, userPath);
        }
      }
    };

    void ensureProfile();

    const unsubProfile = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setProfile({
            uid: String(d.uid || user.uid),
            playerName: sanitizeDisplayName(d.playerName),
            nameConfirmed: Boolean(d.nameConfirmed),
            avatarId: sanitizeAvatarId(d.avatarId),
            customAvatarData: sanitizeCustomAvatar(d.customAvatarData),
            coins: Number(d.coins) || 0,
            xp: Number(d.xp) || 0,
            kills: Number(d.kills) || 0,
            assists: Number(d.assists) || 0,
            wins: Number(d.wins) || 0,
            matches: Number(d.matches) || 0,
            equippedOutfitId: String(d.equippedOutfitId || 'desert_phantom'),
            equippedHelmetId: String(d.equippedHelmetId || 'helmet_starter_cap'),
            equippedArmorId: String(d.equippedArmorId || 'armor_starter_light'),
            equippedWeaponSkinId: String(d.equippedWeaponSkinId || 'skin_weapon_default'),
            equippedGrenadeSkinId: String(d.equippedGrenadeSkinId || 'skin_grenade_default'),
            equippedSmokeSkinId: String(d.equippedSmokeSkinId || 'skin_smoke_default'),
            equippedMolotovSkinId: String(d.equippedMolotovSkinId || 'skin_molotov_default'),
          });
          setProfileLoading(false);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, userPath);
      },
    );

    const invPath = `users/${user.uid}/inventory`;
    const invQuery = query(collection(db, 'users', user.uid, 'inventory'), where('ownerId', '==', user.uid));
    const unsubInventory = onSnapshot(
      invQuery,
      (snapshot) => {
        const nextSet = new Set<string>();
        snapshot.forEach((docSnap) => {
          nextSet.add(docSnap.id);
        });
        setDbOwnedIds(nextSet);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, invPath);
      },
    );

    return () => {
      cancelled = true;
      unsubProfile();
      unsubInventory();
    };
  }, [user]);

  const ownedIds = useMemo(() => {
    const merged = new Set<string>(STARTER_FREE_IDS);
    dbOwnedIds.forEach((id) => merged.add(id));
    return merged;
  }, [dbOwnedIds]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signUpWithEmail = useCallback(async (name: string, email: string, password: string) => {
    setAuthError(null);
    const cleanName = sanitizeDisplayName(name);
    if (name.trim().length < 2) {
      setAuthError('يرجى إدخال اسم من حرفين على الأقل.');
      return;
    }
    if (!email.trim().includes('@')) {
      setAuthError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (password.length < 6) {
      setAuthError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return;
    }
    pendingSignupNameRef.current = cleanName;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    } catch (err) {
      pendingSignupNameRef.current = null;
      setAuthError(mapAuthErrorToArabic(err, 'البريد الإلكتروني'));
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    if (!email.trim().includes('@') || !password) {
      setAuthError('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setAuthError(mapAuthErrorToArabic(err, 'البريد الإلكتروني'));
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapAuthErrorToArabic(err, 'Google / Gmail'));
    }
  }, []);

  const signInWithFacebook = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, facebookProvider);
    } catch (err) {
      setAuthError(mapAuthErrorToArabic(err, 'Facebook'));
    }
  }, []);

  const signInWithTikTok = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, tiktokProvider);
    } catch (err) {
      setAuthError(mapAuthErrorToArabic(err, 'TikTok'));
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const updateIdentity = useCallback(
    async (
      name: string,
      avatarId: string,
      customAvatarData: string,
      markConfirmed = true,
    ) => {
      if (!user) return;
      const cleanName = sanitizeDisplayName(name);
      const cleanAvatarId = sanitizeAvatarId(avatarId);
      const cleanCustomData = sanitizeCustomAvatar(customAvatarData);
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          playerName: cleanName,
          nameConfirmed: markConfirmed,
          avatarId: cleanAvatarId,
          customAvatarData: cleanCustomData,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user],
  );

  const updatePlayerName = useCallback(
    async (name: string, markConfirmed = true) => {
      await updateIdentity(
        name,
        profile?.avatarId || DEFAULT_AVATAR_ID,
        profile?.customAvatarData || '',
        markConfirmed,
      );
    },
    [profile?.avatarId, profile?.customAvatarData, updateIdentity],
  );

  const equipCosmetic = useCallback(
    async (field: EquippedSlotField, itemId: string) => {
      if (!user) return;
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          [field]: itemId,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user],
  );

  const spendCoins = useCallback(
    async (amount: number): Promise<boolean> => {
      if (!user || !profile || amount <= 0) return false;
      if (profile.coins < amount) return false;
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          coins: profile.coins - amount,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, profile],
  );

  const purchaseItem = useCallback(
    async (
      itemType: InventoryItemType,
      itemId: string,
      price: number,
      equipField: EquippedSlotField,
    ): Promise<boolean> => {
      if (!user || !profile) return false;
      if (ownedIds.has(itemId)) {
        await equipCosmetic(equipField, itemId);
        return true;
      }
      if (price <= 0) {
        const invPath = `users/${user.uid}/inventory/${itemId}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'inventory', itemId), {
            ownerId: user.uid,
            itemId,
            itemType,
            acquiredAt: serverTimestamp(),
          });
          await equipCosmetic(equipField, itemId);
          return true;
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, invPath);
        }
      }
      if (profile.coins < price) return false;

      const userPath = `users/${user.uid}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', user.uid), {
          coins: profile.coins - price,
          [equipField]: itemId,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', user.uid, 'inventory', itemId), {
          ownerId: user.uid,
          itemId,
          itemType,
          acquiredAt: serverTimestamp(),
        });
        await batch.commit();
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userPath);
      }
    },
    [user, profile, ownedIds, equipCosmetic],
  );

  const unlockItemInInventory = useCallback(
    async (itemType: InventoryItemType, itemId: string) => {
      if (!user || ownedIds.has(itemId)) return;
      const invPath = `users/${user.uid}/inventory/${itemId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'inventory', itemId), {
          ownerId: user.uid,
          itemId,
          itemType,
          acquiredAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, invPath);
      }
    },
    [user, ownedIds],
  );

  const grantMatchRewards = useCallback(
    async (deltas: {
      coinsDelta: number;
      xpDelta: number;
      killsDelta: number;
      assistsDelta?: number;
      winsDelta: number;
      matchesDelta: number;
    }) => {
      if (!user || !profile) return;
      const cDelta = Math.max(0, Math.min(2500, Math.round(deltas.coinsDelta)));
      const xDelta = Math.max(0, Math.min(2500, Math.round(deltas.xpDelta)));
      const kDelta = Math.max(0, Math.min(200, Math.round(deltas.killsDelta)));
      const aDelta = Math.max(0, Math.min(200, Math.round(deltas.assistsDelta || 0)));
      const wDelta = Math.max(0, Math.min(1, Math.round(deltas.winsDelta)));
      const mDelta = Math.max(0, Math.min(1, Math.round(deltas.matchesDelta)));

      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          coins: Math.min(10000000, profile.coins + cDelta),
          xp: Math.min(10000000, profile.xp + xDelta),
          kills: Math.min(1000000, profile.kills + kDelta),
          assists: Math.min(1000000, profile.assists + aDelta),
          wins: Math.min(1000000, profile.wins + wDelta),
          matches: Math.min(1000000, profile.matches + mDelta),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, profile],
  );

  return (
    <FirebaseAuthContext.Provider
      value={{
        user,
        authLoading,
        profile,
        profileLoading,
        ownedIds,
        authError,
        clearAuthError,
        signUpWithEmail,
        signInWithEmail,
        signInWithGoogle,
        signInWithFacebook,
        signInWithTikTok,
        logout,
        updatePlayerName,
        updateIdentity,
        equipCosmetic,
        purchaseItem,
        spendCoins,
        unlockItemInInventory,
        grantMatchRewards,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
};

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseAuthProvider');
  }
  return ctx;
}
