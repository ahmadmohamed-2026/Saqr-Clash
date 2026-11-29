import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ARMOR_VESTS,
  ActiveFieldEffect,
  ArmorVestId,
  BrFormat,
  CHEER_GIFTS,
  CheerGiftKind,
  CombatantSnapshot,
  CustomRoomRule,
  ExplosionEvent,
  HELMETS,
  HelmetId,
  KillFeedEntry,
  LeaderboardEntry,
  LootItemState,
  LootKind,
  MAP_BUILDINGS,
  MAP_OBSTACLES,
  MAP_REGIONS,
  MAP_ROCKS,
  MAP_TREES,
  MODE_CONFIGS,
  MatchMode,
  OUTFITS,
  OutfitId,
  PublicRoomSummary,
  QUICK_CHAT_PRESETS,
  QuickChatMessage,
  QuickChatPresetId,
  RecallTowerState,
  RoomPhase,
  RoomStatePayload,
  SKINS,
  ServerToClientMsg,
  SkinId,
  TEAM_COLORS,
  ThrowableKind,
  ThrownProjectileState,
  VEHICLE_SPECS,
  VehicleKind,
  VehicleState,
  WEAPONS,
  WEAPON_IDS,
  WeaponId,
  ZoneState,
  getArmorVestById,
  getBuildingWallAABBs,
  getHelmetById,
  getMapRadius,
  getSkinById,
  groundHeightAt,
  resolveMovementCollisions,
  surfaceHeightAt,
} from './src/shared/gameTypes.ts';
import { VALID_AVATAR_IDS, isValidCustomAvatarData } from './src/shared/avatars.ts';
import {
  derivePlayerIdFromUid,
  makeFriendshipDocId,
  normalizePlayerIdInput,
} from './src/shared/playerId.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const DATA_DIR = path.resolve(__dirname, 'data');
const LEADERBOARD_FILE = path.resolve(DATA_DIR, 'leaderboard.json');
const PHONE_ACCOUNTS_FILE = path.resolve(DATA_DIR, 'phone_accounts.json');
const SOCIAL_FILE = path.resolve(DATA_DIR, 'social.json');
if (
  !LEADERBOARD_FILE.startsWith(DATA_DIR + path.sep) ||
  !PHONE_ACCOUNTS_FILE.startsWith(DATA_DIR + path.sep) ||
  !SOCIAL_FILE.startsWith(DATA_DIR + path.sep)
) {
  throw new Error('Data file path escaped data directory');
}

const SESSION_SECRET = process.env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredPhoneAccount {
  uid: string;
  phone: string;
  salt: string;
  passwordHash: string;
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
  ownedIds: string[];
  createdAt: number;
  updatedAt: number;
}

const phoneAccountsByPhone = new Map<string, StoredPhoneAccount>();
const phoneAccountsByUid = new Map<string, StoredPhoneAccount>();
const phoneAccountsByPlayerCode = new Map<string, StoredPhoneAccount>();
const authRateMap = new Map<string, { count: number; resetAt: number }>();

interface StoredSocialFriendship {
  id: string;
  requesterUid: string;
  recipientUid: string;
  status: 'pending' | 'accepted';
  createdAt: number;
  updatedAt: number;
}

interface StoredSocialInvite {
  id: string;
  friendshipId: string;
  fromUid: string;
  toUid: string;
  roomCode: string;
  mode: MatchMode;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
  updatedAt: number;
}

const socialFriendships = new Map<string, StoredSocialFriendship>();
const socialInvites = new Map<string, StoredSocialInvite>();

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authRateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    authRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

function hashPhonePassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPhonePassword(password: string, salt: string, storedHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function signPhoneSessionToken(uid: string): string {
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const payloadB64 = Buffer.from(JSON.stringify({ uid, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyPhoneSessionToken(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest();
    const actualSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Date.now()) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

function normalizePhoneE164(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\s()-]/g, '').trim();
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) return null;
  return cleaned;
}

function toClientPhoneProfile(acc: StoredPhoneAccount) {
  return {
    uid: acc.uid,
    playerName: acc.playerName,
    nameConfirmed: acc.nameConfirmed,
    avatarId: acc.avatarId,
    customAvatarData: acc.customAvatarData,
    coins: acc.coins,
    xp: acc.xp,
    kills: acc.kills,
    assists: acc.assists,
    wins: acc.wins,
    matches: acc.matches,
    equippedOutfitId: acc.equippedOutfitId,
    equippedHelmetId: acc.equippedHelmetId,
    equippedArmorId: acc.equippedArmorId,
    equippedWeaponSkinId: acc.equippedWeaponSkinId,
    equippedGrenadeSkinId: acc.equippedGrenadeSkinId,
    equippedSmokeSkinId: acc.equippedSmokeSkinId,
    equippedMolotovSkinId: acc.equippedMolotovSkinId,
  };
}

function loadPhoneAccountsFromDisk() {
  try {
    if (!fs.existsSync(PHONE_ACCOUNTS_FILE)) return;
    const raw = fs.readFileSync(PHONE_ACCOUNTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item.uid === 'string' && typeof item.phone === 'string') {
        const acc = item as StoredPhoneAccount;
        phoneAccountsByPhone.set(acc.phone, acc);
        phoneAccountsByUid.set(acc.uid, acc);
        phoneAccountsByPlayerCode.set(derivePlayerIdFromUid(acc.uid), acc);
      }
    }
  } catch {
    // Start fresh if file is missing or unreadable
  }
}

function savePhoneAccountsToDisk() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const list = Array.from(phoneAccountsByUid.values());
    fs.writeFileSync(PHONE_ACCOUNTS_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch {
    // Non-fatal persistence error
  }
}

function loadSocialFromDisk() {
  try {
    if (!fs.existsSync(SOCIAL_FILE)) return;
    const raw = fs.readFileSync(SOCIAL_FILE, 'utf8');
    const parsed = JSON.parse(raw) as {
      friendships?: StoredSocialFriendship[];
      invites?: StoredSocialInvite[];
    };
    if (Array.isArray(parsed?.friendships)) {
      for (const f of parsed.friendships) {
        if (f && typeof f.id === 'string' && typeof f.requesterUid === 'string' && typeof f.recipientUid === 'string') {
          socialFriendships.set(f.id, f);
        }
      }
    }
    if (Array.isArray(parsed?.invites)) {
      for (const inv of parsed.invites) {
        if (inv && typeof inv.id === 'string' && typeof inv.toUid === 'string' && typeof inv.fromUid === 'string') {
          socialInvites.set(inv.id, inv);
        }
      }
    }
  } catch {
    // Start fresh if social file missing
  }
}

function saveSocialToDisk() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const invitesList = Array.from(socialInvites.values()).filter((i) => i.updatedAt >= cutoff);
    fs.writeFileSync(
      SOCIAL_FILE,
      JSON.stringify(
        {
          friendships: Array.from(socialFriendships.values()),
          invites: invitesList,
        },
        null,
        2,
      ),
      'utf8',
    );
  } catch {
    // Non-fatal persistence error
  }
}

const leaderboardMap = new Map<string, LeaderboardEntry>();

function loadLeaderboardFromDisk() {
  try {
    if (!fs.existsSync(LEADERBOARD_FILE)) return;
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item.playerKey === 'string' && typeof item.name === 'string') {
        leaderboardMap.set(item.playerKey, {
          playerKey: item.playerKey,
          name: sanitizeName(item.name),
          outfitId: sanitizeOutfit(item.outfitId),
          kills: Math.max(0, Number(item.kills) || 0),
          wins: Math.max(0, Number(item.wins) || 0),
          matches: Math.max(0, Number(item.matches) || 0),
          updatedAt: Number(item.updatedAt) || Date.now(),
        });
      }
    }
  } catch {
    // Start fresh if file is missing
  }
}

function saveLeaderboardToDisk() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const list = Array.from(leaderboardMap.values());
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch {
    // Non-fatal persistence error
  }
}

function getTop10Leaderboard(): LeaderboardEntry[] {
  return Array.from(leaderboardMap.values())
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.kills !== a.kills) return b.kills - a.kills;
      return b.updatedAt - a.updatedAt;
    })
    .slice(0, 10);
}

let activeWss: WebSocketServer | null = null;

function broadcastLeaderboard() {
  if (!activeWss) return;
  const payload = JSON.stringify({
    type: 'leaderboard_update',
    entries: getTop10Leaderboard(),
  } satisfies ServerToClientMsg);
  for (const client of activeWss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

function recordLeaderboardStat(
  name: string,
  outfitId: OutfitId,
  deltas: { killsDelta?: number; winsDelta?: number; matchesDelta?: number },
) {
  const cleanName = sanitizeName(name);
  const key = cleanName.toLowerCase();
  const existing = leaderboardMap.get(key) || {
    playerKey: key,
    name: cleanName,
    outfitId,
    kills: 0,
    wins: 0,
    matches: 0,
    updatedAt: Date.now(),
  };

  existing.name = cleanName;
  existing.outfitId = outfitId;
  existing.kills += deltas.killsDelta || 0;
  existing.wins += deltas.winsDelta || 0;
  existing.matches += deltas.matchesDelta || 0;
  existing.updatedAt = Date.now();
  leaderboardMap.set(key, existing);

  saveLeaderboardToDisk();
  broadcastLeaderboard();
}

const BOT_CALLSIGNS = [
  'صقر الصحراء',
  'فهد الليل',
  'عاصفة-07',
  'نمر سيناء',
  'الذئب الرمادي',
  'رعد-12',
  'شبح الشمال',
  'حارس البرج',
  'برق الجنوب',
  'كاسر-04',
  'سيف العرب',
  'صياد-99',
  'قناص الوادي',
  'جبل-02',
  'نسر الأفق',
  'ليث المعركة',
  'سهم الشرق',
  'حورس-15',
  'مقاتل الساحل',
  'بطل بوشنكي',
];

const VALID_OUTFITS = new Set<OutfitId>(OUTFITS.map((o) => o.id));
const VALID_HELMETS = new Set<HelmetId>(HELMETS.map((h) => h.id));
const VALID_ARMORS = new Set<ArmorVestId>(ARMOR_VESTS.map((a) => a.id));
const VALID_SKINS = new Set<SkinId>(SKINS.map((s) => s.id));
const VALID_WEAPONS = new Set<WeaponId>(WEAPON_IDS);
const VALID_MODES = new Set<MatchMode>(['tdm', 'quad_squad', 'duel_1v1', 'br_classic', 'br_100', 'custom_room']);
const VALID_THROWABLES = new Set<ThrowableKind>(['grenade', 'smoke', 'molotov']);
const QUICK_CHAT_MAP = new Map(QUICK_CHAT_PRESETS.map((p) => [p.id, p]));

function createAmmoReserveMap(mult = 4): Record<WeaponId, number> {
  const map = {} as Record<WeaponId, number>;
  for (const wid of WEAPON_IDS) {
    map[wid] = WEAPONS[wid].magSize * mult;
  }
  return map;
}

interface ServerProjectile extends ThrownProjectileState {
  vx: number;
  vy: number;
  vz: number;
}

interface ServerCombatant extends CombatantSnapshot {
  ws?: WebSocket;
  reserveWeaponId: WeaponId | null;
  medkits: number;
  armorPlates: number;
  grenades: number;
  smokes: number;
  molotovs: number;
  ammoReserve: Record<WeaponId, number>;
  lastShotAt: number;
  lastBurnNoticeAt: number;
  lastRoadkillAt: number;
  lastVehicleToggleAt: number;
  lastQuickChatAt?: number;
  lastKnockedById: string | null;
  recentDamagers: Map<string, number>;
  revivingStartedAt: number;
  aiTargetX: number;
  aiTargetZ: number;
  aiNextThinkAt: number;
  aiNextScanAt: number;
  aiCachedTargetId: string | null;
  aiStrafeDir: number;
  aiBurstCount: number;
  aiBurstCooldownUntil: number;
  aiCrouchUntil: number;
}

interface ServerVehicle extends VehicleState {
  lastAttackerId?: string | null;
}

interface GameRoom {
  code: string;
  mode: MatchMode;
  brFormat: BrFormat;
  customRule: CustomRoomRule;
  phase: RoomPhase;
  hostId: string;
  combatants: Map<string, ServerCombatant>;
  loot: Map<string, LootItemState>;
  vehicles: Map<string, ServerVehicle>;
  recallTowers: RecallTowerState[];
  projectiles: ServerProjectile[];
  activeEffects: ActiveFieldEffect[];
  zone: ZoneState;
  warmupEndTime: number;
  matchStartTime: number;
  matchEndTime: number;
  teamScores: Record<number, number>;
  airdropCount: number;
  winnerTextAr?: string;
  winnerTeamId?: number;
  winnerPlayerId?: string;
  lastTickTime: number;
}

const rooms = new Map<string, GameRoom>();
const playerRooms = new Map<string, GameRoom>();

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return 'SAHA-1';
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  return cleaned.length >= 2 ? cleaned : 'SAHA-1';
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'مقاتل';
  const cleaned = raw.replace(/[<>]/g, '').trim().slice(0, 18);
  return cleaned.length >= 1 ? cleaned : 'مقاتل';
}

function sanitizeAvatarId(raw: unknown): string {
  if (typeof raw === 'string' && VALID_AVATAR_IDS.has(raw)) {
    return raw;
  }
  return 'falcon';
}

function sanitizeCustomAvatar(raw: unknown): string {
  if (typeof raw === 'string' && isValidCustomAvatarData(raw)) {
    return raw;
  }
  return '';
}

function sanitizeOutfit(raw: unknown): OutfitId {
  if (typeof raw === 'string' && VALID_OUTFITS.has(raw as OutfitId)) {
    return raw as OutfitId;
  }
  return 'desert_phantom';
}

function sanitizeHelmet(raw: unknown): HelmetId {
  if (typeof raw === 'string' && VALID_HELMETS.has(raw as HelmetId)) {
    return raw as HelmetId;
  }
  return HELMETS[0].id;
}

function sanitizeArmorVest(raw: unknown): ArmorVestId {
  if (typeof raw === 'string' && VALID_ARMORS.has(raw as ArmorVestId)) {
    return raw as ArmorVestId;
  }
  return ARMOR_VESTS[0].id;
}

function sanitizeSkin(raw: unknown, fallback = 'skin_weapon_default'): SkinId {
  if (typeof raw === 'string' && VALID_SKINS.has(raw as SkinId)) {
    return raw as SkinId;
  }
  return fallback;
}

function sanitizeMode(raw: unknown): MatchMode {
  if (typeof raw === 'string' && VALID_MODES.has(raw as MatchMode)) {
    return raw as MatchMode;
  }
  return 'tdm';
}

function sanitizeBrFormat(raw: unknown): BrFormat {
  return raw === 'solo' ? 'solo' : 'squad4';
}

function sanitizeCustomRule(raw: unknown): CustomRoomRule {
  return raw === 'elimination' ? 'elimination' : 'respawn';
}

function sanitizeTeamId(raw: unknown): number {
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 1 && num <= 4) return num;
  return 1;
}

function isCompactArenaMode(mode: MatchMode): boolean {
  return mode === 'duel_1v1' || mode === 'custom_room';
}

function isRoomRespawnEnabled(room: GameRoom): boolean {
  if (room.mode === 'custom_room') return room.customRule === 'respawn';
  return MODE_CONFIGS[room.mode].respawnEnabled;
}

function getRoomDurationSec(room: GameRoom): number {
  if (room.mode === 'custom_room') return room.customRule === 'respawn' ? 300 : 0;
  return MODE_CONFIGS[room.mode].durationSec;
}

function countCustomTeamHumans(room: GameRoom, teamId: number, excludeId?: string): number {
  let count = 0;
  for (const c of room.combatants.values()) {
    if (!c.isBot && c.id !== excludeId && c.teamId === teamId) count += 1;
  }
  return count;
}

function pickAvailableCustomTeam(room: GameRoom, preferredTeamId: number, excludeId?: string): number {
  const pref = preferredTeamId === 2 ? 2 : 1;
  if (countCustomTeamHumans(room, pref, excludeId) < 4) return pref;
  const other = pref === 1 ? 2 : 1;
  if (countCustomTeamHumans(room, other, excludeId) < 4) return other;
  return pref;
}

function rebalanceCustomRoomTeams(room: GameRoom) {
  let t1 = 0;
  let t2 = 0;
  for (const c of room.combatants.values()) {
    if (c.isBot) continue;
    const pref = c.teamId === 2 ? 2 : 1;
    if (pref === 1 && t1 < 4) {
      c.teamId = 1;
      t1 += 1;
    } else if (pref === 2 && t2 < 4) {
      c.teamId = 2;
      t2 += 1;
    } else if (t1 < 4) {
      c.teamId = 1;
      t1 += 1;
    } else {
      c.teamId = 2;
      t2 += 1;
    }
  }
}

function createInitialZone(mode: MatchMode): ZoneState {
  const mapR = getMapRadius(mode);
  const compact = isCompactArenaMode(mode);
  const startR = compact ? 78 : mapR + 15;
  return {
    currentX: 0,
    currentZ: 0,
    currentRadius: startR,
    targetX: compact ? 0 : (Math.random() - 0.5) * (mode === 'br_100' ? 950 : 30),
    targetZ: compact ? 0 : (Math.random() - 0.5) * (mode === 'br_100' ? 950 : 30),
    targetRadius: compact ? 68 : mode === 'br_100' ? 1650 : 96,
    phase: 1,
    phaseTimerSec: mode === 'br_100' ? 42 : 24,
    shrinking: false,
  };
}

function getOrCreateRoom(code: string): GameRoom {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      mode: 'tdm',
      brFormat: 'squad4',
      customRule: 'respawn',
      phase: 'lobby',
      hostId: '',
      combatants: new Map(),
      loot: new Map(),
      vehicles: new Map(),
      recallTowers: [],
      projectiles: [],
      activeEffects: [],
      zone: createInitialZone('tdm'),
      warmupEndTime: 0,
      matchStartTime: 0,
      matchEndTime: 0,
      teamScores: { 1: 0, 2: 0, 3: 0, 4: 0 },
      airdropCount: 0,
      lastTickTime: Date.now(),
    };
    rooms.set(code, room);
  }
  return room;
}

function sendMsg(ws: WebSocket | undefined, msg: ServerToClientMsg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: GameRoom, msg: ServerToClientMsg) {
  const payload = JSON.stringify(msg);
  for (const c of room.combatants.values()) {
    if (!c.isBot && c.ws && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function getWarmupRemainingSec(room: GameRoom, now = Date.now()): number | undefined {
  if (room.phase !== 'playing' || room.warmupEndTime <= 0 || now >= room.warmupEndTime) return undefined;
  return Math.max(0, Math.ceil((room.warmupEndTime - now) / 1000));
}

function getMatchRemainingSec(room: GameRoom, now = Date.now()): number | undefined {
  if (room.phase !== 'playing' || room.matchEndTime <= 0) return undefined;
  return Math.max(0, Math.ceil((room.matchEndTime - now) / 1000));
}

function buildRoomState(room: GameRoom, now = Date.now()): RoomStatePayload {
  const members = Array.from(room.combatants.values())
    .filter((c) => !c.isBot)
    .map((c) => ({
      id: c.id,
      name: c.name,
      avatarId: c.avatarId,
      customAvatarData: c.customAvatarData,
      outfitId: c.outfitId,
      helmetId: c.helmetId,
      armorVestId: c.armorVestId,
      weaponSkinId: c.weaponSkinId,
      teamId: c.teamId,
      ready: Boolean(c.ready),
      isHost: c.id === room.hostId,
    }));

  const aliveCount = Array.from(room.combatants.values()).filter((c) => c.alive).length;

  return {
    roomCode: room.code.split('#')[0],
    mode: room.mode,
    brFormat: room.brFormat,
    customRule: room.customRule,
    phase: room.phase,
    hostId: room.hostId,
    members,
    aliveCount,
    totalCombatants: room.combatants.size,
    warmupRemainingSec: getWarmupRemainingSec(room, now),
    matchRemainingSec: getMatchRemainingSec(room, now),
    teamScores: { ...room.teamScores },
    winnerTextAr: room.winnerTextAr,
    winnerTeamId: room.winnerTeamId,
    winnerPlayerId: room.winnerPlayerId,
  };
}

function isInsideObstacle(x: number, z: number, mode: MatchMode, pad = 1.2): boolean {
  const includeBr100 = mode === 'br_100';
  for (const ob of MAP_OBSTACLES) {
    if (ob.br100Only && !includeBr100) continue;
    if (Math.abs(x - ob.x) < ob.halfW + pad && Math.abs(z - ob.z) < ob.halfD + pad) {
      return true;
    }
  }
  for (const b of MAP_BUILDINGS) {
    if (b.br100Only && !includeBr100) continue;
    if (Math.abs(x - b.x) < b.halfW + pad + 2.8 && Math.abs(z - b.z) < b.halfD + pad + 1.0) {
      return true;
    }
  }
  for (const tree of MAP_TREES) {
    if (tree.br100Only && !includeBr100) continue;
    if (Math.hypot(x - tree.x, z - tree.z) < tree.trunkRadius + pad) {
      return true;
    }
  }
  for (const rock of MAP_ROCKS) {
    if (rock.br100Only && !includeBr100) continue;
    if (Math.hypot(x - rock.x, z - rock.z) < rock.collisionRadius + pad) {
      return true;
    }
  }
  return false;
}

function findSafeSpawnPoint(minRadius: number, maxRadius: number, mode: MatchMode): { x: number; z: number } {
  for (let i = 0; i < 45; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = minRadius + Math.random() * Math.max(4, maxRadius - minRadius);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (!isInsideObstacle(x, z, mode, 2.0)) {
      return { x, z };
    }
  }
  return { x: 0, z: 0 };
}

function findSpawnPointAwayFromEnemies(room: GameRoom, teamId: number): { x: number; z: number } {
  const mapR = getMapRadius(room.mode);
  const maxR =
    isCompactArenaMode(room.mode)
      ? 52
      : Math.max(22, Math.min(mapR - 20, room.zone.currentRadius * 0.72));
  let best = findSafeSpawnPoint(10, maxR, room.mode);
  let bestMinEnemyDist = -1;

  for (let i = 0; i < 16; i++) {
    const cand = findSafeSpawnPoint(10, maxR, room.mode);
    const wx = room.zone.currentX + cand.x * 0.65;
    const wz = room.zone.currentZ + cand.z * 0.65;
    if (isInsideObstacle(wx, wz, room.mode, 1.8)) continue;

    let minDist = 9999;
    for (const other of room.combatants.values()) {
      if (!other.alive || other.teamId === teamId) continue;
      const d = Math.hypot(other.x - wx, other.z - wz);
      if (d < minDist) minDist = d;
    }
    if (minDist > bestMinEnemyDist) {
      bestMinEnemyDist = minDist;
      best = { x: wx, z: wz };
    }
  }

  return resolveMovementCollisions(best.x, best.z, groundHeightAt(best.x, best.z), 0.75, room.mode);
}

function rayIntersectsAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  maxDist: number,
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  const axes: [number, number, number, number][] = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ];

  for (const [o, d, bmin, bmax] of axes) {
    if (Math.abs(d) < 1e-6) {
      if (o < bmin || o > bmax) return null;
    } else {
      let t1 = (bmin - o) / d;
      let t2 = (bmax - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

// Fixed: handles point-blank origin inside or right next to target hit sphere!
function rayIntersectsSphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  maxDist: number,
): number | null {
  const lx = ox - cx;
  const ly = oy - cy;
  const lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz;
  const c = lx * lx + ly * ly + lz * lz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t1 = -b - s;
  const t2 = -b + s;
  if (t1 >= 0 && t1 <= maxDist) return t1;
  if (t1 < 0 && t2 >= 0) return 0;
  return null;
}

function getObstacleRayHitDist(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  mode: MatchMode,
): number {
  let closest = maxDist;
  const includeBr100 = mode === 'br_100';

  for (const ob of MAP_OBSTACLES) {
    if (ob.br100Only && !includeBr100) continue;
    const baseY = groundHeightAt(ob.x, ob.z);
    const t = rayIntersectsAABB(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      ob.x - ob.halfW,
      ob.x + ob.halfW,
      baseY - 0.5,
      baseY + ob.height,
      ob.z - ob.halfD,
      ob.z + ob.halfD,
      closest,
    );
    if (t !== null && t < closest) closest = t;
  }

  for (const b of MAP_BUILDINGS) {
    if (b.br100Only && !includeBr100) continue;
    for (const box of getBuildingWallAABBs(b)) {
      const t = rayIntersectsAABB(
        ox,
        oy,
        oz,
        dx,
        dy,
        dz,
        box.minX,
        box.maxX,
        box.minY,
        box.maxY,
        box.minZ,
        box.maxZ,
        closest,
      );
      if (t !== null && t < closest) closest = t;
    }
  }

  for (const tree of MAP_TREES) {
    if (tree.br100Only && !includeBr100) continue;
    const baseY = groundHeightAt(tree.x, tree.z);
    const tr = Math.max(0.45, tree.trunkRadius);
    const t = rayIntersectsAABB(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      tree.x - tr,
      tree.x + tr,
      baseY - 0.3,
      baseY + tree.height * 0.72,
      tree.z - tr,
      tree.z + tr,
      closest,
    );
    if (t !== null && t < closest) closest = t;
  }

  for (const rock of MAP_ROCKS) {
    if (rock.br100Only && !includeBr100) continue;
    const baseY = groundHeightAt(rock.x, rock.z);
    const rr = rock.collisionRadius * 0.92;
    const t = rayIntersectsAABB(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      rock.x - rr,
      rock.x + rr,
      baseY - 0.3,
      baseY + rock.height,
      rock.z - rr,
      rock.z + rr,
      closest,
    );
    if (t !== null && t < closest) closest = t;
  }

  return closest;
}

function spawnLootForMatch(room: GameRoom) {
  room.loot.clear();
  const mapR = getMapRadius(room.mode);

  const weaponLootPool: WeaponId[] = [
    'm416',
    'akm',
    'scar_l',
    'beryl',
    'aug',
    'qbz',
    'g36c',
    'ump45',
    'vector',
    'mp5k',
    'uzi',
    'p90',
    'thompson',
    'kar98k',
    'm24',
    'mosin',
    'sks',
    'mini14',
    'dp28',
    's12k',
    'dbs',
  ];

  // Multi-floor building loot + rooftop snipers/throwables
  let idx = 0;
  for (const b of MAP_BUILDINGS) {
    if (b.br100Only && room.mode !== 'br_100') continue;
    const baseGroundY = groundHeightAt(b.x, b.z);
    const roofY = baseGroundY + b.floors * b.floorHeight;

    const roofWep = idx % 2 === 0 ? 'kar98k' : idx % 3 === 0 ? 'm24' : 'sks';
    const lid = `loot_${++idx}`;
    room.loot.set(lid, {
      id: lid,
      kind: `weapon_${roofWep}`,
      x: b.x,
      y: roofY,
      z: b.z,
    });

    const roofGrenadeId = `loot_${++idx}`;
    room.loot.set(roofGrenadeId, {
      id: roofGrenadeId,
      kind: idx % 2 === 0 ? 'grenade' : 'smoke',
      x: b.x - 1.5,
      y: roofY,
      z: b.z + 1.1,
    });

    // Populate every interior floor (0 .. b.floors - 1)
    for (let f = 0; f < b.floors; f++) {
      const fy = baseGroundY + f * b.floorHeight + 0.14;
      const floorWep = weaponLootPool[(idx * 3 + f * 5) % weaponLootPool.length];
      const wId = `loot_${++idx}`;
      room.loot.set(wId, {
        id: wId,
        kind: `weapon_${floorWep}`,
        x: b.x + 1.4,
        y: fy,
        z: b.z - 0.8,
      });

      const gearKind: LootKind = f === 0 ? 'ammo' : f === 1 ? 'armor' : 'molotov';
      const gId = `loot_${++idx}`;
      room.loot.set(gId, {
        id: gId,
        kind: gearKind,
        x: b.x - 1.4,
        y: fy,
        z: b.z + 0.9,
      });

      if (f === 0 || room.mode === 'br_100') {
        const medId = `loot_${++idx}`;
        room.loot.set(medId, {
          id: medId,
          kind: f % 2 === 0 ? 'medkit' : 'grenade',
          x: b.x + 0.3,
          y: fy,
          z: b.z + 1.6,
        });
      }
    }
  }

  // Regional weapon, ammo, armor & throwable drops in every region
  for (const reg of MAP_REGIONS) {
    if (reg.br100Only && room.mode !== 'br_100') continue;
    if (Math.hypot(reg.x, reg.z) > mapR - 15) continue;
    const perReg = room.mode === 'br_100' ? 7 : 4;
    for (let k = 0; k < perReg; k++) {
      const ang = k * ((Math.PI * 2) / perReg) + idx * 0.3;
      const rad = room.mode === 'br_100' ? 14 + (k % 3) * 14 : 7.5;
      const lx = reg.x + Math.cos(ang) * rad;
      const lz = reg.z + Math.sin(ang) * rad;
      const kind: LootKind =
        k === 0
          ? `weapon_${weaponLootPool[(idx + k) % weaponLootPool.length]}`
          : k === 1
          ? 'ammo'
          : k === 2
          ? 'armor'
          : k === 3
          ? 'medkit'
          : k === 4
          ? 'grenade'
          : k === 5
          ? 'smoke'
          : 'molotov';
      const id = `loot_${++idx}`;
      room.loot.set(id, {
        id,
        kind,
        x: lx,
        y: groundHeightAt(lx, lz),
        z: lz,
      });
    }
  }

  // Guaranteed visible throwable crates near central plaza so grenades/smokes/molotovs are always on the ground
  const centralThrowables: Array<{ kind: LootKind; x: number; z: number }> = [
    { kind: 'grenade', x: 5.5, z: 6.5 },
    { kind: 'smoke', x: -5.5, z: 6.5 },
    { kind: 'molotov', x: 0, z: -7.5 },
    { kind: 'grenade', x: -12, z: -10 },
    { kind: 'smoke', x: 13, z: -11 },
    { kind: 'molotov', x: -13, z: 12 },
  ];
  for (const ct of centralThrowables) {
    const id = `loot_${++idx}`;
    const safe = resolveMovementCollisions(ct.x, ct.z, groundHeightAt(ct.x, ct.z), 0.6, room.mode);
    room.loot.set(id, {
      id,
      kind: ct.kind,
      x: safe.x,
      y: groundHeightAt(safe.x, safe.z),
      z: safe.z,
    });
  }

  const scatterCount = isCompactArenaMode(room.mode) ? 24 : room.mode === 'br_100' ? 280 : 62;
  const maxR = isCompactArenaMode(room.mode) ? 54 : mapR - 24;
  for (let i = 0; i < scatterCount; i++) {
    const pos = findSafeSpawnPoint(8, maxR, room.mode);
    let kind: LootKind;
    const mod = i % 9;
    if (mod === 0) kind = 'medkit';
    else if (mod === 1) kind = 'armor';
    else if (mod === 2) kind = 'ammo';
    else if (mod === 3 || mod === 4) kind = 'grenade';
    else if (mod === 5) kind = 'smoke';
    else if (mod === 6) kind = 'molotov';
    else kind = `weapon_${weaponLootPool[i % weaponLootPool.length]}`;
    const id = `loot_${++idx}`;
    room.loot.set(id, {
      id,
      kind,
      x: pos.x,
      y: groundHeightAt(pos.x, pos.z),
      z: pos.z,
    });
  }
}

function spawnVehiclesForMatch(room: GameRoom) {
  room.vehicles.clear();
  const cfg = MODE_CONFIGS[room.mode];
  if (!cfg.hasVehicles) return;

  const kinds: VehicleKind[] = ['suv', 'jeep', 'buggy', 'pickup'];
  const spots: Array<{ x: number; z: number; yaw: number }> = [
    { x: 0, z: 22, yaw: 0 },
    { x: -34, z: 0, yaw: Math.PI / 2 },
    { x: 36, z: 0, yaw: -Math.PI / 2 },
    { x: -64, z: -50, yaw: 0.4 },
    { x: 64, z: 54, yaw: -2.4 },
  ];

  if (room.mode === 'br_100') {
    // Spawn vehicles across all 21 regions & highway corridors on the 5.6km map
    for (const reg of MAP_REGIONS) {
      spots.push(
        { x: reg.x + 22, z: reg.z + 22, yaw: 0.6 },
        { x: reg.x - 28, z: reg.z - 22, yaw: -2.1 },
      );
    }
    for (const d of [280, 680, 1180, 1720, 2240]) {
      spots.push(
        { x: d, z: 9, yaw: -Math.PI / 2 },
        { x: -d, z: -9, yaw: Math.PI / 2 },
        { x: 9, z: d, yaw: Math.PI },
        { x: -9, z: -d, yaw: 0 },
      );
    }
  }

  spots.forEach((sp, i) => {
    const id = `veh_${i + 1}`;
    const kind = kinds[i % kinds.length];
    const safe = resolveMovementCollisions(sp.x, sp.z, groundHeightAt(sp.x, sp.z), 1.85, room.mode);
    room.vehicles.set(id, {
      id,
      kind,
      x: safe.x,
      y: groundHeightAt(safe.x, safe.z),
      z: safe.z,
      yaw: sp.yaw,
      speed: 0,
      hp: VEHICLE_SPECS[kind].maxHp,
      maxHp: VEHICLE_SPECS[kind].maxHp,
      tireHits: 0,
      tiresFlat: false,
      burningAt: null,
      exploded: false,
      driverId: null,
      lastAttackerId: null,
    });
  });
}

function spawnRecallTowers(room: GameRoom) {
  room.recallTowers = [];
  if (room.mode !== 'br_classic' && room.mode !== 'br_100') return;
  const mapR = getMapRadius(room.mode);
  const baseAngle = Math.random() * Math.PI * 2;
  const towerNames = ['برج الإحياء الشمالي', 'برج الإحياء الشرقي', 'برج الإحياء الغربي'];

  for (let i = 0; i < 3; i++) {
    const angle = baseAngle + (i * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.45;
    const dist = mapR * (0.42 + Math.random() * 0.34);
    const rawX = Math.cos(angle) * dist;
    const rawZ = Math.sin(angle) * dist;
    const safe = resolveMovementCollisions(rawX, rawZ, groundHeightAt(rawX, rawZ), 3.2, room.mode);
    room.recallTowers.push({
      id: `recall_tower_${i + 1}`,
      x: safe.x,
      y: groundHeightAt(safe.x, safe.z),
      z: safe.z,
      nameAr: towerNames[i],
    });
  }
}

function assignMatchSpawnPositions(room: GameRoom) {
  const mapR = getMapRadius(room.mode);
  const teamSpawnAnchors = new Map<number, { x: number; z: number }>();
  const teamSlotIdx = new Map<number, number>();
  const combatants = Array.from(room.combatants.values());
  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c.alive) continue;
    let pos: { x: number; z: number };
    if (isCompactArenaMode(room.mode)) {
      const slot = teamSlotIdx.get(c.teamId) || 0;
      teamSlotIdx.set(c.teamId, slot + 1);
      const zSpread = slot === 0 ? -4.5 : 4.5;
      pos = resolveMovementCollisions(c.teamId === 1 ? -34 : 34, room.mode === 'custom_room' ? zSpread : 0, 0, 0.8, room.mode);
    } else {
      if (!teamSpawnAnchors.has(c.teamId)) {
        const minR = c.isBot ? 45 : 35;
        const maxR = room.mode === 'br_100' ? mapR - 140 : mapR - 22;
        teamSpawnAnchors.set(c.teamId, findSafeSpawnPoint(minR, maxR, room.mode));
      }
      const anchor = teamSpawnAnchors.get(c.teamId)!;
      const a = (i + 1) * 1.65;
      const rx = anchor.x + Math.cos(a) * 4.5;
      const rz = anchor.z + Math.sin(a) * 4.5;
      pos = resolveMovementCollisions(rx, rz, groundHeightAt(rx, rz), 0.75, room.mode);
    }
    c.x = pos.x;
    c.z = pos.z;
    c.y = groundHeightAt(pos.x, pos.z);
    c.yaw = Math.atan2(-pos.x, -pos.z);
    c.pitch = 0;
    c.vehicleId = null;
    c.aiTargetX = pos.x;
    c.aiTargetZ = pos.z;
  }
}

function startMatch(room: GameRoom) {
  for (const [id, c] of room.combatants.entries()) {
    if (c.isBot) room.combatants.delete(id);
  }

  const cfg = MODE_CONFIGS[room.mode];
  const hasWarmup = room.mode === 'br_classic' || room.mode === 'br_100';
  const durationSec = getRoomDurationSec(room);
  const now = Date.now();
  room.phase = 'playing';
  room.warmupEndTime = hasWarmup ? now + 20000 : 0;
  room.matchStartTime = hasWarmup ? now + 20000 : now;
  room.matchEndTime = durationSec > 0 ? now + durationSec * 1000 : 0;
  room.teamScores = { 1: 0, 2: 0, 3: 0, 4: 0 };
  room.airdropCount = 0;
  room.winnerTextAr = undefined;
  room.winnerTeamId = undefined;
  room.winnerPlayerId = undefined;
  room.projectiles = [];
  room.activeEffects = [];
  room.zone = createInitialZone(room.mode);

  const humans = Array.from(room.combatants.values()).filter((c) => !c.isBot);

  for (let i = 0; i < humans.length; i++) {
    const h = humans[i];
    if (room.mode === 'duel_1v1') {
      h.teamId = (i % 2) + 1;
    } else if (room.mode === 'custom_room') {
      h.teamId = h.teamId === 2 ? 2 : 1;
    } else if ((room.mode === 'br_classic' || room.mode === 'br_100') && room.brFormat === 'solo') {
      h.teamId = 1000 + i;
    } else {
      h.teamId = sanitizeTeamId(h.teamId);
    }

    const armorBonus = getArmorVestById(h.armorVestId).armorBonus;
    h.hp = 100;
    h.armor = Math.min(100 + armorBonus, 50 + armorBonus);
    h.alive = true;
    h.knocked = false;
    h.bleedHp = 100;
    h.reviveProgress = 0;
    h.revivingTargetId = null;
    h.revivingStartedAt = 0;
    h.recallsUsed = 0;
    h.lastKnockedById = null;
    h.recentDamagers.clear();
    h.respawnAt = undefined;
    h.kills = 0;
    h.assists = 0;
    h.deaths = 0;
    h.damageDealt = 0;
    h.weaponId = 'm416';
    h.reserveWeaponId = 'ump45';
    h.medkits = 2;
    h.armorPlates = 2;
    h.grenades = 2;
    h.smokes = 2;
    h.molotovs = 1;
    h.ammoReserve = createAmmoReserveMap(4);
    h.crouching = false;
    h.movingSpeed = 0;
    h.vehicleId = null;
    h.ready = false;

    recordLeaderboardStat(h.name, h.outfitId, { matchesDelta: 1 });
  }

  // Stage 6 custom_room: 0 bots when both sides have humans (free 1v1 / 2v2 / 2v1 / 3v1 etc.);
  // if all humans chose the same team (or solo), spawn rival bots on the opposite side so everyone can enter freely!
  const t1Humans = humans.filter((h) => h.teamId === 1).length;
  const t2Humans = humans.filter((h) => h.teamId === 2).length;
  const botCount =
    room.mode === 'custom_room'
      ? t1Humans > 0 && t2Humans > 0
        ? 0
        : Math.max(1, Math.min(4, humans.length))
      : Math.max(0, cfg.maxCombatants - humans.length);
  const teamMemberCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const h of humans) {
    if (h.teamId >= 1 && h.teamId <= 4) {
      teamMemberCounts[h.teamId] += 1;
    }
  }

  const starterBotWeapons: WeaponId[] = ['m416', 'akm', 'scar_l', 'ump45', 'vector', 'qbz', 'mp5k', 'dp28'];

  for (let b = 0; b < botCount; b++) {
    const botId = `bot_${b + 1}`;
    let teamId = 2;
    if (room.mode === 'duel_1v1' || room.mode === 'custom_room') {
      teamId = t1Humans === 0 ? 1 : 2;
    } else if (room.mode === 'br_100') {
      if (room.brFormat === 'solo') {
        teamId = 100 + b;
      } else {
        let assigned = false;
        for (let t = 1; t <= 4; t++) {
          if (teamMemberCounts[t] < 4) {
            teamId = t;
            teamMemberCounts[t] += 1;
            assigned = true;
            break;
          }
        }
        if (!assigned) {
          teamId = 5 + Math.floor((b - 12) / 4);
        }
      }
    } else if (room.mode === 'br_classic') {
      if (room.brFormat === 'solo') {
        teamId = 10 + b;
      } else {
        let assigned = false;
        for (let t = 1; t <= 4; t++) {
          if (teamMemberCounts[t] < 4) {
            teamId = t;
            teamMemberCounts[t] += 1;
            assigned = true;
            break;
          }
        }
        if (!assigned) {
          teamId = 5 + Math.floor(b / 4);
        }
      }
    } else {
      let minTeam = 1;
      for (let t = 2; t <= 4; t++) {
        if (teamMemberCounts[t] < teamMemberCounts[minTeam]) minTeam = t;
      }
      teamId = minTeam;
      teamMemberCounts[teamId] += 1;
    }

    const outfit = OUTFITS[(b * 17 + 3) % OUTFITS.length].id;
    const helmet = HELMETS[(b * 5) % HELMETS.length].id;
    const armorVest = ARMOR_VESTS[(b * 3) % ARMOR_VESTS.length].id;
    const startWeapon = starterBotWeapons[b % starterBotWeapons.length];

    room.combatants.set(botId, {
      id: botId,
      name: `${BOT_CALLSIGNS[b % BOT_CALLSIGNS.length]}${room.mode === 'br_100' ? `-${b + 1}` : ''}`,
      isBot: true,
      teamId,
      avatarId: ['falcon', 'wolf', 'lion', 'tiger', 'eagle', 'fox', 'bear', 'cat', 'panda', 'giraffe'][b % 10],
      customAvatarData: '',
      outfitId: outfit,
      helmetId: helmet,
      armorVestId: armorVest,
      weaponSkinId: 'skin_weapon_default',
      x: 0,
      y: 0,
      z: 0,
      yaw: Math.random() * Math.PI * 2,
      pitch: 0,
      hp: 100,
      armor: 40,
      alive: true,
      knocked: false,
      bleedHp: 100,
      reviveProgress: 0,
      revivingTargetId: null,
      revivingStartedAt: 0,
      recallsUsed: 0,
      lastKnockedById: null,
      recentDamagers: new Map(),
      kills: 0,
      assists: 0,
      deaths: 0,
      damageDealt: 0,
      weaponId: startWeapon,
      reserveWeaponId: null,
      medkits: 2,
      armorPlates: 1,
      grenades: 1,
      smokes: 1,
      molotovs: 0,
      ammoReserve: createAmmoReserveMap(4),
      crouching: false,
      movingSpeed: 0,
      vehicleId: null,
      lastShotAt: 0,
      lastBurnNoticeAt: 0,
      lastRoadkillAt: 0,
      lastVehicleToggleAt: 0,
      aiTargetX: 0,
      aiTargetZ: 0,
      aiNextThinkAt: 0,
      aiNextScanAt: now + (b % 6) * 55,
      aiCachedTargetId: null,
      aiStrafeDir: b % 2 === 0 ? 1 : -1,
      aiBurstCount: 0,
      aiBurstCooldownUntil: 0,
      aiCrouchUntil: 0,
    });
  }

  if (hasWarmup) {
    // 20-second in-map warmup staging area around the Central Plaza
    const list = Array.from(room.combatants.values());
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const angle = (i / Math.max(1, list.length)) * Math.PI * 2;
      const rad = 8 + (i % 7) * 2.5;
      const rx = Math.cos(angle) * rad;
      const rz = Math.sin(angle) * rad;
      const pos = resolveMovementCollisions(rx, rz, groundHeightAt(rx, rz), 0.65, room.mode);
      c.x = pos.x;
      c.z = pos.z;
      c.y = groundHeightAt(pos.x, pos.z);
      c.yaw = Math.atan2(-pos.x, -pos.z);
      c.aiTargetX = (Math.random() - 0.5) * 26;
      c.aiTargetZ = (Math.random() - 0.5) * 26;
    }
  } else {
    assignMatchSpawnPositions(room);
  }

  spawnLootForMatch(room);
  spawnVehiclesForMatch(room);
  spawnRecallTowers(room);

  const playersList = Array.from(room.combatants.values()).map(toSnapshot);
  const lootList = Array.from(room.loot.values());
  const vehiclesList = Array.from(room.vehicles.values()).map(toVehicleState);
  const remSec = getMatchRemainingSec(room, now);
  const warmupSec = getWarmupRemainingSec(room, now);

  for (const h of humans) {
    sendMsg(h.ws, {
      type: 'match_started',
      mode: room.mode,
      customRule: room.customRule,
      players: playersList,
      loot: lootList,
      vehicles: vehiclesList,
      recallTowers: room.recallTowers,
      zone: room.zone,
      spawnX: h.x,
      spawnZ: h.z,
      warmupRemainingSec: warmupSec,
      matchRemainingSec: remSec,
      teamScores: { ...room.teamScores },
    });
    sendMsg(h.ws, {
      type: 'inventory_sync',
      weaponId: h.weaponId,
      reserveWeaponId: h.reserveWeaponId,
      medkits: h.medkits,
      armorPlates: h.armorPlates,
      grenades: h.grenades,
      smokes: h.smokes,
      molotovs: h.molotovs,
      ammoReserve: h.ammoReserve,
      hp: h.hp,
      armor: h.armor,
    });
  }

  broadcastRoom(room, { type: 'room_state', roomState: buildRoomState(room, now) });
}

function respawnCombatant(room: GameRoom, c: ServerCombatant) {
  const pos = findSpawnPointAwayFromEnemies(room, c.teamId);
  const armorBonus = getArmorVestById(c.armorVestId).armorBonus;
  c.x = pos.x;
  c.z = pos.z;
  c.y = groundHeightAt(pos.x, pos.z);
  c.yaw = Math.atan2(-pos.x, -pos.z);
  c.pitch = 0;
  c.hp = 100;
  c.armor = Math.min(100 + armorBonus, 50 + armorBonus);
  c.alive = true;
  c.knocked = false;
  c.bleedHp = 100;
  c.reviveProgress = 0;
  c.revivingTargetId = null;
  c.revivingStartedAt = 0;
  c.lastKnockedById = null;
  c.recentDamagers.clear();
  c.respawnAt = undefined;
  c.crouching = false;
  c.movingSpeed = 0;
  c.vehicleId = null;
  c.medkits = Math.max(c.medkits, 2);
  c.armorPlates = Math.max(c.armorPlates, 1);
  c.grenades = Math.max(c.grenades, 1);
  c.smokes = Math.max(c.smokes, 1);
  c.ammoReserve = createAmmoReserveMap(4);

  if (!c.isBot) {
    sendMsg(c.ws, {
      type: 'inventory_sync',
      weaponId: c.weaponId,
      reserveWeaponId: c.reserveWeaponId,
      medkits: c.medkits,
      armorPlates: c.armorPlates,
      grenades: c.grenades,
      smokes: c.smokes,
      molotovs: c.molotovs,
      ammoReserve: c.ammoReserve,
      hp: c.hp,
      armor: c.armor,
      pickupNameAr: 'عدت للمعركة!',
    });
  }
}

function toVehicleState(v: ServerVehicle): VehicleState {
  return {
    id: v.id,
    kind: v.kind,
    x: v.x,
    y: v.y,
    z: v.z,
    yaw: v.yaw,
    speed: v.speed,
    hp: Math.round(v.hp),
    maxHp: v.maxHp,
    tireHits: v.tireHits,
    tiresFlat: v.tiresFlat,
    burningAt: v.burningAt,
    exploded: v.exploded,
    driverId: v.driverId,
  };
}

function toSnapshot(c: ServerCombatant): CombatantSnapshot {
  return {
    id: c.id,
    name: c.name,
    isBot: c.isBot,
    teamId: c.teamId,
    avatarId: c.avatarId,
    customAvatarData: c.customAvatarData,
    outfitId: c.outfitId,
    helmetId: c.helmetId,
    armorVestId: c.armorVestId,
    weaponSkinId: c.weaponSkinId,
    x: c.x,
    y: c.y,
    z: c.z,
    yaw: c.yaw,
    pitch: c.pitch,
    hp: Math.round(c.hp),
    armor: Math.round(c.armor),
    alive: c.alive,
    knocked: c.knocked,
    bleedHp: Math.round(c.bleedHp),
    reviveProgress: Number(c.reviveProgress.toFixed(2)),
    revivingTargetId: c.revivingTargetId,
    recallsUsed: c.recallsUsed,
    respawnAt: c.respawnAt,
    kills: c.kills,
    assists: c.assists,
    deaths: c.deaths,
    damageDealt: Math.round(c.damageDealt),
    weaponId: c.weaponId,
    crouching: c.crouching,
    movingSpeed: c.movingSpeed,
    vehicleId: c.vehicleId,
    ready: c.ready,
  };
}

function releaseDriverVehicle(room: GameRoom, c: ServerCombatant) {
  if (!c.vehicleId) return;
  const veh = room.vehicles.get(c.vehicleId);
  if (veh && veh.driverId === c.id) {
    veh.driverId = null;
    veh.speed = 0;
  }
  c.vehicleId = null;
}

function rayHitVehicle(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  veh: ServerVehicle,
  maxDist: number,
): { dist: number; isTire: boolean } | null {
  if (veh.hp <= 0 || veh.exploded) return null;
  const relOx = ox - veh.x;
  const relOy = oy - veh.y;
  const relOz = oz - veh.z;
  // Rough sphere early-out
  if (relOx * relOx + relOz * relOz > maxDist * maxDist + 25) return null;

  const cosY = Math.cos(-veh.yaw);
  const sinY = Math.sin(-veh.yaw);
  const lox = relOx * cosY - relOz * sinY;
  const loz = relOx * sinY + relOz * cosY;
  const ldx = dx * cosY - dz * sinY;
  const ldz = dx * sinY + dz * cosY;

  const t = rayIntersectsAABB(lox, relOy, loz, ldx, dy, ldz, -1.32, 1.32, 0.0, 1.85, -2.4, 2.4, maxDist);
  if (t === null) return null;

  const hx = lox + ldx * t;
  const hy = relOy + dy * t;
  const hz = loz + ldz * t;
  const isTire = hy <= 0.88 && Math.abs(hx) >= 0.72 && Math.abs(hz) >= 0.75 && Math.abs(hz) <= 2.15;
  return { dist: t, isTire };
}

function explodeVehicle(
  room: GameRoom,
  veh: ServerVehicle,
  attacker: ServerCombatant | null,
  now: number,
) {
  if (veh.exploded) return;
  veh.exploded = true;
  veh.hp = 0;
  veh.speed = 0;
  veh.burningAt = null;

  const radius = 10.5;
  broadcastRoom(room, {
    type: 'explosion_event',
    explosion: {
      id: `veh_exp_${veh.id}_${now}`,
      kind: 'vehicle',
      x: veh.x,
      y: veh.y + 0.9,
      z: veh.z,
      color: '#f97316',
      radius,
    },
  });

  if (veh.driverId) {
    const driver = room.combatants.get(veh.driverId);
    veh.driverId = null;
    if (driver && driver.alive) {
      driver.vehicleId = null;
      if (!driver.isBot) {
        sendMsg(driver.ws, { type: 'vehicle_sync', vehicleId: null, x: driver.x, y: driver.y, z: driver.z });
      }
      driver.knocked = false;
      eliminateCombatant(room, attacker, driver, 'vehicle', false, now);
    }
  }

  for (const target of room.combatants.values()) {
    if (!target.alive) continue;
    const d = Math.hypot(target.x - veh.x, target.y + 0.8 - (veh.y + 0.8), target.z - veh.z);
    if (d > radius) continue;
    const dmg = Math.max(12, 85 * (1 - d / radius));
    applyDamageToCombatant(room, attacker, target, dmg, 'vehicle', false, now);
  }
}

function handleShot(
  room: GameRoom,
  shooter: ServerCombatant,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  weaponId: WeaponId,
) {
  if (!shooter.alive || shooter.knocked || shooter.vehicleId || room.phase !== 'playing') return;
  const spec = WEAPONS[weaponId];
  if (!spec) return;

  const now = Date.now();
  if (now - shooter.lastShotAt < spec.fireRateMs * 0.78) return;
  shooter.lastShotAt = now;

  const inWarmup = room.warmupEndTime > 0 && now < room.warmupEndTime;

  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-5) return;
  const baseDx = dx / len;
  const baseDy = dy / len;
  const baseDz = dz / len;

  const pellets = spec.pellets || 1;
  const hitSummary = new Map<string, { target: ServerCombatant; damage: number; headshot: boolean }>();
  const hitVehicles = new Map<string, { veh: ServerVehicle; tireHits: number; bodyDmg: number }>();

  for (let p = 0; p < pellets; p++) {
    let ndx = baseDx;
    let ndy = baseDy;
    let ndz = baseDz;
    if (pellets > 1) {
      ndx += (Math.random() - 0.5) * 0.095;
      ndy += (Math.random() - 0.5) * 0.06;
      ndz += (Math.random() - 0.5) * 0.095;
      const plen = Math.hypot(ndx, ndy, ndz);
      ndx /= plen;
      ndy /= plen;
      ndz /= plen;
    }

    const wallDist = getObstacleRayHitDist(ox, oy, oz, ndx, ndy, ndz, spec.range, room.mode);
    let bestDist = wallDist;
    let hitTarget: ServerCombatant | null = null;
    let hitHead = false;
    let hitVehicle: { veh: ServerVehicle; isTire: boolean } | null = null;

    if (!inWarmup) {
      for (const veh of room.vehicles.values()) {
        if (veh.exploded || veh.hp <= 0) continue;
        if (veh.driverId === shooter.id) continue;
        const vh = rayHitVehicle(ox, oy, oz, ndx, ndy, ndz, veh, bestDist);
        if (vh && vh.dist < bestDist) {
          bestDist = vh.dist;
          hitVehicle = { veh, isTire: vh.isTire };
        }
      }

      for (const target of room.combatants.values()) {
        if (!target.alive || target.id === shooter.id) continue;
        if (target.teamId === shooter.teamId) continue;

        const headY = target.knocked ? target.y + 0.55 : target.y + (target.crouching ? 1.18 : 1.56);
        const tHead = rayIntersectsSphere(ox, oy, oz, ndx, ndy, ndz, target.x, headY, target.z, 0.34, bestDist);
        if (tHead !== null && tHead < bestDist) {
          bestDist = tHead;
          hitTarget = target;
          hitHead = true;
          hitVehicle = null;
        }

        const torsoY = target.knocked ? target.y + 0.38 : target.y + (target.crouching ? 0.78 : 1.06);
        const tTorso = rayIntersectsSphere(ox, oy, oz, ndx, ndy, ndz, target.x, torsoY, target.z, 0.54, bestDist);
        if (tTorso !== null && tTorso < bestDist) {
          bestDist = tTorso;
          hitTarget = target;
          hitHead = false;
          hitVehicle = null;
        }

        const pelvisY = target.knocked ? target.y + 0.28 : target.y + (target.crouching ? 0.42 : 0.62);
        const tPelvis = rayIntersectsSphere(ox, oy, oz, ndx, ndy, ndz, target.x, pelvisY, target.z, 0.48, bestDist);
        if (tPelvis !== null && tPelvis < bestDist) {
          bestDist = tPelvis;
          hitTarget = target;
          hitHead = false;
          hitVehicle = null;
        }

        if (!shooter.isBot && !hitTarget && !hitVehicle) {
          const tx = target.x - ox;
          const tz = target.z - oz;
          const horizDist = Math.hypot(tx, tz);
          const vertDiff = Math.abs(target.y + 0.85 - oy);
          if (horizDist < 2.5 && vertDiff < 1.75 && horizDist < wallDist) {
            const dot = (tx * ndx + tz * ndz) / Math.max(0.001, horizDist);
            if (dot > 0.72) {
              bestDist = horizDist;
              hitTarget = target;
              hitHead = false;
            }
          }
        }
      }
    }

    const toX = ox + ndx * bestDist;
    const toY = oy + ndy * bestDist;
    const toZ = oz + ndz * bestDist;

    if (p === 0) {
      broadcastRoom(room, {
        type: 'shot_fired',
        shot: {
          shooterId: shooter.id,
          weaponId,
          fromX: ox,
          fromY: oy,
          fromZ: oz,
          toX,
          toY,
          toZ,
          hitPlayerId: hitTarget?.id,
          headshot: hitHead,
        },
      });
    }

    if (hitVehicle) {
      const hv = hitVehicles.get(hitVehicle.veh.id) || { veh: hitVehicle.veh, tireHits: 0, bodyDmg: 0 };
      if (hitVehicle.isTire) {
        hv.tireHits += 1;
        hv.bodyDmg += 6;
      } else {
        hv.bodyDmg += spec.damage * 1.4;
      }
      hitVehicles.set(hitVehicle.veh.id, hv);
    } else if (hitTarget) {
      let rawDmg = spec.damage * (hitHead ? spec.headshotMult : 1);
      if (!spec.isSniper && bestDist > spec.range * 0.55) {
        rawDmg *= 0.8;
      }
      if (shooter.isBot) {
        rawDmg *= 0.58;
      }
      const prev = hitSummary.get(hitTarget.id);
      if (prev) {
        prev.damage += rawDmg;
        prev.headshot = prev.headshot || hitHead;
      } else {
        hitSummary.set(hitTarget.id, { target: hitTarget, damage: rawDmg, headshot: hitHead });
      }
    }
  }

  for (const { veh, tireHits, bodyDmg } of hitVehicles.values()) {
    if (veh.exploded) continue;
    const driver = veh.driverId ? room.combatants.get(veh.driverId) : null;
    if (driver && driver.teamId === shooter.teamId) continue;
    veh.lastAttackerId = shooter.id;
    const prevFlat = veh.tiresFlat;
    const prevBurn = Boolean(veh.burningAt);
    veh.tireHits += tireHits;
    if (veh.tireHits >= 5) {
      veh.tiresFlat = true;
    }
    veh.hp = Math.max(0, veh.hp - bodyDmg);
    if (!shooter.isBot) {
      sendMsg(shooter.ws, {
        type: 'hit_confirm',
        targetId: veh.id,
        damage: Math.round(bodyDmg),
        headshot: false,
        killed: veh.hp <= 0,
      });
    }
    if (!prevFlat && veh.tiresFlat && driver && !driver.isBot) {
      sendMsg(driver.ws, {
        type: 'vehicle_alert',
        message: 'تم ثقب إطارات السيارة! السرعة انخفضت والتوازن مختل!',
        severity: 'warn',
      });
    }
    if (veh.hp > 0 && veh.hp <= veh.maxHp * 0.18 && !prevBurn) {
      veh.burningAt = now + 4500;
      if (driver && !driver.isBot) {
        sendMsg(driver.ws, {
          type: 'vehicle_alert',
          message: 'تحذير: السيارة تحترق! اخرج فوراً قبل الانفجار!',
          severity: 'danger',
        });
      }
    }
    if (veh.hp <= 0) {
      explodeVehicle(room, veh, shooter, now);
    }
  }

  for (const { target, damage: rawDmg, headshot } of hitSummary.values()) {
    const helmetSpec = getHelmetById(target.helmetId);
    const vestSpec = getArmorVestById(target.armorVestId);
    const gearMitigation = headshot ? helmetSpec.headshotReduction : vestSpec.bulletReduction;
    const afterGearDmg = rawDmg * (1 - gearMitigation);

    let armorAbsorb = 0;
    if (target.armor > 0 && !target.knocked) {
      armorAbsorb = Math.min(target.armor, afterGearDmg * 0.45);
      target.armor = Math.max(0, target.armor - armorAbsorb);
    }
    const finalDmg = Math.max(3, afterGearDmg - armorAbsorb * 0.85);
    applyDamageToCombatant(room, shooter, target, finalDmg, weaponId, headshot, now);
  }
}

function hasLivingUprightTeammate(room: GameRoom, target: ServerCombatant): boolean {
  for (const other of room.combatants.values()) {
    if (other.id !== target.id && other.teamId === target.teamId && other.alive && !other.knocked) {
      return true;
    }
  }
  return false;
}

function eliminateCombatant(
  room: GameRoom,
  attacker: ServerCombatant | null,
  target: ServerCombatant,
  weaponId: WeaponId | 'grenade' | 'molotov' | 'vehicle' | 'zone',
  headshot: boolean,
  now: number,
) {
  if (!target.alive) return;
  const cfg = MODE_CONFIGS[room.mode];
  target.alive = false;
  target.knocked = false;
  target.bleedHp = 0;
  target.reviveProgress = 0;
  target.deaths += 1;
  releaseDriverVehicle(room, target);

  if (isRoomRespawnEnabled(room)) {
    target.respawnAt = now + cfg.respawnDelayMs;
  }

  const effectiveKiller =
    attacker && attacker.id !== target.id
      ? attacker
      : target.lastKnockedById
      ? room.combatants.get(target.lastKnockedById) || null
      : null;

  if (effectiveKiller && effectiveKiller.id !== target.id) {
    effectiveKiller.kills += 1;
    room.teamScores[effectiveKiller.teamId] = (room.teamScores[effectiveKiller.teamId] || 0) + 1;
    if (!effectiveKiller.isBot) {
      recordLeaderboardStat(effectiveKiller.name, effectiveKiller.outfitId, { killsDelta: 1 });
    }
  }

  // Credit assists to teammates who knocked or damaged the victim recently
  const creditedAssists = new Set<string>();
  if (target.lastKnockedById && effectiveKiller && target.lastKnockedById !== effectiveKiller.id) {
    const knocker = room.combatants.get(target.lastKnockedById);
    if (knocker && knocker.teamId === effectiveKiller.teamId) {
      knocker.assists += 1;
      creditedAssists.add(knocker.id);
    }
  }
  for (const [dmgId, dmgAt] of target.recentDamagers.entries()) {
    if (creditedAssists.has(dmgId)) continue;
    if (effectiveKiller && dmgId === effectiveKiller.id) continue;
    if (now - dmgAt > 15000) continue;
    const assister = room.combatants.get(dmgId);
    if (assister && (!effectiveKiller || assister.teamId === effectiveKiller.teamId)) {
      assister.assists += 1;
      creditedAssists.add(dmgId);
    }
  }
  target.recentDamagers.clear();
  target.lastKnockedById = null;

  const entry: KillFeedEntry = {
    id: `kf_${now}_${Math.random().toString(36).slice(2, 6)}`,
    killerName: effectiveKiller ? effectiveKiller.name : weaponId === 'zone' ? 'الزون الأزرق' : 'الانفجار',
    victimName: target.name,
    weaponId,
    headshot,
    timestamp: now,
  };
  broadcastRoom(room, { type: 'kill_feed', entry });
}

function applyDamageToCombatant(
  room: GameRoom,
  attacker: ServerCombatant | null,
  target: ServerCombatant,
  finalDmg: number,
  weaponId: WeaponId | 'grenade' | 'molotov' | 'vehicle',
  headshot: boolean,
  now: number,
) {
  if (!target.alive) return;
  if (room.warmupEndTime > 0 && now < room.warmupEndTime) return;

  if (attacker && attacker.id !== target.id) {
    attacker.damageDealt += finalDmg;
    target.recentDamagers.set(attacker.id, now);
  }

  let knockedNow = false;
  let killed = false;

  if (target.knocked) {
    target.bleedHp = Math.max(0, target.bleedHp - finalDmg * 1.15);
    if (target.bleedHp <= 0) {
      killed = true;
      eliminateCombatant(room, attacker, target, weaponId, headshot, now);
    }
  } else {
    target.hp = Math.max(0, target.hp - finalDmg);
    if (target.hp <= 0) {
      const canKnock = !isRoomRespawnEnabled(room) && hasLivingUprightTeammate(room, target);
      if (canKnock) {
        target.knocked = true;
        target.hp = 100;
        target.bleedHp = 100;
        target.reviveProgress = 0;
        target.lastKnockedById = attacker && attacker.id !== target.id ? attacker.id : null;
        releaseDriverVehicle(room, target);
        knockedNow = true;
      } else {
        killed = true;
        eliminateCombatant(room, attacker, target, weaponId, headshot, now);
      }
    }
  }

  if (attacker && !attacker.isBot && attacker.id !== target.id) {
    sendMsg(attacker.ws, {
      type: 'hit_confirm',
      targetId: target.id,
      damage: Math.round(finalDmg),
      headshot,
      killed,
      knocked: knockedNow,
    });
  }

  if (!target.isBot) {
    if (weaponId === 'molotov' && !killed && !knockedNow && now - target.lastBurnNoticeAt < 450) {
      return;
    }
    if (weaponId === 'molotov') {
      target.lastBurnNoticeAt = now;
    }
    sendMsg(target.ws, {
      type: 'damage_taken',
      fromX: attacker ? attacker.x : target.x,
      fromZ: attacker ? attacker.z : target.z,
      damage: Math.round(finalDmg),
      newHp: Math.round(target.knocked ? target.bleedHp : target.hp),
      newArmor: Math.round(target.armor),
    });
  }
}

function applyLootPickupToCombatant(room: GameRoom, c: ServerCombatant, lootId: string): string | null {
  const item = room.loot.get(lootId);
  if (!item) return null;
  room.loot.delete(lootId);
  let pickupNameAr = 'إمدادات';
  const maxArmor = 100 + getArmorVestById(c.armorVestId).armorBonus;

  if (item.kind === 'medkit') {
    c.medkits += 1;
    pickupNameAr = 'حقيبة إسعاف';
  } else if (item.kind === 'armor') {
    c.armorPlates += 1;
    c.armor = Math.min(maxArmor, c.armor + 65);
    pickupNameAr = 'درع تكتيكي + لوح درع [T]';
  } else if (item.kind === 'ammo') {
    for (const wid of WEAPON_IDS) {
      c.ammoReserve[wid] = (c.ammoReserve[wid] || 0) + WEAPONS[wid].magSize * 2;
    }
    pickupNameAr = 'صندوق ذخيرة شامل';
  } else if (item.kind === 'grenade') {
    c.grenades += 1;
    pickupNameAr = 'قنبلة نيد يدوية [3]';
  } else if (item.kind === 'smoke') {
    c.smokes += 1;
    pickupNameAr = 'قنبلة سموك دخانية [4]';
  } else if (item.kind === 'molotov') {
    c.molotovs += 1;
    pickupNameAr = 'زجاجة مولوتوف حارقة [5]';
  } else if (item.kind === 'airdrop') {
    const rareList: WeaponId[] = ['awm', 'barrett', 'groza', 'mk14', 'mg3', 'm249'];
    const rareWep = rareList[Math.floor(Math.random() * rareList.length)];
    c.reserveWeaponId = c.weaponId;
    c.weaponId = rareWep;
    c.armor = maxArmor;
    c.armorPlates += 1;
    c.grenades += 1;
    c.smokes += 1;
    c.hp = Math.min(100, c.hp + 45);
    c.medkits += 2;
    c.ammoReserve[rareWep] = (c.ammoReserve[rareWep] || 0) + WEAPONS[rareWep].magSize * 4;
    pickupNameAr = `صندوق الإمدادات (${WEAPONS[rareWep].name} + درع كامل)`;
  } else if (item.kind.startsWith('weapon_')) {
    const wId = item.kind.replace('weapon_', '') as WeaponId;
    if (VALID_WEAPONS.has(wId)) {
      if (c.weaponId !== wId) {
        c.reserveWeaponId = c.weaponId;
        c.weaponId = wId;
      }
      c.ammoReserve[wId] = (c.ammoReserve[wId] || 0) + WEAPONS[wId].magSize * 3;
      pickupNameAr = WEAPONS[wId].nameAr;
    }
  }

  return pickupNameAr;
}

function pointToSegmentDist2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-5) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function detonateProjectile(room: GameRoom, proj: ServerProjectile, now: number) {
  const skin = getSkinById(proj.skinId);
  const owner = room.combatants.get(proj.ownerId) || null;

  if (proj.kind === 'grenade') {
    // 5s fuse frag grenade with distance-graded blast damage across 15m radius
    const radius = 15;
    const ev: ExplosionEvent = {
      id: `exp_${proj.id}`,
      kind: 'grenade',
      x: proj.x,
      y: proj.y,
      z: proj.z,
      color: skin.effectColor,
      radius,
    };
    broadcastRoom(room, { type: 'explosion_event', explosion: ev });

    for (const target of room.combatants.values()) {
      if (!target.alive) continue;
      if (owner && target.teamId === owner.teamId && target.id !== owner.id) continue;
      const dist = Math.hypot(target.x - proj.x, target.y + 0.9 - proj.y, target.z - proj.z);
      if (dist > radius) continue;

      let baseDmg = 0;
      if (dist <= 2) baseDmg = 72;
      else if (dist <= 5.5) baseDmg = 50;
      else if (dist <= 10) baseDmg = 28;
      else baseDmg = 12;

      if (owner && target.id === owner.id) {
        baseDmg *= 0.45;
      }

      const vestMit = getArmorVestById(target.armorVestId).bulletReduction * 0.6;
      const dmg = Math.max(4, baseDmg * (1 - vestMit));
      applyDamageToCombatant(room, owner, target, dmg, 'grenade', false, now);
    }
  } else if (proj.kind === 'smoke') {
    // Ground-impact incendiary smoke cloud covering 15m x 15m (radius 7.5m) for 10 seconds
    const radius = 7.5;
    broadcastRoom(room, {
      type: 'explosion_event',
      explosion: {
        id: `exp_${proj.id}`,
        kind: 'molotov',
        x: proj.x,
        y: proj.y,
        z: proj.z,
        color: skin.effectColor,
        radius,
      },
    });
    room.activeEffects.push({
      id: `eff_${proj.id}`,
      kind: 'smoke',
      ownerId: proj.ownerId,
      color: skin.effectColor,
      x: proj.x,
      y: proj.y,
      z: proj.z,
      radius,
      expiresAt: now + 10000,
    });
  } else if (proj.kind === 'molotov') {
    // Ground-impact fire pool covering 15m x 15m (radius 7.5m) for 10 seconds
    const radius = 7.5;
    const ev: ExplosionEvent = {
      id: `exp_${proj.id}`,
      kind: 'molotov',
      x: proj.x,
      y: proj.y,
      z: proj.z,
      color: skin.effectColor,
      radius,
    };
    broadcastRoom(room, { type: 'explosion_event', explosion: ev });
    room.activeEffects.push({
      id: `eff_${proj.id}`,
      kind: 'fire',
      ownerId: proj.ownerId,
      color: skin.effectColor,
      x: proj.x,
      y: proj.y,
      z: proj.z,
      radius,
      expiresAt: now + 10000,
    });
  }
}

function updateRoomTick(room: GameRoom, dt: number, now: number) {
  if (room.phase !== 'playing') return;

  const cfg = MODE_CONFIGS[room.mode];
  const mapR = getMapRadius(room.mode);

  // Transition out of 20-second Warmup Staging Plaza into real combat!
  if (room.warmupEndTime > 0 && now >= room.warmupEndTime) {
    room.warmupEndTime = 0;
    room.matchStartTime = now;
    assignMatchSpawnPositions(room);
    const playersList = Array.from(room.combatants.values()).map(toSnapshot);
    const lootList = Array.from(room.loot.values());
    const vehiclesList = Array.from(room.vehicles.values()).map(toVehicleState);
    const remSec = getMatchRemainingSec(room, now);
    for (const h of room.combatants.values()) {
      if (h.isBot) continue;
      sendMsg(h.ws, {
        type: 'match_started',
        mode: room.mode,
        players: playersList,
        loot: lootList,
        vehicles: vehiclesList,
        recallTowers: room.recallTowers,
        zone: room.zone,
        spawnX: h.x,
        spawnZ: h.z,
        warmupRemainingSec: 0,
        matchRemainingSec: remSec,
        teamScores: { ...room.teamScores },
      });
    }
    broadcastRoom(room, { type: 'room_state', roomState: buildRoomState(room, now) });
  }

  const inWarmup = room.warmupEndTime > 0 && now < room.warmupEndTime;

  const respawnOn = isRoomRespawnEnabled(room);
  const durationSec = getRoomDurationSec(room);

  if (respawnOn) {
    for (const c of room.combatants.values()) {
      if (!c.alive && c.respawnAt && now >= c.respawnAt) {
        respawnCombatant(room, c);
      }
    }
  }

  // Blue zone progression (paused during 20s warmup)
  const z = room.zone;
  if (!inWarmup && (room.mode === 'br_classic' || room.mode === 'br_100' || room.mode === 'quad_squad')) {
    if (!z.shrinking) {
      z.phaseTimerSec -= dt;
      if (z.phaseTimerSec <= 0) {
        z.shrinking = true;
        z.phaseTimerSec = z.phase === 1 ? 30 : z.phase === 2 ? 25 : 20;
      }
    } else {
      const shrinkTime = z.phase === 1 ? 30 : z.phase === 2 ? 25 : 20;
      const rate = Math.min(1, dt / Math.max(1, z.phaseTimerSec));
      z.currentX += (z.targetX - z.currentX) * rate;
      z.currentZ += (z.targetZ - z.currentZ) * rate;
      z.currentRadius += (z.targetRadius - z.currentRadius) * rate;
      z.phaseTimerSec -= dt;

      if (z.phaseTimerSec <= 0 || Math.abs(z.currentRadius - z.targetRadius) < 0.5) {
        z.currentX = z.targetX;
        z.currentZ = z.targetZ;
        z.currentRadius = z.targetRadius;
        z.shrinking = false;
        if (z.phase < 4) {
          z.phase += 1;
          z.phaseTimerSec = 20;
          const nextRadius =
            room.mode === 'br_100'
              ? z.phase === 2
                ? 880
                : z.phase === 3
                ? 360
                : 90
              : z.phase === 2
              ? 56
              : z.phase === 3
              ? 26
              : 8;
          const shiftMax = Math.max(0, z.currentRadius - nextRadius - 4);
          const angle = Math.random() * Math.PI * 2;
          z.targetX = z.currentX + Math.cos(angle) * shiftMax * 0.45;
          z.targetZ = z.currentZ + Math.sin(angle) * shiftMax * 0.45;
          z.targetRadius = nextRadius;
        } else {
          z.phaseTimerSec = shrinkTime;
        }
      }
    }
  }

  // Periodic Airdrops
  const expectedDrops =
    inWarmup || isCompactArenaMode(room.mode) ? 0 : Math.min(4, Math.floor((now - room.matchStartTime) / 28000));
  if (room.airdropCount < expectedDrops) {
    room.airdropCount += 1;
    const dropPos = findSafeSpawnPoint(6, Math.max(14, z.targetRadius * 0.55), room.mode);
    const dx = z.targetX + dropPos.x * 0.4;
    const dz = z.targetZ + dropPos.z * 0.4;
    const dropId = `loot_airdrop_${room.airdropCount}`;
    room.loot.set(dropId, {
      id: dropId,
      kind: 'airdrop',
      x: dx,
      y: groundHeightAt(dx, dz),
      z: dz,
    });
  }

  // Burning vehicles fuse + roadkills
  for (const veh of room.vehicles.values()) {
    if (veh.exploded) continue;
    if (veh.burningAt && now >= veh.burningAt) {
      const attacker = veh.lastAttackerId ? room.combatants.get(veh.lastAttackerId) || null : null;
      explodeVehicle(room, veh, attacker, now);
      continue;
    }
    if (!inWarmup && veh.driverId && Math.abs(veh.speed) > 5.5) {
      const driver = room.combatants.get(veh.driverId);
      if (driver && driver.alive && !driver.knocked) {
        for (const other of room.combatants.values()) {
          if (!other.alive || other.vehicleId || other.teamId === driver.teamId) continue;
          if (now - other.lastRoadkillAt < 600) continue;
          const dist = Math.hypot(other.x - veh.x, other.z - veh.z);
          if (dist < 2.25 && Math.abs(other.y - veh.y) < 1.9) {
            other.lastRoadkillAt = now;
            const impactDmg = Math.min(115, Math.max(38, Math.abs(veh.speed) * 5.2));
            applyDamageToCombatant(room, driver, other, impactDmg, 'vehicle', false, now);
          }
        }
      }
    }
  }

  // Step thrown projectiles
  const remainingProjectiles: ServerProjectile[] = [];
  for (const p of room.projectiles) {
    p.vy -= 14.5 * dt;
    const nx = p.x + p.vx * dt;
    const ny = p.y + p.vy * dt;
    const nz = p.z + p.vz * dt;
    const clamped = resolveMovementCollisions(nx, nz, ny, 0.25, room.mode);
    if (Math.abs(clamped.x - nx) > 0.01) p.vx *= -0.45;
    if (Math.abs(clamped.z - nz) > 0.01) p.vz *= -0.45;
    p.x = clamped.x;
    p.z = clamped.z;

    const floorY = surfaceHeightAt(p.x, p.z, ny, room.mode);
    let impactTriggered = false;
    if (ny <= floorY + 0.14) {
      p.y = floorY + 0.14;
      if (p.kind === 'molotov' || p.kind === 'smoke') {
        impactTriggered = true;
      } else {
        p.vy = Math.abs(p.vy) * 0.36;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }
    } else {
      p.y = ny;
    }

    if (impactTriggered || now >= p.explodeAt) {
      detonateProjectile(room, p, now);
    } else {
      remainingProjectiles.push(p);
    }
  }
  room.projectiles = remainingProjectiles;

  room.activeEffects = room.activeEffects.filter((eff) => eff.expiresAt > now);
  const fireEffects = room.activeEffects.filter((eff) => eff.kind === 'fire' || eff.kind === 'smoke');
  const smokeEffects = room.activeEffects.filter((eff) => eff.kind === 'smoke');

  const combatantList = Array.from(room.combatants.values());
  const humans = combatantList.filter((c) => !c.isBot && c.alive);

  for (const c of combatantList) {
    if (!c.alive) continue;

    // Knocked bleed-out + teammate revive progress
    if (c.knocked) {
      const beingRevived = combatantList.some(
        (m) => m.alive && !m.knocked && m.revivingTargetId === c.id && Math.hypot(m.x - c.x, m.z - c.z) <= 3.6,
      );
      if (!beingRevived) {
        c.reviveProgress = 0;
        c.bleedHp = Math.max(0, c.bleedHp - 4.4 * dt);
        if (c.bleedHp <= 0) {
          eliminateCombatant(room, null, c, 'zone', false, now);
          continue;
        }
      }
    }

    if (c.revivingTargetId) {
      const target = room.combatants.get(c.revivingTargetId);
      if (
        !target ||
        !target.alive ||
        !target.knocked ||
        c.knocked ||
        target.teamId !== c.teamId ||
        Math.hypot(target.x - c.x, target.z - c.z) > 3.6
      ) {
        if (target) target.reviveProgress = 0;
        c.revivingTargetId = null;
        c.revivingStartedAt = 0;
      } else {
        const prog = Math.min(1, (now - c.revivingStartedAt) / 3500);
        target.reviveProgress = prog;
        if (prog >= 1) {
          target.knocked = false;
          target.hp = 48;
          target.bleedHp = 100;
          target.reviveProgress = 0;
          target.lastKnockedById = null;
          c.revivingTargetId = null;
          c.revivingStartedAt = 0;
        }
      }
    }

    if (!inWarmup) {
      for (const fire of fireEffects) {
        const fd = Math.hypot(c.x - fire.x, c.z - fire.z);
        if (fd <= fire.radius && Math.abs(c.y - fire.y) < 2.2) {
          const attacker = room.combatants.get(fire.ownerId) || null;
          applyDamageToCombatant(room, attacker, c, 9 * dt, 'molotov', false, now);
          if (!c.alive) break;
        }
      }
      if (!c.alive) continue;

      const distToZone = Math.hypot(c.x - z.currentX, c.z - z.currentZ);
      if (distToZone > z.currentRadius) {
        const zoneDps = z.phase === 1 ? 3 : z.phase === 2 ? 6 : z.phase === 3 ? 10 : 15;
        if (c.knocked) {
          c.bleedHp = Math.max(0, c.bleedHp - zoneDps * dt);
        } else {
          c.hp = Math.max(0, c.hp - zoneDps * dt);
        }
        if (!c.isBot && Math.random() < dt * 2) {
          sendMsg(c.ws, {
            type: 'damage_taken',
            fromX: z.currentX,
            fromZ: z.currentZ,
            damage: Math.round(zoneDps),
            newHp: Math.round(c.knocked ? c.bleedHp : c.hp),
            newArmor: Math.round(c.armor),
          });
        }
        if ((c.knocked ? c.bleedHp : c.hp) <= 0) {
          eliminateCombatant(room, null, c, 'zone', false, now);
          continue;
        }
      }
    }

    if (c.isBot) {
      if (c.knocked) {
        c.movingSpeed = 0;
        continue;
      }

      if (inWarmup) {
        // Casual warmup stroll in staging plaza
        if (now > c.aiNextThinkAt || Math.hypot(c.aiTargetX - c.x, c.aiTargetZ - c.z) < 2.5) {
          c.aiNextThinkAt = now + 1800 + Math.random() * 1800;
          c.aiTargetX = (Math.random() - 0.5) * 28;
          c.aiTargetZ = (Math.random() - 0.5) * 28;
        }
        const dx = c.aiTargetX - c.x;
        const dz = c.aiTargetZ - c.z;
        const d = Math.hypot(dx, dz);
        if (d > 1) {
          c.yaw = Math.atan2(dx, dz);
          const next = resolveMovementCollisions(c.x + (dx / d) * 3.8 * dt, c.z + (dz / d) * 3.8 * dt, c.y, 0.55, room.mode);
          c.x = next.x;
          c.z = next.z;
          c.y = surfaceHeightAt(c.x, c.z, c.y, room.mode);
          c.movingSpeed = 3.8;
        } else {
          c.movingSpeed = 0;
        }
        continue;
      }

      if (c.hp < 52 && c.medkits > 0) {
        c.medkits -= 1;
        c.hp = Math.min(100, c.hp + 55);
      }

      // Friendly bot attempts to revive nearby knocked teammate
      let knockedMate: ServerCombatant | null = null;
      for (const mate of combatantList) {
        if (mate.alive && mate.knocked && mate.teamId === c.teamId && mate.id !== c.id) {
          const md = Math.hypot(mate.x - c.x, mate.z - c.z);
          if (md < 18) {
            knockedMate = mate;
            break;
          }
        }
      }
      if (knockedMate) {
        const md = Math.hypot(knockedMate.x - c.x, knockedMate.z - c.z);
        if (md > 2.2) {
          c.yaw = Math.atan2(knockedMate.x - c.x, knockedMate.z - c.z);
          const next = resolveMovementCollisions(
            c.x + ((knockedMate.x - c.x) / md) * 5.6 * dt,
            c.z + ((knockedMate.z - c.z) / md) * 5.6 * dt,
            c.y,
            0.55,
            room.mode,
          );
          c.x = next.x;
          c.z = next.z;
          c.y = surfaceHeightAt(c.x, c.z, c.y, room.mode);
          c.movingSpeed = 5.6;
        } else {
          c.movingSpeed = 0;
          if (!c.revivingTargetId) {
            c.revivingTargetId = knockedMate.id;
            c.revivingStartedAt = now;
          }
        }
        continue;
      }

      let nearHuman = humans.length === 0;
      for (const h of humans) {
        if (Math.abs(h.x - c.x) < 120 && Math.abs(h.z - c.z) < 120) {
          nearHuman = true;
          break;
        }
      }

      if (now >= c.aiNextScanAt) {
        c.aiNextScanAt = now + (room.mode === 'br_100' ? 320 : 180) + Math.random() * 120;
        let nearestEnemy: ServerCombatant | null = null;
        let nearestDist = isCompactArenaMode(room.mode) ? 95 : nearHuman ? 68 : 42;
        const maxSq = nearestDist * nearestDist;

        for (const other of combatantList) {
          if (!other.alive || other.id === c.id || other.teamId === c.teamId) continue;
          const dx = other.x - c.x;
          const dz = other.z - c.z;
          const dSq = dx * dx + dz * dz;
          if (dSq >= maxSq) continue;

          if (!nearHuman && other.isBot) {
            nearestDist = Math.sqrt(dSq);
            nearestEnemy = other;
            break;
          }

          let blockedBySmoke = false;
          for (const sm of smokeEffects) {
            if (pointToSegmentDist2D(sm.x, sm.z, c.x, c.z, other.x, other.z) <= sm.radius) {
              blockedBySmoke = true;
              break;
            }
          }
          if (blockedBySmoke) continue;

          const eyeY = c.y + 1.45;
          const tEyeY = other.y + 1.3;
          const dy = tEyeY - eyeY;
          const rayLen = Math.sqrt(dSq + dy * dy);
          const wallHit = getObstacleRayHitDist(
            c.x,
            eyeY,
            c.z,
            dx / rayLen,
            dy / rayLen,
            dz / rayLen,
            rayLen,
            room.mode,
          );
          if (wallHit >= rayLen - 0.6) {
            nearestDist = Math.sqrt(dSq);
            nearestEnemy = other;
          }
        }
        c.aiCachedTargetId = nearestEnemy ? nearestEnemy.id : null;
      }

      const targetEnemy = c.aiCachedTargetId ? room.combatants.get(c.aiCachedTargetId) : null;
      if (targetEnemy && targetEnemy.alive) {
        const dx = targetEnemy.x - c.x;
        const dz = targetEnemy.z - c.z;
        const dist = Math.hypot(dx, dz);
        c.yaw = Math.atan2(dx, dz);
        c.crouching = now < c.aiCrouchUntil;

        const moveSpeed = c.crouching ? 3.8 : 5.4;
        const strafeX = Math.cos(c.yaw) * c.aiStrafeDir;
        const strafeZ = -Math.sin(c.yaw) * c.aiStrafeDir;
        const approach = dist > 26 ? 0.72 : dist < 11 ? -0.45 : 0.1;
        const fwdX = Math.sin(c.yaw) * approach;
        const fwdZ = Math.cos(c.yaw) * approach;

        const next = resolveMovementCollisions(
          c.x + (strafeX * 0.8 + fwdX) * moveSpeed * dt,
          c.z + (strafeZ * 0.8 + fwdZ) * moveSpeed * dt,
          c.y,
          0.55,
          room.mode,
        );
        c.x = next.x;
        c.z = next.z;
        c.y = surfaceHeightAt(c.x, c.z, c.y, room.mode);
        c.movingSpeed = moveSpeed;

        if (now > c.aiNextThinkAt) {
          c.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
          if (Math.random() < 0.35) c.aiCrouchUntil = now + 900;
          c.aiNextThinkAt = now + 750 + Math.random() * 900;
        }

        const spec = WEAPONS[c.weaponId];
        if (now > c.aiBurstCooldownUntil && now - c.lastShotAt >= spec.fireRateMs * 2.4) {
          const eyeY = c.y + (c.crouching ? 1.15 : 1.42);
          const aimY = targetEnemy.knocked ? targetEnemy.y + 0.45 : targetEnemy.y + (targetEnemy.crouching ? 0.92 : 1.18);
          const adx = targetEnemy.x - c.x;
          const ady = aimY - eyeY;
          const adz = targetEnemy.z - c.z;
          const len = Math.hypot(adx, ady, adz);
          if (len > 0.5) {
            const botSpread = 0.125;
            handleShot(
              room,
              c,
              c.x,
              eyeY,
              c.z,
              adx / len + (Math.random() - 0.5) * botSpread,
              ady / len + (Math.random() - 0.5) * botSpread * 0.55,
              adz / len + (Math.random() - 0.5) * botSpread,
              c.weaponId,
            );
            c.aiBurstCount += 1;
            if (c.aiBurstCount >= 3) {
              c.aiBurstCount = 0;
              c.aiBurstCooldownUntil = now + 750 + Math.random() * 650;
            }
          }
        }
      } else {
        c.crouching = false;
        const distToZone = Math.hypot(c.x - z.currentX, c.z - z.currentZ);
        if (now > c.aiNextThinkAt || Math.hypot(c.aiTargetX - c.x, c.aiTargetZ - c.z) < 4) {
          c.aiNextThinkAt = now + 2400 + Math.random() * 2000;
          if (distToZone > z.currentRadius * 0.78) {
            c.aiTargetX = z.currentX + (Math.random() - 0.5) * z.currentRadius * 0.5;
            c.aiTargetZ = z.currentZ + (Math.random() - 0.5) * z.currentRadius * 0.5;
          } else if (isCompactArenaMode(room.mode)) {
            const p = findSafeSpawnPoint(6, 48, room.mode);
            c.aiTargetX = p.x;
            c.aiTargetZ = p.z;
          } else {
            const p = findSafeSpawnPoint(10, Math.max(20, Math.min(mapR - 24, z.currentRadius * 0.8)), room.mode);
            c.aiTargetX = p.x;
            c.aiTargetZ = p.z;
          }
        }

        const dx = c.aiTargetX - c.x;
        const dz = c.aiTargetZ - c.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.2) {
          c.yaw = Math.atan2(dx, dz);
          const speed = 6.2;
          const next = resolveMovementCollisions(
            c.x + (dx / d) * speed * dt,
            c.z + (dz / d) * speed * dt,
            c.y,
            0.55,
            room.mode,
          );
          c.x = next.x;
          c.z = next.z;
          c.y = surfaceHeightAt(c.x, c.z, c.y, room.mode);
          c.movingSpeed = speed;
        } else {
          c.movingSpeed = 0;
        }
      }
    }
  }

  // If any non-respawn team has only knocked members and 0 upright members, finish knocked members
  if (!respawnOn && !inWarmup) {
    const uprightTeams = new Set<number>();
    for (const c of combatantList) {
      if (c.alive && !c.knocked) uprightTeams.add(c.teamId);
    }
    for (const c of combatantList) {
      if (c.alive && c.knocked && !uprightTeams.has(c.teamId)) {
        eliminateCombatant(room, null, c, 'zone', false, now);
      }
    }
  }

  // Check win conditions (never during warmup)
  const aliveCombatants = combatantList.filter((c) => c.alive);
  const aliveTeams = new Set(aliveCombatants.map((c) => c.teamId));
  const aliveHumans = aliveCombatants.filter((c) => !c.isBot);

  if (!inWarmup && durationSec > 0 && room.matchEndTime > 0 && now >= room.matchEndTime) {
    room.phase = 'finished';
    if (room.mode === 'quad_squad' || room.mode === 'custom_room') {
      const teamPool = room.mode === 'custom_room' ? [1, 2] : [1, 2, 3, 4];
      let bestTeam = teamPool[0];
      let bestScore = -1;
      for (const t of teamPool) {
        const sc = room.teamScores[t] || 0;
        if (sc > bestScore) {
          bestScore = sc;
          bestTeam = t;
        }
      }
      if (room.mode === 'custom_room' && (room.teamScores[1] || 0) === (room.teamScores[2] || 0)) {
        const dmg1 = combatantList.filter((c) => c.teamId === 1).reduce((s, c) => s + c.damageDealt, 0);
        const dmg2 = combatantList.filter((c) => c.teamId === 2).reduce((s, c) => s + c.damageDealt, 0);
        bestTeam = dmg2 > dmg1 ? 2 : 1;
        bestScore = room.teamScores[bestTeam] || 0;
      }
      room.winnerTeamId = bestTeam;
      const teamLabel = TEAM_COLORS[bestTeam]?.nameAr || `فريق ${bestTeam}`;
      room.winnerTextAr = `فوز ${teamLabel} برصيد ${bestScore} إقصاء!`;
      for (const c of combatantList) {
        if (!c.isBot && c.teamId === bestTeam) {
          recordLeaderboardStat(c.name, c.outfitId, { winsDelta: 1 });
        }
      }
    } else {
      const sorted = [...combatantList].sort((a, b) => {
        if (b.kills !== a.kills) return b.kills - a.kills;
        return b.damageDealt - a.damageDealt;
      });
      const top = sorted[0];
      if (top) {
        room.winnerPlayerId = top.id;
        room.winnerTeamId = top.teamId;
        room.winnerTextAr = `المنتصر: ${top.name} (${top.kills} إقصاء)!`;
        if (!top.isBot) {
          recordLeaderboardStat(top.name, top.outfitId, { winsDelta: 1 });
        }
      } else {
        room.winnerTextAr = 'انتهت المعركة!';
      }
    }
    broadcastRoom(room, { type: 'room_state', roomState: buildRoomState(room, now) });
  } else if (!inWarmup && !respawnOn) {
    const hasHumans = combatantList.some((c) => !c.isBot);
    if (aliveCombatants.length <= 1 || aliveTeams.size <= 1 || (aliveHumans.length === 0 && hasHumans)) {
      room.phase = 'finished';
      if (aliveTeams.size === 1 && aliveCombatants.length > 0) {
        const winTeam = aliveCombatants[0].teamId;
        room.winnerTeamId = winTeam;
        room.winnerPlayerId = aliveCombatants[0].id;
        const winNames = aliveCombatants.map((c) => c.name).slice(0, 3).join(' و ');
        room.winnerTextAr =
          room.mode === 'custom_room'
            ? `فوز ${TEAM_COLORS[winTeam]?.nameAr || `فريق ${winTeam}`} (${winNames})!`
            : aliveCombatants.length > 1
            ? `فوز الفرقة (${winNames}) — عشاء الدجاج!`
            : `المنتصر: ${aliveCombatants[0].name} — عشاء الدجاج!`;
        for (const c of combatantList) {
          if (!c.isBot && c.teamId === winTeam) {
            recordLeaderboardStat(c.name, c.outfitId, { winsDelta: 1 });
          }
        }
      } else {
        room.winnerTextAr = 'تم إقصاؤك — حظاً أوفر في الإنزال القادم!';
      }
      broadcastRoom(room, { type: 'room_state', roomState: buildRoomState(room, now) });
    }
  }

  broadcastRoom(room, {
    type: 'snapshot',
    snapshot: {
      serverTime: now,
      phase: room.phase,
      mode: room.mode,
      customRule: room.customRule,
      aliveCount: aliveCombatants.length,
      totalCombatants: room.combatants.size,
      warmupRemainingSec: getWarmupRemainingSec(room, now),
      matchRemainingSec: getMatchRemainingSec(room, now),
      teamScores: { ...room.teamScores },
      players: combatantList.map(toSnapshot),
      loot: Array.from(room.loot.values()),
      vehicles: Array.from(room.vehicles.values()).map(toVehicleState),
      recallTowers: room.recallTowers,
      projectiles: room.projectiles.map(({ id, kind, ownerId, skinId, x, y, z, explodeAt }) => ({
        id,
        kind,
        ownerId,
        skinId,
        x,
        y,
        z,
        explodeAt,
      })),
      activeEffects: room.activeEffects,
      zone: room.zone,
      winnerTextAr: room.winnerTextAr,
      winnerTeamId: room.winnerTeamId,
      winnerPlayerId: room.winnerPlayerId,
    },
  });
}

async function bootstrap() {
  loadLeaderboardFromDisk();
  loadPhoneAccountsFromDisk();
  loadSocialFromDisk();

  const app = express();
  app.use(express.json({ limit: '128kb' }));

  const getBearerPhoneAccount = (req: express.Request): StoredPhoneAccount | null => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice('Bearer '.length).trim();
    const uid = verifyPhoneSessionToken(token);
    if (!uid) return null;
    return phoneAccountsByUid.get(uid) || null;
  };

  const findCatalogItemPrice = (itemType: unknown, itemId: unknown): number | null => {
    if (typeof itemId !== 'string') return null;
    if (itemType === 'outfit') {
      const item = OUTFITS.find((o) => o.id === itemId);
      return item ? item.price : null;
    }
    if (itemType === 'helmet') {
      const item = HELMETS.find((h) => h.id === itemId);
      return item ? item.price : null;
    }
    if (itemType === 'armor') {
      const item = ARMOR_VESTS.find((a) => a.id === itemId);
      return item ? item.price : null;
    }
    if (itemType === 'skin') {
      const item = SKINS.find((s) => s.id === itemId);
      return item ? item.price : null;
    }
    return null;
  };

  app.post('/api/auth/phone/register', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'محاولات كثيرة متتالية. انتظر دقيقة وحاول مجدداً.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const rawName = typeof body?.name === 'string' ? body.name.replace(/[<>]/g, '').trim().slice(0, 24) : '';
    const phone = normalizePhoneE164(body?.phone);
    const password = typeof body?.password === 'string' ? body.password : '';

    if (rawName.length < 2) {
      res.status(400).json({ error: 'يرجى إدخال اسم المقاتل (حرفين على الأقل).' });
      return;
    }
    if (!phone) {
      res.status(400).json({ error: 'رقم الموبايل غير صحيح. اختر رمز الدولة وأدخل الرقم بشكل سليم.' });
      return;
    }
    if (password.length < 6 || password.length > 72) {
      res.status(400).json({ error: 'كلمة المرور يجب أن تكون من 6 إلى 72 حرفاً.' });
      return;
    }
    if (phoneAccountsByPhone.has(phone)) {
      res.status(409).json({ error: 'هذا الرقم مسجل بالفعل. اختر «لدي حساب» وسجل الدخول بكلمة المرور.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPhonePassword(password, salt);
    const uid = `phone_${crypto.randomBytes(12).toString('hex')}`;
    const now = Date.now();
    const account: StoredPhoneAccount = {
      uid,
      phone,
      salt,
      passwordHash,
      playerName: rawName,
      nameConfirmed: true,
      avatarId: typeof body?.avatarId === 'string' && VALID_AVATAR_IDS.has(body.avatarId) ? body.avatarId : 'falcon',
      customAvatarData: typeof body?.customAvatarData === 'string' && isValidCustomAvatarData(body.customAvatarData) ? body.customAvatarData : '',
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
      ownedIds: [],
      createdAt: now,
      updatedAt: now,
    };
    phoneAccountsByPhone.set(phone, account);
    phoneAccountsByUid.set(uid, account);
    phoneAccountsByPlayerCode.set(derivePlayerIdFromUid(uid), account);
    savePhoneAccountsToDisk();

    res.status(201).json({
      token: signPhoneSessionToken(uid),
      phone: account.phone,
      profile: toClientPhoneProfile(account),
      ownedIds: account.ownedIds,
    });
  });

  app.post('/api/auth/phone/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'محاولات كثيرة متتالية. انتظر دقيقة وحاول مجدداً.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const phone = normalizePhoneE164(body?.phone);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!phone || !password) {
      res.status(400).json({ error: 'يرجى إدخال رقم الموبايل وكلمة المرور.' });
      return;
    }
    const account = phoneAccountsByPhone.get(phone);
    if (!account || !verifyPhonePassword(password, account.salt, account.passwordHash)) {
      res.status(401).json({ error: 'رقم الموبايل أو كلمة المرور غير صحيحة.' });
      return;
    }
    res.json({
      token: signPhoneSessionToken(account.uid),
      phone: account.phone,
      profile: toClientPhoneProfile(account),
      ownedIds: account.ownedIds,
    });
  });

  app.post('/api/auth/phone/identity', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const rawName = typeof body?.name === 'string' ? body.name.replace(/[<>]/g, '').trim().slice(0, 24) : account.playerName;
    if (rawName.length >= 2) {
      account.playerName = rawName;
    }
    if (typeof body?.avatarId === 'string' && VALID_AVATAR_IDS.has(body.avatarId)) {
      account.avatarId = body.avatarId;
    }
    if (typeof body?.customAvatarData === 'string') {
      account.customAvatarData = body.customAvatarData === '' ? '' : isValidCustomAvatarData(body.customAvatarData) ? body.customAvatarData : account.customAvatarData;
    }
    if (typeof body?.markConfirmed === 'boolean') {
      account.nameConfirmed = body.markConfirmed;
    }
    account.updatedAt = Date.now();
    savePhoneAccountsToDisk();
    res.json({ profile: toClientPhoneProfile(account) });
  });

  app.post('/api/auth/phone/equip', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const field = body?.field;
    const itemId = typeof body?.itemId === 'string' ? body.itemId : '';
    const allowedFields = new Set([
      'equippedOutfitId',
      'equippedHelmetId',
      'equippedArmorId',
      'equippedWeaponSkinId',
      'equippedGrenadeSkinId',
      'equippedSmokeSkinId',
      'equippedMolotovSkinId',
    ]);
    if (typeof field !== 'string' || !allowedFields.has(field) || !itemId) {
      res.status(400).json({ error: 'بيانات غير صالحة.' });
      return;
    }
    const starterFree =
      OUTFITS.some((o) => o.id === itemId && o.price === 0 && !o.unlockHintAr) ||
      HELMETS.some((h) => h.id === itemId && h.price === 0) ||
      ARMOR_VESTS.some((a) => a.id === itemId && a.price === 0) ||
      SKINS.some((s) => s.id === itemId && s.price === 0);
    if (!starterFree && !account.ownedIds.includes(itemId)) {
      res.status(403).json({ error: 'العنصر غير مملوك.' });
      return;
    }
    (account as unknown as Record<string, unknown>)[field] = itemId;
    account.updatedAt = Date.now();
    savePhoneAccountsToDisk();
    res.json({ profile: toClientPhoneProfile(account) });
  });

  app.post('/api/auth/phone/purchase', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const itemType = body?.itemType;
    const itemId = typeof body?.itemId === 'string' ? body.itemId : '';
    const equipField = typeof body?.equipField === 'string' ? body.equipField : '';
    const catalogPrice = findCatalogItemPrice(itemType, itemId);
    if (catalogPrice === null) {
      res.status(400).json({ error: 'العنصر غير موجود في المتجر.' });
      return;
    }
    if (!account.ownedIds.includes(itemId)) {
      if (catalogPrice > 0 && account.coins < catalogPrice) {
        res.status(400).json({ error: 'رصيد العملات غير كافٍ.' });
        return;
      }
      if (catalogPrice > 0) {
        account.coins -= catalogPrice;
      }
      account.ownedIds.push(itemId);
    }
    const allowedFields = new Set([
      'equippedOutfitId',
      'equippedHelmetId',
      'equippedArmorId',
      'equippedWeaponSkinId',
      'equippedGrenadeSkinId',
      'equippedSmokeSkinId',
      'equippedMolotovSkinId',
    ]);
    if (allowedFields.has(equipField)) {
      (account as unknown as Record<string, unknown>)[equipField] = itemId;
    }
    account.updatedAt = Date.now();
    savePhoneAccountsToDisk();
    res.json({ profile: toClientPhoneProfile(account), ownedIds: account.ownedIds });
  });

  app.post('/api/auth/phone/spend', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const amount = Math.round(Number((req.body as Record<string, unknown>)?.amount) || 0);
    if (amount <= 0 || amount > 5000 || account.coins < amount) {
      res.status(400).json({ error: 'رصيد العملات غير كافٍ.' });
      return;
    }
    account.coins -= amount;
    account.updatedAt = Date.now();
    savePhoneAccountsToDisk();
    res.json({ profile: toClientPhoneProfile(account) });
  });

  app.post('/api/auth/phone/unlock', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const price = findCatalogItemPrice(body?.itemType, body?.itemId);
    const itemId = typeof body?.itemId === 'string' ? body.itemId : '';
    if (price === null || price > 0) {
      res.status(403).json({ error: 'غير مصرح بفتح هذا العنصر.' });
      return;
    }
    if (!account.ownedIds.includes(itemId)) {
      account.ownedIds.push(itemId);
      account.updatedAt = Date.now();
      savePhoneAccountsToDisk();
    }
    res.json({ ownedIds: account.ownedIds });
  });

  app.post('/api/auth/phone/rewards', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const cDelta = Math.max(0, Math.min(2500, Math.round(Number(body?.coinsDelta) || 0)));
    const xDelta = Math.max(0, Math.min(2500, Math.round(Number(body?.xpDelta) || 0)));
    const kDelta = Math.max(0, Math.min(200, Math.round(Number(body?.killsDelta) || 0)));
    const aDelta = Math.max(0, Math.min(200, Math.round(Number(body?.assistsDelta) || 0)));
    const wDelta = Math.max(0, Math.min(1, Math.round(Number(body?.winsDelta) || 0)));
    const mDelta = Math.max(0, Math.min(1, Math.round(Number(body?.matchesDelta) || 0)));

    account.coins = Math.min(10_000_000, account.coins + cDelta);
    account.xp = Math.min(10_000_000, account.xp + xDelta);
    account.kills = Math.min(1_000_000, account.kills + kDelta);
    account.assists = Math.min(1_000_000, account.assists + aDelta);
    account.wins = Math.min(1_000_000, account.wins + wDelta);
    account.matches = Math.min(1_000_000, account.matches + mDelta);
    account.updatedAt = Date.now();
    savePhoneAccountsToDisk();
    res.json({ profile: toClientPhoneProfile(account) });
  });

  app.get('/api/social/state', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const friendships = Array.from(socialFriendships.values())
      .filter((f) => f.requesterUid === account.uid || f.recipientUid === account.uid)
      .map((f) => {
        const otherUid = f.requesterUid === account.uid ? f.recipientUid : f.requesterUid;
        const otherAcc = phoneAccountsByUid.get(otherUid);
        const friendPlayerId = derivePlayerIdFromUid(otherUid);
        const direction =
          f.status === 'accepted'
            ? 'mutual'
            : f.recipientUid === account.uid
            ? 'incoming'
            : 'outgoing';
        return {
          friendshipId: f.id,
          friendUid: otherUid,
          friendPlayerId,
          friendName: otherAcc?.playerName || 'مقاتل',
          friendAvatarId: otherAcc?.avatarId || 'falcon',
          status: f.status,
          direction,
          updatedAtMs: f.updatedAt,
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);

    const incomingInvites = Array.from(socialInvites.values())
      .filter((inv) => inv.toUid === account.uid && inv.status === 'pending')
      .map((inv) => {
        const fromAcc = phoneAccountsByUid.get(inv.fromUid);
        return {
          id: inv.id,
          friendshipId: inv.friendshipId,
          fromUid: inv.fromUid,
          fromPlayerId: derivePlayerIdFromUid(inv.fromUid),
          fromName: fromAcc?.playerName || 'صديق',
          fromAvatarId: fromAcc?.avatarId || 'falcon',
          toUid: inv.toUid,
          roomCode: inv.roomCode,
          mode: inv.mode,
          status: inv.status,
          createdAtMs: inv.createdAt,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    res.json({
      myPlayerId: derivePlayerIdFromUid(account.uid),
      friendships,
      incomingInvites,
    });
  });

  app.post('/api/social/request', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const normalizedCode = normalizePlayerIdInput(typeof body?.playerId === 'string' ? body.playerId : '');
    if (!normalizedCode) {
      res.status(400).json({ error: 'معرف اللاعب غير صالح (مثال: SH-7K4M9P).' });
      return;
    }
    const myCode = derivePlayerIdFromUid(account.uid);
    if (normalizedCode === myCode) {
      res.status(400).json({ error: 'لا يمكنك إضافة نفسك كصديق.' });
      return;
    }
    const targetAcc = phoneAccountsByPlayerCode.get(normalizedCode);
    if (!targetAcc) {
      res.status(404).json({ error: 'لم يتم العثور على لاعب مسجل بالهاتف بهذا المعرف.' });
      return;
    }
    const friendshipId = makeFriendshipDocId(account.uid, targetAcc.uid);
    const existing = socialFriendships.get(friendshipId);
    if (existing) {
      if (existing.status === 'accepted') {
        res.status(409).json({ error: 'هذا اللاعب موجود بالفعل في قائمة أصدقائك.' });
        return;
      }
      if (existing.recipientUid === account.uid) {
        existing.status = 'accepted';
        existing.updatedAt = Date.now();
        saveSocialToDisk();
        res.json({ message: `تم قبول صداقة ${targetAcc.playerName}!` });
        return;
      }
      res.status(409).json({ error: 'تم إرسال طلب الصداقة مسبقاً وهو بانتظار الموافقة.' });
      return;
    }
    const now = Date.now();
    socialFriendships.set(friendshipId, {
      id: friendshipId,
      requesterUid: account.uid,
      recipientUid: targetAcc.uid,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    saveSocialToDisk();
    res.status(201).json({ message: `تم إرسال طلب صداقة إلى ${targetAcc.playerName}` });
  });

  app.post('/api/social/respond', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const friendshipId = typeof body?.friendshipId === 'string' ? body.friendshipId : '';
    const action = body?.action;
    const friendship = socialFriendships.get(friendshipId);
    if (!friendship || (friendship.requesterUid !== account.uid && friendship.recipientUid !== account.uid)) {
      res.status(404).json({ error: 'طلب الصداقة غير موجود.' });
      return;
    }
    if (action === 'accept') {
      if (friendship.recipientUid !== account.uid || friendship.status !== 'pending') {
        res.status(403).json({ error: 'غير مصرح بقبول هذا الطلب.' });
        return;
      }
      friendship.status = 'accepted';
      friendship.updatedAt = Date.now();
      saveSocialToDisk();
      res.json({ ok: true });
      return;
    }
    if (action === 'remove') {
      socialFriendships.delete(friendshipId);
      saveSocialToDisk();
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: 'إجراء غير صالح.' });
  });

  app.post('/api/social/invite', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const friendUid = typeof body?.friendUid === 'string' ? body.friendUid : '';
    const roomCode = sanitizeRoomCode(body?.roomCode);
    const mode = sanitizeMode(body?.mode);
    const friendshipId = makeFriendshipDocId(account.uid, friendUid);
    const friendship = socialFriendships.get(friendshipId);
    if (!friendship || friendship.status !== 'accepted') {
      res.status(403).json({ error: 'يجب أن يكون اللاعب صديقاً مقبولاً لدعوته.' });
      return;
    }
    const now = Date.now();
    const inviteId = `inv_${now}_${crypto.randomBytes(4).toString('hex')}`;
    socialInvites.set(inviteId, {
      id: inviteId,
      friendshipId,
      fromUid: account.uid,
      toUid: friendUid,
      roomCode,
      mode,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    saveSocialToDisk();
    res.status(201).json({ inviteId });
  });

  app.post('/api/social/invite/respond', (req, res) => {
    const account = getBearerPhoneAccount(req);
    if (!account) {
      res.status(401).json({ error: 'انتهت جلسة الدخول.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const inviteId = typeof body?.inviteId === 'string' ? body.inviteId : '';
    const action = body?.action;
    const inv = socialInvites.get(inviteId);
    if (!inv || inv.toUid !== account.uid) {
      res.status(404).json({ error: 'الدعوة غير موجودة.' });
      return;
    }
    if (inv.status !== 'pending' || (action !== 'accepted' && action !== 'declined')) {
      res.status(400).json({ error: 'إجراء غير صالح.' });
      return;
    }
    inv.status = action;
    inv.updatedAt = Date.now();
    saveSocialToDisk();
    res.json({ ok: true });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', activeRooms: rooms.size });
  });

  app.get('/api/leaderboard', (_req, res) => {
    res.json({ entries: getTop10Leaderboard() });
  });

  app.get('/api/rooms', (_req, res) => {
    const publicRooms: PublicRoomSummary[] = Array.from(rooms.values())
      .filter((r) => !r.code.includes('#') && !r.code.startsWith('PRIV-'))
      .map((r) => {
        const humans = Array.from(r.combatants.values()).filter((c) => !c.isBot).length;
        return {
          roomCode: r.code,
          mode: r.mode,
          phase: r.phase,
          humanCount: humans,
          totalCombatants: r.combatants.size,
        };
      })
      .filter((r) => r.humanCount > 0)
      .slice(0, 12);
    res.json({ rooms: publicRooms });
  });

  const server = http.createServer(app);
  // Allow compact custom data-URL avatars alongside standard payloads
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 96 * 1024 });
  activeWss = wss;

  wss.on('connection', (ws) => {
    const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'join_room') {
        const prevRoom = playerRooms.get(playerId) || null;
        if (prevRoom) {
          const prev = prevRoom.combatants.get(playerId);
          if (prev) releaseDriverVehicle(prevRoom, prev);
          prevRoom.combatants.delete(playerId);
          if (prevRoom.hostId === playerId) {
            const nextHuman = Array.from(prevRoom.combatants.values()).find((c) => !c.isBot);
            prevRoom.hostId = nextHuman ? nextHuman.id : '';
          }
          const hasHumans = Array.from(prevRoom.combatants.values()).some((c) => !c.isBot);
          if (!hasHumans) {
            rooms.delete(prevRoom.code);
          } else {
            broadcastRoom(prevRoom, { type: 'room_state', roomState: buildRoomState(prevRoom) });
          }
        }

        const code = sanitizeRoomCode(msg.roomCode);
        const name = sanitizeName(msg.name);
        const avatarId = sanitizeAvatarId(msg.avatarId);
        const customAvatarData = sanitizeCustomAvatar(msg.customAvatarData);
        const outfitId = sanitizeOutfit(msg.outfitId);
        const helmetId = sanitizeHelmet(msg.helmetId);
        const armorVestId = sanitizeArmorVest(msg.armorVestId);
        const weaponSkinId = sanitizeSkin(msg.weaponSkinId);
        const room = getOrCreateRoom(code);
        playerRooms.set(playerId, room);

        const existingHumansCount = Array.from(room.combatants.values()).filter((c) => !c.isBot).length;
        if (!room.hostId) {
          room.hostId = playerId;
        }
        if (typeof msg.mode === 'string' && VALID_MODES.has(msg.mode as MatchMode)) {
          if (room.phase === 'lobby' && room.hostId === playerId) {
            room.mode = sanitizeMode(msg.mode);
          }
        }
        if (typeof msg.brFormat === 'string' && room.phase === 'lobby' && room.hostId === playerId) {
          room.brFormat = sanitizeBrFormat(msg.brFormat);
        }
        if (typeof msg.customRule === 'string' && room.phase === 'lobby' && room.hostId === playerId) {
          room.customRule = sanitizeCustomRule(msg.customRule);
        }

        const requestedTeam = sanitizeTeamId(msg.teamId);
        const assignedTeam =
          room.mode === 'custom_room'
            ? pickAvailableCustomTeam(room, requestedTeam)
            : requestedTeam;
        const armorBonus = getArmorVestById(armorVestId).armorBonus;

        const combatant: ServerCombatant = {
          id: playerId,
          name,
          isBot: false,
          ws,
          teamId: assignedTeam,
          avatarId,
          customAvatarData,
          outfitId,
          helmetId,
          armorVestId,
          weaponSkinId,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          pitch: 0,
          hp: 100,
          armor: Math.min(100 + armorBonus, 50 + armorBonus),
          alive: room.phase === 'lobby',
          knocked: false,
          bleedHp: 100,
          reviveProgress: 0,
          revivingTargetId: null,
          revivingStartedAt: 0,
          recallsUsed: 0,
          lastKnockedById: null,
          recentDamagers: new Map(),
          kills: 0,
          assists: 0,
          deaths: 0,
          damageDealt: 0,
          weaponId: 'm416',
          reserveWeaponId: 'ump45',
          medkits: 2,
          armorPlates: 2,
          grenades: 2,
          smokes: 2,
          molotovs: 1,
          ammoReserve: createAmmoReserveMap(4),
          crouching: false,
          movingSpeed: 0,
          vehicleId: null,
          lastShotAt: 0,
          lastBurnNoticeAt: 0,
          lastRoadkillAt: 0,
          lastVehicleToggleAt: 0,
          // First player/host defaults ready; additional joiners must consent explicitly
          ready: existingHumansCount === 0,
          aiTargetX: 0,
          aiTargetZ: 0,
          aiNextThinkAt: 0,
          aiNextScanAt: 0,
          aiCachedTargetId: null,
          aiStrafeDir: 1,
          aiBurstCount: 0,
          aiBurstCooldownUntil: 0,
          aiCrouchUntil: 0,
        };

        if (room.phase === 'playing') {
          const drop = findSpawnPointAwayFromEnemies(room, combatant.teamId);
          combatant.x = drop.x;
          combatant.z = drop.z;
          combatant.y = groundHeightAt(combatant.x, combatant.z);
          combatant.alive = true;
          combatant.weaponId = 'm416';
          recordLeaderboardStat(combatant.name, combatant.outfitId, { matchesDelta: 1 });
        }

        room.combatants.set(playerId, combatant);

        sendMsg(ws, {
          type: 'welcome',
          playerId,
          roomState: buildRoomState(room),
        });
        sendMsg(ws, {
          type: 'leaderboard_update',
          entries: getTop10Leaderboard(),
        });

        if (room.phase === 'playing') {
          sendMsg(ws, {
            type: 'match_started',
            mode: room.mode,
            players: Array.from(room.combatants.values()).map(toSnapshot),
            loot: Array.from(room.loot.values()),
            vehicles: Array.from(room.vehicles.values()).map(toVehicleState),
            recallTowers: room.recallTowers,
            zone: room.zone,
            spawnX: combatant.x,
            spawnZ: combatant.z,
            warmupRemainingSec: getWarmupRemainingSec(room),
            matchRemainingSec: getMatchRemainingSec(room),
            teamScores: { ...room.teamScores },
          });
          sendMsg(ws, {
            type: 'inventory_sync',
            weaponId: combatant.weaponId,
            reserveWeaponId: combatant.reserveWeaponId,
            medkits: combatant.medkits,
            armorPlates: combatant.armorPlates,
            grenades: combatant.grenades,
            smokes: combatant.smokes,
            molotovs: combatant.molotovs,
            ammoReserve: combatant.ammoReserve,
            hp: combatant.hp,
            armor: combatant.armor,
          });
        }

        broadcastRoom(room, { type: 'room_state', roomState: buildRoomState(room) });
        return;
      }

      const currentRoom = playerRooms.get(playerId) || null;
      if (!currentRoom) return;
      const player = currentRoom.combatants.get(playerId);
      if (!player) return;

      if (msg.type === 'update_profile') {
        player.name = sanitizeName(msg.name);
        if (msg.avatarId !== undefined) player.avatarId = sanitizeAvatarId(msg.avatarId);
        if (msg.customAvatarData !== undefined) player.customAvatarData = sanitizeCustomAvatar(msg.customAvatarData);
        player.outfitId = sanitizeOutfit(msg.outfitId);
        if (msg.helmetId !== undefined) player.helmetId = sanitizeHelmet(msg.helmetId);
        if (msg.armorVestId !== undefined) player.armorVestId = sanitizeArmorVest(msg.armorVestId);
        if (msg.weaponSkinId !== undefined) player.weaponSkinId = sanitizeSkin(msg.weaponSkinId);
        if (typeof msg.teamId === 'number') {
          if (currentRoom.mode === 'custom_room') {
            const desiredTeam = msg.teamId === 2 ? 2 : 1;
            if (player.teamId !== desiredTeam) {
              if (countCustomTeamHumans(currentRoom, desiredTeam, player.id) >= 4) {
                sendMsg(ws, {
                  type: 'error_msg',
                  message: 'هذا الفريق مكتمل بالفعل (الحد الأقصى 4 لاعبين في الفريق).',
                });
              } else {
                player.teamId = desiredTeam;
              }
            }
          } else {
            player.teamId = sanitizeTeamId(msg.teamId);
          }
        }
        broadcastRoom(currentRoom, { type: 'room_state', roomState: buildRoomState(currentRoom) });
      } else if (msg.type === 'set_mode') {
        if (currentRoom.hostId === playerId && currentRoom.phase === 'lobby') {
          if (typeof msg.mode === 'string' && VALID_MODES.has(msg.mode as MatchMode)) {
            currentRoom.mode = msg.mode as MatchMode;
            if (currentRoom.mode === 'custom_room') {
              rebalanceCustomRoomTeams(currentRoom);
            }
          }
          if (typeof msg.brFormat === 'string') {
            currentRoom.brFormat = sanitizeBrFormat(msg.brFormat);
          }
          if (typeof msg.customRule === 'string') {
            currentRoom.customRule = sanitizeCustomRule(msg.customRule);
          }
          broadcastRoom(currentRoom, { type: 'room_state', roomState: buildRoomState(currentRoom) });
        }
      } else if (msg.type === 'toggle_ready') {
        player.ready = !player.ready;
        broadcastRoom(currentRoom, { type: 'room_state', roomState: buildRoomState(currentRoom) });
      } else if (msg.type === 'start_match') {
        if (currentRoom.phase !== 'playing') {
          // Independent per-player squad consent: only consenting/ready players enter the match;
          // teammates who did not agree stay peacefully in the lobby room!
          player.ready = true;
          const allHumans = Array.from(currentRoom.combatants.values()).filter((c) => !c.isBot);
          const readyHumans = allHumans.filter((c) => c.ready);
          const unreadyHumans = allHumans.filter((c) => !c.ready);

          if (unreadyHumans.length > 0 && readyHumans.length > 0) {
            const baseCode = currentRoom.code.split('#')[0];
            const splitCode = `${baseCode}#${Date.now().toString(36)}`;
            const matchRoom = getOrCreateRoom(splitCode);
            matchRoom.mode = currentRoom.mode;
            matchRoom.brFormat = currentRoom.brFormat;
            matchRoom.customRule = currentRoom.customRule;
            matchRoom.hostId = player.id;

            for (const rh of readyHumans) {
              currentRoom.combatants.delete(rh.id);
              matchRoom.combatants.set(rh.id, rh);
              playerRooms.set(rh.id, matchRoom);
            }
            if (!currentRoom.combatants.has(currentRoom.hostId)) {
              currentRoom.hostId = unreadyHumans[0].id;
            }
            broadcastRoom(currentRoom, { type: 'room_state', roomState: buildRoomState(currentRoom) });
            startMatch(matchRoom);
          } else {
            startMatch(currentRoom);
          }
        }
      } else if (msg.type === 'return_to_lobby') {
        releaseDriverVehicle(currentRoom, player);
        if (currentRoom.code.includes('#')) {
          const baseCode = currentRoom.code.split('#')[0];
          const lobbyRoom = getOrCreateRoom(baseCode);
          currentRoom.combatants.delete(playerId);
          const remaining = Array.from(currentRoom.combatants.values()).some((c) => !c.isBot);
          if (!remaining) {
            rooms.delete(currentRoom.code);
          }
          player.alive = true;
          player.knocked = false;
          player.bleedHp = 100;
          player.reviveProgress = 0;
          player.revivingTargetId = null;
          player.recallsUsed = 0;
          player.respawnAt = undefined;
          player.vehicleId = null;
          player.ready = lobbyRoom.combatants.size === 0;
          if (!lobbyRoom.hostId) lobbyRoom.hostId = player.id;
          lobbyRoom.combatants.set(playerId, player);
          playerRooms.set(playerId, lobbyRoom);
          sendMsg(ws, { type: 'welcome', playerId, roomState: buildRoomState(lobbyRoom) });
          broadcastRoom(lobbyRoom, { type: 'room_state', roomState: buildRoomState(lobbyRoom) });
        } else {
          currentRoom.phase = 'lobby';
          currentRoom.warmupEndTime = 0;
          currentRoom.matchEndTime = 0;
          currentRoom.projectiles = [];
          currentRoom.activeEffects = [];
          currentRoom.vehicles.clear();
          currentRoom.loot.clear();
          currentRoom.recallTowers = [];
          for (const [id, c] of currentRoom.combatants.entries()) {
            if (c.isBot) currentRoom.combatants.delete(id);
            else {
              c.alive = true;
              c.knocked = false;
              c.bleedHp = 100;
              c.reviveProgress = 0;
              c.revivingTargetId = null;
              c.recallsUsed = 0;
              c.respawnAt = undefined;
              c.vehicleId = null;
              c.ready = c.id === currentRoom.hostId;
            }
          }
          const lobbyState = buildRoomState(currentRoom);
          sendMsg(ws, { type: 'welcome', playerId, roomState: lobbyState });
          broadcastRoom(currentRoom, { type: 'room_state', roomState: lobbyState });
        }
      } else if (msg.type === 'player_state') {
        if (currentRoom.phase !== 'playing' || !player.alive) return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        const z = Number(msg.z);
        const yaw = Number(msg.yaw);
        const pitch = Number(msg.pitch);
        if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return;
        const radius = player.vehicleId ? 1.85 : 0.5;
        const hintY = Number.isFinite(y) ? y : player.y;
        const clamped = resolveMovementCollisions(x, z, hintY, radius, currentRoom.mode);
        const collided = Math.hypot(clamped.x - x, clamped.z - z) > 0.04;
        player.x = clamped.x;
        player.z = clamped.z;
        player.y = player.vehicleId
          ? groundHeightAt(clamped.x, clamped.z)
          : surfaceHeightAt(clamped.x, clamped.z, hintY, currentRoom.mode);
        player.yaw = yaw;
        player.pitch = Math.max(-1.35, Math.min(1.35, pitch));
        player.crouching = Boolean(msg.crouching);
        player.movingSpeed = Math.max(0, Math.min(35, Number(msg.movingSpeed) || 0));
        if (typeof msg.weaponId === 'string' && VALID_WEAPONS.has(msg.weaponId as WeaponId)) {
          player.weaponId = msg.weaponId as WeaponId;
        }
        if (player.vehicleId) {
          const veh = currentRoom.vehicles.get(player.vehicleId);
          if (veh && veh.driverId === player.id) {
            veh.x = player.x;
            veh.y = player.y;
            veh.z = player.z;
            if (typeof msg.vehicleYaw === 'number' && Number.isFinite(msg.vehicleYaw)) {
              veh.yaw = msg.vehicleYaw;
            }
            if (collided) {
              veh.speed = 0;
            } else if (typeof msg.vehicleSpeed === 'number' && Number.isFinite(msg.vehicleSpeed)) {
              veh.speed = Math.max(-20, Math.min(39, msg.vehicleSpeed));
            }
          }
        }
      } else if (msg.type === 'toggle_vehicle') {
        if (currentRoom.phase !== 'playing' || !player.alive || player.knocked) return;
        const now = Date.now();
        if (now - player.lastVehicleToggleAt < 400) return;
        player.lastVehicleToggleAt = now;
        if (player.vehicleId) {
          const veh = currentRoom.vehicles.get(player.vehicleId);
          if (veh) {
            veh.driverId = null;
            veh.speed = 0;
            const exitPos = resolveMovementCollisions(
              veh.x + Math.cos(veh.yaw) * 2.7,
              veh.z - Math.sin(veh.yaw) * 2.7,
              veh.y,
              0.65,
              currentRoom.mode,
            );
            player.x = exitPos.x;
            player.z = exitPos.z;
            player.y = groundHeightAt(exitPos.x, exitPos.z);
          }
          player.vehicleId = null;
          sendMsg(ws, { type: 'vehicle_sync', vehicleId: null, x: player.x, y: player.y, z: player.z });
        } else if (typeof msg.vehicleId === 'string') {
          const veh = currentRoom.vehicles.get(msg.vehicleId);
          if (veh && !veh.driverId && veh.hp > 0 && !veh.exploded && Math.hypot(veh.x - player.x, veh.z - player.z) < 7.0) {
            veh.driverId = player.id;
            veh.speed = 0;
            player.vehicleId = veh.id;
            player.x = veh.x;
            player.y = veh.y;
            player.z = veh.z;
            sendMsg(ws, { type: 'vehicle_sync', vehicleId: veh.id, x: veh.x, y: veh.y, z: veh.z, yaw: veh.yaw });
          }
        }
      } else if (msg.type === 'fire_shot') {
        if (currentRoom.phase !== 'playing' || !player.alive || player.knocked) return;
        const weaponId =
          typeof msg.weaponId === 'string' && VALID_WEAPONS.has(msg.weaponId as WeaponId)
            ? (msg.weaponId as WeaponId)
            : player.weaponId;
        const ox = Number(msg.originX);
        const oy = Number(msg.originY);
        const oz = Number(msg.originZ);
        const dx = Number(msg.dirX);
        const dy = Number(msg.dirY);
        const dz = Number(msg.dirZ);
        if ([ox, oy, oz, dx, dy, dz].some((v) => !Number.isFinite(v))) return;
        handleShot(currentRoom, player, ox, oy, oz, dx, dy, dz, weaponId);
      } else if (msg.type === 'pickup_loot') {
        if (currentRoom.phase !== 'playing' || !player.alive || player.knocked || typeof msg.lootId !== 'string') return;
        const item = currentRoom.loot.get(msg.lootId);
        if (!item) return;
        if (Math.hypot(item.x - player.x, item.z - player.z) > 4.8) return;

        const pickupNameAr = applyLootPickupToCombatant(currentRoom, player, msg.lootId);
        if (!pickupNameAr) return;

        sendMsg(ws, {
          type: 'inventory_sync',
          weaponId: player.weaponId,
          reserveWeaponId: player.reserveWeaponId,
          medkits: player.medkits,
          armorPlates: player.armorPlates,
          grenades: player.grenades,
          smokes: player.smokes,
          molotovs: player.molotovs,
          ammoReserve: player.ammoReserve,
          hp: player.hp,
          armor: player.armor,
          pickupNameAr,
        });
      } else if (msg.type === 'use_medkit') {
        if (currentRoom.phase !== 'playing' || !player.alive || player.knocked) return;
        if (player.medkits > 0 && player.hp < 100) {
          player.medkits -= 1;
          player.hp = Math.min(100, player.hp + 55);
          sendMsg(ws, {
            type: 'inventory_sync',
            weaponId: player.weaponId,
            reserveWeaponId: player.reserveWeaponId,
            medkits: player.medkits,
            armorPlates: player.armorPlates,
            grenades: player.grenades,
            smokes: player.smokes,
            molotovs: player.molotovs,
            ammoReserve: player.ammoReserve,
            hp: player.hp,
            armor: player.armor,
            pickupNameAr: 'تم العلاج (+55 صحة)',
          });
        }
      } else if (msg.type === 'equip_armor_plate') {
        if (currentRoom.phase !== 'playing' || !player.alive || player.knocked) return;
        const maxArmor = 100 + getArmorVestById(player.armorVestId).armorBonus;
        if (player.armorPlates > 0 && player.armor < maxArmor) {
          player.armorPlates -= 1;
          player.armor = Math.min(maxArmor, player.armor + 65);
          sendMsg(ws, {
            type: 'inventory_sync',
            weaponId: player.weaponId,
            reserveWeaponId: player.reserveWeaponId,
            medkits: player.medkits,
            armorPlates: player.armorPlates,
            grenades: player.grenades,
            smokes: player.smokes,
            molotovs: player.molotovs,
            ammoReserve: player.ammoReserve,
            hp: player.hp,
            armor: player.armor,
            pickupNameAr: 'تم تجهيز لوح الدرع (+65 درع)',
          });
        }
      } else if (msg.type === 'throw_item') {
        if (currentRoom.phase !== 'playing' || !player.alive || player.knocked || player.vehicleId) return;
        if (typeof msg.kind !== 'string' || !VALID_THROWABLES.has(msg.kind as ThrowableKind)) return;
        const kind = msg.kind as ThrowableKind;
        if (kind === 'grenade') {
          if (player.grenades <= 0) return;
          player.grenades -= 1;
        } else if (kind === 'smoke') {
          if (player.smokes <= 0) return;
          player.smokes -= 1;
        } else {
          if (player.molotovs <= 0) return;
          player.molotovs -= 1;
        }

        const ox = Number(msg.originX);
        const oy = Number(msg.originY);
        const oz = Number(msg.originZ);
        const dx = Number(msg.dirX);
        const dy = Number(msg.dirY);
        const dz = Number(msg.dirZ);
        if ([ox, oy, oz, dx, dy, dz].some((v) => !Number.isFinite(v))) return;
        const len = Math.max(0.001, Math.hypot(dx, dy, dz));
        const speed = kind === 'molotov' ? 21 : 23;
        const now = Date.now();
        currentRoom.projectiles.push({
          id: `proj_${now}_${Math.random().toString(36).slice(2, 6)}`,
          kind,
          ownerId: player.id,
          skinId: sanitizeSkin(msg.skinId, `skin_${kind}_default`),
          x: ox,
          y: oy,
          z: oz,
          vx: (dx / len) * speed,
          vy: (dy / len) * speed + 4.8,
          vz: (dz / len) * speed,
          explodeAt: now + (kind === 'grenade' ? 5000 : 3500),
        });

        sendMsg(ws, {
          type: 'inventory_sync',
          weaponId: player.weaponId,
          reserveWeaponId: player.reserveWeaponId,
          medkits: player.medkits,
          armorPlates: player.armorPlates,
          grenades: player.grenades,
          smokes: player.smokes,
          molotovs: player.molotovs,
          ammoReserve: player.ammoReserve,
          hp: player.hp,
          armor: player.armor,
        });
      } else if (msg.type === 'revive_teammate') {
        if (currentRoom.phase !== 'playing' || !player.alive || player.knocked || player.vehicleId) return;
        if (!msg.targetId) {
          if (player.revivingTargetId) {
            const oldT = currentRoom.combatants.get(player.revivingTargetId);
            if (oldT) oldT.reviveProgress = 0;
          }
          player.revivingTargetId = null;
          player.revivingStartedAt = 0;
          return;
        }
        if (typeof msg.targetId !== 'string') return;
        const target = currentRoom.combatants.get(msg.targetId);
        if (
          target &&
          target.alive &&
          target.knocked &&
          target.teamId === player.teamId &&
          Math.hypot(target.x - player.x, target.z - player.z) <= 3.5
        ) {
          if (player.revivingTargetId !== target.id) {
            player.revivingTargetId = target.id;
            player.revivingStartedAt = Date.now();
          }
        }
      } else if (msg.type === 'activate_recall_tower') {
        const now = Date.now();
        if (
          currentRoom.phase !== 'playing' ||
          player.knocked ||
          !player.alive ||
          (currentRoom.warmupEndTime > 0 && now < currentRoom.warmupEndTime) ||
          typeof msg.towerId !== 'string'
        ) {
          return;
        }
        const tower = currentRoom.recallTowers.find((t) => t.id === msg.towerId);
        if (!tower || Math.hypot(player.x - tower.x, player.z - tower.z) > 6.2) return;

        const recalledNames: string[] = [];
        for (const mate of currentRoom.combatants.values()) {
          if (mate.teamId === player.teamId && !mate.alive && mate.recallsUsed < 1) {
            mate.recallsUsed += 1;
            mate.alive = true;
            mate.knocked = false;
            mate.bleedHp = 100;
            mate.hp = 85;
            mate.armor = 40;
            mate.reviveProgress = 0;
            mate.respawnAt = undefined;
            mate.vehicleId = null;
            const ang = Math.random() * Math.PI * 2;
            const pos = resolveMovementCollisions(
              tower.x + Math.cos(ang) * 3.5,
              tower.z + Math.sin(ang) * 3.5,
              tower.y,
              0.6,
              currentRoom.mode,
            );
            mate.x = pos.x;
            mate.z = pos.z;
            mate.y = groundHeightAt(pos.x, pos.z);
            mate.weaponId = mate.weaponId || 'ump45';
            mate.ammoReserve = createAmmoReserveMap(3);
            recalledNames.push(mate.name);

            if (!mate.isBot) {
              sendMsg(mate.ws, {
                type: 'vehicle_sync',
                vehicleId: null,
                x: mate.x,
                y: mate.y,
                z: mate.z,
              });
              sendMsg(mate.ws, {
                type: 'inventory_sync',
                weaponId: mate.weaponId,
                reserveWeaponId: mate.reserveWeaponId,
                medkits: Math.max(1, mate.medkits),
                armorPlates: mate.armorPlates,
                grenades: mate.grenades,
                smokes: mate.smokes,
                molotovs: mate.molotovs,
                ammoReserve: mate.ammoReserve,
                hp: mate.hp,
                armor: mate.armor,
                pickupNameAr: `تم استدعاؤك عبر ${tower.nameAr}!`,
              });
            }
          }
        }
        if (recalledNames.length > 0) {
          broadcastRoom(currentRoom, {
            type: 'recall_notice',
            callerName: player.name,
            recalledNames,
            teamId: player.teamId,
          });
          broadcastRoom(currentRoom, {
            type: 'kill_feed',
            entry: {
              id: `kf_rc_${now}`,
              killerName: player.name,
              victimName: recalledNames.join('، '),
              weaponId: 'recall',
              headshot: false,
              timestamp: now,
            },
          });
        }
      } else if (msg.type === 'send_cheer') {
        if (currentRoom.phase !== 'playing') return;
        if (typeof msg.toPlayerId !== 'string' || typeof msg.kind !== 'string') return;
        const gift = CHEER_GIFTS.find((g) => g.kind === (msg.kind as CheerGiftKind));
        const receiver = currentRoom.combatants.get(msg.toPlayerId);
        if (!gift || !receiver || !receiver.alive || receiver.teamId !== player.teamId) return;

        broadcastRoom(currentRoom, {
          type: 'cheer_gift',
          cheer: {
            id: `cheer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            fromPlayerId: player.id,
            fromName: player.name,
            toPlayerId: receiver.id,
            toName: receiver.name,
            kind: gift.kind,
            labelAr: gift.labelAr,
            emoji: gift.emoji,
            coins: gift.coins,
            timestamp: Date.now(),
          },
        });
      } else if (msg.type === 'quick_chat') {
        if (currentRoom.phase !== 'playing') return;
        if (typeof msg.presetId !== 'string') return;
        const preset = QUICK_CHAT_MAP.get(msg.presetId as QuickChatPresetId);
        if (!preset) return;
        const now = Date.now();
        if (now - (player.lastQuickChatAt || 0) < 900) return;
        player.lastQuickChatAt = now;

        const chatMsg: QuickChatMessage = {
          id: `qc_${now}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: player.id,
          senderName: player.name,
          avatarId: player.avatarId,
          customAvatarData: player.customAvatarData,
          teamId: player.teamId,
          presetId: preset.id,
          textAr: preset.textAr,
          category: preset.category,
          timestamp: now,
        };

        for (const member of currentRoom.combatants.values()) {
          if (!member.isBot && member.teamId === player.teamId) {
            sendMsg(member.ws, { type: 'quick_chat_msg', msg: chatMsg });
          }
        }
      }
    });

    ws.on('close', () => {
      const currentRoom = playerRooms.get(playerId) || null;
      playerRooms.delete(playerId);
      if (!currentRoom) return;
      const leaving = currentRoom.combatants.get(playerId);
      if (leaving) releaseDriverVehicle(currentRoom, leaving);
      currentRoom.combatants.delete(playerId);
      if (currentRoom.hostId === playerId) {
        const nextHuman = Array.from(currentRoom.combatants.values()).find((c) => !c.isBot);
        currentRoom.hostId = nextHuman ? nextHuman.id : '';
      }
      const hasHumans = Array.from(currentRoom.combatants.values()).some((c) => !c.isBot);
      if (!hasHumans) {
        rooms.delete(currentRoom.code);
      } else {
        broadcastRoom(currentRoom, { type: 'room_state', roomState: buildRoomState(currentRoom) });
      }
    });
  });

  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      const dt = Math.min(0.1, (now - room.lastTickTime) / 1000);
      room.lastTickTime = now;
      updateRoomTick(room, dt, now);
    }
  }, 50);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
              return code.replace(
                /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);\s*(?=let willUnload)/,
                'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });\n',
              );
            }
          },
        },
      ],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Saha Battlegrounds server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
