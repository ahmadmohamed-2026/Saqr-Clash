import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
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
import { isFileOrElectronRuntime } from '../shared/runtimeEnv';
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
  isOfflineSession: boolean;
  isPhoneSession: boolean;
  phoneAccountLabel: string;
  authLoading: boolean;
  profile: UserProfileDoc | null;
  profileLoading: boolean;
  ownedIds: Set<string>;
  authError: string | null;
  phoneOtpSent: boolean;
  phoneOtpTarget: string;
  clearAuthError: () => void;
  enterOfflineMode: (initialName?: string, markConfirmed?: boolean) => void;
  registerWithPhoneDirect: (name: string, phoneE164: string, password: string) => Promise<boolean>;
  loginWithPhoneDirect: (phoneE164: string, password: string) => Promise<boolean>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendPhoneOtp: (phoneE164: string, recaptchaContainer: HTMLElement | string, initialName?: string) => Promise<boolean>;
  verifyPhoneOtp: (otpCode: string) => Promise<boolean>;
  resetPhoneOtp: () => void;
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

const OFFLINE_PROFILE_KEY = 'alsaha_offline_profile_v1';
const OFFLINE_INV_KEY = 'alsaha_offline_inv_v1';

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

function createDefaultOfflineProfile(initialName?: string, markConfirmed = false): UserProfileDoc {
  return {
    uid: 'offline_local_player',
    playerName: sanitizeDisplayName(initialName || 'مقاتل الساحة'),
    nameConfirmed: markConfirmed,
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
  };
}

function loadOfflineProfile(): UserProfileDoc | null {
  try {
    const raw = window.localStorage.getItem(OFFLINE_PROFILE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<UserProfileDoc>;
    return {
      uid: 'offline_local_player',
      playerName: sanitizeDisplayName(d.playerName),
      nameConfirmed: Boolean(d.nameConfirmed),
      avatarId: sanitizeAvatarId(d.avatarId),
      customAvatarData: sanitizeCustomAvatar(d.customAvatarData),
      coins: typeof d.coins === 'number' ? d.coins : 600,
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
    };
  } catch {
    return null;
  }
}

function saveOfflineProfile(next: UserProfileDoc) {
  try {
    window.localStorage.setItem(OFFLINE_PROFILE_KEY, JSON.stringify(next));
  } catch {
    // Ignore localStorage quota issues
  }
}

function loadOfflineInventory(): Set<string> {
  try {
    const raw = window.localStorage.getItem(OFFLINE_INV_KEY);
    if (!raw) return new Set<string>();
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return new Set<string>(arr.map((x) => String(x)));
    }
    return new Set<string>();
  } catch {
    return new Set<string>();
  }
}

function saveOfflineInventory(ids: Set<string>) {
  try {
    window.localStorage.setItem(OFFLINE_INV_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage issues
  }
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
  if (message.includes('invalid-phone-number') || message.includes('missing-phone-number')) {
    return 'رقم الموبايل غير صحيح. اختر رمز الدولة وأدخل الرقم بشكل صحيح.';
  }
  if (message.includes('invalid-verification-code')) {
    return 'كود التحقق غير صحيح. تأكد من الأرقام وحاول مجدداً.';
  }
  if (message.includes('code-expired')) {
    return 'انتهت صلاحية الكود. أعد إرسال كود تحقق جديد.';
  }
  if (message.includes('captcha-check-failed') || message.includes('missing-recaptcha-token')) {
    return 'تعذر إتمام التحقق الأمني (reCAPTCHA). حاول مجدداً.';
  }
  if (message.includes('quota-exceeded')) {
    return 'تم استنفاد حد رسائل SMS اليومي — يمكنك التسجيل فوراً عبر Gmail / Google.';
  }
  if (message.includes('too-many-requests')) {
    return 'محاولات كثيرة متتالية. يرجى الانتظار لحظات والمحاولة مجدداً.';
  }
  if (message.includes('unauthorized-domain')) {
    return `التشغيل محلياً عبر file:// أو نطاق غير مصرح. استخدم زر «العب أوفلاين (وضع محلي)» بالأسفل.`;
  }
  if (message.includes('network-request-failed')) {
    return 'لا يوجد اتصال بالإنترنت حالياً. يمكنك اللعب فوراً بالضغط على «العب أوفلاين».';
  }
  return `تعذر تسجيل الدخول عبر ${providerLabel}. تأكد من البيانات أو العب أوفلاين.`;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export const FirebaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isOfflineSession, setIsOfflineSession] = useState<boolean>(false);
  const [phoneToken, setPhoneToken] = useState<string | null>(null);
  const [phoneAccountLabel, setPhoneAccountLabel] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(() => !isFileOrElectronRuntime());
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [dbOwnedIds, setDbOwnedIds] = useState<Set<string>>(() => new Set());
  const [authError, setAuthError] = useState<string | null>(null);
  const [phoneOtpSent, setPhoneOtpSent] = useState<boolean>(false);
  const [phoneOtpTarget, setPhoneOtpTarget] = useState<string>('');
  const pendingSignupNameRef = useRef<string | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);
  const phoneTokenRef = useRef<string | null>(null);
  phoneTokenRef.current = phoneToken;

  const enterOfflineMode = useCallback((initialName?: string, markConfirmed = false) => {
    setAuthError(null);
    const saved = loadOfflineProfile();
    const nextProfile = saved
      ? {
          ...saved,
          playerName: initialName ? sanitizeDisplayName(initialName) : saved.playerName,
          nameConfirmed: markConfirmed ? true : saved.nameConfirmed,
        }
      : createDefaultOfflineProfile(initialName, markConfirmed);
    saveOfflineProfile(nextProfile);
    setUser(null);
    setPhoneToken(null);
    setPhoneAccountLabel('');
    setIsOfflineSession(true);
    setAuthLoading(false);
    setProfileLoading(false);
    setProfile(nextProfile);
    setDbOwnedIds(loadOfflineInventory());
  }, []);

  useEffect(() => {
    if (isFileOrElectronRuntime()) {
      setAuthLoading(false);
      return;
    }

    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        setAuthLoading(false);
      }
    }, 2200);

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      settled = true;
      window.clearTimeout(timeoutId);
      setUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        setIsOfflineSession(false);
        setPhoneToken(null);
        setPhoneAccountLabel('');
      } else {
        setProfile((prev) => (isOfflineSession || phoneTokenRef.current ? prev : null));
        setProfileLoading(false);
      }
    });
    return () => {
      window.clearTimeout(timeoutId);
      unsub();
    };
  }, [isOfflineSession]);

  useEffect(() => {
    if (!user || isOfflineSession || phoneToken) return;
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
            email: user.email || user.phoneNumber || `${user.uid}@saha.local`,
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
          console.warn('Firestore ensureProfile fallback:', err);
          setProfileLoading(false);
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
        setProfileLoading(false);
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
  }, [user, isOfflineSession]);

  const ownedIds = useMemo(() => {
    const merged = new Set<string>(STARTER_FREE_IDS);
    dbOwnedIds.forEach((id) => merged.add(id));
    return merged;
  }, [dbOwnedIds]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const registerWithPhoneDirect = useCallback(
    async (name: string, phoneE164: string, password: string): Promise<boolean> => {
      setAuthError(null);
      const cleanName = name.replace(/[<>]/g, '').trim().slice(0, 24);
      const cleanPhone = phoneE164.replace(/[\s()-]/g, '').trim();
      if (cleanName.length < 2) {
        setAuthError('يرجى إدخال الاسم في الساحة (حرفين على الأقل).');
        return false;
      }
      if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) {
        setAuthError('يرجى إدخال رقم تليفون صحيح مع رمز الدولة (مثال: +201012345678).');
        return false;
      }
      if (password.length < 6) {
        setAuthError('كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.');
        return false;
      }
      if (isFileOrElectronRuntime() && !window.location.host) {
        setAuthError('التشغيل من ملف محلي بدون سيرفر — اضغط على زر وضع الأوفلاين بالأسفل للعب ضد البوتات.');
        return false;
      }
      try {
        const res = await fetch('/api/auth/phone/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: cleanName, phone: cleanPhone, password }),
        });
        const data = (await res.json()) as {
          error?: string;
          token?: string;
          phone?: string;
          profile?: UserProfileDoc;
          ownedIds?: string[];
        };
        if (!res.ok || !data.token || !data.profile) {
          setAuthError(data.error || 'تعذر إنشاء الحساب برقم التليفون.');
          return false;
        }
        setUser(null);
        setIsOfflineSession(false);
        setPhoneToken(data.token);
        setPhoneAccountLabel(data.phone || cleanPhone);
        setProfile(data.profile);
        setDbOwnedIds(new Set(Array.isArray(data.ownedIds) ? data.ownedIds : []));
        setProfileLoading(false);
        setAuthLoading(false);
        return true;
      } catch {
        setAuthError('تعذر الاتصال بسيرفر التسجيل. تأكد من الإنترنت أو جرب زر الأوفلاين الصغير بالأسفل.');
        return false;
      }
    },
    [],
  );

  const loginWithPhoneDirect = useCallback(
    async (phoneE164: string, password: string): Promise<boolean> => {
      setAuthError(null);
      const cleanPhone = phoneE164.replace(/[\s()-]/g, '').trim();
      if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) {
        setAuthError('يرجى إدخال رقم تليفون صحيح مع رمز الدولة.');
        return false;
      }
      if (!password) {
        setAuthError('يرجى إدخال كلمة المرور.');
        return false;
      }
      if (isFileOrElectronRuntime() && !window.location.host) {
        setAuthError('التشغيل من ملف محلي بدون سيرفر — اضغط على زر وضع الأوفلاين بالأسفل للعب ضد البوتات.');
        return false;
      }
      try {
        const res = await fetch('/api/auth/phone/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: cleanPhone, password }),
        });
        const data = (await res.json()) as {
          error?: string;
          token?: string;
          phone?: string;
          profile?: UserProfileDoc;
          ownedIds?: string[];
        };
        if (!res.ok || !data.token || !data.profile) {
          setAuthError(data.error || 'رقم التليفون أو كلمة المرور غير صحيحة.');
          return false;
        }
        setUser(null);
        setIsOfflineSession(false);
        setPhoneToken(data.token);
        setPhoneAccountLabel(data.phone || cleanPhone);
        setProfile(data.profile);
        setDbOwnedIds(new Set(Array.isArray(data.ownedIds) ? data.ownedIds : []));
        setProfileLoading(false);
        setAuthLoading(false);
        return true;
      } catch {
        setAuthError('تعذر الاتصال بسيرفر الدخول. تأكد من الإنترنت أو جرب زر الأوفلاين الصغير بالأسفل.');
        return false;
      }
    },
    [],
  );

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

  const resetPhoneOtp = useCallback(() => {
    setAuthError(null);
    setPhoneOtpSent(false);
    setPhoneOtpTarget('');
    phoneConfirmationRef.current = null;
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore cleanup failure on detached container
      }
      recaptchaVerifierRef.current = null;
    }
  }, []);

  const sendPhoneOtp = useCallback(
    async (phoneE164: string, recaptchaContainer: HTMLElement | string, initialName?: string): Promise<boolean> => {
      setAuthError(null);
      const cleanPhone = phoneE164.replace(/[\s()-]/g, '').trim();
      if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) {
        setAuthError('يرجى إدخال رقم موبايل صحيح مع رمز الدولة (مثال: +201012345678).');
        return false;
      }

      if (initialName && initialName.trim().length >= 2) {
        pendingSignupNameRef.current = sanitizeDisplayName(initialName);
      }

      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // Ignore stale verifier cleanup
        }
        recaptchaVerifierRef.current = null;
      }

      try {
        const verifier = new RecaptchaVerifier(auth, recaptchaContainer, {
          size: 'invisible',
        });
        recaptchaVerifierRef.current = verifier;
        const confirmation = await signInWithPhoneNumber(auth, cleanPhone, verifier);
        phoneConfirmationRef.current = confirmation;
        setPhoneOtpTarget(cleanPhone);
        setPhoneOtpSent(true);
        return true;
      } catch (err) {
        pendingSignupNameRef.current = null;
        if (recaptchaVerifierRef.current) {
          try {
            recaptchaVerifierRef.current.clear();
          } catch {
            // Ignore cleanup failure
          }
          recaptchaVerifierRef.current = null;
        }
        setAuthError(mapAuthErrorToArabic(err, 'رقم الموبايل'));
        return false;
      }
    },
    [],
  );

  const verifyPhoneOtp = useCallback(async (otpCode: string): Promise<boolean> => {
    setAuthError(null);
    const cleanCode = otpCode.replace(/\s+/g, '').trim();
    if (!/^\d{4,8}$/.test(cleanCode)) {
      setAuthError('أدخل كود التحقق المكون من 6 أرقام.');
      return false;
    }
    const confirmation = phoneConfirmationRef.current;
    if (!confirmation) {
      setAuthError('انتهت جلسة التحقق. أعد إرسال الكود أولاً.');
      setPhoneOtpSent(false);
      return false;
    }

    try {
      const cred = await confirmation.confirm(cleanCode);
      if (pendingSignupNameRef.current) {
        await updateProfile(cred.user, { displayName: pendingSignupNameRef.current }).catch(() => {});
      }
      resetPhoneOtp();
      return true;
    } catch (err) {
      setAuthError(mapAuthErrorToArabic(err, 'رقم الموبايل'));
      return false;
    }
  }, [resetPhoneOtp]);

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
    resetPhoneOtp();
    if (phoneToken) {
      setPhoneToken(null);
      setPhoneAccountLabel('');
      setProfile(null);
      setDbOwnedIds(new Set());
      return;
    }
    if (isOfflineSession) {
      setIsOfflineSession(false);
      setProfile(null);
      return;
    }
    await signOut(auth).catch(() => {});
  }, [isOfflineSession, phoneToken, resetPhoneOtp]);

  const updateIdentity = useCallback(
    async (
      name: string,
      avatarId: string,
      customAvatarData: string,
      markConfirmed = true,
    ) => {
      const cleanName = sanitizeDisplayName(name);
      const cleanAvatarId = sanitizeAvatarId(avatarId);
      const cleanCustomData = sanitizeCustomAvatar(customAvatarData);

      if (phoneToken) {
        try {
          const res = await fetch('/api/auth/phone/identity', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({
              name: cleanName,
              avatarId: cleanAvatarId,
              customAvatarData: cleanCustomData,
              markConfirmed,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { profile?: UserProfileDoc };
            if (data.profile) setProfile(data.profile);
          }
        } catch {
          // Keep optimistic UI state on transient error
        }
        return;
      }

      if (isOfflineSession || !user) {
        setProfile((prev) => {
          const base = prev || createDefaultOfflineProfile(cleanName, markConfirmed);
          const next: UserProfileDoc = {
            ...base,
            playerName: cleanName,
            nameConfirmed: markConfirmed,
            avatarId: cleanAvatarId,
            customAvatarData: cleanCustomData,
          };
          saveOfflineProfile(next);
          return next;
        });
        return;
      }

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
    [user, isOfflineSession, phoneToken],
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
      if (phoneToken) {
        try {
          const res = await fetch('/api/auth/phone/equip', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({ field, itemId }),
          });
          if (res.ok) {
            const data = (await res.json()) as { profile?: UserProfileDoc };
            if (data.profile) setProfile(data.profile);
          }
        } catch {
          // Non-fatal
        }
        return;
      }

      if (isOfflineSession || !user) {
        setProfile((prev) => {
          if (!prev) return prev;
          const next = { ...prev, [field]: itemId };
          saveOfflineProfile(next);
          return next;
        });
        return;
      }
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
    [user, isOfflineSession, phoneToken],
  );

  const spendCoins = useCallback(
    async (amount: number): Promise<boolean> => {
      if (!profile || amount <= 0) return false;
      if (profile.coins < amount) return false;
      if (phoneToken) {
        try {
          const res = await fetch('/api/auth/phone/spend', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({ amount }),
          });
          if (!res.ok) return false;
          const data = (await res.json()) as { profile?: UserProfileDoc };
          if (data.profile) setProfile(data.profile);
          return true;
        } catch {
          return false;
        }
      }
      if (isOfflineSession || !user) {
        const next: UserProfileDoc = {
          ...profile,
          coins: profile.coins - amount,
        };
        setProfile(next);
        saveOfflineProfile(next);
        return true;
      }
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
    [user, profile, isOfflineSession, phoneToken],
  );

  const purchaseItem = useCallback(
    async (
      itemType: InventoryItemType,
      itemId: string,
      price: number,
      equipField: EquippedSlotField,
    ): Promise<boolean> => {
      if (!profile) return false;
      if (ownedIds.has(itemId)) {
        await equipCosmetic(equipField, itemId);
        return true;
      }

      if (phoneToken) {
        try {
          const res = await fetch('/api/auth/phone/purchase', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({ itemType, itemId, equipField }),
          });
          if (!res.ok) return false;
          const data = (await res.json()) as { profile?: UserProfileDoc; ownedIds?: string[] };
          if (data.profile) setProfile(data.profile);
          if (Array.isArray(data.ownedIds)) setDbOwnedIds(new Set(data.ownedIds));
          return true;
        } catch {
          return false;
        }
      }

      if (isOfflineSession || !user) {
        if (price > 0 && profile.coins < price) return false;
        const nextOwned = new Set(dbOwnedIds);
        nextOwned.add(itemId);
        setDbOwnedIds(nextOwned);
        saveOfflineInventory(nextOwned);
        const nextProfile: UserProfileDoc = {
          ...profile,
          coins: price > 0 ? profile.coins - price : profile.coins,
          [equipField]: itemId,
        };
        setProfile(nextProfile);
        saveOfflineProfile(nextProfile);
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
    [user, profile, ownedIds, dbOwnedIds, isOfflineSession, phoneToken, equipCosmetic],
  );

  const unlockItemInInventory = useCallback(
    async (itemType: InventoryItemType, itemId: string) => {
      if (ownedIds.has(itemId)) return;
      if (phoneToken) {
        try {
          const res = await fetch('/api/auth/phone/unlock', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({ itemType, itemId }),
          });
          if (res.ok) {
            const data = (await res.json()) as { ownedIds?: string[] };
            if (Array.isArray(data.ownedIds)) setDbOwnedIds(new Set(data.ownedIds));
          }
        } catch {
          // Non-fatal
        }
        return;
      }
      if (isOfflineSession || !user) {
        const nextOwned = new Set(dbOwnedIds);
        nextOwned.add(itemId);
        setDbOwnedIds(nextOwned);
        saveOfflineInventory(nextOwned);
        return;
      }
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
    [user, ownedIds, dbOwnedIds, isOfflineSession, phoneToken],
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
      if (!profile) return;
      const cDelta = Math.max(0, Math.min(2500, Math.round(deltas.coinsDelta)));
      const xDelta = Math.max(0, Math.min(2500, Math.round(deltas.xpDelta)));
      const kDelta = Math.max(0, Math.min(200, Math.round(deltas.killsDelta)));
      const aDelta = Math.max(0, Math.min(200, Math.round(deltas.assistsDelta || 0)));
      const wDelta = Math.max(0, Math.min(1, Math.round(deltas.winsDelta)));
      const mDelta = Math.max(0, Math.min(1, Math.round(deltas.matchesDelta)));

      if (phoneToken) {
        try {
          const res = await fetch('/api/auth/phone/rewards', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({
              coinsDelta: cDelta,
              xpDelta: xDelta,
              killsDelta: kDelta,
              assistsDelta: aDelta,
              winsDelta: wDelta,
              matchesDelta: mDelta,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { profile?: UserProfileDoc };
            if (data.profile) setProfile(data.profile);
          }
        } catch {
          // Non-fatal
        }
        return;
      }

      if (isOfflineSession || !user) {
        setProfile((prev) => {
          if (!prev) return prev;
          const next: UserProfileDoc = {
            ...prev,
            coins: Math.min(10000000, prev.coins + cDelta),
            xp: Math.min(10000000, prev.xp + xDelta),
            kills: Math.min(1000000, prev.kills + kDelta),
            assists: Math.min(1000000, prev.assists + aDelta),
            wins: Math.min(1000000, prev.wins + wDelta),
            matches: Math.min(1000000, prev.matches + mDelta),
          };
          saveOfflineProfile(next);
          return next;
        });
        return;
      }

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
    [user, profile, isOfflineSession, phoneToken],
  );

  return (
    <FirebaseAuthContext.Provider
      value={{
        user,
        isOfflineSession,
        isPhoneSession: Boolean(phoneToken),
        phoneAccountLabel,
        authLoading,
        profile,
        profileLoading,
        ownedIds,
        authError,
        phoneOtpSent,
        phoneOtpTarget,
        clearAuthError,
        enterOfflineMode,
        registerWithPhoneDirect,
        loginWithPhoneDirect,
        signUpWithEmail,
        signInWithEmail,
        sendPhoneOtp,
        verifyPhoneOtp,
        resetPhoneOtp,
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
