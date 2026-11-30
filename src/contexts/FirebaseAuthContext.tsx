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

function createDefaultOfflineProfile(initialName?: string, markConfirmed = false): UserProfile
