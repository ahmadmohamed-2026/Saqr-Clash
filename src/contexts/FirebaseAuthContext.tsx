import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  User,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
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
import { derivePlayerIdFromUid } from '../shared/playerId';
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
  phoneToken: string | null;
  phoneAccountLabel: string;
  myPlayerId: string;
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
const LOCAL_PHONE_ACCOUNTS_KEY = 'alsaha_local_phone_accounts_v1';

interface LocalPhoneAccountRecord {
  phone: string;
  passwordDigest: string;
  profile: UserProfileDoc;
  ownedIds: string[];
}

function isPureLocalFileRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'file:' || !window.location.host;
}

async function digestLocalPassword(password: string, phone: string): Promise<string> {
  if (!password) return '';
  const input = `${phone}:${password}`;
  try {
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(input);
      const buf = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below if WebCrypto subtle is unavailable in file://
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

function loadLocalPhoneAccounts(): Record<string, LocalPhoneAccountRecord> {
  try {
    const raw = window.localStorage.getItem(LOCAL_PHONE_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalPhoneAccountRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalPhoneAccounts(map: Record<string, LocalPhoneAccountRecord>) {
  try {
    window.localStorage.setItem(LOCAL_PHONE_ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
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
    return `النطاق غير مصرح في Firebase (أضف localhost في Authorized domains).`;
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
  const [localPhoneKey, setLocalPhoneKey] = useState<string | null>(null);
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
  const localPhoneKeyRef = useRef<string | null>(null);
  localPhoneKeyRef.current = localPhoneKey;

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
    setLocalPhoneKey(null);
    setPhoneAccountLabel('');
    setIsOfflineSession(true);
    setAuthLoading(false);
    setProfileLoading(false);
    setProfile(nextProfile);
    setDbOwnedIds(loadOfflineInventory());
  }, []);

  useEffect(() => {
    if (isPureLocalFileRuntime() || isFileOrElectronRuntime()) return;
    void getRedirectResult(auth).catch((err) => {
      setAuthError(mapAuthErrorToArabic(err, 'Google'));
    });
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
        setLocalPhoneKey(null);
        setPhoneAccountLabel('');
      } else {
        setProfile((prev) => (isOfflineSession || phoneTokenRef.current || localPhoneKeyRef.current ? prev : null));
        setProfileLoading(false);
      }
    });
    return () => {
      window.clearTimeout(timeoutId);
      unsub();
    };
  }, [isOfflineSession]);

  useEffect(() => {
    if (!user || isOfflineSession || phoneToken || localPhoneKey) return;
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
  }, [user, isOfflineSession, phoneToken, localPhoneKey]);

  const ownedIds = useMemo(() => {
    const merged = new Set<string>(STARTER_FREE_IDS);
    dbOwnedIds.forEach((id) => merged.add(id));
    return merged;
  }, [dbOwnedIds]);

  const myPlayerId = useMemo(() => {
    const uid = user?.uid || profile?.uid || '';
    return uid ? derivePlayerIdFromUid(uid) : '';
  }, [user?.uid, profile?.uid]);

  useEffect(() => {
    if (!user || isOfflineSession || !profile || profile.uid !== user.uid || !myPlayerId) return;
    let cancelled = false;
    const dirPath = `playerDirectory/${myPlayerId}`;
    const dirRef = doc(db, 'playerDirectory', myPlayerId);
    const syncDirectory = async () => {
      try {
        const snap = await getDocFromServer(dirRef);
        if (cancelled) return;
        const cleanName = sanitizeDisplayName(profile.playerName);
        const cleanAvatarId = sanitizeAvatarId(profile.avatarId);
        if (!snap.exists()) {
          await setDoc(dirRef, {
            playerCode: myPlayerId,
            uid: user.uid,
            playerName: cleanName,
            avatarId: cleanAvatarId,
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data();
          if (data.uid === user.uid && (data.playerName !== cleanName || data.avatarId !== cleanAvatarId)) {
            await updateDoc(dirRef, {
              playerName: cleanName,
              avatarId: cleanAvatarId,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.warn('PlayerDirectory sync warning:', dirPath, err);
        }
      }
    };
    void syncDirectory();
    return () => {
      cancelled = true;
    };
  }, [user, isOfflineSession, profile, myPlayerId]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const saveLocalPhoneSession = useCallback(
    (phoneKey: string, nextProfile: UserProfileDoc, nextOwned: Set<string>, passwordDigest?: string) => {
      const accounts = loadLocalPhoneAccounts();
      const prevRecord = accounts[phoneKey];
      accounts[phoneKey] = {
        phone: phoneKey,
        passwordDigest: passwordDigest !== undefined ? passwordDigest : prevRecord?.passwordDigest || '',
        profile: nextProfile,
        ownedIds: Array.from(nextOwned),
      };
      saveLocalPhoneAccounts(accounts);
    },
    [],
  );

  const registerWithPhoneDirect = useCallback(
    async (name: string, phoneE164: string, password: string): Promise<boolean> => {
      setAuthError(null);
      const cleanName = name.replace(/[<>]/g, '').trim().slice(0, 24);
      const cleanPhone = phoneE164.replace(/[\s()-]/g, '').trim();
      if (cleanName.length < 2) {
        setAuthError('يرجى إدخال الاسم في الساحة (حرفين على الأقل).');
        return false;
      }
      if (!/^\+[1-9]\d{6,15}$/.test(cleanPhone)) {
        setAuthError('يرجى إدخال رقم تليفون صحيح مع رمز الدولة (مثال: +201012345678).');
        return false;
      }

      if (isPureLocalFileRuntime()) {
        const accounts = loadLocalPhoneAccounts();
        const existing = accounts[cleanPhone];
        const digest = await digestLocalPassword(password.trim(), cleanPhone);
        const nextProfile: UserProfileDoc = existing
          ? {
              ...existing.profile,
              playerName: cleanName,
              nameConfirmed: true,
            }
          : {
              ...createDefaultOfflineProfile(cleanName, true),
              uid: `local_phone_${cleanPhone.replace(/\D/g, '')}`,
            };
        const nextOwned = new Set<string>(existing?.ownedIds || []);
        saveLocalPhoneSession(cleanPhone, nextProfile, nextOwned, digest || existing?.passwordDigest || '');
        setUser(null);
        setPhoneToken(null);
        setIsOfflineSession(false);
        setLocalPhoneKey(cleanPhone);
        setPhoneAccountLabel(cleanPhone);
        setProfile(nextProfile);
        setDbOwnedIds(nextOwned);
        setProfileLoading(false);
        setAuthLoading(false);
        return true;
      }

      if (password.length < 6) {
        setAuthError('كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.');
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
        setLocalPhoneKey(null);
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
    [saveLocalPhoneSession],
  );

  const loginWithPhoneDirect = useCallback(
    async (phoneE164: string, password: string): Promise<boolean> => {
      setAuthError(null);
      const cleanPhone = phoneE164.replace(/[\s()-]/g, '').trim();
      if (!/^\+[1-9]\d{6,15}$/.test(cleanPhone)) {
        setAuthError('يرجى إدخال رقم تليفون صحيح مع رمز الدولة.');
        return false;
      }

      if (isPureLocalFileRuntime()) {
        const accounts = loadLocalPhoneAccounts();
        const existing = accounts[cleanPhone];
        if (!existing) {
          setAuthError('لا يوجد حساب محفوظ محلياً بهذا الرقم. اختر «حساب جديد بالهاتف» وأدخل اسمك للدخول مباشرة.');
          return false;
        }
        if (existing.passwordDigest) {
          if (!password) {
            setAuthError('يرجى إدخال كلمة المرور الخاصة بهذا الحساب.');
            return false;
          }
          const digest = await digestLocalPassword(password.trim(), cleanPhone);
          if (digest !== existing.passwordDigest) {
            setAuthError('كلمة المرور غير صحيحة لهذا الرقم.');
            return false;
          }
        }
        const nextOwned = new Set<string>(existing.ownedIds || []);
        setUser(null);
        setPhoneToken(null);
        setIsOfflineSession(false);
        setLocalPhoneKey(cleanPhone);
        setPhoneAccountLabel(cleanPhone);
        setProfile(existing.profile);
        setDbOwnedIds(nextOwned);
        setProfileLoading(false);
        setAuthLoading(false);
        return true;
      }

      if (!password) {
        setAuthError('يرجى إدخال كلمة المرور.');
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
        setLocalPhoneKey(null);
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

  const signInWithOAuthProtected = useCallback(
    async (providerLabel: string, popupRunner: () => Promise<unknown>) => {
      setAuthError(null);
      if (isPureLocalFileRuntime()) {
        setAuthError(
          `تسجيل ${providerLabel} غير متاح في الوضع المحلي (file://)، استخدم تسجيل الهاتف أو زر الأوفلاين.`,
        );
        return;
      }

      const isCapacitorOrMobileWebView =
        typeof window !== 'undefined' &&
        (Boolean((window as unknown as { Capacitor?: unknown }).Capacitor) ||
          window.location.protocol === 'capacitor:' ||
          window.location.hostname === 'localhost');

      const provider =
        providerLabel.toLowerCase().includes('facebook')
          ? facebookProvider
          : providerLabel.toLowerCase().includes('tiktok')
          ? tiktokProvider
          : googleProvider;

      if (isCapacitorOrMobileWebView) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (err) {
          setAuthError(mapAuthErrorToArabic(err, providerLabel));
          return;
        }
      }

      const timeoutMs = 4000;
      let timerId = 0;
      const inElectron = isFileOrElectronRuntime();
      try {
        if (inElectron) {
          await Promise.race([
            popupRunner(),
            new Promise<void>((resolve) => {
              timerId = window.setTimeout(() => {
                resolve();
              }, timeoutMs);
            }),
          ]);
        } else {
          await popupRunner();
        }
      } catch (err) {
        setAuthError(mapAuthErrorToArabic(err, providerLabel));
      } finally {
        if (timerId) window.clearTimeout(timerId);
      }
    },
    [],
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithOAuthProtected('Google', () => signInWithPopup(auth, googleProvider));
  }, [signInWithOAuthProtected]);

  const signInWithFacebook = useCallback(async () => {
    await signInWithOAuthProtected('Facebook', () => signInWithPopup(auth, facebookProvider));
  }, [signInWithOAuthProtected]);

  const signInWithTikTok = useCallback(async () => {
    await signInWithOAuthProtected('TikTok', () => signInWithPopup(auth, tiktokProvider));
  }, [signInWithOAuthProtected]);

  const logout = useCallback(async () => {
    setAuthError(null);
    resetPhoneOtp();
    if (isOfflineSession || localPhoneKey) {
      setIsOfflineSession(false);
      setLocalPhoneKey(null);
      setPhoneToken(null);
      setPhoneAccountLabel('');
      setProfile(null);
      setDbOwnedIds(new Set());
      return;
    }
    if (phoneToken) {
      setPhoneToken(null);
      setPhoneAccountLabel('');
      setProfile(null);
      setDbOwnedIds(new Set());
      return;
    }
    try {
      await signOut(auth);
      setProfile(null);
      setDbOwnedIds(new Set());
    } catch (err) {
      setAuthError(mapAuthErrorToArabic(err, 'تسجيل الخروج'));
    }
  }, [isOfflineSession, localPhoneKey, phoneToken, resetPhoneOtp]);

  const applyLocalProfileUpdate = useCallback(
    (updater: (prev: UserProfileDoc) => UserProfileDoc, nextOwned?: Set<string>) => {
      setProfile((prev) => {
        if (!prev) return prev;
        const updated = updater(prev);
        if (isOfflineSession) {
          saveOfflineProfile(updated);
        } else if (localPhoneKey) {
          saveLocalPhoneSession(localPhoneKey, updated, nextOwned || dbOwnedIds);
        }
        return updated;
      });
    },
    [dbOwnedIds, isOfflineSession, localPhoneKey, saveLocalPhoneSession],
  );

  const updatePlayerName = useCallback(
    async (name: string, markConfirmed = true) => {
      const cleanName = sanitizeDisplayName(name);
      if (isOfflineSession || localPhoneKey || phoneToken) {
        applyLocalProfileUpdate((prev) => ({
          ...prev,
          playerName: cleanName,
          nameConfirmed: markConfirmed ? true : prev.nameConfirmed,
        }));
        return;
      }
      if (!user) return;
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        playerName: cleanName,
        nameConfirmed: markConfirmed ? true : Boolean(profile?.nameConfirmed),
        updatedAt: serverTimestamp(),
      });
    },
    [applyLocalProfileUpdate, isOfflineSession, localPhoneKey, phoneToken, profile?.nameConfirmed, user],
  );

  const updateIdentity = useCallback(
    async (name: string, avatarId: string, customAvatarData: string, markConfirmed = true) => {
      const cleanName = sanitizeDisplayName(name);
      const cleanAvatarId = sanitizeAvatarId(avatarId);
      const cleanCustomAvatar = sanitizeCustomAvatar(customAvatarData);
      if (isOfflineSession || localPhoneKey || phoneToken) {
        applyLocalProfileUpdate((prev) => ({
          ...prev,
          playerName: cleanName,
          avatarId: cleanAvatarId,
          customAvatarData: cleanCustomAvatar,
          nameConfirmed: markConfirmed ? true : prev.nameConfirmed,
        }));
        return;
      }
      if (!user) return;
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        playerName: cleanName,
        avatarId: cleanAvatarId,
        customAvatarData: cleanCustomAvatar,
        nameConfirmed: markConfirmed ? true : Boolean(profile?.nameConfirmed),
        updatedAt: serverTimestamp(),
      });
    },
    [applyLocalProfileUpdate, isOfflineSession, localPhoneKey, phoneToken, profile?.nameConfirmed, user],
  );

  const equipCosmetic = useCallback(
    async (field: EquippedSlotField, itemId: string) => {
      if (isOfflineSession || localPhoneKey || phoneToken) {
        applyLocalProfileUpdate((prev) => ({
          ...prev,
          [field]: itemId,
        }));
        return;
      }
      if (!user) return;
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        [field]: itemId,
        updatedAt: serverTimestamp(),
      });
    },
    [applyLocalProfileUpdate, isOfflineSession, localPhoneKey, phoneToken, user],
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
      if (profile.coins < price) return false;

      if (isOfflineSession || localPhoneKey || phoneToken) {
        const nextOwned = new Set<string>(dbOwnedIds);
        nextOwned.add(itemId);
        if (isOfflineSession) {
          saveOfflineInventory(nextOwned);
        }
        setDbOwnedIds(nextOwned);
        applyLocalProfileUpdate(
          (prev) => ({
            ...prev,
            coins: Math.max(0, prev.coins - price),
            [equipField]: itemId,
          }),
          nextOwned,
        );
        return true;
      }

      if (!user) return false;
      const userRef = doc(db, 'users', user.uid);
      const invRef = doc(db, 'users', user.uid, 'inventory', itemId);
      const batch = writeBatch(db);
      batch.set(invRef, {
        ownerId: user.uid,
        itemType,
        itemId,
        acquiredAt: serverTimestamp(),
      });
      batch.update(userRef, {
        coins: Math.max(0, profile.coins - price),
        [equipField]: itemId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    },
    [
      applyLocalProfileUpdate,
      dbOwnedIds,
      equipCosmetic,
      isOfflineSession,
      localPhoneKey,
      ownedIds,
      phoneToken,
      profile,
      user,
    ],
  );

  const spendCoins = useCallback(
    async (amount: number): Promise<boolean> => {
      if (!profile || amount <= 0 || profile.coins < amount) return false;
      if (isOfflineSession || localPhoneKey || phoneToken) {
        applyLocalProfileUpdate((prev) => ({
          ...prev,
          coins: Math.max(0, prev.coins - amount),
        }));
        return true;
      }
      if (!user) return false;
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        coins: Math.max(0, profile.coins - amount),
        updatedAt: serverTimestamp(),
      });
      return true;
    },
    [applyLocalProfileUpdate, isOfflineSession, localPhoneKey, phoneToken, profile, user],
  );

  const unlockItemInInventory = useCallback(
    async (itemType: InventoryItemType, itemId: string) => {
      if (ownedIds.has(itemId)) return;
      if (isOfflineSession || localPhoneKey || phoneToken) {
        const nextOwned = new Set<string>(dbOwnedIds);
        nextOwned.add(itemId);
        if (isOfflineSession) {
          saveOfflineInventory(nextOwned);
        }
        setDbOwnedIds(nextOwned);
        if (localPhoneKey && profile) {
          saveLocalPhoneSession(localPhoneKey, profile, nextOwned);
        }
        return;
      }
      if (!user) return;
      const invRef = doc(db, 'users', user.uid, 'inventory', itemId);
      await setDoc(invRef, {
        ownerId: user.uid,
        itemType,
        itemId,
        acquiredAt: serverTimestamp(),
      });
    },
    [dbOwnedIds, isOfflineSession, localPhoneKey, ownedIds, phoneToken, profile, saveLocalPhoneSession, user],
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
      if (isOfflineSession || localPhoneKey || phoneToken) {
        applyLocalProfileUpdate((prev) => ({
          ...prev,
          coins: Math.max(0, prev.coins + deltas.coinsDelta),
          xp: Math.max(0, prev.xp + deltas.xpDelta),
          kills: Math.max(0, prev.kills + deltas.killsDelta),
          assists: Math.max(0, prev.assists + (deltas.assistsDelta || 0)),
          wins: Math.max(0, prev.wins + deltas.winsDelta),
          matches: Math.max(0, prev.matches + deltas.matchesDelta),
        }));
        return;
      }
      if (!user) return;
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        coins: Math.max(0, profile.coins + deltas.coinsDelta),
        xp: Math.max(0, profile.xp + deltas.xpDelta),
        kills: Math.max(0, profile.kills + deltas.killsDelta),
        assists: Math.max(0, profile.assists + (deltas.assistsDelta || 0)),
        wins: Math.max(0, profile.wins + deltas.winsDelta),
        matches: Math.max(0, profile.matches + deltas.matchesDelta),
        updatedAt: serverTimestamp(),
      });
    },
    [applyLocalProfileUpdate, isOfflineSession, localPhoneKey, phoneToken, profile, user],
  );

  const value = useMemo<FirebaseAuthContextValue>(
    () => ({
      user,
      isOfflineSession,
      isPhoneSession: Boolean(phoneToken || localPhoneKey),
      phoneToken,
      phoneAccountLabel,
      myPlayerId,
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
    }),
    [
      authError,
      authLoading,
      clearAuthError,
      enterOfflineMode,
      equipCosmetic,
      grantMatchRewards,
      isOfflineSession,
      localPhoneKey,
      loginWithPhoneDirect,
      logout,
      myPlayerId,
      ownedIds,
      phoneAccountLabel,
      phoneOtpSent,
      phoneOtpTarget,
      phoneToken,
      profile,
      profileLoading,
      purchaseItem,
      registerWithPhoneDirect,
      resetPhoneOtp,
      sendPhoneOtp,
      signInWithEmail,
      signInWithFacebook,
      signInWithGoogle,
      signInWithTikTok,
      signUpWithEmail,
      spendCoins,
      unlockItemInInventory,
      updateIdentity,
      updatePlayerName,
      user,
      verifyPhoneOtp,
    ],
  );

  return <FirebaseAuthContext.Provider value={value}>{children}</FirebaseAuthContext.Provider>;
};

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used within FirebaseAuthProvider');
  }
  return ctx;
}
