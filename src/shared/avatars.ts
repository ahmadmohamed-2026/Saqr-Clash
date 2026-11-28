export type AvatarId =
  | 'falcon'
  | 'cat'
  | 'giraffe'
  | 'lion'
  | 'wolf'
  | 'tiger'
  | 'bear'
  | 'fox'
  | 'panda'
  | 'eagle';

export interface AvatarSpec {
  id: AvatarId;
  nameAr: string;
  bgHex: string;
  ringHex: string;
}

export const AVATARS: AvatarSpec[] = [
  { id: 'falcon', nameAr: 'صقر', bgHex: '#1e293b', ringHex: '#f59e0b' },
  { id: 'cat', nameAr: 'قطة', bgHex: '#312e81', ringHex: '#f472b6' },
  { id: 'giraffe', nameAr: 'زرافة', bgHex: '#422006', ringHex: '#facc15' },
  { id: 'lion', nameAr: 'أسد', bgHex: '#451a03', ringHex: '#fb923c' },
  { id: 'wolf', nameAr: 'ذئب', bgHex: '#0f172a', ringHex: '#38bdf8' },
  { id: 'tiger', nameAr: 'نمر', bgHex: '#431407', ringHex: '#f97316' },
  { id: 'bear', nameAr: 'دب', bgHex: '#292524', ringHex: '#a8a29e' },
  { id: 'fox', nameAr: 'ثعلب', bgHex: '#7c2d12', ringHex: '#fbbf24' },
  { id: 'panda', nameAr: 'باندا', bgHex: '#18181b', ringHex: '#4ade80' },
  { id: 'eagle', nameAr: 'نسر', bgHex: '#0c4a6e', ringHex: '#22d3ee' },
];

export const ANIMAL_AVATARS = AVATARS;
export const DEFAULT_AVATAR_ID: AvatarId = 'falcon';
export const VALID_AVATAR_IDS = new Set<string>(AVATARS.map((a) => a.id));

export function getAvatarSpec(id?: string): AvatarSpec {
  return AVATARS.find((a) => a.id === id) || AVATARS[0];
}

export function sanitizeAvatarId(id?: string): AvatarId {
  if (id && VALID_AVATAR_IDS.has(id)) {
    return id as AvatarId;
  }
  return DEFAULT_AVATAR_ID;
}

export function isValidCustomAvatarData(val?: string): boolean {
  if (!val || typeof val !== 'string') return false;
  if (val.length > 65000) return false;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
}

export function sanitizeCustomAvatar(val?: string): string {
  return isValidCustomAvatarData(val) && val ? val : '';
}
