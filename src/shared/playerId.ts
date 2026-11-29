import { MatchMode } from './gameTypes';

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a deterministic, human-friendly Player ID (`SH-XXXXXX`) from any account UID.
 * Uses dual 32-bit FNV-1a mixing to produce a 6-character unambiguous alphanumeric code.
 */
export function derivePlayerIdFromUid(uid: string): string {
  const clean = (uid || 'guest').trim();
  let h1 = 2166136261;
  let h2 = 374761393;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 = Math.imul(h2 ^ ch, 2246822519);
  }
  const combined = ((BigInt(h1 >>> 0) << 32n) | BigInt(h2 >>> 0)) ^ BigInt(clean.length * 2654435761);
  let acc = combined < 0n ? -combined : combined;
  let code = '';
  const base = BigInt(ID_ALPHABET.length);
  for (let i = 0; i < 6; i++) {
    const idx = Number(acc % base);
    code += ID_ALPHABET[idx];
    acc = acc / base + BigInt((i + 7) * 131);
  }
  return `SH-${code}`;
}

/**
 * Normalizes user input into canonical `SH-XXXXXX` format or returns null if invalid.
 */
export function normalizePlayerIdInput(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return null;
  const candidate = cleaned.startsWith('SH-')
    ? cleaned
    : cleaned.startsWith('SH') && cleaned.length === 8
    ? `SH-${cleaned.slice(2)}`
    : cleaned.length === 6 && !cleaned.includes('-')
    ? `SH-${cleaned}`
    : cleaned;
  return /^SH-[A-Z0-9]{6}$/.test(candidate) ? candidate : null;
}

export function isValidPlayerCode(code: string): boolean {
  return /^SH-[A-Z0-9]{6}$/.test(code);
}

export function makeFriendshipDocId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}

export interface FriendEntry {
  friendshipId: string;
  friendUid: string;
  friendPlayerId: string;
  friendName: string;
  friendAvatarId: string;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing' | 'mutual';
  updatedAtMs: number;
}

export interface RoomInviteEntry {
  id: string;
  friendshipId: string;
  fromUid: string;
  fromPlayerId: string;
  fromName: string;
  fromAvatarId: string;
  toUid: string;
  roomCode: string;
  mode: MatchMode;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
}
