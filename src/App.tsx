import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveFieldEffect,
  BrFormat,
  CHEER_GIFTS,
  CheerGiftKind,
  ClientToServerMsg,
  CombatantSnapshot,
  ControlSettings,
  CustomRoomRule,
  KillFeedEntry,
  LeaderboardEntry,
  LootItemState,
  MAP_RADIUS,
  MatchMode,
  PublicRoomSummary,
  QUICK_CHAT_PRESETS,
  QuickChatMessage,
  QuickChatPresetId,
  RecallTowerState,
  RoomPhase,
  RoomStatePayload,
  ServerToClientMsg,
  VehicleState,
} from './shared/gameTypes';
import { DEFAULT_AVATAR_ID } from './shared/avatars';
import { isFileOrElectronRuntime } from './shared/runtimeEnv';
import { ActiveEquipmentSlot, GameEngine, HudSnapshot } from './game/GameEngine';
import { LocalOfflineMatchHost } from './game/localMatch';
import { tacticalAudio } from './game/audio';
import {
  MissionMetric,
  PlayerProgressionState,
  applyMissionProgress,
  claimMissionReward,
  getDailyMissionsForDate,
  loadProgression,
  saveProgression,
} from './game/missions';
import { useFirebaseAuth } from './contexts/FirebaseAuthContext';
import { AuthGateModal } from './components/AuthGateModal';
import { PreviewGearState } from './components/ShopAndLockerTab';
import { TitleLobbyOverlay } from './components/TitleLobbyOverlay';
import { GameHud } from './components/GameHud';

const EMPTY_PREVIEW_GEAR: PreviewGearState = {
  outfitId: null,
  helmetId: null,
  armorVestId: null,
  weaponSkinId: null,
  grenadeSkinId: null,
  smokeSkinId: null,
  molotovSkinId: null,
};

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  armor: 50,
  maxArmor: 100,
  alive: true,
  knocked: false,
  bleedHp: 100,
  reviveProgress: 0,
  revivingTargetId: null,
  warmupRemainingSec: 0,
  respawnSecLeft: 0,
  weaponId: 'm416',
  reserveWeaponId: 'ump45',
  activeSlot: 'weapon',
  magAmmo: 30,
  reserveAmmo: { m416: 120, akm: 90, ump45: 175, awm: 15 },
  reloading: false,
  medkits: 2,
  armorPlates: 2,
  grenades: 2,
  smokes: 2,
  molotovs: 1,
  kills: 0,
  assists: 0,
  deaths: 0,
  damageDealt: 0,
  aliveCount: 1,
  totalCombatants: 1,
  matchRemainingSec: null,
  teamScores: {},
  isAds: false,
  isSniperScope: false,
  scopeZoomX: 1,
  nearbyLoot: null,
  nearbyVehicle: null,
  nearbyKnockedTeammate: null,
  nearbyRecallTower: null,
  spectatingPlayer: null,
  drivingVehicle: null,
  regionNameAr: 'القاعدة المركزية',
  zone: {
    currentX: 0,
    currentZ: 0,
    currentRadius: MAP_RADIUS + 8,
    targetX: 0,
    targetZ: 0,
    targetRadius: 96,
    phase: 1,
    phaseTimerSec: 26,
    shrinking: false,
  },
  playerX: 0,
  playerZ: 0,
  playerYaw: 0,
  outsideZone: false,
  pointerLocked: false,
  crouching: false,
  sliding: false,
  hitmarkerKind: 'none',
  damageFlash: 0,
  pickupToast: null,
};

const CONTROL_SETTINGS_KEY = 'alsaha_control_settings_v1';

const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  deviceMode: 'auto',
  touchSensitivity: 1.0,
  joystickSize: 'medium',
  touchOpacity: 0.85,
  pcAutoSprint: false,
};

function loadControlSettings(): ControlSettings {
  try {
    const raw = window.localStorage.getItem(CONTROL_SETTINGS_KEY);
    if (!raw) return DEFAULT_CONTROL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ControlSettings>;
    return {
      deviceMode:
        parsed.deviceMode === 'pc' || parsed.deviceMode === 'mobile' || parsed.deviceMode === 'auto'
          ? parsed.deviceMode
          : 'auto',
      touchSensitivity:
        typeof parsed.touchSensitivity === 'number'
          ? Math.min(2.2, Math.max(0.5, parsed.touchSensitivity))
          : 1.0,
      joystickSize:
        parsed.joystickSize === 'small' || parsed.joystickSize === 'large' || parsed.joystickSize === 'medium'
          ? parsed.joystickSize
          : 'medium',
      touchOpacity:
        typeof parsed.touchOpacity === 'number' ? Math.min(1, Math.max(0.4, parsed.touchOpacity)) : 0.85,
      pcAutoSprint: Boolean(parsed.pcAutoSprint),
    };
  } catch {
    return DEFAULT_CONTROL_SETTINGS;
  }
}

function detectTouchCapable(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const touchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return Boolean(coarse || (touchPoints && window.innerWidth < 1100));
}

function getInitialRoomCode(): string {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    return 'SAHA-1';
  }
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('room');
  if (fromUrl && fromUrl.trim().length >= 2) {
    return fromUrl.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  }
  return 'SAHA-1';
}

export default function App() {
  const {
    isOfflineSession,
    profile,
    spendCoins,
    updatePlayerName,
    unlockItemInInventory,
    grantMatchRewards,
  } = useFirebaseAuth();

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const localMatchRef = useRef<LocalOfflineMatchHost | null>(null);

  const [localFallbackName, setLocalFallbackName] = useState<string>('مقاتل-01');
  const [previewGear, setPreviewGear] = useState<PreviewGearState>(EMPTY_PREVIEW_GEAR);
  const [progression, setProgression] = useState<PlayerProgressionState>(() => loadProgression());
  const [missionToast, setMissionToast] = useState<string | null>(null);
  const [claimToast, setClaimToast] = useState<string | null>(null);
  const [vehicleAlert, setVehicleAlert] = useState<{ message: string; severity: 'warn' | 'danger' } | null>(null);
  const [cheerToast, setCheerToast] = useState<string | null>(null);
  const [recallNotice, setRecallNotice] = useState<string | null>(null);
  const [roomInput, setRoomInput] = useState<string>(getInitialRoomCode);
  const [localId, setLocalId] = useState<string>('');
  const [localTeamId, setLocalTeamId] = useState<number>(1);
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [phase, setPhase] = useState<RoomPhase>('lobby');
  const [paused, setPaused] = useState<boolean>(false);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [offlineMode, setOfflineMode] = useState<boolean>(false);

  const [players, setPlayers] = useState<CombatantSnapshot[]>([]);
  const [loot, setLoot] = useState<LootItemState[]>([]);
  const [vehicles, setVehicles] = useState<VehicleState[]>([]);
  const [recallTowers, setRecallTowers] = useState<RecallTowerState[]>([]);
  const [activeEffects, setActiveEffects] = useState<ActiveFieldEffect[]>([]);
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const [quickChatFeed, setQuickChatFeed] = useState<QuickChatMessage[]>([]);
  const [quickChatOpen, setQuickChatOpen] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [earnedCoins, setEarnedCoins] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(() => tacticalAudio.muted);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => tacticalAudio.musicEnabled);
  const [musicVolume, setMusicVolume] = useState<number>(() => tacticalAudio.musicVolume);
  const [sensitivity, setSensitivity] = useState<number>(0.0022);
  const [fov, setFov] = useState<number>(62);
  const [controlSettings, setControlSettings] = useState<ControlSettings>(() => loadControlSettings());
  const [detectedTouchDevice, setDetectedTouchDevice] = useState<boolean>(() => detectTouchCapable());
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  const effectiveIsMobile =
    controlSettings.deviceMode === 'mobile' ||
    (controlSettings.deviceMode === 'auto' && detectedTouchDevice);

  const playerName = profile?.playerName || localFallbackName;
  const avatarId = profile?.avatarId || DEFAULT_AVATAR_ID;
  const customAvatarData = profile?.customAvatarData || '';
  const equippedOutfit = profile?.equippedOutfitId || 'desert_phantom';
  const equippedHelmet = profile?.equippedHelmetId || 'helmet_starter_cap';
  const equippedArmor = profile?.equippedArmorId || 'armor_starter_light';
  const equippedWeaponSkin = profile?.equippedWeaponSkinId || 'skin_weapon_default';
  const equippedGrenadeSkin = profile?.equippedGrenadeSkinId || 'skin_grenade_default';
  const equippedSmokeSkin = profile?.equippedSmokeSkinId || 'skin_smoke_default';
  const equippedMolotovSkin = profile?.equippedMolotovSkinId || 'skin_molotov_default';

  // Effective preview gear (lobby-only visual try-on; NEVER saved or sent into matches)
  const effectiveOutfit = previewGear.outfitId || equippedOutfit;
  const effectiveHelmet = previewGear.helmetId || equippedHelmet;
  const effectiveArmor = previewGear.armorVestId || equippedArmor;
  const effectiveWeaponSkin = previewGear.weaponSkinId || equippedWeaponSkin;
  const effectiveGrenadeSkin = previewGear.grenadeSkinId || equippedGrenadeSkin;
  const effectiveSmokeSkin = previewGear.smokeSkinId || equippedSmokeSkin;
  const effectiveMolotovSkin = previewGear.molotovSkinId || equippedMolotovSkin;

  const profileRef = useRef({
    playerName,
    avatarId,
    customAvatarData,
    selectedOutfit: equippedOutfit,
    helmetId: equippedHelmet,
    armorVestId: equippedArmor,
    weaponSkinId: equippedWeaponSkin,
    grenadeSkinId: equippedGrenadeSkin,
    smokeSkinId: equippedSmokeSkin,
    molotovSkinId: equippedMolotovSkin,
    roomInput,
    localTeamId,
    nameConfirmed: Boolean(profile?.nameConfirmed),
  });
  profileRef.current = {
    playerName,
    avatarId,
    customAvatarData,
    selectedOutfit: equippedOutfit,
    helmetId: equippedHelmet,
    armorVestId: equippedArmor,
    weaponSkinId: equippedWeaponSkin,
    grenadeSkinId: equippedGrenadeSkin,
    smokeSkinId: equippedSmokeSkin,
    molotovSkinId: equippedMolotovSkin,
    roomInput,
    localTeamId,
    nameConfirmed: Boolean(profile?.nameConfirmed),
  };

  const previewGearRef = useRef(previewGear);
  previewGearRef.current = previewGear;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const localIdRef = useRef(localId);
  localIdRef.current = localId;
  const roomModeRef = useRef<MatchMode>('tdm');
  roomModeRef.current = roomState?.mode || 'tdm';
  const brFormatRef = useRef<BrFormat>('squad4');
  brFormatRef.current = roomState?.brFormat || 'squad4';
  const customRuleRef = useRef<CustomRoomRule>('respawn');
  customRuleRef.current = roomState?.customRule || 'respawn';
  const playersRef = useRef<CombatantSnapshot[]>([]);
  playersRef.current = players;
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const missionToastTimerRef = useRef<number>(0);
  const claimToastTimerRef = useRef<number>(0);
  const vehicleAlertTimerRef = useRef<number>(0);
  const cheerToastTimerRef = useRef<number>(0);
  const recallNoticeTimerRef = useRef<number>(0);
  const pendingAutoStartRef = useRef<boolean>(false);
  const matchRewardedRef = useRef<boolean>(false);
  const inWarmupRef = useRef<boolean>(false);
  const noServerHost = isFileOrElectronRuntime() && !window.location.host;
  const offlineModeRef = useRef<boolean>(offlineMode);
  offlineModeRef.current = isOfflineSession || offlineMode || noServerHost;
  const manualReconnectWsRef = useRef<() => void>(() => {});
  const quickChatHighlightedRef = useRef<QuickChatPresetId | null>(null);
  const quickChatHoldStartRef = useRef<number>(0);
  const quickChatOpenRef = useRef<boolean>(quickChatOpen);
  quickChatOpenRef.current = quickChatOpen;

  const showNotice = useCallback((msg: string) => {
    setClaimToast(msg);
    clearTimeout(claimToastTimerRef.current);
    claimToastTimerRef.current = window.setTimeout(() => setClaimToast(null), 3200);
  }, []);

  const pushMissionDelta = useCallback((deltas: Partial<Record<MissionMetric, number>>) => {
    setProgression((prev) => {
      const { nextState, newlyCompleted } = applyMissionProgress(prev, deltas);
      if (newlyCompleted.length > 0) {
        tacticalAudio.playPickup();
        setMissionToast(`تم إنجاز مهمة يومية: ${newlyCompleted[0].titleAr} (+${newlyCompleted[0].xpReward} خبرة)`);
        clearTimeout(missionToastTimerRef.current);
        missionToastTimerRef.current = window.setTimeout(() => setMissionToast(null), 3600);
      }
      return nextState;
    });
  }, []);

  const handleServerMsgRef = useRef<(msg: ServerToClientMsg) => void>(() => {});

  const ensureLocalHost = useCallback(() => {
    if (!localMatchRef.current) {
      const p = profileRef.current;
      const myId = localIdRef.current || 'local_player';
      localIdRef.current = myId;
      setLocalId(myId);
      const host = new LocalOfflineMatchHost(
        {
          id: myId,
          name: p.playerName,
          avatarId: p.avatarId,
          customAvatarData: p.customAvatarData,
          outfitId: p.selectedOutfit,
          helmetId: p.helmetId,
          armorVestId: p.armorVestId,
          weaponSkinId: p.weaponSkinId,
          teamId: p.localTeamId,
        },
        {
          onRoomState: (rs) => handleServerMsgRef.current({ type: 'room_state', roomState: rs }),
          onMatchStarted: (payload) => handleServerMsgRef.current({ type: 'match_started', ...payload }),
          onSnapshot: (snapshot) => handleServerMsgRef.current({ type: 'snapshot', snapshot }),
          onShotFired: (shot) => handleServerMsgRef.current({ type: 'shot_fired', shot }),
          onExplosionEvent: (explosion) => handleServerMsgRef.current({ type: 'explosion_event', explosion }),
          onHitConfirm: (payload) => handleServerMsgRef.current({ type: 'hit_confirm', ...payload }),
          onDamageTaken: (payload) => handleServerMsgRef.current({ type: 'damage_taken', ...payload }),
          onInventorySync: (payload) => handleServerMsgRef.current({ type: 'inventory_sync', ...payload }),
          onVehicleSync: (payload) => handleServerMsgRef.current({ type: 'vehicle_sync', ...payload }),
          onVehicleAlert: (payload) => handleServerMsgRef.current({ type: 'vehicle_alert', ...payload }),
          onRecallNotice: (payload) => handleServerMsgRef.current({ type: 'recall_notice', ...payload }),
          onKillFeed: (entry) => handleServerMsgRef.current({ type: 'kill_feed', entry }),
          onQuickChatMsg: (msg) => handleServerMsgRef.current({ type: 'quick_chat_msg', msg }),
        },
      );
      host.setMode(roomModeRef.current, brFormatRef.current, customRuleRef.current);
      localMatchRef.current = host;
    }
    return localMatchRef.current;
  }, []);

  const sendWs = useCallback(
    (msg: ClientToServerMsg) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
        return;
      }

      // Only route to local offline bots host when the user explicitly chose Offline mode
      if (!offlineModeRef.current) {
        if (msg.type === 'start_match') {
          pendingAutoStartRef.current = true;
          manualReconnectWsRef.current();
          showNotice('جاري الاتصال بسيرفر المباريات لبدء المعركة...');
        }
        return;
      }
      const host = ensureLocalHost();
      if (msg.type === 'player_state') {
        host.updatePlayerState(msg);
      } else if (msg.type === 'fire_shot') {
        host.fireShot(msg);
      } else if (msg.type === 'throw_item') {
        host.throwItem(msg);
      } else if (msg.type === 'pickup_loot') {
        host.pickupLoot(msg.lootId);
      } else if (msg.type === 'use_medkit') {
        host.useMedkit();
      } else if (msg.type === 'equip_armor_plate') {
        host.equipArmorPlate();
      } else if (msg.type === 'toggle_vehicle') {
        host.toggleVehicle(msg.vehicleId);
      } else if (msg.type === 'revive_teammate') {
        host.reviveTeammate(msg.targetId);
      } else if (msg.type === 'activate_recall_tower') {
        host.activateRecallTower(msg.towerId);
      } else if (msg.type === 'quick_chat') {
        host.sendQuickChat(msg.presetId);
      } else if (msg.type === 'set_mode') {
        host.setMode(msg.mode, msg.brFormat, msg.customRule);
      } else if (msg.type === 'update_profile') {
        host.updateConfig({
          name: msg.name,
          avatarId: msg.avatarId || DEFAULT_AVATAR_ID,
          customAvatarData: msg.customAvatarData || '',
          outfitId: msg.outfitId,
          helmetId: msg.helmetId || 'helmet_starter_cap',
          armorVestId: msg.armorVestId || 'armor_starter_light',
          weaponSkinId: msg.weaponSkinId || 'skin_weapon_default',
          teamId: msg.teamId ?? profileRef.current.localTeamId,
        });
      } else if (msg.type === 'join_room') {
        host.updateConfig(
          {
            name: msg.name,
            avatarId: msg.avatarId || DEFAULT_AVATAR_ID,
            customAvatarData: msg.customAvatarData || '',
            outfitId: msg.outfitId,
            helmetId: msg.helmetId || 'helmet_starter_cap',
            armorVestId: msg.armorVestId || 'armor_starter_light',
            weaponSkinId: msg.weaponSkinId || 'skin_weapon_default',
            teamId: msg.teamId ?? profileRef.current.localTeamId,
          },
          msg.roomCode,
        );
      } else if (msg.type === 'return_to_lobby') {
        host.returnToLobby();
      } else if (msg.type === 'start_match') {
        const p = profileRef.current;
        host.updateConfig({
          name: p.playerName,
          avatarId: p.avatarId,
          customAvatarData: p.customAvatarData,
          outfitId: p.selectedOutfit,
          helmetId: p.helmetId,
          armorVestId: p.armorVestId,
          weaponSkinId: p.weaponSkinId,
          teamId: p.localTeamId,
        });
        host.startMatch();
      }
    },
    [ensureLocalHost, showNotice],
  );

  const fetchLeaderboard = useCallback(async () => {
    if (isFileOrElectronRuntime() || offlineModeRef.current) {
      const p = profileRef.current;
      setLeaderboardError(null);
      setLeaderboardLoading(false);
      setLeaderboardEntries([
        {
          playerKey: 'local_player',
          name: p.playerName,
          outfitId: p.selectedOutfit,
          kills: profile?.kills ?? 0,
          wins: profile?.wins ?? 0,
          matches: profile?.matches ?? 0,
          updatedAt: Date.now(),
        },
        {
          playerKey: 'bot_champ_1',
          name: 'النسر-01',
          outfitId: 'desert_phantom',
          kills: 18,
          wins: 4,
          matches: 12,
          updatedAt: Date.now(),
        },
        {
          playerKey: 'bot_champ_2',
          name: 'العقاب-02',
          outfitId: 'desert_phantom',
          kills: 14,
          wins: 3,
          matches: 10,
          updatedAt: Date.now(),
        },
      ]);
      return;
    }

    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const res = await fetch('/api/leaderboard');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { entries?: LeaderboardEntry[] };
      if (Array.isArray(data.entries)) {
        setLeaderboardEntries(data.entries);
      }
    } catch {
      setLeaderboardError('تعذر تحميل لوحة الصدارة حالياً (الوضع المحلي متاح).');
    } finally {
      setLeaderboardLoading(false);
    }
  }, [profile?.kills, profile?.matches, profile?.wins]);

  const fetchPublicRooms = useCallback(async () => {
    if (isFileOrElectronRuntime() || offlineModeRef.current) {
      setPublicRooms([]);
      return;
    }
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: PublicRoomSummary[] };
      if (Array.isArray(data.rooms)) {
        setPublicRooms(data.rooms);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
    fetchPublicRooms();
  }, [fetchLeaderboard, fetchPublicRooms]);

  useEffect(() => {
    const unlockOnce = () => {
      tacticalAudio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onSendState: (state) => sendWs({ type: 'player_state', ...state }),
      onFireShot: (shot) => sendWs({ type: 'fire_shot', ...shot }),
      onThrowItem: (payload) => sendWs({ type: 'throw_item', ...payload }),
      onPickupLoot: (lootId) => sendWs({ type: 'pickup_loot', lootId }),
      onUseMedkit: () => sendWs({ type: 'use_medkit' }),
      onEquipArmorPlate: () => sendWs({ type: 'equip_armor_plate' }),
      onToggleVehicle: (vehicleId) => sendWs({ type: 'toggle_vehicle', vehicleId }),
      onReviveTeammate: (targetId) => sendWs({ type: 'revive_teammate', targetId }),
      onActivateRecallTower: (towerId) => sendWs({ type: 'activate_recall_tower', towerId }),
      onPauseRequest: () => setPaused((p) => !p),
    });

    engineRef.current = engine;
    engine.setTouchControlsActive(effectiveIsMobile);
    engine.setPcAutoSprint(controlSettings.pcAutoSprint);
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [sendWs]);

  useEffect(() => {
    const updateTouchFlag = () => setDetectedTouchDevice(detectTouchCapable());
    window.addEventListener('resize', updateTouchFlag, { passive: true });
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', updateTouchFlag);
    return () => {
      window.removeEventListener('resize', updateTouchFlag);
      mq?.removeEventListener?.('change', updateTouchFlag);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setTouchControlsActive(effectiveIsMobile);
    engineRef.current?.setPcAutoSprint(controlSettings.pcAutoSprint);
  }, [effectiveIsMobile, controlSettings.pcAutoSprint]);

  // Sync ONLY real owned Firebase profile identity/loadout to the WebSocket room (never unowned previews!)
  useEffect(() => {
    if (!profile) return;
    sendWs({
      type: 'update_profile',
      name: profile.playerName,
      avatarId: profile.avatarId || DEFAULT_AVATAR_ID,
      customAvatarData: profile.customAvatarData || '',
      outfitId: profile.equippedOutfitId,
      helmetId: profile.equippedHelmetId,
      armorVestId: profile.equippedArmorId,
      weaponSkinId: profile.equippedWeaponSkinId,
      teamId: localTeamId,
    });
  }, [
    profile,
    localTeamId,
    sendWs,
  ]);

  // Sync visual 3D rig (lobby merges store previewGear over owned profile; match strictly uses real owned gear)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (phase === 'lobby') {
      engine.setLocalLoadoutSkins({
        helmetId: effectiveHelmet,
        armorVestId: effectiveArmor,
        weaponSkinId: effectiveWeaponSkin,
        grenadeSkinId: effectiveGrenadeSkin,
        smokeSkinId: effectiveSmokeSkin,
        molotovSkinId: effectiveMolotovSkin,
      });
      engine.setLobbyPreview(
        effectiveOutfit,
        roomState?.members || [],
        effectiveHelmet,
        effectiveArmor,
        effectiveWeaponSkin,
      );
    } else {
      engine.setLocalLoadoutSkins({
        helmetId: equippedHelmet,
        armorVestId: equippedArmor,
        weaponSkinId: equippedWeaponSkin,
        grenadeSkinId: equippedGrenadeSkin,
        smokeSkinId: equippedSmokeSkin,
        molotovSkinId: equippedMolotovSkin,
      });
    }
  }, [
    phase,
    roomState?.members,
    effectiveOutfit,
    effectiveHelmet,
    effectiveArmor,
    effectiveWeaponSkin,
    effectiveGrenadeSkin,
    effectiveSmokeSkin,
    effectiveMolotovSkin,
    equippedHelmet,
    equippedArmor,
    equippedWeaponSkin,
    equippedGrenadeSkin,
    equippedSmokeSkin,
    equippedMolotovSkin,
  ]);

  const grantMatchRewardsRef = useRef(grantMatchRewards);
  grantMatchRewardsRef.current = grantMatchRewards;

  const handleServerMsg = useCallback(
    (msg: ServerToClientMsg) => {
      if (msg.type === 'leaderboard_update') {
        setLeaderboardEntries(msg.entries);
        setLeaderboardError(null);
        return;
      }

      if (msg.type === 'error_msg') {
        showNotice(msg.message);
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      if (msg.type === 'welcome') {
          inWarmupRef.current = false;
          setLocalId(msg.playerId);
          localIdRef.current = msg.playerId;
          setRoomState(msg.roomState);
          roomModeRef.current = msg.roomState.mode;
          brFormatRef.current = msg.roomState.brFormat;
          customRuleRef.current = msg.roomState.customRule || 'respawn';
          setPhase(msg.roomState.phase);
          const serverMe = msg.roomState.members.find((m) => m.id === msg.playerId);
          const resolvedTeamId = serverMe?.teamId ?? profileRef.current.localTeamId;
          if (serverMe && serverMe.teamId !== profileRef.current.localTeamId) {
            setLocalTeamId(serverMe.teamId);
          }
          const p = profileRef.current;
          const pg = previewGearRef.current;
          const visOutfit = pg.outfitId || p.selectedOutfit;
          const visHelmet = pg.helmetId || p.helmetId;
          const visArmor = pg.armorVestId || p.armorVestId;
          const visWeaponSkin = pg.weaponSkinId || p.weaponSkinId;

          engine.setLocalIdentity(
            msg.playerId,
            p.selectedOutfit,
            resolvedTeamId,
            msg.roomState.mode,
            p.helmetId,
            p.armorVestId,
            p.weaponSkinId,
          );
          engine.setLocalLoadoutSkins({
            helmetId: msg.roomState.phase === 'lobby' ? visHelmet : p.helmetId,
            armorVestId: msg.roomState.phase === 'lobby' ? visArmor : p.armorVestId,
            weaponSkinId: msg.roomState.phase === 'lobby' ? visWeaponSkin : p.weaponSkinId,
            grenadeSkinId: msg.roomState.phase === 'lobby' ? pg.grenadeSkinId || p.grenadeSkinId : p.grenadeSkinId,
            smokeSkinId: msg.roomState.phase === 'lobby' ? pg.smokeSkinId || p.smokeSkinId : p.smokeSkinId,
            molotovSkinId: msg.roomState.phase === 'lobby' ? pg.molotovSkinId || p.molotovSkinId : p.molotovSkinId,
          });
          if (msg.roomState.phase === 'lobby') {
            engine.setLobbyPreview(
              visOutfit,
              msg.roomState.members,
              visHelmet,
              visArmor,
              visWeaponSkin,
            );
            if (pendingAutoStartRef.current) {
              pendingAutoStartRef.current = false;
              setPreviewGear(EMPTY_PREVIEW_GEAR);
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ type: 'start_match' } satisfies ClientToServerMsg));
              }
            }
          }
          fetchPublicRooms();
        } else if (msg.type === 'room_state') {
          setRoomState(msg.roomState);
          roomModeRef.current = msg.roomState.mode;
          brFormatRef.current = msg.roomState.brFormat;
          customRuleRef.current = msg.roomState.customRule || 'respawn';
          setPhase(msg.roomState.phase);
          const serverMe = msg.roomState.members.find((m) => m.id === localIdRef.current);
          if (serverMe && serverMe.teamId !== profileRef.current.localTeamId) {
            setLocalTeamId(serverMe.teamId);
          }

          if (msg.roomState.phase === 'lobby') {
            inWarmupRef.current = false;
            matchRewardedRef.current = false;
            setPaused(false);
            setKillFeed([]);
            setActiveEffects([]);
            setRecallTowers([]);
            setVehicleAlert(null);
            setCheerToast(null);
            setRecallNotice(null);
            engine.releasePointerLock();
            const p = profileRef.current;
            const pg = previewGearRef.current;
            engine.setLobbyPreview(
              pg.outfitId || p.selectedOutfit,
              msg.roomState.members,
              pg.helmetId || p.helmetId,
              pg.armorVestId || p.armorVestId,
              pg.weaponSkinId || p.weaponSkinId,
            );
          } else if (msg.roomState.phase === 'finished') {
            inWarmupRef.current = false;
            engine.releasePointerLock();
            const me = msg.roomState.members.find((m) => m.id === localIdRef.current);
            const won =
              msg.roomState.mode === 'quad_squad' ||
              msg.roomState.mode === 'br_classic' ||
              msg.roomState.mode === 'custom_room'
                ? Boolean(me && msg.roomState.winnerTeamId === me.teamId)
                : msg.roomState.mode === 'br_100'
                ? msg.roomState.brFormat === 'squad4'
                  ? Boolean(me && msg.roomState.winnerTeamId === me.teamId)
                  : msg.roomState.winnerPlayerId === localIdRef.current
                : msg.roomState.winnerPlayerId === localIdRef.current;

            if (won) {
              tacticalAudio.playVictory();
            }

            // Build Squad Walk-Up Showcase ("صمنيل") on BOTH win AND loss
            const snapPlayers = playersRef.current;
            const mySnap = snapPlayers.find((sp) => sp.id === localIdRef.current);
            const myTeamId = me?.teamId || mySnap?.teamId || profileRef.current.localTeamId;

            const winners = snapPlayers.filter((sp) =>
              msg.roomState.winnerTeamId &&
              (msg.roomState.mode === 'quad_squad' ||
                msg.roomState.mode === 'br_classic' ||
                msg.roomState.mode === 'custom_room' ||
                (msg.roomState.mode === 'br_100' && msg.roomState.brFormat === 'squad4'))
                ? sp.teamId === msg.roomState.winnerTeamId
                : msg.roomState.winnerPlayerId
                ? sp.id === msg.roomState.winnerPlayerId
                : sp.id === localIdRef.current,
            );

            const localSquad = snapPlayers.filter((sp) => sp.teamId === myTeamId);
            let showcaseLineup = won
              ? winners
              : localSquad.length > 0
              ? localSquad
              : winners;
            if (showcaseLineup.length === 0 && snapPlayers.length > 0) {
              showcaseLineup = [snapPlayers[0]];
            }
            if (showcaseLineup.length > 0) {
              engine.setVictoryShowcase(showcaseLineup.slice(0, 4), won);
            }

            if (!matchRewardedRef.current) {
              matchRewardedRef.current = true;
              const matchKills = hudRef.current.kills;
              const matchAssists = hudRef.current.assists;
              const coinsReward = 35 + matchKills * 15 + matchAssists * 6 + (won ? 120 : 0);
              const xpReward = won ? 120 : 45;
              setEarnedCoins(coinsReward);

              void grantMatchRewardsRef.current({
                coinsDelta: coinsReward,
                xpDelta: xpReward,
                killsDelta: matchKills,
                assistsDelta: matchAssists,
                winsDelta: won ? 1 : 0,
                matchesDelta: 1,
              });

              pushMissionDelta({
                matches_played: 1,
                wins: won ? 1 : 0,
              });
              setProgression((prev) => {
                const updated = { ...prev, xp: prev.xp + xpReward };
                saveProgression(updated);
                return updated;
              });
            }
          }
        } else if (msg.type === 'match_started') {
          const warmupSec = msg.warmupRemainingSec || 0;
          const isDeployingFromWarmup = warmupSec === 0 && inWarmupRef.current;

          setPreviewGear(EMPTY_PREVIEW_GEAR);
          setPhase('playing');
          setPlayers(msg.players);
          setLoot(msg.loot);
          setVehicles(msg.vehicles);
          setRecallTowers(msg.recallTowers || []);
          roomModeRef.current = msg.mode;

          const p = profileRef.current;
          engine.setLocalIdentity(
            localIdRef.current,
            p.selectedOutfit,
            p.localTeamId,
            msg.mode,
            p.helmetId,
            p.armorVestId,
            p.weaponSkinId,
          );
          engine.setLocalLoadoutSkins({
            helmetId: p.helmetId,
            armorVestId: p.armorVestId,
            weaponSkinId: p.weaponSkinId,
            grenadeSkinId: p.grenadeSkinId,
            smokeSkinId: p.smokeSkinId,
            molotovSkinId: p.molotovSkinId,
          });

          if (isDeployingFromWarmup) {
            inWarmupRef.current = false;
            engine.deployFromWarmup(
              msg.spawnX,
              msg.spawnZ,
              msg.players,
              msg.loot,
              msg.vehicles,
              msg.recallTowers || [],
              msg.zone,
              msg.matchRemainingSec,
              msg.teamScores,
            );
          } else {
            inWarmupRef.current = warmupSec > 0;
            matchRewardedRef.current = false;
            setEarnedCoins(0);
            setPaused(false);
            setQuickChatOpen(false);
            setKillFeed([]);
            setQuickChatFeed([]);
            setActiveEffects([]);
            setVehicleAlert(null);
            setCheerToast(null);
            setRecallNotice(null);
            engine.startMatch(
              msg.mode,
              msg.spawnX,
              msg.spawnZ,
              msg.players,
              msg.loot,
              msg.vehicles,
              msg.zone,
              msg.matchRemainingSec,
              msg.teamScores,
              msg.recallTowers || [],
              warmupSec,
            );
          }
        } else if (msg.type === 'snapshot') {
          const snap = msg.snapshot;
          setPlayers(snap.players);
          setLoot(snap.loot);
          setVehicles(snap.vehicles);
          setRecallTowers(snap.recallTowers || []);
          setActiveEffects(snap.activeEffects || []);
          engine.applyServerSnapshot(
            snap.phase,
            snap.mode,
            snap.players,
            snap.loot,
            snap.vehicles,
            snap.projectiles || [],
            snap.activeEffects || [],
            snap.zone,
            snap.aliveCount,
            snap.totalCombatants,
            snap.matchRemainingSec,
            snap.teamScores,
            snap.recallTowers,
            snap.warmupRemainingSec,
          );
        } else if (msg.type === 'vehicle_sync') {
          engine.syncVehicleState(msg.vehicleId, msg.x, msg.y, msg.z, msg.yaw);
        } else if (msg.type === 'vehicle_alert') {
          setVehicleAlert({ message: msg.message, severity: msg.severity });
          clearTimeout(vehicleAlertTimerRef.current);
          vehicleAlertTimerRef.current = window.setTimeout(() => setVehicleAlert(null), 3500);
        } else if (msg.type === 'cheer_gift') {
          const c = msg.cheer;
          tacticalAudio.playPickup();
          setCheerToast(`${c.fromName} أرسل ${c.emoji} ${c.labelAr} إلى ${c.toName}!`);
          clearTimeout(cheerToastTimerRef.current);
          cheerToastTimerRef.current = window.setTimeout(() => setCheerToast(null), 4000);
        } else if (msg.type === 'recall_notice') {
          tacticalAudio.playVictory();
          const names = msg.recalledNames.join('، ');
          setRecallNotice(`${msg.callerName} استدعى للمعركة: ${names}`);
          clearTimeout(recallNoticeTimerRef.current);
          recallNoticeTimerRef.current = window.setTimeout(() => setRecallNotice(null), 4500);
        } else if (msg.type === 'shot_fired') {
          engine.onShotEvent(msg.shot);
        } else if (msg.type === 'explosion_event') {
          engine.onExplosionEvent(msg.explosion);
        } else if (msg.type === 'hit_confirm') {
          engine.onHitConfirm(msg.headshot);
          pushMissionDelta({
            damage: msg.damage,
            eliminations: msg.killed ? 1 : 0,
            headshots: msg.killed && msg.headshot ? 1 : 0,
          });
        } else if (msg.type === 'damage_taken') {
          engine.onDamageTaken(msg.newHp, msg.newArmor);
        } else if (msg.type === 'inventory_sync') {
          engine.syncInventory(msg);
          if (
            msg.pickupNameAr &&
            !msg.pickupNameAr.includes('تم العلاج') &&
            !msg.pickupNameAr.includes('عدت للمعركة') &&
            !msg.pickupNameAr.includes('لوح الدرع')
          ) {
            pushMissionDelta({ pickups: 1 });
          }
        } else if (msg.type === 'kill_feed') {
          setKillFeed((prev) => [msg.entry, ...prev].slice(0, 5));
        } else if (msg.type === 'quick_chat_msg') {
          tacticalAudio.playQuickChatPing(msg.msg.category);
          setQuickChatFeed((prev) => {
            if (prev.some((m) => m.id === msg.msg.id)) return prev;
            return [msg.msg, ...prev].slice(0, 5);
          });
        }
    },
    [fetchPublicRooms, pushMissionDelta, showNotice],
  );

  handleServerMsgRef.current = handleServerMsg;

  useEffect(() => {
    const enterExplicitOfflineHost = () => {
      setWsConnected(false);
      setOfflineMode(true);
      offlineModeRef.current = true;
      const host = ensureLocalHost();
      const rs = host.getRoomState();
      setRoomState(rs);
      const p = profileRef.current;
      const pg = previewGearRef.current;
      const engine = engineRef.current;
      if (engine) {
        engine.setLocalIdentity(
          localIdRef.current || 'local_player',
          p.selectedOutfit,
          p.localTeamId,
          rs.mode,
          p.helmetId,
          p.armorVestId,
          p.weaponSkinId,
        );
        engine.setLobbyPreview(
          pg.outfitId || p.selectedOutfit,
          rs.members,
          pg.helmetId || p.helmetId,
          pg.armorVestId || p.armorVestId,
          pg.weaponSkinId || p.weaponSkinId,
        );
      }
      fetchLeaderboard();
    };

    const noHost = isFileOrElectronRuntime() && !window.location.host;
    if (isOfflineSession || noHost) {
      wsRef.current?.close();
      wsRef.current = null;
      enterExplicitOfflineHost();
      return () => {
        localMatchRef.current?.dispose();
        localMatchRef.current = null;
      };
    }

    // Online session: dispose any local offline host and stay on live WebSocket
    localMatchRef.current?.dispose();
    localMatchRef.current = null;
    setOfflineMode(false);
    offlineModeRef.current = false;

    let closedByCleanup = false;
    let reconnectTimer = 0;
    let retryAttempt = 0;

    const connect = () => {
      if (closedByCleanup) return;
      const current = wsRef.current;
      if (current && (current.readyState === WebSocket.OPEN || current.readyState === WebSocket.CONNECTING)) {
        return;
      }
      const hostStr = window.location.host;
      if (!hostStr) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      let ws: WebSocket;
      try {
        ws = new WebSocket(`${proto}//${hostStr}/ws`);
      } catch {
        const delayMs = Math.min(4000, 1200 + retryAttempt * 700);
        retryAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delayMs);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        retryAttempt = 0;
        setWsConnected(true);
        setOfflineMode(false);
        offlineModeRef.current = false;
        const p = profileRef.current;
        ws.send(
          JSON.stringify({
            type: 'join_room',
            roomCode: p.roomInput,
            name: p.playerName,
            avatarId: p.avatarId,
            customAvatarData: p.customAvatarData,
            outfitId: p.selectedOutfit,
            helmetId: p.helmetId,
            armorVestId: p.armorVestId,
            weaponSkinId: p.weaponSkinId,
            mode: roomModeRef.current,
            brFormat: brFormatRef.current,
            customRule: customRuleRef.current,
            teamId: p.localTeamId,
          } satisfies ClientToServerMsg),
        );
      };

      ws.onmessage = (event) => {
        let msg: ServerToClientMsg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        handleServerMsgRef.current(msg);
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        setWsConnected(false);
        if (closedByCleanup) return;
        const delayMs = Math.min(4000, 1200 + retryAttempt * 700);
        retryAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delayMs);
      };
    };

    manualReconnectWsRef.current = () => {
      clearTimeout(reconnectTimer);
      connect();
    };

    connect();
    return () => {
      closedByCleanup = true;
      manualReconnectWsRef.current = () => {};
      clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [ensureLocalHost, fetchLeaderboard, isOfflineSession]);

  // 1-second survival time ticker while alive in match (excluding warmup plaza)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (
        phaseRef.current === 'playing' &&
        hudRef.current.alive &&
        hudRef.current.warmupRemainingSec <= 0
      ) {
        pushMissionDelta({ survive_sec: 1 });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [pushMissionDelta]);

  const handlePreviewGear = useCallback((patch: Partial<PreviewGearState>) => {
    setPreviewGear((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetPreviewGear = useCallback(() => {
    setPreviewGear(EMPTY_PREVIEW_GEAR);
  }, []);

  const handlePreviewGearChanged = useCallback(() => {
    tacticalAudio.unlock();
    tacticalAudio.playPickup();
  }, []);

  const handleClaimMission = (missionId: string) => {
    const todayMissions = getDailyMissionsForDate(progression.dayKey);
    const mission = todayMissions.find((m) => m.id === missionId);
    const res = claimMissionReward(progression, missionId);
    if (!res || !mission) return;
    tacticalAudio.unlock();
    tacticalAudio.playVictory();
    setProgression(res.nextState);

    const bonusCoins = 75;
    if (mission.cosmeticRewardId) {
      void unlockItemInInventory('outfit', mission.cosmeticRewardId);
    }
    void grantMatchRewards({
      coinsDelta: bonusCoins,
      xpDelta: mission.xpReward,
      killsDelta: 0,
      assistsDelta: 0,
      winsDelta: 0,
      matchesDelta: 0,
    });

    if (res.unlockedOutfitNameAr) {
      showNotice(`تم فتح طقم لبس جديد: ${res.unlockedOutfitNameAr} (+${bonusCoins} عملة)!`);
    } else {
      showNotice(`تم استلام +${mission.xpReward} خبرة و +${bonusCoins} عملة!`);
    }
  };

  const handleNameChange = (name: string) => {
    setLocalFallbackName(name);
    if (profile) {
      void updatePlayerName(name, true);
    }
    sendWs({
      type: 'update_profile',
      name,
      avatarId,
      customAvatarData,
      outfitId: equippedOutfit,
      helmetId: equippedHelmet,
      armorVestId: equippedArmor,
      weaponSkinId: equippedWeaponSkin,
      teamId: localTeamId,
    });
  };

  const handleChangeTeam = (teamId: number) => {
    setLocalTeamId(teamId);
    engineRef.current?.setLocalIdentity(
      localId,
      equippedOutfit,
      teamId,
      roomState?.mode || 'tdm',
      equippedHelmet,
      equippedArmor,
      equippedWeaponSkin,
    );
    sendWs({
      type: 'update_profile',
      name: playerName,
      avatarId,
      customAvatarData,
      outfitId: equippedOutfit,
      helmetId: equippedHelmet,
      armorVestId: equippedArmor,
      weaponSkinId: equippedWeaponSkin,
      teamId,
    });
  };

  const handleToggleReady = useCallback(() => {
    tacticalAudio.unlock();
    tacticalAudio.playPickup();
    sendWs({ type: 'toggle_ready' });
  }, [sendWs]);

  const handleJoinRoom = (code: string, overrideMode?: MatchMode) => {
    const urlMatch = code.trim().match(/[?&]room=([a-zA-Z0-9-]+)/);
    const extracted = urlMatch ? urlMatch[1] : code;
    const clean = extracted.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) || 'SAHA-1';
    setRoomInput(clean);
    if (window.location.protocol !== 'file:') {
      window.history.replaceState(null, '', `?room=${encodeURIComponent(clean)}`);
    }
    sendWs({
      type: 'join_room',
      roomCode: clean,
      name: playerName,
      avatarId,
      customAvatarData,
      outfitId: equippedOutfit,
      helmetId: equippedHelmet,
      armorVestId: equippedArmor,
      weaponSkinId: equippedWeaponSkin,
      mode: overrideMode || roomState?.mode || 'tdm',
      brFormat: roomState?.brFormat || 'squad4',
      customRule: roomState?.customRule || 'respawn',
      teamId: localTeamId,
    });
  };

  const handleStartMatch = useCallback(() => {
    tacticalAudio.unlock();
    resetPreviewGear();
    sendWs({ type: 'start_match' });
  }, [sendWs, resetPreviewGear]);

  const handleNewMatchRoom = useCallback(() => {
    tacticalAudio.unlock();
    resetPreviewGear();
    const randomCode = `SAHA-${Math.floor(1000 + Math.random() * 9000)}`;
    if (offlineModeRef.current) {
      setRoomInput(randomCode);
      sendWs({ type: 'start_match' });
      return;
    }
    pendingAutoStartRef.current = true;
    setRoomInput(randomCode);
    if (window.location.protocol !== 'file:') {
      window.history.replaceState(null, '', `?room=${encodeURIComponent(randomCode)}`);
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      manualReconnectWsRef.current();
      showNotice('جاري الاتصال بسيرفر المباريات لإنشاء غرفة جديدة...');
      return;
    }
    sendWs({
      type: 'join_room',
      roomCode: randomCode,
      name: playerName,
      avatarId,
      customAvatarData,
      outfitId: equippedOutfit,
      helmetId: equippedHelmet,
      armorVestId: equippedArmor,
      weaponSkinId: equippedWeaponSkin,
      mode: roomState?.mode || 'tdm',
      brFormat: roomState?.brFormat || 'squad4',
      customRule: roomState?.customRule || 'respawn',
      teamId: localTeamId,
    });
  }, [
    avatarId,
    customAvatarData,
    equippedArmor,
    equippedHelmet,
    equippedOutfit,
    equippedWeaponSkin,
    localTeamId,
    playerName,
    resetPreviewGear,
    roomState?.brFormat,
    roomState?.customRule,
    roomState?.mode,
    sendWs,
  ]);

  const handleSendCheer = useCallback(
    async (toPlayerId: string, kind: CheerGiftKind) => {
      const gift = CHEER_GIFTS.find((g) => g.kind === kind);
      if (!gift) return;
      if ((profile?.coins ?? 0) < gift.coins) {
        showNotice('رصيد العملات غير كافٍ لإرسال الهدية.');
        return;
      }
      tacticalAudio.unlock();
      const paid = await spendCoins(gift.coins);
      if (!paid) {
        showNotice('تعذر إتمام خصم العملات لإرسال الهدية.');
        return;
      }
      sendWs({ type: 'send_cheer', toPlayerId, kind });
    },
    [profile?.coins, spendCoins, sendWs, showNotice],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'lobby') return;
      if (!profileRef.current.nameConfirmed) return;
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      if (e.code === 'Enter') {
        handleStartMatch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStartMatch]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    tacticalAudio.setMuted(next);
  };

  const handleToggleMusic = () => {
    const next = !musicEnabled;
    setMusicEnabled(next);
    tacticalAudio.setMusicEnabled(next);
  };

  const handleMusicVolumeChange = (val: number) => {
    setMusicVolume(val);
    if (val > 0 && !musicEnabled) {
      setMusicEnabled(true);
      tacticalAudio.setMusicEnabled(true);
    }
    tacticalAudio.setMusicVolume(val);
  };

  const handleSensitivityChange = (val: number) => {
    setSensitivity(val);
    engineRef.current?.setSensitivity(val);
  };

  const handleFovChange = (val: number) => {
    setFov(val);
    engineRef.current?.setBaseFov(val);
  };

  const handleUpdateControlSettings = useCallback((patch: Partial<ControlSettings>) => {
    setControlSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(CONTROL_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleVirtualMove = useCallback((x: number, y: number, sprint: boolean) => {
    engineRef.current?.setVirtualMove(x, y, sprint);
  }, []);

  const handleVirtualDrive = useCallback((throttle: number, steer: number) => {
    engineRef.current?.setVirtualDrive(throttle, steer);
  }, []);

  const handleTouchLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.addTouchLookDelta(dx, dy);
  }, []);

  const handleVirtualFire = useCallback((down: boolean) => {
    tacticalAudio.unlock();
    engineRef.current?.setVirtualFire(down);
  }, []);

  const handleToggleAds = useCallback(() => {
    engineRef.current?.toggleVirtualAds();
  }, []);

  const handleJump = useCallback(() => {
    engineRef.current?.triggerVirtualJump();
  }, []);

  const handleCrouch = useCallback(() => {
    engineRef.current?.triggerVirtualCrouch();
  }, []);

  const handleReload = useCallback(() => {
    engineRef.current?.triggerVirtualReload();
  }, []);

  const handleSwapWeapon = useCallback(() => {
    engineRef.current?.swapVirtualWeapon();
  }, []);

  const handleCycleZoom = useCallback(() => {
    engineRef.current?.cycleVirtualScopeZoom();
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerVirtualInteract();
  }, []);

  const handleToggleVehicle = useCallback(() => {
    engineRef.current?.triggerVirtualVehicleToggle();
  }, []);

  const handleSelectSlot = useCallback((slot: ActiveEquipmentSlot) => {
    engineRef.current?.selectVirtualSlot(slot);
  }, []);

  const handleUseMedkit = useCallback(() => {
    engineRef.current?.triggerVirtualMedkit();
  }, []);

  const handleEquipArmorPlate = useCallback(() => {
    engineRef.current?.triggerVirtualArmor();
  }, []);

  const handleSendQuickChat = useCallback(
    (presetId: QuickChatPresetId) => {
      setQuickChatOpen(false);
      quickChatHighlightedRef.current = null;
      sendWs({ type: 'quick_chat', presetId });
    },
    [sendWs],
  );

  const handleCloseQuickChat = useCallback(() => {
    setQuickChatOpen(false);
    quickChatHighlightedRef.current = null;
  }, []);

  const handleOpenQuickChat = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    tacticalAudio.unlock();
    setQuickChatOpen(true);
  }, []);

  useEffect(() => {
    engineRef.current?.setInputBlockedForWheel(quickChatOpen && phase === 'playing' && !paused);
  }, [paused, phase, quickChatOpen]);

  useEffect(() => {
    if (phase !== 'playing' || paused) {
      setQuickChatOpen(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
        return;
      }
      if (e.repeat) return;

      if (e.code === 'KeyB') {
        if (quickChatOpenRef.current) {
          setQuickChatOpen(false);
        } else {
          tacticalAudio.unlock();
          quickChatHoldStartRef.current = performance.now();
          setQuickChatOpen(true);
        }
        return;
      }

      if (e.code === 'KeyY') {
        tacticalAudio.unlock();
        quickChatHoldStartRef.current = 0;
        setQuickChatOpen((prev) => !prev);
        return;
      }

      if (!quickChatOpenRef.current) return;

      if (e.code === 'Escape') {
        e.preventDefault();
        setQuickChatOpen(false);
        return;
      }

      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        const highlighted = quickChatHighlightedRef.current;
        if (highlighted) handleSendQuickChat(highlighted);
        else setQuickChatOpen(false);
        return;
      }

      if (e.code.startsWith('Digit')) {
        const idx = Number(e.code.slice('Digit'.length)) - 1;
        if (idx >= 0 && idx < QUICK_CHAT_PRESETS.length) {
          e.preventDefault();
          handleSendQuickChat(QUICK_CHAT_PRESETS[idx].id);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyB' && quickChatOpenRef.current && quickChatHoldStartRef.current > 0) {
        const heldMs = performance.now() - quickChatHoldStartRef.current;
        const highlighted = quickChatHighlightedRef.current;
        quickChatHoldStartRef.current = 0;
        if (highlighted) {
          handleSendQuickChat(highlighted);
        } else if (heldMs > 230) {
          setQuickChatOpen(false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleSendQuickChat, paused, phase]);

  useEffect(() => {
    if (quickChatFeed.length === 0) return;
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 12000;
      setQuickChatFeed((prev) => {
        const next = prev.filter((m) => m.timestamp > cutoff);
        return next.length === prev.length ? prev : next;
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [quickChatFeed.length]);

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#0b0e12]">
      {/* Isolated WebGL Mount Container — React state never tears down the canvas */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Standalone Splash + 4-Method Auth + Independent Identity Gate */}
      <AuthGateModal />

      {phase === 'lobby' ? (
        <TitleLobbyOverlay
          playerName={playerName}
          onNameChange={handleNameChange}
          previewGear={previewGear}
          onPreviewGear={handlePreviewGear}
          onResetPreview={resetPreviewGear}
          onPreviewGearChanged={handlePreviewGearChanged}
          onShopNotify={showNotice}
          progression={progression}
          onClaimMission={handleClaimMission}
          claimToast={claimToast}
          roomInput={roomInput}
          onRoomInputChange={setRoomInput}
          onJoinRoom={handleJoinRoom}
          roomState={roomState}
          publicRooms={publicRooms}
          onRefreshRooms={fetchPublicRooms}
          localId={localId}
          localTeamId={localTeamId}
          onChangeTeam={handleChangeTeam}
          onToggleReady={handleToggleReady}
          onChangeMode={(mode: MatchMode, brFormat?: BrFormat, customRule?: CustomRoomRule) =>
            sendWs({ type: 'set_mode', mode, brFormat, customRule })
          }
          onStartMatch={handleStartMatch}
          muted={muted}
          onToggleMute={handleToggleMute}
          musicEnabled={musicEnabled}
          onToggleMusic={handleToggleMusic}
          musicVolume={musicVolume}
          onMusicVolumeChange={handleMusicVolumeChange}
          sensitivity={sensitivity}
          onSensitivityChange={handleSensitivityChange}
          fov={fov}
          onFovChange={handleFovChange}
          controlSettings={controlSettings}
          effectiveIsMobile={effectiveIsMobile}
          onUpdateControlSettings={handleUpdateControlSettings}
          wsConnected={wsConnected}
          offlineMode={isOfflineSession || offlineMode || noServerHost}
          leaderboardEntries={leaderboardEntries}
          leaderboardLoading={leaderboardLoading}
          leaderboardError={leaderboardError}
          onRefreshLeaderboard={fetchLeaderboard}
        />
      ) : (
        <GameHud
          hud={hud}
          phase={phase}
          paused={paused}
          localId={localId}
          localTeamId={localTeamId}
          matchMode={roomState?.mode || 'tdm'}
          brFormat={roomState?.brFormat || 'squad4'}
          customRule={roomState?.customRule || 'respawn'}
          players={players}
          loot={loot}
          vehicles={vehicles}
          recallTowers={recallTowers}
          activeEffects={activeEffects}
          killFeed={killFeed}
          winnerTextAr={roomState?.winnerTextAr}
          winnerTeamId={roomState?.winnerTeamId}
          winnerPlayerId={roomState?.winnerPlayerId}
          earnedCoins={earnedCoins}
          playerCoins={profile?.coins ?? 0}
          missionToast={missionToast}
          vehicleAlert={vehicleAlert}
          cheerToast={cheerToast}
          recallNotice={recallNotice}
          muted={muted}
          onToggleMute={handleToggleMute}
          musicEnabled={musicEnabled}
          onToggleMusic={handleToggleMusic}
          musicVolume={musicVolume}
          onMusicVolumeChange={handleMusicVolumeChange}
          effectiveIsMobile={effectiveIsMobile}
          controlSettings={controlSettings}
          sensitivity={sensitivity}
          fov={fov}
          onSensitivityChange={handleSensitivityChange}
          onFovChange={handleFovChange}
          onUpdateControlSettings={handleUpdateControlSettings}
          onVirtualMove={handleVirtualMove}
          onVirtualDrive={handleVirtualDrive}
          onTouchLookDelta={handleTouchLookDelta}
          onVirtualFire={handleVirtualFire}
          onToggleAds={handleToggleAds}
          onJump={handleJump}
          onCrouch={handleCrouch}
          onReload={handleReload}
          onSwapWeapon={handleSwapWeapon}
          onCycleZoom={handleCycleZoom}
          onInteract={handleInteract}
          onToggleVehicle={handleToggleVehicle}
          onSelectSlot={handleSelectSlot}
          onUseMedkit={handleUseMedkit}
          onEquipArmorPlate={handleEquipArmorPlate}
          onResume={() => {
            setPaused(false);
            engineRef.current?.requestPointerLock();
          }}
          onPauseOpen={() => {
            setQuickChatOpen(false);
            engineRef.current?.releasePointerLock();
            setPaused(true);
          }}
          onCycleSpectate={() => engineRef.current?.cycleSpectateTarget(1)}
          onSendCheer={handleSendCheer}
          onReturnLobby={() => {
            engineRef.current?.releasePointerLock();
            setPaused(false);
            setQuickChatOpen(false);
            resetPreviewGear();
            inWarmupRef.current = false;
            setKillFeed([]);
            setQuickChatFeed([]);
            setActiveEffects([]);
            setRecallTowers([]);
            setVehicleAlert(null);
            setCheerToast(null);
            setRecallNotice(null);
            setPhase('lobby');
            tacticalAudio.setMusicMode('lobby');
            if (roomState) {
              const p = profileRef.current;
              engineRef.current?.setLobbyPreview(
                p.selectedOutfit,
                roomState.members,
                p.helmetId,
                p.armorVestId,
                p.weaponSkinId,
              );
            }
            sendWs({ type: 'return_to_lobby' });
          }}
          onRestartMatch={handleStartMatch}
          onNewMatchRoom={handleNewMatchRoom}
          quickChatFeed={quickChatFeed}
          quickChatOpen={quickChatOpen}
          quickChatHighlightedRef={quickChatHighlightedRef}
          onOpenQuickChat={handleOpenQuickChat}
          onCloseQuickChat={handleCloseQuickChat}
          onSendQuickChat={handleSendQuickChat}
        />
      )}
    </div>
  );
}
