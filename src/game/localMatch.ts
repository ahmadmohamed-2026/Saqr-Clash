import {
  ARMOR_VESTS,
  ActiveFieldEffect,
  ArmorVestId,
  BrFormat,
  CombatantSnapshot,
  CustomRoomRule,
  ExplosionEvent,
  HELMETS,
  HelmetId,
  KillFeedEntry,
  LootItemState,
  LootKind,
  MAP_BUILDINGS,
  MAP_OBSTACLES,
  MAP_REGIONS,
  MAP_ROCKS,
  MAP_TREES,
  MODE_CONFIGS,
  MatchMode,
  MatchSnapshotPayload,
  OUTFITS,
  OutfitId,
  QUICK_CHAT_PRESETS,
  QuickChatMessage,
  QuickChatPresetId,
  RecallTowerState,
  RoomPhase,
  RoomStatePayload,
  ShotEventPayload,
  SkinId,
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
} from '../shared/gameTypes';

const BOT_CALLSIGNS = [
  'النسر-01',
  'العقاب-02',
  'الرعد-03',
  'الذئب-04',
  'الصقر-05',
  'النمر-06',
  'الشبح-07',
  'الفهد-08',
  'القناص-09',
  'البرق-10',
  'السهم-11',
  'الأسد-12',
  'الطيف-13',
  'المقاتل-14',
  'العاصفة-15',
  'الفارس-16',
];

const VALID_WEAPONS = new Set<WeaponId>(WEAPON_IDS);

export interface LocalPlayerConfig {
  id: string;
  name: string;
  avatarId: string;
  customAvatarData?: string;
  outfitId: OutfitId;
  helmetId: HelmetId;
  armorVestId: ArmorVestId;
  weaponSkinId: SkinId;
  teamId: number;
}

export interface LocalMatchCallbacks {
  onRoomState: (roomState: RoomStatePayload) => void;
  onMatchStarted: (payload: {
    mode: MatchMode;
    customRule?: CustomRoomRule;
    players: CombatantSnapshot[];
    loot: LootItemState[];
    vehicles: VehicleState[];
    recallTowers: RecallTowerState[];
    zone: ZoneState;
    spawnX: number;
    spawnZ: number;
    warmupRemainingSec?: number;
    matchRemainingSec?: number;
    teamScores?: Record<number, number>;
  }) => void;
  onSnapshot: (snapshot: MatchSnapshotPayload) => void;
  onShotFired: (shot: ShotEventPayload) => void;
  onExplosionEvent: (explosion: ExplosionEvent) => void;
  onHitConfirm: (payload: {
    targetId: string;
    damage: number;
    headshot: boolean;
    killed: boolean;
    knocked?: boolean;
  }) => void;
  onDamageTaken: (payload: {
    fromX: number;
    fromZ: number;
    damage: number;
    newHp: number;
    newArmor: number;
  }) => void;
  onInventorySync: (payload: {
    weaponId: WeaponId;
    reserveWeaponId: WeaponId | null;
    medkits: number;
    armorPlates: number;
    grenades: number;
    smokes: number;
    molotovs: number;
    ammoReserve: Partial<Record<WeaponId, number>>;
    hp: number;
    armor: number;
    pickupNameAr?: string;
  }) => void;
  onVehicleSync: (payload: {
    vehicleId: string | null;
    x?: number;
    y?: number;
    z?: number;
    yaw?: number;
  }) => void;
  onVehicleAlert: (payload: { message: string; severity: 'warn' | 'danger' }) => void;
  onRecallNotice: (payload: { callerName: string; recalledNames: string[]; teamId: number }) => void;
  onKillFeed: (entry: KillFeedEntry) => void;
  onQuickChatMsg: (msg: QuickChatMessage) => void;
}

interface SimCombatant {
  id: string;
  name: string;
  isBot: boolean;
  teamId: number;
  avatarId: string;
  customAvatarData: string;
  outfitId: OutfitId;
  helmetId: HelmetId;
  armorVestId: ArmorVestId;
  weaponSkinId: SkinId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  alive: boolean;
  knocked: boolean;
  bleedHp: number;
  reviveProgress: number;
  revivingTargetId: string | null;
  revivingStartedAt: number;
  recallsUsed: number;
  lastKnockedById: string | null;
  recentDamagers: Map<string, number>;
  respawnAt?: number;
  kills: number;
  assists: number;
  deaths: number;
  damageDealt: number;
  weaponId: WeaponId;
  reserveWeaponId: WeaponId | null;
  medkits: number;
  armorPlates: number;
  grenades: number;
  smokes: number;
  molotovs: number;
  ammoReserve: Record<WeaponId, number>;
  crouching: boolean;
  movingSpeed: number;
  vehicleId: string | null;
  lastShotAt: number;
  lastBurnNoticeAt: number;
  lastRoadkillAt: number;
  lastVehicleToggleAt: number;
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

interface SimVehicle extends VehicleState {
  lastAttackerId: string | null;
}

interface SimProjectile extends ThrownProjectileState {
  vx: number;
  vy: number;
  vz: number;
}

function createAmmoReserveMap(mult = 4): Record<WeaponId, number> {
  const res = {} as Record<WeaponId, number>;
  for (const wid of WEAPON_IDS) {
    res[wid] = WEAPONS[wid].magSize * mult;
  }
  return res;
}

function isCompactArenaMode(mode: MatchMode): boolean {
  return mode === 'duel_1v1' || mode === 'custom_room';
}

function createInitialZone(mode: MatchMode): ZoneState {
  const mapR = getMapRadius(mode);
  return {
    currentX: 0,
    currentZ: 0,
    currentRadius: mapR + (mode === 'br_100' ? 120 : 8),
    targetX: 0,
    targetZ: 0,
    targetRadius: isCompactArenaMode(mode) ? 62 : mode === 'br_100' ? 1650 : 96,
    phase: 1,
    phaseTimerSec: mode === 'br_100' ? 35 : 26,
    shrinking: false,
  };
}

function findSafeSpawnPoint(minR: number, maxR: number, mode: MatchMode): { x: number; z: number } {
  for (let i = 0; i < 24; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = minR + Math.random() * Math.max(1, maxR - minR);
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const resolved = resolveMovementCollisions(rx, rz, groundHeightAt(rx, rz), 0.9, mode);
    if (Math.hypot(resolved.x - rx, resolved.z - rz) < 1.2) {
      return { x: resolved.x, z: resolved.z };
    }
  }
  const fallback = resolveMovementCollisions(minR + 6, 6, 0, 0.9, mode);
  return { x: fallback.x, z: fallback.z };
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
    if (Math.hypot(ob.x - ox, ob.z - oz) > closest + 20) continue;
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
    if (Math.hypot(b.x - ox, b.z - oz) > closest + 30) continue;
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
    if (Math.hypot(tree.x - ox, tree.z - oz) > closest + 6) continue;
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
    if (Math.hypot(rock.x - ox, rock.z - oz) > closest + 10) continue;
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

function rayHitVehicle(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  veh: SimVehicle,
  maxDist: number,
): { dist: number; isTire: boolean } | null {
  if (veh.hp <= 0 || veh.exploded) return null;
  const relOx = ox - veh.x;
  const relOy = oy - veh.y;
  const relOz = oz - veh.z;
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

function pointToSegmentDist2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-5) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function toSnapshot(c: SimCombatant): CombatantSnapshot {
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
    ready: true,
  };
}

function toVehicleState(v: SimVehicle): VehicleState {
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

export class LocalOfflineMatchHost {
  private roomCode = 'LOCAL-OFFLINE';
  private mode: MatchMode = 'tdm';
  private brFormat: BrFormat = 'squad4';
  private customRule: CustomRoomRule = 'respawn';
  private phase: RoomPhase = 'lobby';
  private playerCfg: LocalPlayerConfig;
  private callbacks: LocalMatchCallbacks;

  private combatants = new Map<string, SimCombatant>();
  private loot = new Map<string, LootItemState>();
  private vehicles = new Map<string, SimVehicle>();
  private recallTowers: RecallTowerState[] = [];
  private projectiles: SimProjectile[] = [];
  private activeEffects: ActiveFieldEffect[] = [];
  private zone: ZoneState = createInitialZone('tdm');
  private teamScores: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  private warmupEndTime = 0;
  private matchStartTime = 0;
  private matchEndTime = 0;
  private airdropCount = 0;
  private winnerTextAr: string | undefined;
  private winnerTeamId: number | undefined;
  private winnerPlayerId: string | undefined;
  private tickTimer: number | null = null;
  private lastTickAt = 0;
  private lastQuickChatAt = 0;
  private quickChatTimers = new Set<number>();

  constructor(playerCfg: LocalPlayerConfig, callbacks: LocalMatchCallbacks) {
    this.playerCfg = { ...playerCfg };
    this.callbacks = callbacks;
  }

  public getRoomState(): RoomStatePayload {
    const now = Date.now();
    const warmupRem = this.warmupEndTime > now ? Math.ceil((this.warmupEndTime - now) / 1000) : 0;
    const matchRem =
      this.matchEndTime > 0 && this.phase === 'playing'
        ? Math.max(0, Math.ceil((this.matchEndTime - now) / 1000))
        : undefined;
    const all = Array.from(this.combatants.values());
    const aliveCount = all.filter((c) => c.alive).length;

    return {
      roomCode: this.roomCode,
      mode: this.mode,
      brFormat: this.brFormat,
      customRule: this.customRule,
      phase: this.phase,
      hostId: this.playerCfg.id,
      members: [
        {
          id: this.playerCfg.id,
          name: this.playerCfg.name,
          avatarId: this.playerCfg.avatarId,
          customAvatarData: this.playerCfg.customAvatarData,
          outfitId: this.playerCfg.outfitId,
          helmetId: this.playerCfg.helmetId,
          armorVestId: this.playerCfg.armorVestId,
          weaponSkinId: this.playerCfg.weaponSkinId,
          teamId: this.playerCfg.teamId,
          ready: true,
          isHost: true,
        },
      ],
      aliveCount,
      totalCombatants: all.length || 1,
      warmupRemainingSec: warmupRem,
      matchRemainingSec: matchRem,
      teamScores: { ...this.teamScores },
      winnerTextAr: this.winnerTextAr,
      winnerTeamId: this.winnerTeamId,
      winnerPlayerId: this.winnerPlayerId,
    };
  }

  public updateConfig(patch: Partial<LocalPlayerConfig>, roomCode?: string) {
    this.playerCfg = { ...this.playerCfg, ...patch };
    if (roomCode) this.roomCode = roomCode;
    if (this.phase === 'lobby') {
      this.callbacks.onRoomState(this.getRoomState());
    }
  }

  public setMode(mode: MatchMode, brFormat?: BrFormat, customRule?: CustomRoomRule) {
    this.mode = mode;
    if (brFormat) this.brFormat = brFormat;
    if (customRule) this.customRule = customRule;
    this.callbacks.onRoomState(this.getRoomState());
  }

  public returnToLobby() {
    this.stopTick();
    this.phase = 'lobby';
    this.combatants.clear();
    this.loot.clear();
    this.vehicles.clear();
    this.recallTowers = [];
    this.projectiles = [];
    this.activeEffects = [];
    this.winnerTextAr = undefined;
    this.winnerTeamId = undefined;
    this.winnerPlayerId = undefined;
    this.callbacks.onRoomState(this.getRoomState());
  }

  public dispose() {
    this.stopTick();
    for (const tid of this.quickChatTimers) {
      window.clearTimeout(tid);
    }
    this.quickChatTimers.clear();
  }

  public startMatch() {
    this.stopTick();
    for (const tid of this.quickChatTimers) {
      window.clearTimeout(tid);
    }
    this.quickChatTimers.clear();
    this.combatants.clear();
    this.loot.clear();
    this.vehicles.clear();
    this.recallTowers = [];
    this.projectiles = [];
    this.activeEffects = [];
    this.airdropCount = 0;
    this.winnerTextAr = undefined;
    this.winnerTeamId = undefined;
    this.winnerPlayerId = undefined;

    const cfg = MODE_CONFIGS[this.mode];
    const now = Date.now();
    const hasWarmup = this.mode === 'br_classic' || this.mode === 'br_100';
    const warmupMs = hasWarmup ? 8000 : 0;
    const durationSec =
      this.mode === 'custom_room'
        ? this.customRule === 'elimination'
          ? 0
          : 300
        : cfg.durationSec;

    this.phase = 'playing';
    this.warmupEndTime = warmupMs > 0 ? now + warmupMs : 0;
    this.matchStartTime = now + warmupMs;
    this.matchEndTime = durationSec > 0 ? now + warmupMs + durationSec * 1000 : 0;
    this.teamScores = { 1: 0, 2: 0, 3: 0, 4: 0 };
    this.zone = createInitialZone(this.mode);

    let humanTeamId = this.playerCfg.teamId || 1;
    if (this.mode === 'duel_1v1') humanTeamId = 1;
    else if (this.mode === 'custom_room') humanTeamId = humanTeamId === 2 ? 2 : 1;
    else if ((this.mode === 'br_classic' || this.mode === 'br_100') && this.brFormat === 'solo') {
      humanTeamId = 1000;
    } else {
      humanTeamId = Math.max(1, Math.min(4, Math.round(humanTeamId)));
    }

    const humanArmorBonus = getArmorVestById(this.playerCfg.armorVestId).armorBonus;
    const human: SimCombatant = {
      id: this.playerCfg.id,
      name: this.playerCfg.name,
      isBot: false,
      teamId: humanTeamId,
      avatarId: this.playerCfg.avatarId,
      customAvatarData: this.playerCfg.customAvatarData || '',
      outfitId: this.playerCfg.outfitId,
      helmetId: this.playerCfg.helmetId,
      armorVestId: this.playerCfg.armorVestId,
      weaponSkinId: this.playerCfg.weaponSkinId,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      hp: 100,
      armor: Math.min(100 + humanArmorBonus, 50 + humanArmorBonus),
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
    this.combatants.set(human.id, human);

    const botCount =
      this.mode === 'custom_room' ? 2 : Math.max(1, cfg.maxCombatants - 1);
    const teamCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    if (humanTeamId >= 1 && humanTeamId <= 4) teamCounts[humanTeamId] = 1;

    const starterBotWeapons: WeaponId[] = ['m416', 'akm', 'scar_l', 'ump45', 'vector', 'qbz', 'mp5k', 'dp28'];

    for (let b = 0; b < botCount; b++) {
      const botId = `bot_${b + 1}`;
      let teamId = 2;
      if (this.mode === 'duel_1v1' || this.mode === 'custom_room') {
        teamId = humanTeamId === 1 ? 2 : 1;
      } else if (this.mode === 'br_100') {
        if (this.brFormat === 'solo') {
          teamId = 100 + b;
        } else {
          let assigned = false;
          for (let t = 1; t <= 4; t++) {
            if (teamCounts[t] < 4) {
              teamId = t;
              teamCounts[t] += 1;
              assigned = true;
              break;
            }
          }
          if (!assigned) {
            teamId = 5 + Math.floor((b - 12) / 4);
          }
        }
      } else if (this.mode === 'br_classic') {
        if (this.brFormat === 'solo') {
          teamId = 10 + b;
        } else {
          let assigned = false;
          for (let t = 1; t <= 4; t++) {
            if (teamCounts[t] < 4) {
              teamId = t;
              teamCounts[t] += 1;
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
          if (teamCounts[t] < teamCounts[minTeam]) minTeam = t;
        }
        teamId = minTeam;
        teamCounts[teamId] += 1;
      }

      const outfit = OUTFITS[(b * 17 + 3) % OUTFITS.length].id;
      const helmet = HELMETS[(b * 5) % HELMETS.length].id;
      const armorVest = ARMOR_VESTS[(b * 3) % ARMOR_VESTS.length].id;

      this.combatants.set(botId, {
        id: botId,
        name: `${BOT_CALLSIGNS[b % BOT_CALLSIGNS.length]}${this.mode === 'br_100' ? `-${b + 1}` : ''}`,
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
        weaponId: starterBotWeapons[b % starterBotWeapons.length],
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
      const list = Array.from(this.combatants.values());
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const angle = (i / Math.max(1, list.length)) * Math.PI * 2;
        const rad = 8 + (i % 7) * 2.5;
        const rx = Math.cos(angle) * rad;
        const rz = Math.sin(angle) * rad;
        const pos = resolveMovementCollisions(rx, rz, groundHeightAt(rx, rz), 0.65, this.mode);
        c.x = pos.x;
        c.z = pos.z;
        c.y = groundHeightAt(pos.x, pos.z);
        c.yaw = Math.atan2(-pos.x, -pos.z);
        c.aiTargetX = (Math.random() - 0.5) * 26;
        c.aiTargetZ = (Math.random() - 0.5) * 26;
      }
    } else {
      this.assignMatchSpawnPositions();
    }

    this.spawnLoot();
    this.spawnVehicles();
    this.spawnRecallTowers();

    const warmupSec = this.warmupEndTime > now ? Math.ceil((this.warmupEndTime - now) / 1000) : 0;
    const matchRem = this.matchEndTime > 0 ? Math.max(0, Math.ceil((this.matchEndTime - now) / 1000)) : undefined;

    this.callbacks.onMatchStarted({
      mode: this.mode,
      customRule: this.customRule,
      players: Array.from(this.combatants.values()).map(toSnapshot),
      loot: Array.from(this.loot.values()),
      vehicles: Array.from(this.vehicles.values()).map(toVehicleState),
      recallTowers: this.recallTowers,
      zone: { ...this.zone },
      spawnX: human.x,
      spawnZ: human.z,
      warmupRemainingSec: warmupSec,
      matchRemainingSec: matchRem,
      teamScores: { ...this.teamScores },
    });

    this.callbacks.onInventorySync({
      weaponId: human.weaponId,
      reserveWeaponId: human.reserveWeaponId,
      medkits: human.medkits,
      armorPlates: human.armorPlates,
      grenades: human.grenades,
      smokes: human.smokes,
      molotovs: human.molotovs,
      ammoReserve: { ...human.ammoReserve },
      hp: human.hp,
      armor: human.armor,
    });

    this.callbacks.onRoomState(this.getRoomState());

    this.lastTickAt = performance.now();
    this.tickTimer = window.setInterval(() => this.tick(), 50);
  }

  private stopTick() {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private isRespawnEnabled(): boolean {
    if (this.mode === 'custom_room') return this.customRule !== 'elimination';
    return MODE_CONFIGS[this.mode].respawnEnabled;
  }

  private assignMatchSpawnPositions() {
    const mapR = getMapRadius(this.mode);
    const teamAnchors = new Map<number, { x: number; z: number }>();
    const teamSlotIdx = new Map<number, number>();
    const list = Array.from(this.combatants.values());
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c.alive) continue;
      let pos: { x: number; z: number };
      if (isCompactArenaMode(this.mode)) {
        const slot = teamSlotIdx.get(c.teamId) || 0;
        teamSlotIdx.set(c.teamId, slot + 1);
        const zSpread = slot === 0 ? -4.5 : 4.5;
        pos = resolveMovementCollisions(
          c.teamId === 1 ? -34 : 34,
          this.mode === 'custom_room' ? zSpread : 0,
          0,
          0.8,
          this.mode,
        );
      } else {
        if (!teamAnchors.has(c.teamId)) {
          const minR = c.isBot ? 45 : 35;
          const maxR = this.mode === 'br_100' ? mapR - 140 : mapR - 22;
          teamAnchors.set(c.teamId, findSafeSpawnPoint(minR, maxR, this.mode));
        }
        const anchor = teamAnchors.get(c.teamId)!;
        const a = (i + 1) * 1.65;
        const rx = anchor.x + Math.cos(a) * 4.5;
        const rz = anchor.z + Math.sin(a) * 4.5;
        pos = resolveMovementCollisions(rx, rz, groundHeightAt(rx, rz), 0.75, this.mode);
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

  private spawnLoot() {
    this.loot.clear();
    const mapR = getMapRadius(this.mode);
    const weaponLootPool: WeaponId[] = [
      'm416', 'akm', 'scar_l', 'beryl', 'aug', 'qbz', 'g36c', 'ump45', 'vector',
      'mp5k', 'uzi', 'p90', 'thompson', 'kar98k', 'm24', 'mosin', 'sks', 'mini14',
      'dp28', 's12k', 'dbs',
    ];

    let idx = 0;
    for (const b of MAP_BUILDINGS) {
      if (b.br100Only && this.mode !== 'br_100') continue;
      const baseGroundY = groundHeightAt(b.x, b.z);
      const roofY = baseGroundY + b.floors * b.floorHeight;
      const roofWep = idx % 2 === 0 ? 'kar98k' : idx % 3 === 0 ? 'm24' : 'sks';
      const lid = `loot_${++idx}`;
      this.loot.set(lid, { id: lid, kind: `weapon_${roofWep}`, x: b.x, y: roofY, z: b.z });
      const rgId = `loot_${++idx}`;
      this.loot.set(rgId, {
        id: rgId,
        kind: idx % 2 === 0 ? 'grenade' : 'smoke',
        x: b.x - 1.5,
        y: roofY,
        z: b.z + 1.1,
      });

      for (let f = 0; f < b.floors; f++) {
        const fy = baseGroundY + f * b.floorHeight + 0.14;
        const floorWep = weaponLootPool[(idx * 3 + f * 5) % weaponLootPool.length];
        const wId = `loot_${++idx}`;
        this.loot.set(wId, { id: wId, kind: `weapon_${floorWep}`, x: b.x + 1.4, y: fy, z: b.z - 0.8 });
        const gearKind: LootKind = f === 0 ? 'ammo' : f === 1 ? 'armor' : 'molotov';
        const gId = `loot_${++idx}`;
        this.loot.set(gId, { id: gId, kind: gearKind, x: b.x - 1.4, y: fy, z: b.z + 0.9 });
        if (f === 0 || this.mode === 'br_100') {
          const mId = `loot_${++idx}`;
          this.loot.set(mId, { id: mId, kind: f % 2 === 0 ? 'medkit' : 'grenade', x: b.x + 0.3, y: fy, z: b.z + 1.6 });
        }
      }
    }

    for (const reg of MAP_REGIONS) {
      if (reg.br100Only && this.mode !== 'br_100') continue;
      if (Math.hypot(reg.x, reg.z) > mapR - 15) continue;
      const perReg = this.mode === 'br_100' ? 7 : 4;
      for (let k = 0; k < perReg; k++) {
        const ang = k * ((Math.PI * 2) / perReg) + idx * 0.3;
        const rad = this.mode === 'br_100' ? 14 + (k % 3) * 14 : 7.5;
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
        this.loot.set(id, { id, kind, x: lx, y: groundHeightAt(lx, lz), z: lz });
      }
    }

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
      const safe = resolveMovementCollisions(ct.x, ct.z, groundHeightAt(ct.x, ct.z), 0.6, this.mode);
      this.loot.set(id, { id, kind: ct.kind, x: safe.x, y: groundHeightAt(safe.x, safe.z), z: safe.z });
    }

    const scatterCount = isCompactArenaMode(this.mode) ? 24 : this.mode === 'br_100' ? 240 : 62;
    const maxR = isCompactArenaMode(this.mode) ? 54 : mapR - 24;
    for (let i = 0; i < scatterCount; i++) {
      const pos = findSafeSpawnPoint(8, maxR, this.mode);
      const mod = i % 9;
      const kind: LootKind =
        mod === 0
          ? 'medkit'
          : mod === 1
          ? 'armor'
          : mod === 2
          ? 'ammo'
          : mod === 3 || mod === 4
          ? 'grenade'
          : mod === 5
          ? 'smoke'
          : mod === 6
          ? 'molotov'
          : `weapon_${weaponLootPool[i % weaponLootPool.length]}`;
      const id = `loot_${++idx}`;
      this.loot.set(id, { id, kind, x: pos.x, y: groundHeightAt(pos.x, pos.z), z: pos.z });
    }
  }

  private spawnVehicles() {
    this.vehicles.clear();
    if (!MODE_CONFIGS[this.mode].hasVehicles) return;
    const kinds: VehicleKind[] = ['suv', 'jeep', 'buggy', 'pickup'];
    const spots: Array<{ x: number; z: number; yaw: number }> = [
      { x: 0, z: 22, yaw: 0 },
      { x: -34, z: 0, yaw: Math.PI / 2 },
      { x: 36, z: 0, yaw: -Math.PI / 2 },
      { x: -64, z: -50, yaw: 0.4 },
      { x: 64, z: 54, yaw: -2.4 },
    ];

    if (this.mode === 'br_100') {
      for (const reg of MAP_REGIONS) {
        spots.push({ x: reg.x + 22, z: reg.z + 22, yaw: 0.6 }, { x: reg.x - 28, z: reg.z - 22, yaw: -2.1 });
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
      const safe = resolveMovementCollisions(sp.x, sp.z, groundHeightAt(sp.x, sp.z), 1.85, this.mode);
      this.vehicles.set(id, {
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

  private spawnRecallTowers() {
    this.recallTowers = [];
    if (this.mode !== 'br_classic' && this.mode !== 'br_100') return;
    const mapR = getMapRadius(this.mode);
    const baseAngle = Math.random() * Math.PI * 2;
    const towerNames = ['برج الإحياء الشمالي', 'برج الإحياء الشرقي', 'برج الإحياء الغربي'];
    for (let i = 0; i < 3; i++) {
      const angle = baseAngle + (i * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.45;
      const dist = mapR * (0.42 + Math.random() * 0.34);
      const rawX = Math.cos(angle) * dist;
      const rawZ = Math.sin(angle) * dist;
      const safe = resolveMovementCollisions(rawX, rawZ, groundHeightAt(rawX, rawZ), 3.2, this.mode);
      this.recallTowers.push({
        id: `recall_tower_${i + 1}`,
        x: safe.x,
        y: groundHeightAt(safe.x, safe.z),
        z: safe.z,
        nameAr: towerNames[i],
      });
    }
  }

  public updatePlayerState(state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    crouching: boolean;
    movingSpeed: number;
    weaponId: WeaponId;
    vehicleYaw?: number;
    vehicleSpeed?: number;
  }) {
    if (this.phase !== 'playing') return;
    const c = this.combatants.get(this.playerCfg.id);
    if (!c || !c.alive) return;

    const mapR = getMapRadius(this.mode);
    const r = Math.hypot(state.x, state.z);
    let nx = state.x;
    let nz = state.z;
    if (r > mapR - 1) {
      const s = (mapR - 1) / r;
      nx *= s;
      nz *= s;
    }

    if (c.vehicleId) {
      const veh = this.vehicles.get(c.vehicleId);
      if (veh && veh.driverId === c.id && !veh.exploded) {
        const clamped = resolveMovementCollisions(nx, nz, state.y, 1.85, this.mode);
        veh.x = clamped.x;
        veh.z = clamped.z;
        veh.y = groundHeightAt(clamped.x, clamped.z);
        if (typeof state.vehicleYaw === 'number') veh.yaw = state.vehicleYaw;
        if (typeof state.vehicleSpeed === 'number') veh.speed = state.vehicleSpeed;
        c.x = veh.x;
        c.y = veh.y + 0.6;
        c.z = veh.z;
      } else {
        c.vehicleId = null;
      }
    } else {
      const clamped = resolveMovementCollisions(nx, nz, state.y, 0.55, this.mode);
      c.x = clamped.x;
      c.z = clamped.z;
      c.y = surfaceHeightAt(c.x, c.z, Math.max(groundHeightAt(c.x, c.z), state.y), this.mode);
    }

    c.yaw = state.yaw;
    c.pitch = state.pitch;
    c.crouching = c.knocked ? true : Boolean(state.crouching);
    c.movingSpeed = state.movingSpeed;
    if (VALID_WEAPONS.has(state.weaponId)) {
      c.weaponId = state.weaponId;
    }
  }

  public fireShot(shot: {
    originX: number;
    originY: number;
    originZ: number;
    dirX: number;
    dirY: number;
    dirZ: number;
    weaponId: WeaponId;
  }) {
    const shooter = this.combatants.get(this.playerCfg.id);
    if (!shooter) return;
    this.handleShot(shooter, shot.originX, shot.originY, shot.originZ, shot.dirX, shot.dirY, shot.dirZ, shot.weaponId);
  }

  public throwItem(payload: {
    kind: ThrowableKind;
    originX: number;
    originY: number;
    originZ: number;
    dirX: number;
    dirY: number;
    dirZ: number;
    skinId: SkinId;
  }) {
    const player = this.combatants.get(this.playerCfg.id);
    if (!player || !player.alive || player.knocked || player.vehicleId || this.phase !== 'playing') return;
    const now = Date.now();
    if (this.warmupEndTime > 0 && now < this.warmupEndTime) return;

    if (payload.kind === 'grenade' && player.grenades <= 0) return;
    if (payload.kind === 'smoke' && player.smokes <= 0) return;
    if (payload.kind === 'molotov' && player.molotovs <= 0) return;

    if (payload.kind === 'grenade') player.grenades -= 1;
    else if (payload.kind === 'smoke') player.smokes -= 1;
    else player.molotovs -= 1;

    const len = Math.hypot(payload.dirX, payload.dirY, payload.dirZ) || 1;
    const speed = payload.kind === 'molotov' ? 21 : 23;
    this.projectiles.push({
      id: `proj_${now}_${Math.random().toString(36).slice(2, 6)}`,
      kind: payload.kind,
      ownerId: player.id,
      skinId: payload.skinId || 'skin_weapon_default',
      x: payload.originX,
      y: payload.originY,
      z: payload.originZ,
      vx: (payload.dirX / len) * speed,
      vy: (payload.dirY / len) * speed + 4.8,
      vz: (payload.dirZ / len) * speed,
      explodeAt: now + (payload.kind === 'grenade' ? 5000 : 4500),
    });

    this.syncHumanInventory(player);
  }

  public sendQuickChat(presetId: QuickChatPresetId) {
    if (this.phase !== 'playing') return;
    const player = this.combatants.get(this.playerCfg.id);
    if (!player) return;
    const preset = QUICK_CHAT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const now = Date.now();
    if (now - this.lastQuickChatAt < 700) return;
    this.lastQuickChatAt = now;

    this.callbacks.onQuickChatMsg({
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
    });

    const aliveMate = Array.from(this.combatants.values()).find(
      (c) => c.isBot && c.alive && c.teamId === player.teamId && c.id !== player.id,
    );
    if (aliveMate) {
      const replyId: QuickChatPresetId =
        preset.id === 'need_ammo' || preset.id === 'need_medkit' || preset.id === 'cover_me'
          ? 'roger_thanks'
          : preset.id === 'enemy_ahead'
          ? 'attack_now'
          : 'roger_thanks';
      const replyPreset = QUICK_CHAT_PRESETS.find((p) => p.id === replyId) || preset;
      const delay = 650 + Math.round(Math.random() * 450);
      const tid = window.setTimeout(() => {
        this.quickChatTimers.delete(tid);
        if (this.phase !== 'playing' || !aliveMate.alive) return;
        const ts = Date.now();
        this.callbacks.onQuickChatMsg({
          id: `qc_${ts}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: aliveMate.id,
          senderName: aliveMate.name,
          avatarId: aliveMate.avatarId,
          customAvatarData: aliveMate.customAvatarData,
          teamId: aliveMate.teamId,
          presetId: replyPreset.id,
          textAr: replyPreset.textAr,
          category: replyPreset.category,
          timestamp: ts,
        });
      }, delay);
      this.quickChatTimers.add(tid);
    }
  }

  public pickupLoot(lootId: string) {
    const player = this.combatants.get(this.playerCfg.id);
    const item = this.loot.get(lootId);
    if (!player || !item || !player.alive || player.knocked || this.phase !== 'playing') return;
    if (Math.hypot(player.x - item.x, player.z - item.z) > 4.2) return;

    this.loot.delete(lootId);
    let pickupNameAr = 'إمدادات';
    const maxArmor = 100 + getArmorVestById(player.armorVestId).armorBonus;

    if (item.kind === 'medkit') {
      player.medkits += 1;
      pickupNameAr = 'حقيبة إسعاف';
    } else if (item.kind === 'armor') {
      player.armorPlates += 1;
      player.armor = Math.min(maxArmor, player.armor + 65);
      pickupNameAr = 'درع تكتيكي + لوح درع [T]';
    } else if (item.kind === 'ammo') {
      for (const wid of WEAPON_IDS) {
        player.ammoReserve[wid] = (player.ammoReserve[wid] || 0) + WEAPONS[wid].magSize * 2;
      }
      pickupNameAr = 'صندوق ذخيرة شامل';
    } else if (item.kind === 'grenade') {
      player.grenades += 1;
      pickupNameAr = 'قنبلة نيد يدوية [3]';
    } else if (item.kind === 'smoke') {
      player.smokes += 1;
      pickupNameAr = 'قنبلة سموك دخانية [4]';
    } else if (item.kind === 'molotov') {
      player.molotovs += 1;
      pickupNameAr = 'زجاجة مولوتوف حارقة [5]';
    } else if (item.kind === 'airdrop') {
      const rareList: WeaponId[] = ['awm', 'barrett', 'groza', 'mk14', 'mg3', 'm249'];
      const rareWep = rareList[Math.floor(Math.random() * rareList.length)];
      player.reserveWeaponId = player.weaponId;
      player.weaponId = rareWep;
      player.armor = maxArmor;
      player.armorPlates += 1;
      player.grenades += 1;
      player.smokes += 1;
      player.hp = Math.min(100, player.hp + 45);
      player.medkits += 2;
      player.ammoReserve[rareWep] = (player.ammoReserve[rareWep] || 0) + WEAPONS[rareWep].magSize * 4;
      pickupNameAr = `صندوق الإمدادات (${WEAPONS[rareWep].name} + درع كامل)`;
    } else if (item.kind.startsWith('weapon_')) {
      const wId = item.kind.replace('weapon_', '') as WeaponId;
      if (VALID_WEAPONS.has(wId)) {
        if (player.weaponId !== wId) {
          player.reserveWeaponId = player.weaponId;
          player.weaponId = wId;
        }
        player.ammoReserve[wId] = (player.ammoReserve[wId] || 0) + WEAPONS[wId].magSize * 3;
        pickupNameAr = WEAPONS[wId].nameAr;
      }
    }

    this.syncHumanInventory(player, pickupNameAr);
  }

  public useMedkit() {
    const player = this.combatants.get(this.playerCfg.id);
    if (!player || !player.alive || player.knocked || this.phase !== 'playing') return;
    if (player.medkits <= 0 || player.hp >= 100) return;
    player.medkits -= 1;
    player.hp = Math.min(100, player.hp + 55);
    this.syncHumanInventory(player, 'تم العلاج (+55 صحة)');
  }

  public equipArmorPlate() {
    const player = this.combatants.get(this.playerCfg.id);
    if (!player || !player.alive || player.knocked || this.phase !== 'playing') return;
    const maxArmor = 100 + getArmorVestById(player.armorVestId).armorBonus;
    if (player.armorPlates <= 0 || player.armor >= maxArmor) return;
    player.armorPlates -= 1;
    player.armor = Math.min(maxArmor, player.armor + 50);
    this.syncHumanInventory(player, 'تم تركيب لوح الدرع (+50)');
  }

  public toggleVehicle(vehicleId?: string) {
    const c = this.combatants.get(this.playerCfg.id);
    if (!c || !c.alive || c.knocked || this.phase !== 'playing') return;
    const now = Date.now();
    if (now - c.lastVehicleToggleAt < 320) return;
    c.lastVehicleToggleAt = now;

    if (c.vehicleId) {
      const veh = this.vehicles.get(c.vehicleId);
      c.vehicleId = null;
      if (veh) {
        veh.driverId = null;
        veh.speed = 0;
        const sideX = veh.x + Math.cos(veh.yaw) * 2.5;
        const sideZ = veh.z - Math.sin(veh.yaw) * 2.5;
        const safe = resolveMovementCollisions(sideX, sideZ, groundHeightAt(sideX, sideZ), 0.65, this.mode);
        c.x = safe.x;
        c.z = safe.z;
        c.y = groundHeightAt(safe.x, safe.z);
      }
      this.callbacks.onVehicleSync({ vehicleId: null, x: c.x, y: c.y, z: c.z });
      return;
    }

    let targetVeh: SimVehicle | null = null;
    if (vehicleId && this.vehicles.has(vehicleId)) {
      targetVeh = this.vehicles.get(vehicleId)!;
    } else {
      let bestDist = 5.4;
      for (const v of this.vehicles.values()) {
        if (v.exploded || v.hp <= 0 || v.driverId) continue;
        const d = Math.hypot(v.x - c.x, v.z - c.z);
        if (d < bestDist) {
          bestDist = d;
          targetVeh = v;
        }
      }
    }

    if (targetVeh && !targetVeh.driverId && !targetVeh.exploded && Math.hypot(targetVeh.x - c.x, targetVeh.z - c.z) <= 5.5) {
      targetVeh.driverId = c.id;
      c.vehicleId = targetVeh.id;
      c.x = targetVeh.x;
      c.y = targetVeh.y + 0.6;
      c.z = targetVeh.z;
      this.callbacks.onVehicleSync({
        vehicleId: targetVeh.id,
        x: targetVeh.x,
        y: targetVeh.y,
        z: targetVeh.z,
        yaw: targetVeh.yaw,
      });
    }
  }

  public reviveTeammate(targetId: string | null) {
    const c = this.combatants.get(this.playerCfg.id);
    if (!c || !c.alive || c.knocked || this.phase !== 'playing') return;
    if (!targetId) {
      if (c.revivingTargetId) {
        const prev = this.combatants.get(c.revivingTargetId);
        if (prev) prev.reviveProgress = 0;
        c.revivingTargetId = null;
        c.revivingStartedAt = 0;
      }
      return;
    }
    const target = this.combatants.get(targetId);
    if (!target || !target.alive || !target.knocked || target.teamId !== c.teamId) return;
    if (Math.hypot(target.x - c.x, target.z - c.z) <= 3.6) {
      if (c.revivingTargetId !== target.id) {
        c.revivingTargetId = target.id;
        c.revivingStartedAt = Date.now();
      }
    }
  }

  public activateRecallTower(towerId: string) {
    const c = this.combatants.get(this.playerCfg.id);
    if (!c || !c.alive || c.knocked || this.phase !== 'playing') return;
    const tower = this.recallTowers.find((t) => t.id === towerId);
    if (!tower || Math.hypot(c.x - tower.x, c.z - tower.z) > 6.5) return;

    const deadMates = Array.from(this.combatants.values()).filter(
      (m) => m.teamId === c.teamId && !m.alive && m.recallsUsed < 1,
    );
    if (deadMates.length === 0) return;

    const recalledNames: string[] = [];
    for (let i = 0; i < deadMates.length; i++) {
      const m = deadMates[i];
      const ang = (i / deadMates.length) * Math.PI * 2;
      const safe = resolveMovementCollisions(
        tower.x + Math.cos(ang) * 3.8,
        tower.z + Math.sin(ang) * 3.8,
        tower.y,
        0.7,
        this.mode,
      );
      m.recallsUsed += 1;
      m.alive = true;
      m.knocked = false;
      m.hp = 100;
      m.armor = 50;
      m.bleedHp = 100;
      m.x = safe.x;
      m.z = safe.z;
      m.y = groundHeightAt(safe.x, safe.z);
      recalledNames.push(m.name);
    }

    this.callbacks.onRecallNotice({
      callerName: c.name,
      recalledNames,
      teamId: c.teamId,
    });
  }

  private syncHumanInventory(c: SimCombatant, pickupNameAr?: string) {
    this.callbacks.onInventorySync({
      weaponId: c.weaponId,
      reserveWeaponId: c.reserveWeaponId,
      medkits: c.medkits,
      armorPlates: c.armorPlates,
      grenades: c.grenades,
      smokes: c.smokes,
      molotovs: c.molotovs,
      ammoReserve: { ...c.ammoReserve },
      hp: Math.round(c.hp),
      armor: Math.round(c.armor),
      pickupNameAr,
    });
  }

  private handleShot(
    shooter: SimCombatant,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    weaponId: WeaponId,
  ) {
    if (!shooter.alive || shooter.knocked || shooter.vehicleId || this.phase !== 'playing') return;
    const spec = WEAPONS[weaponId];
    if (!spec) return;
    const now = Date.now();
    if (now - shooter.lastShotAt < spec.fireRateMs * 0.78) return;
    shooter.lastShotAt = now;

    const inWarmup = this.warmupEndTime > 0 && now < this.warmupEndTime;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-5) return;
    const baseDx = dx / len;
    const baseDy = dy / len;
    const baseDz = dz / len;

    const pellets = spec.pellets || 1;
    const hitSummary = new Map<string, { target: SimCombatant; damage: number; headshot: boolean }>();
    const hitVehicles = new Map<string, { veh: SimVehicle; tireHits: number; bodyDmg: number }>();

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

      const wallDist = getObstacleRayHitDist(ox, oy, oz, ndx, ndy, ndz, spec.range, this.mode);
      let bestDist = wallDist;
      let hitTarget: SimCombatant | null = null;
      let hitHead = false;
      let hitVehicle: { veh: SimVehicle; isTire: boolean } | null = null;

      if (!inWarmup) {
        for (const veh of this.vehicles.values()) {
          if (veh.exploded || veh.hp <= 0 || veh.driverId === shooter.id) continue;
          const vh = rayHitVehicle(ox, oy, oz, ndx, ndy, ndz, veh, bestDist);
          if (vh && vh.dist < bestDist) {
            bestDist = vh.dist;
            hitVehicle = { veh, isTire: vh.isTire };
          }
        }

        for (const target of this.combatants.values()) {
          if (!target.alive || target.id === shooter.id || target.teamId === shooter.teamId) continue;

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
        this.callbacks.onShotFired({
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
        if (!spec.isSniper && bestDist > spec.range * 0.55) rawDmg *= 0.8;
        if (shooter.isBot) rawDmg *= 0.55;
        const prev = hitSummary.get(hitTarget.id);
        if (prev) {
          prev.damage += rawDmg;
          prev.headshot = prev.headshot || hitHead;
        } else {
          hitSummary.set(hitTarget.id, { target: hitTarget, damage: rawDmg, headshot: hitHead });
        }
      }
    }

    for (const hv of hitVehicles.values()) {
      const veh = hv.veh;
      veh.lastAttackerId = shooter.id;
      veh.hp = Math.max(0, veh.hp - hv.bodyDmg);
      if (hv.tireHits > 0) {
        veh.tireHits += hv.tireHits;
        if (veh.tireHits >= 2) veh.tiresFlat = true;
      }
      if (!veh.burningAt && veh.hp > 0 && veh.hp <= veh.maxHp * 0.28) {
        veh.burningAt = now + 4500;
        if (veh.driverId === this.playerCfg.id) {
          this.callbacks.onVehicleAlert({ message: 'المركبة تحترق! اقفز حالاً قبل الانفجار!', severity: 'danger' });
        }
      }
      if (veh.hp <= 0 && !veh.exploded) {
        this.explodeVehicle(veh, shooter, now);
      }
    }

    for (const hit of hitSummary.values()) {
      const t = hit.target;
      let dmg = hit.damage;
      if (hit.headshot) {
        const hSpec = getHelmetById(t.helmetId);
        dmg *= 1 - hSpec.headshotReduction;
      } else {
        const vSpec = getArmorVestById(t.armorVestId);
        dmg *= 1 - vSpec.bulletReduction;
      }
      if (t.armor > 0) {
        const absorbed = Math.min(t.armor, dmg * 0.55);
        t.armor -= absorbed;
        dmg -= absorbed * 0.65;
      }
      this.applyDamage(shooter, t, Math.max(3, dmg), weaponId, hit.headshot, now);
    }
  }

  private explodeVehicle(veh: SimVehicle, attacker: SimCombatant | null, now: number) {
    if (veh.exploded) return;
    veh.exploded = true;
    veh.hp = 0;
    veh.speed = 0;
    veh.burningAt = null;

    const radius = 10.5;
    this.callbacks.onExplosionEvent({
      id: `veh_exp_${veh.id}_${now}`,
      kind: 'vehicle',
      x: veh.x,
      y: veh.y + 0.9,
      z: veh.z,
      color: '#f97316',
      radius,
    });

    if (veh.driverId) {
      const driver = this.combatants.get(veh.driverId);
      veh.driverId = null;
      if (driver && driver.alive) {
        driver.vehicleId = null;
        if (!driver.isBot) {
          this.callbacks.onVehicleSync({ vehicleId: null, x: driver.x, y: driver.y, z: driver.z });
        }
        driver.knocked = false;
        this.eliminateCombatant(attacker, driver, 'vehicle', false, now);
      }
    }

    for (const target of this.combatants.values()) {
      if (!target.alive) continue;
      const d = Math.hypot(target.x - veh.x, target.y + 0.8 - (veh.y + 0.8), target.z - veh.z);
      if (d > radius) continue;
      const dmg = Math.max(12, 85 * (1 - d / radius));
      this.applyDamage(attacker, target, dmg, 'vehicle', false, now);
    }
  }

  private hasLivingUprightTeammate(c: SimCombatant): boolean {
    for (const m of this.combatants.values()) {
      if (m.id !== c.id && m.teamId === c.teamId && m.alive && !m.knocked) return true;
    }
    return false;
  }

  private eliminateCombatant(
    attacker: SimCombatant | null,
    target: SimCombatant,
    weaponId: WeaponId | 'zone' | 'grenade' | 'molotov' | 'vehicle',
    headshot: boolean,
    now: number,
  ) {
    target.alive = false;
    target.knocked = false;
    target.hp = 0;
    target.bleedHp = 0;
    target.reviveProgress = 0;
    target.deaths += 1;

    if (target.vehicleId) {
      const veh = this.vehicles.get(target.vehicleId);
      if (veh && veh.driverId === target.id) {
        veh.driverId = null;
        veh.speed = 0;
      }
      target.vehicleId = null;
    }

    if (this.isRespawnEnabled()) {
      const delay = this.mode === 'custom_room' ? 2500 : MODE_CONFIGS[this.mode].respawnDelayMs;
      target.respawnAt = now + delay;
    }

    const effectiveKiller =
      attacker && attacker.id !== target.id
        ? attacker
        : target.lastKnockedById
        ? this.combatants.get(target.lastKnockedById) || null
        : null;

    if (effectiveKiller && effectiveKiller.id !== target.id) {
      effectiveKiller.kills += 1;
      if (effectiveKiller.teamId >= 1 && effectiveKiller.teamId <= 4) {
        this.teamScores[effectiveKiller.teamId] = (this.teamScores[effectiveKiller.teamId] || 0) + 1;
      }
    }

    target.recentDamagers.clear();
    target.lastKnockedById = null;

    this.callbacks.onKillFeed({
      id: `kf_${now}_${Math.random().toString(36).slice(2, 6)}`,
      killerName: effectiveKiller ? effectiveKiller.name : weaponId === 'zone' ? 'الزون الأزرق' : 'الانفجار',
      victimName: target.name,
      weaponId,
      headshot,
      timestamp: now,
    });
  }

  private applyDamage(
    attacker: SimCombatant | null,
    target: SimCombatant,
    finalDmg: number,
    weaponId: WeaponId | 'grenade' | 'molotov' | 'vehicle',
    headshot: boolean,
    now: number,
  ) {
    if (!target.alive) return;
    if (this.warmupEndTime > 0 && now < this.warmupEndTime) return;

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
        this.eliminateCombatant(attacker, target, weaponId, headshot, now);
      }
    } else {
      target.hp = Math.max(0, target.hp - finalDmg);
      if (target.hp <= 0) {
        const canKnock = !this.isRespawnEnabled() && this.hasLivingUprightTeammate(target);
        if (canKnock) {
          target.knocked = true;
          target.hp = 100;
          target.bleedHp = 100;
          target.reviveProgress = 0;
          target.lastKnockedById = attacker && attacker.id !== target.id ? attacker.id : null;
          if (target.vehicleId) {
            const veh = this.vehicles.get(target.vehicleId);
            if (veh && veh.driverId === target.id) {
              veh.driverId = null;
              veh.speed = 0;
            }
            target.vehicleId = null;
          }
          knockedNow = true;
        } else {
          killed = true;
          this.eliminateCombatant(attacker, target, weaponId, headshot, now);
        }
      }
    }

    if (attacker && !attacker.isBot && attacker.id !== target.id) {
      this.callbacks.onHitConfirm({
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
      if (weaponId === 'molotov') target.lastBurnNoticeAt = now;
      this.callbacks.onDamageTaken({
        fromX: attacker ? attacker.x : target.x,
        fromZ: attacker ? attacker.z : target.z,
        damage: Math.round(finalDmg),
        newHp: Math.round(target.knocked ? target.bleedHp : target.hp),
        newArmor: Math.round(target.armor),
      });
    }
  }

  private detonateProjectile(proj: SimProjectile, now: number) {
    const skin = getSkinById(proj.skinId);
    const owner = this.combatants.get(proj.ownerId) || null;

    if (proj.kind === 'grenade') {
      const radius = 15;
      this.callbacks.onExplosionEvent({
        id: `exp_${proj.id}`,
        kind: 'grenade',
        x: proj.x,
        y: proj.y,
        z: proj.z,
        color: skin.effectColor,
        radius,
      });

      for (const target of this.combatants.values()) {
        if (!target.alive) continue;
        if (owner && target.teamId === owner.teamId && target.id !== owner.id) continue;
        const dist = Math.hypot(target.x - proj.x, target.y + 0.9 - proj.y, target.z - proj.z);
        if (dist > radius) continue;

        let baseDmg = dist <= 2 ? 72 : dist <= 5.5 ? 50 : dist <= 10 ? 28 : 12;
        if (owner && target.id === owner.id) baseDmg *= 0.45;
        const vestMit = getArmorVestById(target.armorVestId).bulletReduction * 0.6;
        const dmg = Math.max(4, baseDmg * (1 - vestMit));
        this.applyDamage(owner, target, dmg, 'grenade', false, now);
      }
    } else if (proj.kind === 'smoke') {
      const radius = 7.5;
      this.callbacks.onExplosionEvent({
        id: `exp_${proj.id}`,
        kind: 'molotov',
        x: proj.x,
        y: proj.y,
        z: proj.z,
        color: skin.effectColor,
        radius,
      });
      this.activeEffects.push({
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
      const radius = 7.5;
      this.callbacks.onExplosionEvent({
        id: `exp_${proj.id}`,
        kind: 'molotov',
        x: proj.x,
        y: proj.y,
        z: proj.z,
        color: skin.effectColor,
        radius,
      });
      this.activeEffects.push({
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

  private respawnCombatant(c: SimCombatant) {
    const pos = findSafeSpawnPoint(18, isCompactArenaMode(this.mode) ? 48 : 85, this.mode);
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
      this.syncHumanInventory(c, 'عدت للمعركة!');
    }
  }

  private tick() {
    if (this.phase !== 'playing') return;
    const perfNow = performance.now();
    const dt = Math.min(0.12, Math.max(0.01, (perfNow - this.lastTickAt) / 1000));
    this.lastTickAt = perfNow;
    const now = Date.now();
    const mapR = getMapRadius(this.mode);
    const respawnOn = this.isRespawnEnabled();
    const durationSec =
      this.mode === 'custom_room'
        ? this.customRule === 'elimination'
          ? 0
          : 300
        : MODE_CONFIGS[this.mode].durationSec;

    // Warmup deploy
    if (this.warmupEndTime > 0 && now >= this.warmupEndTime) {
      this.warmupEndTime = 0;
      this.matchStartTime = now;
      this.assignMatchSpawnPositions();
      const human = this.combatants.get(this.playerCfg.id);
      if (human) {
        this.callbacks.onMatchStarted({
          mode: this.mode,
          customRule: this.customRule,
          players: Array.from(this.combatants.values()).map(toSnapshot),
          loot: Array.from(this.loot.values()),
          vehicles: Array.from(this.vehicles.values()).map(toVehicleState),
          recallTowers: this.recallTowers,
          zone: { ...this.zone },
          spawnX: human.x,
          spawnZ: human.z,
          warmupRemainingSec: 0,
          matchRemainingSec: this.matchEndTime > 0 ? Math.max(0, Math.ceil((this.matchEndTime - now) / 1000)) : undefined,
          teamScores: { ...this.teamScores },
        });
      }
      this.callbacks.onRoomState(this.getRoomState());
    }

    const inWarmup = this.warmupEndTime > 0 && now < this.warmupEndTime;

    if (respawnOn) {
      for (const c of this.combatants.values()) {
        if (!c.alive && c.respawnAt && now >= c.respawnAt) {
          this.respawnCombatant(c);
        }
      }
    }

    // Blue zone shrink
    const z = this.zone;
    if (!inWarmup && (this.mode === 'br_classic' || this.mode === 'br_100' || this.mode === 'quad_squad')) {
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
              this.mode === 'br_100'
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

    // Periodic airdrops
    const expectedDrops =
      inWarmup || isCompactArenaMode(this.mode) ? 0 : Math.min(4, Math.floor((now - this.matchStartTime) / 28000));
    if (this.airdropCount < expectedDrops) {
      this.airdropCount += 1;
      const dropPos = findSafeSpawnPoint(6, Math.max(14, z.targetRadius * 0.55), this.mode);
      const dx = z.targetX + dropPos.x * 0.4;
      const dz = z.targetZ + dropPos.z * 0.4;
      const dropId = `loot_airdrop_${this.airdropCount}`;
      this.loot.set(dropId, { id: dropId, kind: 'airdrop', x: dx, y: groundHeightAt(dx, dz), z: dz });
    }

    // Burning vehicles & roadkills
    for (const veh of this.vehicles.values()) {
      if (veh.exploded) continue;
      if (veh.burningAt && now >= veh.burningAt) {
        const attacker = veh.lastAttackerId ? this.combatants.get(veh.lastAttackerId) || null : null;
        this.explodeVehicle(veh, attacker, now);
        continue;
      }
      if (!inWarmup && veh.driverId && Math.abs(veh.speed) > 5.5) {
        const driver = this.combatants.get(veh.driverId);
        if (driver && driver.alive && !driver.knocked) {
          for (const other of this.combatants.values()) {
            if (!other.alive || other.vehicleId || other.teamId === driver.teamId) continue;
            if (now - other.lastRoadkillAt < 600) continue;
            const dist = Math.hypot(other.x - veh.x, other.z - veh.z);
            if (dist < 2.25 && Math.abs(other.y - veh.y) < 1.9) {
              other.lastRoadkillAt = now;
              const impactDmg = Math.min(115, Math.max(38, Math.abs(veh.speed) * 5.2));
              this.applyDamage(driver, other, impactDmg, 'vehicle', false, now);
            }
          }
        }
      }
    }

    // Projectiles
    const remaining: SimProjectile[] = [];
    for (const p of this.projectiles) {
      p.vy -= 14.5 * dt;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      const nz = p.z + p.vz * dt;
      const clamped = resolveMovementCollisions(nx, nz, ny, 0.25, this.mode);
      if (Math.abs(clamped.x - nx) > 0.01) p.vx *= -0.45;
      if (Math.abs(clamped.z - nz) > 0.01) p.vz *= -0.45;
      p.x = clamped.x;
      p.z = clamped.z;

      const floorY = surfaceHeightAt(p.x, p.z, ny, this.mode);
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
        this.detonateProjectile(p, now);
      } else {
        remaining.push(p);
      }
    }
    this.projectiles = remaining;

    this.activeEffects = this.activeEffects.filter((eff) => eff.expiresAt > now);
    const fireEffects = this.activeEffects.filter((eff) => eff.kind === 'fire' || eff.kind === 'smoke');
    const smokeEffects = this.activeEffects.filter((eff) => eff.kind === 'smoke');

    const combatantList = Array.from(this.combatants.values());

    for (const c of combatantList) {
      if (!c.alive) continue;

      if (c.knocked) {
        const beingRevived = combatantList.some(
          (m) => m.alive && !m.knocked && m.revivingTargetId === c.id && Math.hypot(m.x - c.x, m.z - c.z) <= 3.6,
        );
        if (!beingRevived) {
          c.reviveProgress = 0;
          c.bleedHp = Math.max(0, c.bleedHp - 4.4 * dt);
          if (c.bleedHp <= 0) {
            this.eliminateCombatant(null, c, 'zone', false, now);
            continue;
          }
        }
      }

      if (c.revivingTargetId) {
        const target = this.combatants.get(c.revivingTargetId);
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
            const attacker = this.combatants.get(fire.ownerId) || null;
            this.applyDamage(attacker, c, 9 * dt, 'molotov', false, now);
            if (!c.alive) break;
          }
        }
        if (!c.alive) continue;

        const distToZone = Math.hypot(c.x - z.currentX, c.z - z.currentZ);
        if (distToZone > z.currentRadius) {
          const zoneDps = z.phase === 1 ? 3 : z.phase === 2 ? 6 : z.phase === 3 ? 10 : 15;
          if (c.knocked) c.bleedHp = Math.max(0, c.bleedHp - zoneDps * dt);
          else c.hp = Math.max(0, c.hp - zoneDps * dt);
          if (!c.isBot && Math.random() < dt * 2) {
            this.callbacks.onDamageTaken({
              fromX: z.currentX,
              fromZ: z.currentZ,
              damage: Math.round(zoneDps),
              newHp: Math.round(c.knocked ? c.bleedHp : c.hp),
              newArmor: Math.round(c.armor),
            });
          }
          if ((c.knocked ? c.bleedHp : c.hp) <= 0) {
            this.eliminateCombatant(null, c, 'zone', false, now);
            continue;
          }
        }
      }

      if (c.isBot) {
        this.tickBot(c, combatantList, smokeEffects, inWarmup, dt, now, mapR);
      }
    }

    // Finish teams where everyone upright died
    if (!respawnOn && !inWarmup) {
      const uprightTeams = new Set<number>();
      for (const c of combatantList) {
        if (c.alive && !c.knocked) uprightTeams.add(c.teamId);
      }
      for (const c of combatantList) {
        if (c.alive && c.knocked && !uprightTeams.has(c.teamId)) {
          this.eliminateCombatant(null, c, 'zone', false, now);
        }
      }
    }

    // Check match victory / defeat
    const aliveCombatants = combatantList.filter((c) => c.alive);
    const aliveTeams = new Set(aliveCombatants.map((c) => c.teamId));
    const human = this.combatants.get(this.playerCfg.id);

    if (!inWarmup && durationSec > 0 && this.matchEndTime > 0 && now >= this.matchEndTime) {
      this.finishByScore();
    } else if (!inWarmup && !respawnOn) {
      if (human && !human.alive) {
        this.phase = 'finished';
        this.winnerTextAr = 'تم إقصاؤك — حظاً أوفر في الجولة القادمة!';
        const survivor = aliveCombatants[0];
        this.winnerTeamId = survivor?.teamId;
        this.winnerPlayerId = survivor?.id;
      } else if (aliveTeams.size <= 1) {
        this.phase = 'finished';
        const winTeam = Array.from(aliveTeams)[0];
        this.winnerTeamId = winTeam;
        this.winnerPlayerId = human?.alive && human.teamId === winTeam ? human.id : aliveCombatants[0]?.id;
        this.winnerTextAr =
          human && human.teamId === winTeam
            ? 'عشاء الدجاج! نصر ساحق لك ولفريقك في الساحة!'
            : 'انتهت المعركة!';
      }
    }

    const warmupRem = this.warmupEndTime > now ? Math.ceil((this.warmupEndTime - now) / 1000) : 0;
    const matchRem =
      this.matchEndTime > 0 && this.phase === 'playing'
        ? Math.max(0, Math.ceil((this.matchEndTime - now) / 1000))
        : undefined;

    this.callbacks.onSnapshot({
      serverTime: now,
      phase: this.phase,
      mode: this.mode,
      customRule: this.customRule,
      aliveCount: aliveCombatants.length,
      totalCombatants: combatantList.length,
      warmupRemainingSec: warmupRem,
      matchRemainingSec: matchRem,
      teamScores: { ...this.teamScores },
      players: combatantList.map(toSnapshot),
      loot: Array.from(this.loot.values()),
      vehicles: Array.from(this.vehicles.values()).map(toVehicleState),
      recallTowers: this.recallTowers,
      projectiles: this.projectiles.map((p) => ({
        id: p.id,
        kind: p.kind,
        ownerId: p.ownerId,
        skinId: p.skinId,
        x: p.x,
        y: p.y,
        z: p.z,
        explodeAt: p.explodeAt,
      })),
      activeEffects: this.activeEffects,
      zone: { ...this.zone },
      winnerTextAr: this.winnerTextAr,
      winnerTeamId: this.winnerTeamId,
      winnerPlayerId: this.winnerPlayerId,
    });

    if (this.phase === 'finished') {
      this.stopTick();
      this.callbacks.onRoomState(this.getRoomState());
    }
  }

  private finishByScore() {
    this.phase = 'finished';
    if (this.mode === 'quad_squad' || this.mode === 'custom_room') {
      const teamPool = this.mode === 'custom_room' ? [1, 2] : [1, 2, 3, 4];
      let bestTeam = teamPool[0];
      let bestScore = -1;
      for (const t of teamPool) {
        const sc = this.teamScores[t] || 0;
        if (sc > bestScore) {
          bestScore = sc;
          bestTeam = t;
        }
      }
      this.winnerTeamId = bestTeam;
      const human = this.combatants.get(this.playerCfg.id);
      this.winnerTextAr =
        human && human.teamId === bestTeam
          ? `انتهى الوقت — فوز فريقك (${bestScore} إقصاء)!`
          : `انتهى الوقت — فاز الفريق ${bestTeam} (${bestScore} إقصاء)`;
    } else {
      const sorted = Array.from(this.combatants.values()).sort((a, b) => b.kills - a.kills);
      const top = sorted[0];
      this.winnerPlayerId = top?.id;
      this.winnerTeamId = top?.teamId;
      this.winnerTextAr =
        top?.id === this.playerCfg.id
          ? `بطل الساحة! المركز الأول بـ ${top.kills} إقصاء!`
          : `انتهت الجولة — المتصدر: ${top?.name || 'مقاتل'} (${top?.kills || 0} إقصاء)`;
    }
  }

  private tickBot(
    c: SimCombatant,
    all: SimCombatant[],
    smokeEffects: ActiveFieldEffect[],
    inWarmup: boolean,
    dt: number,
    now: number,
    mapR: number,
  ) {
    if (c.knocked) {
      c.movingSpeed = 0;
      return;
    }

    if (inWarmup) {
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
        const speed = 4.6;
        const next = resolveMovementCollisions(c.x + (dx / d) * speed * dt, c.z + (dz / d) * speed * dt, c.y, 0.55, this.mode);
        c.x = next.x;
        c.z = next.z;
        c.y = surfaceHeightAt(c.x, c.z, c.y, this.mode);
        c.movingSpeed = speed;
      } else {
        c.movingSpeed = 0;
      }
      return;
    }

    let targetEnemy: SimCombatant | null = null;
    if (c.aiCachedTargetId) {
      const cached = this.combatants.get(c.aiCachedTargetId);
      if (cached && cached.alive && cached.teamId !== c.teamId) {
        targetEnemy = cached;
      }
    }

    if (!targetEnemy || now >= c.aiNextScanAt) {
      c.aiNextScanAt = now + 320;
      let bestScore = Infinity;
      for (const other of all) {
        if (!other.alive || other.id === c.id || other.teamId === c.teamId) continue;
        const d = Math.hypot(other.x - c.x, other.z - c.z);
        if (d > 135) continue;
        const blockedBySmoke = smokeEffects.some(
          (sm) => pointToSegmentDist2D(sm.x, sm.z, c.x, c.z, other.x, other.z) < sm.radius * 0.9,
        );
        if (blockedBySmoke) continue;
        const score = d + (other.isBot ? 0 : -12);
        if (score < bestScore) {
          bestScore = score;
          targetEnemy = other;
        }
      }
      c.aiCachedTargetId = targetEnemy?.id || null;
    }

    const dist = targetEnemy ? Math.hypot(targetEnemy.x - c.x, targetEnemy.z - c.z) : Infinity;

    if (targetEnemy && dist < 85) {
      const dx = targetEnemy.x - c.x;
      const dz = targetEnemy.z - c.z;
      c.yaw = Math.atan2(dx, dz);
      c.crouching = now < c.aiCrouchUntil;

      const moveSpeed = c.crouching ? 2.8 : 4.9;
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
        this.mode,
      );
      c.x = next.x;
      c.z = next.z;
      c.y = surfaceHeightAt(c.x, c.z, c.y, this.mode);
      c.movingSpeed = moveSpeed;

      if (now > c.aiNextThinkAt) {
        c.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
        if (Math.random() < 0.35) c.aiCrouchUntil = now + 900;
        c.aiNextThinkAt = now + 750 + Math.random() * 900;
      }

      const spec = WEAPONS[c.weaponId];
      if (now > c.aiBurstCooldownUntil && now - c.lastShotAt >= spec.fireRateMs * 2.5) {
        const eyeY = c.y + (c.crouching ? 1.15 : 1.42);
        const aimY = targetEnemy.knocked
          ? targetEnemy.y + 0.45
          : targetEnemy.y + (targetEnemy.crouching ? 0.92 : 1.18);
        const adx = targetEnemy.x - c.x;
        const ady = aimY - eyeY;
        const adz = targetEnemy.z - c.z;
        const len = Math.hypot(adx, ady, adz);
        if (len > 0.5) {
          const botSpread = 0.135;
          this.handleShot(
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
            c.aiBurstCooldownUntil = now + 800 + Math.random() * 700;
          }
        }
      }
    } else {
      c.crouching = false;
      const z = this.zone;
      const distToZone = Math.hypot(c.x - z.currentX, c.z - z.currentZ);
      if (now > c.aiNextThinkAt || Math.hypot(c.aiTargetX - c.x, c.aiTargetZ - c.z) < 4) {
        c.aiNextThinkAt = now + 2400 + Math.random() * 2000;
        if (distToZone > z.currentRadius * 0.78) {
          c.aiTargetX = z.currentX + (Math.random() - 0.5) * z.currentRadius * 0.5;
          c.aiTargetZ = z.currentZ + (Math.random() - 0.5) * z.currentRadius * 0.5;
        } else if (isCompactArenaMode(this.mode)) {
          const p = findSafeSpawnPoint(6, 48, this.mode);
          c.aiTargetX = p.x;
          c.aiTargetZ = p.z;
        } else {
          const p = findSafeSpawnPoint(10, Math.max(20, Math.min(mapR - 24, z.currentRadius * 0.8)), this.mode);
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
        const next = resolveMovementCollisions(c.x + (dx / d) * speed * dt, c.z + (dz / d) * speed * dt, c.y, 0.55, this.mode);
        c.x = next.x;
        c.z = next.z;
        c.y = surfaceHeightAt(c.x, c.z, c.y, this.mode);
        c.movingSpeed = speed;
      } else {
        c.movingSpeed = 0;
      }
    }
  }
}
