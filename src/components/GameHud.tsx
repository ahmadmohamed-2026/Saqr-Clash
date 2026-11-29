import React, { useState } from 'react';
import {
  AlertTriangle,
  Bomb,
  Car,
  Clock,
  CloudFog,
  Coins,
  Crosshair,
  Eye,
  Flame,
  Heart,
  HeartHandshake,
  MapPin,
  MessageSquare,
  Monitor,
  Music,
  Pause,
  Radio,
  RotateCcw,
  Shield,
  ShieldPlus,
  Skull,
  Smartphone,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ActiveFieldEffect,
  BrFormat,
  CHEER_GIFTS,
  CheerGiftKind,
  CombatantSnapshot,
  ControlSettings,
  CustomRoomRule,
  DeviceControlMode,
  JoystickSize,
  KillFeedEntry,
  LootItemState,
  LootKind,
  MODE_CONFIGS,
  MatchMode,
  QuickChatMessage,
  QuickChatPresetId,
  RecallTowerState,
  RoomPhase,
  TEAM_COLORS,
  VEHICLE_SPECS,
  VehicleState,
  WEAPONS,
  WeaponId,
} from '../shared/gameTypes';
import { ActiveEquipmentSlot, HudSnapshot } from '../game/GameEngine';
import { AvatarBadge } from './AvatarBadge';
import { Minimap } from './Minimap';
import { QuickChatWheel } from './QuickChatWheel';
import { TouchControlsOverlay } from './TouchControlsOverlay';

interface GameHudProps {
  hud: HudSnapshot;
  phase: RoomPhase;
  paused: boolean;
  localId: string;
  localTeamId: number;
  matchMode: MatchMode;
  brFormat?: BrFormat;
  customRule?: CustomRoomRule;
  players: CombatantSnapshot[];
  loot: LootItemState[];
  vehicles: VehicleState[];
  recallTowers: RecallTowerState[];
  activeEffects: ActiveFieldEffect[];
  killFeed: KillFeedEntry[];
  winnerTextAr?: string;
  winnerTeamId?: number;
  winnerPlayerId?: string;
  earnedCoins?: number;
  playerCoins?: number;
  missionToast?: string | null;
  vehicleAlert?: { message: string; severity: 'warn' | 'danger' } | null;
  cheerToast?: string | null;
  recallNotice?: string | null;
  muted: boolean;
  onToggleMute: () => void;
  musicEnabled: boolean;
  onToggleMusic: () => void;
  musicVolume: number;
  onMusicVolumeChange: (val: number) => void;
  effectiveIsMobile: boolean;
  controlSettings: ControlSettings;
  sensitivity: number;
  fov: number;
  onSensitivityChange: (val: number) => void;
  onFovChange: (val: number) => void;
  onUpdateControlSettings: (patch: Partial<ControlSettings>) => void;
  onVirtualMove: (x: number, y: number, sprint: boolean) => void;
  onVirtualDrive: (throttle: number, steer: number) => void;
  onTouchLookDelta: (dx: number, dy: number) => void;
  onVirtualFire: (down: boolean) => void;
  onToggleAds: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onReload: () => void;
  onSwapWeapon: () => void;
  onCycleZoom: () => void;
  onInteract: () => void;
  onToggleVehicle: () => void;
  onSelectSlot: (slot: ActiveEquipmentSlot) => void;
  onUseMedkit: () => void;
  onEquipArmorPlate: () => void;
  onResume: () => void;
  onPauseOpen: () => void;
  onCycleSpectate: () => void;
  onSendCheer: (toPlayerId: string, kind: CheerGiftKind) => Promise<void>;
  onReturnLobby: () => void;
  onRestartMatch: () => void;
  onNewMatchRoom: () => void;
  quickChatFeed: QuickChatMessage[];
  quickChatOpen: boolean;
  quickChatHighlightedRef: React.MutableRefObject<QuickChatPresetId | null>;
  onOpenQuickChat: () => void;
  onCloseQuickChat: () => void;
  onSendQuickChat: (presetId: QuickChatPresetId) => void;
}

function getLootLabelAr(kind: LootKind): string {
  if (kind === 'medkit') return 'حقيبة إسعاف';
  if (kind === 'armor') return 'درع تكتيكي + لوح درع';
  if (kind === 'ammo') return 'صندوق ذخيرة';
  if (kind === 'grenade') return 'قنبلة نيد يدوية [3]';
  if (kind === 'smoke') return 'قنبلة سموك دخانية [4]';
  if (kind === 'molotov') return 'زجاجة مولوتوف حارقة [5]';
  if (kind === 'airdrop') return 'صندوق الإمدادات الجوي';
  if (kind.startsWith('weapon_')) {
    const wId = kind.slice('weapon_'.length) as WeaponId;
    return WEAPONS[wId]?.nameAr || 'سلاح قتالي';
  }
  return 'إمدادات';
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  phase,
  paused,
  localId,
  localTeamId,
  matchMode,
  brFormat = 'squad4',
  customRule = 'respawn',
  players,
  loot,
  vehicles,
  recallTowers,
  activeEffects,
  killFeed,
  winnerTextAr,
  winnerTeamId,
  winnerPlayerId,
  earnedCoins = 0,
  playerCoins = 0,
  missionToast,
  vehicleAlert,
  cheerToast,
  recallNotice,
  muted,
  onToggleMute,
  musicEnabled,
  onToggleMusic,
  musicVolume,
  onMusicVolumeChange,
  effectiveIsMobile,
  controlSettings,
  sensitivity,
  fov,
  onSensitivityChange,
  onFovChange,
  onUpdateControlSettings,
  onVirtualMove,
  onVirtualDrive,
  onTouchLookDelta,
  onVirtualFire,
  onToggleAds,
  onJump,
  onCrouch,
  onReload,
  onSwapWeapon,
  onCycleZoom,
  onInteract,
  onToggleVehicle,
  onSelectSlot,
  onUseMedkit,
  onEquipArmorPlate,
  onResume,
  onPauseOpen,
  onCycleSpectate,
  onSendCheer,
  onReturnLobby,
  onRestartMatch,
  onNewMatchRoom,
  quickChatFeed,
  quickChatOpen,
  quickChatHighlightedRef,
  onOpenQuickChat,
  onCloseQuickChat,
  onSendQuickChat,
}) => {
  const [sendingCheer, setSendingCheer] = useState(false);

  const activeWeapon = WEAPONS[hud.weaponId];
  const modeCfg = MODE_CONFIGS[matchMode];
  const effectiveRespawnEnabled =
    matchMode === 'custom_room' ? customRule === 'respawn' : modeCfg.respawnEnabled;
  const effectiveDurationSec =
    matchMode === 'custom_room' ? (customRule === 'respawn' ? 300 : 0) : modeCfg.durationSec;

  const squadmates = players
    .filter((p) => p.id !== localId && p.teamId === localTeamId)
    .slice(0, 4);

  const isVictory =
    phase === 'finished' &&
    (matchMode === 'quad_squad' || matchMode === 'br_classic' || matchMode === 'custom_room'
      ? winnerTeamId === localTeamId
      : matchMode === 'br_100'
      ? brFormat === 'squad4'
        ? winnerTeamId === localTeamId
        : winnerPlayerId === localId
      : winnerPlayerId === localId);

  const winningShowcasePlayers =
    phase === 'finished'
      ? players
          .filter((p) =>
            winnerTeamId &&
            (matchMode === 'quad_squad' ||
              matchMode === 'br_classic' ||
              matchMode === 'custom_room' ||
              (matchMode === 'br_100' && brFormat === 'squad4'))
              ? p.teamId === winnerTeamId
              : winnerPlayerId
              ? p.id === winnerPlayerId
              : p.id === localId,
          )
          .slice(0, 4)
      : [];

  const localSquadShowcase =
    phase === 'finished'
      ? players.filter((p) => p.teamId === localTeamId).slice(0, 4)
      : [];

  const showcasePlayers =
    phase === 'finished'
      ? isVictory || localSquadShowcase.length === 0
        ? winningShowcasePlayers
        : localSquadShowcase
      : [];

  const activeTeams = matchMode === 'duel_1v1' || matchMode === 'custom_room' ? [1, 2] : [1, 2, 3, 4];
  const showZoneBadge = matchMode === 'br_classic' || matchMode === 'br_100' || matchMode === 'quad_squad';
  const drivingSpec = hud.drivingVehicle ? VEHICLE_SPECS[hud.drivingVehicle.kind] : null;
  const drivingSpeedKmh = hud.drivingVehicle
    ? Math.round(Math.abs(hud.drivingVehicle.speed) * 3.6)
    : 0;
  const drivingHpPct =
    hud.drivingVehicle && drivingSpec
      ? Math.max(0, Math.min(100, Math.round((hud.drivingVehicle.hp / drivingSpec.maxHp) * 100)))
      : 100;
  const armorPct = Math.max(0, Math.min(100, Math.round((hud.armor / Math.max(100, hud.maxArmor)) * 100)));

  const revivingTarget = hud.revivingTargetId
    ? players.find((p) => p.id === hud.revivingTargetId) || null
    : null;

  const activeThrowLabel =
    hud.activeSlot === 'grenade'
      ? 'قنبلة نيد يدوية'
      : hud.activeSlot === 'smoke'
      ? 'قنبلة سموك دخانية'
      : hud.activeSlot === 'molotov'
      ? 'زجاجة مولوتوف حارقة'
      : null;

  const triggerCheer = async (toPlayerId: string, kind: CheerGiftKind) => {
    if (sendingCheer) return;
    setSendingCheer(true);
    try {
      await onSendCheer(toPlayerId, kind);
    } finally {
      setSendingCheer(false);
    }
  };

  // PUBG-Style Unobstructed End-Game Squad Walk-Up Showcase ("صمنيل") on BOTH Win and Loss!
  if (phase === 'finished') {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-5">
        {/* Top Result Banner */}
        <div className="pointer-events-auto mx-auto max-w-3xl w-full bg-[#0b0e13]/88 border border-amber-400/45 rounded-xl px-6 py-4 shadow-2xl text-center space-y-2">
          <div className="flex items-center justify-center gap-3">
            <div
              className={`w-10 h-10 rounded-full border flex items-center justify-center ${
                isVictory
                  ? 'bg-amber-500/20 border-amber-400 text-amber-400'
                  : 'bg-rose-500/18 border-rose-400 text-rose-400'
              }`}
            >
              <Trophy className="w-5 h-5" />
            </div>
            <div className="text-right">
              <h2 className="text-2xl font-extrabold text-white leading-tight">
                {isVictory ? 'انتصار ساحق — أبطال الساحة!' : 'انتهت المعركة — استعراض الفرقة'}
              </h2>
              <p className="text-xs font-bold text-amber-300 mt-0.5">{winnerTextAr}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs">
            <div className="bg-white/6 border border-white/10 rounded-md px-3 py-1 flex items-center gap-1.5">
              <Skull className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-slate-300">إقصاءاتك:</span>
              <span className="font-mono-num font-bold text-white">{hud.kills}</span>
            </div>
            <div className="bg-white/6 border border-white/10 rounded-md px-3 py-1 flex items-center gap-1.5">
              <HeartHandshake className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-slate-300">مساعداتك:</span>
              <span className="font-mono-num font-bold text-white">{hud.assists}</span>
            </div>
            <div className="bg-white/6 border border-white/10 rounded-md px-3 py-1 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-slate-300">معدل الضرر:</span>
              <span className="font-mono-num font-bold text-white">{hud.damageDealt}</span>
            </div>
            {earnedCoins > 0 && (
              <div className="bg-amber-500/15 border border-amber-400/50 rounded-md px-3 py-1 flex items-center gap-1.5 text-amber-300 font-bold">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-mono-num">+{earnedCoins}</span>
                <span>عملة</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Squad Lineup Cards (Avatar + Name + Kills + Assists + Damage) + Actions */}
        <div className="pointer-events-auto mx-auto max-w-4xl w-full space-y-3">
          {showcasePlayers.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {showcasePlayers.map((wp) => (
                <div
                  key={wp.id}
                  className={`bg-[#0b0e13]/90 border rounded-xl px-3 py-2.5 flex flex-col items-center gap-1.5 text-center ${
                    wp.id === localId ? 'border-amber-400 text-amber-300' : 'border-white/15 text-white'
                  }`}
                >
                  <AvatarBadge
                    avatarId={wp.avatarId}
                    customAvatarData={wp.customAvatarData}
                    size="md"
                  />
                  <div className="text-xs font-extrabold truncate max-w-full">{wp.name}</div>
                  <div className="grid grid-cols-3 gap-1 w-full text-[10px] pt-1 border-t border-white/10">
                    <div>
                      <div className="text-slate-400">إقصاء</div>
                      <div className="font-mono-num font-bold text-amber-300">{wp.kills}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">مساعدة</div>
                      <div className="font-mono-num font-bold text-emerald-300">{wp.assists || 0}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">الضرر</div>
                      <div className="font-mono-num font-bold text-cyan-300">{wp.damageDealt}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-[#0b0e13]/92 border border-white/15 rounded-xl p-3 flex flex-wrap items-center justify-center gap-3 shadow-2xl">
            <button
              type="button"
              onClick={onRestartMatch}
              className="flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>العب مجدداً بنفس الفريق</span>
            </button>

            <button
              type="button"
              onClick={onNewMatchRoom}
              className="flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg cursor-pointer transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>مباراة جديدة (غرفة جديدة)</span>
            </button>

            <button
              type="button"
              onClick={onReturnLobby}
              className="px-5 py-2.5 text-xs font-bold bg-white/10 hover:bg-white/18 text-white rounded-lg cursor-pointer transition-colors"
            >
              العودة إلى اللوبي
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-4">
      {/* Multi-touch Mobile Controls (Android & iPhone / Tablet) */}
      {phase === 'playing' && hud.alive && !paused && effectiveIsMobile && (
        <TouchControlsOverlay
          hud={hud}
          settings={controlSettings}
          onVirtualMove={onVirtualMove}
          onVirtualDrive={onVirtualDrive}
          onTouchLookDelta={onTouchLookDelta}
          onVirtualFire={onVirtualFire}
          onToggleAds={onToggleAds}
          onJump={onJump}
          onCrouch={onCrouch}
          onReload={onReload}
          onSwapWeapon={onSwapWeapon}
          onCycleZoom={onCycleZoom}
          onInteract={onInteract}
          onToggleVehicle={onToggleVehicle}
          onSelectSlot={onSelectSlot}
          onOpenQuickChat={onOpenQuickChat}
        />
      )}

      {/* Quick Chat Wheel (عجلة التواصل السريع) */}
      {phase === 'playing' && !paused && (
        <QuickChatWheel
          open={quickChatOpen}
          effectiveIsMobile={effectiveIsMobile}
          highlightedRef={quickChatHighlightedRef}
          onSelect={onSendQuickChat}
          onClose={onCloseQuickChat}
        />
      )}
      {/* Damage Vignette Flash */}
      {hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(220, 38, 38, ${Math.min(0.75, hud.damageFlash)})`,
          }}
        />
      )}

      {/* Dynamic Multi-Zoom Sniper & DMR Scope Overlay */}
      {hud.isSniperScope && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div className="w-full h-full border-[min(22vw,24vh)] border-black/95 rounded-full box-content flex items-center justify-center relative">
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-black/85" />
            <div className="absolute inset-y-0 left-1/2 w-[1px] bg-black/85" />
            {/* Rangefinder mil-dot ticks */}
            <div className="absolute top-[54%] left-1/2 -translate-x-1/2 w-5 h-[1px] bg-black/80" />
            <div className="absolute top-[58%] left-1/2 -translate-x-1/2 w-8 h-[1px] bg-black/80" />
            <div className="absolute top-[62%] left-1/2 -translate-x-1/2 w-4 h-[1px] bg-black/80" />
            <div className="w-2 h-2 rounded-full bg-red-500 shadow" />
            <div className="absolute top-[27%] left-1/2 -translate-x-1/2 bg-black/80 border border-amber-400/60 text-amber-300 px-3 py-1 rounded text-xs font-bold flex items-center gap-2">
              <span>
                منظار <span className="font-mono-num text-white">{hud.scopeZoomX}x</span> · {activeWeapon.nameAr}
              </span>
              <span className="text-[10px] text-cyan-300">[Z] لتبديل التقريب</span>
            </div>
          </div>
        </div>
      )}

      {/* Top Row: Squad/KillFeed, Center Match Timer & Team Scoreboard, Right Radar */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Start: Squad Roster & Kill Feed */}
        <div className="flex flex-col gap-2 max-w-xs">
          {squadmates.length > 0 && (
            <div className="bg-[#0c1015]/84 border border-white/12 rounded-lg p-2.5 space-y-1.5">
              <div className="text-[10px] text-slate-400 font-semibold">
                {TEAM_COLORS[localTeamId]?.nameAr || `فريق ${localTeamId}`}
              </div>
              {squadmates.map((tm) => (
                <div key={tm.id} className="flex items-center gap-2 text-xs">
                  <AvatarBadge
                    avatarId={tm.avatarId}
                    customAvatarData={tm.customAvatarData}
                    size="xs"
                  />
                  <span
                    className={`font-semibold truncate w-20 ${
                      !tm.alive
                        ? 'text-slate-500 line-through'
                        : tm.knocked
                        ? 'text-orange-400'
                        : 'text-cyan-300'
                    }`}
                  >
                    {tm.name}
                  </span>
                  <div className="w-16 h-1.5 bg-white/10 rounded-sm overflow-hidden">
                    <div
                      className={`h-full ${tm.knocked ? 'bg-orange-400' : 'bg-cyan-400'}`}
                      style={{ width: `${Math.max(0, tm.knocked ? tm.bleedHp : tm.hp)}%` }}
                    />
                  </div>
                  {tm.knocked && tm.alive && (
                    <span className="text-[9px] font-bold text-orange-300">نوك</span>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1">
            {killFeed.slice(0, 4).map((kf) => (
              <div
                key={kf.id}
                className="bg-[#0c1015]/80 border border-white/10 rounded px-2.5 py-1 text-[11px] text-slate-200 flex items-center gap-1.5 w-fit"
              >
                <span className="font-semibold text-amber-400">{kf.killerName}</span>
                <span className="text-slate-400">
                  [
                  {kf.weaponId === 'zone'
                    ? 'الزون'
                    : kf.weaponId === 'grenade'
                    ? 'قنبلة نيد'
                    : kf.weaponId === 'molotov'
                    ? 'مولوتوف'
                    : kf.weaponId === 'vehicle'
                    ? 'سيارة'
                    : kf.weaponId === 'recall'
                    ? 'استدعاء'
                    : WEAPONS[kf.weaponId]?.nameAr || kf.weaponId}
                  {kf.headshot ? ' · رأس' : ''}]
                </span>
                <span className="text-rose-400 font-semibold">{kf.victimName}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Top-Center: Warmup Timer OR Timed Mode Scoreboard */}
        {hud.warmupRemainingSec > 0 ? (
          <div className="bg-[#0c1015]/92 border border-amber-400/60 rounded-xl px-5 py-2 flex items-center gap-2.5 shadow-xl">
            <Clock className="w-4 h-4 text-amber-400 animate-pulse" />
            <span className="text-xs font-extrabold text-amber-200">
              ساحة الإحماء — تبدأ المعركة خلال{' '}
              <span className="font-mono-num text-sm text-white">{hud.warmupRemainingSec}</span> ث
            </span>
          </div>
        ) : (
          effectiveDurationSec > 0 &&
          hud.matchRemainingSec !== null && (
            <div className="bg-[#0c1015]/88 border border-white/15 rounded-xl px-4 py-1.5 flex items-center gap-3 shadow-lg">
              <div className="flex items-center gap-1.5 text-amber-400">
                <Clock className="w-3.5 h-3.5" />
                <span className="font-mono-num text-sm font-extrabold">{formatTimer(hud.matchRemainingSec)}</span>
              </div>
              <span className="text-white/20">|</span>
              <div className="flex items-center gap-2.5 text-xs">
                {activeTeams.map((tid) => (
                  <div
                    key={tid}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded ${
                      tid === localTeamId ? 'bg-white/10 border border-white/20' : ''
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-sm"
                      style={{ backgroundColor: TEAM_COLORS[tid]?.hex || '#fff' }}
                    />
                    <span className="font-mono-num font-bold text-white">
                      {hud.teamScores[tid] || 0}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )
        )}

        {/* Top-End: Alive/Kills/Zone & Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 bg-[#0c1015]/86 border border-white/15 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">{effectiveRespawnEnabled ? 'المقاتلين' : 'الأحياء'}</span>
              <span className="font-mono-num font-bold text-white text-sm">
                {effectiveRespawnEnabled ? hud.totalCombatants : hud.aliveCount}
              </span>
            </div>
            <span className="text-white/20">|</span>
            <div className="flex items-center gap-1.5">
              <Skull className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-mono-num font-bold text-amber-400 text-sm">{hud.kills}</span>
            </div>
            {showZoneBadge && hud.warmupRemainingSec <= 0 && (
              <>
                <span className="text-white/20">|</span>
                <div className="flex items-center gap-1">
                  <span className="text-blue-400">الزون {hud.zone.phase}</span>
                  <span className="font-mono-num font-bold text-slate-100">
                    {Math.max(0, Math.ceil(hud.zone.phaseTimerSec))}ث
                  </span>
                </div>
              </>
            )}
            <button
              type="button"
              onClick={onToggleMute}
              className="pointer-events-auto mr-0.5 text-slate-300 hover:text-white cursor-pointer"
              title="تبديل الصوت"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onPauseOpen}
              className="pointer-events-auto px-1.5 py-0.5 rounded bg-white/8 hover:bg-white/18 border border-white/15 text-amber-300 hover:text-white cursor-pointer flex items-center gap-1"
              title="الإعدادات / الإيقاف المؤقت"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-[#0c1015]/86 border border-white/15 rounded-md px-2.5 py-1 text-[11px] text-amber-300 font-bold">
            <MapPin className="w-3 h-3 shrink-0" />
            <span>{hud.regionNameAr}</span>
          </div>

          <Minimap
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerYaw={hud.playerYaw}
            localId={localId}
            localTeamId={localTeamId}
            matchMode={matchMode}
            players={players}
            loot={loot}
            vehicles={vehicles}
            recallTowers={recallTowers}
            activeEffects={activeEffects}
            zone={hud.zone}
            regionNameAr={hud.regionNameAr}
          />
        </div>
      </div>

      {/* Respawn Countdown Banner (non-blocking) for Respawn Modes */}
      {!hud.alive && phase === 'playing' && effectiveRespawnEnabled && !paused && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div className="bg-[#0c1015]/92 border border-amber-400/50 rounded-xl px-6 py-4 text-center shadow-2xl space-y-1">
            <div className="text-base font-extrabold text-white">تم إقصاؤك مؤقتاً</div>
            <div className="text-xs text-amber-300 font-semibold">
              ستعود إلى نفس المعركة خلال{' '}
              <span className="font-mono-num text-sm font-bold text-white">
                {Math.max(1, hud.respawnSecLeft)}
              </span>{' '}
              ثوانٍ...
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Spectate & Live Cheer Gift Bar (when dead with living squadmates) */}
      {!hud.alive && !effectiveRespawnEnabled && phase === 'playing' && hud.spectatingPlayer && !paused && (
        <div className="fixed inset-0 pointer-events-none flex flex-col items-center justify-between py-16 px-4">
          <div className="pointer-events-auto bg-[#0c1015]/92 border border-cyan-400/45 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-3 shadow-2xl">
            <Eye className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-bold text-cyan-300">وضع المشاهدة</span>
            <span className="text-white/20">|</span>
            <AvatarBadge
              avatarId={hud.spectatingPlayer.avatarId}
              customAvatarData={hud.spectatingPlayer.customAvatarData}
              size="xs"
            />
            <span className="text-xs font-extrabold text-white">{hud.spectatingPlayer.name}</span>
            <span className="font-mono-num text-[11px] font-bold text-emerald-300">
              {hud.spectatingPlayer.hp} HP
            </span>
            <button
              type="button"
              onClick={onCycleSpectate}
              className="px-2.5 py-1 text-[11px] font-bold bg-white/10 hover:bg-white/18 text-white rounded cursor-pointer"
            >
              [Tab] تبديل اللاعب
            </button>
            <button
              type="button"
              onClick={onPauseOpen}
              className="px-2.5 py-1 text-[11px] font-bold bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 rounded cursor-pointer"
            >
              خيارات / اللوبي
            </button>
          </div>

          <div className="pointer-events-auto bg-[#0c1015]/94 border border-amber-400/45 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-center gap-2 shadow-2xl">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 pl-2">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-mono-num">{playerCoins}</span>
              <span>عملة</span>
            </div>
            {CHEER_GIFTS.map((gift) => {
              const canAfford = playerCoins >= gift.coins;
              return (
                <button
                  key={gift.kind}
                  type="button"
                  disabled={!canAfford || sendingCheer}
                  onClick={() => void triggerCheer(hud.spectatingPlayer!.id, gift.kind)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-white/8 hover:bg-amber-500/20 border border-white/15 hover:border-amber-400/50 disabled:opacity-40 text-white rounded-lg cursor-pointer transition-colors"
                >
                  <span>{gift.emoji}</span>
                  <span>{gift.labelAr}</span>
                  <span className="font-mono-num text-amber-300 text-[11px]">({gift.coins})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Center Crosshair, Zone Warning, Knocked/Revive, Recall, Vehicle & Loot Prompts */}
      {hud.alive && phase === 'playing' && !paused && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          {!hud.isSniperScope && !hud.drivingVehicle && !hud.knocked && (
            <div className="relative flex items-center justify-center">
              <div className={`w-1.5 h-1.5 rounded-full shadow ${activeThrowLabel ? 'bg-rose-400' : 'bg-amber-400'}`} />
              <div className={`absolute w-3 h-[1.5px] bg-white/85 ${hud.isAds ? '-left-4' : '-left-5'}`} />
              <div className={`absolute w-3 h-[1.5px] bg-white/85 ${hud.isAds ? '-right-4' : '-right-5'}`} />
              <div className={`absolute h-3 w-[1.5px] bg-white/85 ${hud.isAds ? '-top-4' : '-top-5'}`} />
              <div className={`absolute h-3 w-[1.5px] bg-white/85 ${hud.isAds ? '-bottom-4' : '-bottom-5'}`} />

              {hud.hitmarkerKind !== 'none' && (
                <div
                  className={`absolute w-6 h-6 border-2 rotate-45 ${
                    hud.hitmarkerKind === 'head' ? 'border-red-500' : 'border-white'
                  }`}
                />
              )}
            </div>
          )}

          {/* Knocked Down (نوك) Bleed-out & Incoming Revive Progress */}
          {hud.knocked && (
            <div className="absolute top-[56%] bg-[#0c1015]/92 border border-orange-400/70 rounded-xl px-4 py-2.5 w-72 text-center space-y-1.5 shadow-xl">
              <div className="text-xs font-extrabold text-orange-300">
                أنت ساقط (نوك) — تحرك نحو الغطاء وانتظر الإنعاش!
              </div>
              <div className="h-2 w-full bg-white/10 rounded overflow-hidden">
                <div className="h-full bg-orange-500 transition-all duration-100" style={{ width: `${hud.bleedHp}%` }} />
              </div>
              {hud.reviveProgress > 0 && (
                <div className="pt-1 space-y-1">
                  <div className="text-[11px] font-bold text-emerald-300">
                    جاري إنعاشك... {Math.round(hud.reviveProgress * 100)}%
                  </div>
                  <div className="h-1.5 w-full bg-white/10 rounded overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-75"
                      style={{ width: `${Math.min(100, Math.round(hud.reviveProgress * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reviving Teammate Progress Bar */}
          {!hud.knocked && revivingTarget && (
            <div className="absolute top-[57%] bg-[#0c1015]/92 border border-emerald-400/70 rounded-xl px-4 py-2 w-64 text-center space-y-1 shadow-xl">
              <div className="text-xs font-extrabold text-emerald-300">
                جاري إنعاش {revivingTarget.name}... {Math.round((revivingTarget.reviveProgress || 0) * 100)}%
              </div>
              <div className="h-1.5 w-full bg-white/10 rounded overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-75"
                  style={{ width: `${Math.min(100, Math.round((revivingTarget.reviveProgress || 0) * 100))}%` }}
                />
              </div>
            </div>
          )}

          {activeThrowLabel && !hud.drivingVehicle && !hud.knocked && (
            <div className="absolute top-[55%] bg-[#0c1015]/90 border border-rose-400/60 text-rose-200 px-3 py-1 rounded text-[11px] font-bold">
              {activeThrowLabel} جاهزة · الزر الأيمن أو الأيسر للرمي · [1] للسلاح
            </div>
          )}

          {hud.nearbyKnockedTeammate && !revivingTarget && !hud.knocked && !hud.drivingVehicle && (
            <div className="absolute top-[60%] bg-[#0c1015]/92 border border-emerald-400/70 text-emerald-200 px-3.5 py-1.5 rounded-md text-xs font-extrabold flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-emerald-400" />
              <span>
                اضغط <span className="font-mono-num text-amber-400 mx-1">[F]</span> لإنعاش {hud.nearbyKnockedTeammate.name}
              </span>
            </div>
          )}

          {!hud.nearbyKnockedTeammate && hud.nearbyRecallTower && !hud.knocked && !hud.drivingVehicle && (
            <div className="absolute top-[60%] bg-[#0c1015]/92 border border-cyan-400/70 text-cyan-200 px-3.5 py-1.5 rounded-md text-xs font-extrabold flex items-center gap-2">
              <Radio className="w-4 h-4 text-cyan-400" />
              <span>
                اضغط <span className="font-mono-num text-amber-400 mx-1">[F]</span> لتشغيل {hud.nearbyRecallTower.nameAr}
              </span>
            </div>
          )}

          {!hud.nearbyKnockedTeammate && !hud.nearbyRecallTower && hud.nearbyLoot && !hud.knocked && !hud.drivingVehicle && (
            <div className="absolute top-[61%] bg-[#0c1015]/90 border border-amber-400/60 text-white px-3.5 py-1.5 rounded-md text-xs font-semibold">
              اضغط <span className="font-mono-num text-amber-400 mx-1">[F]</span> لالتقاط {getLootLabelAr(hud.nearbyLoot.kind)}
            </div>
          )}

          {hud.nearbyVehicle && !hud.knocked && !hud.drivingVehicle && (
            <div className="absolute top-[68%] bg-[#0c1015]/90 border border-cyan-400/60 text-cyan-200 px-3.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-2">
              <Car className="w-3.5 h-3.5 text-cyan-300" />
              <span>
                اضغط <span className="font-mono-num text-amber-400 mx-1">[G]</span> لركوب{' '}
                {VEHICLE_SPECS[hud.nearbyVehicle.kind].nameAr}
              </span>
            </div>
          )}

          {hud.pickupToast && (
            <div className="absolute top-[22%] bg-[#0c1015]/88 border border-emerald-400/50 text-emerald-300 px-3.5 py-1 rounded text-xs font-semibold">
              + {hud.pickupToast}
            </div>
          )}

          {vehicleAlert && (
            <div
              className={`absolute top-[28%] border px-4 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-2 shadow-lg ${
                vehicleAlert.severity === 'danger'
                  ? 'bg-rose-950/92 border-rose-400 text-rose-200'
                  : 'bg-amber-950/92 border-amber-400 text-amber-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>{vehicleAlert.message}</span>
            </div>
          )}

          {missionToast && (
            <div className="absolute top-[6%] bg-[#0c1015]/94 border border-amber-400/70 text-amber-300 px-4 py-1.5 rounded-md text-xs font-bold shadow-lg">
              {missionToast}
            </div>
          )}

          {hud.outsideZone && (
            <div className="absolute top-[14%] bg-blue-950/90 border border-blue-400/60 text-blue-200 px-4 py-1 rounded text-xs font-bold">
              تحذير: أنت خارج الزون الآمن! تحرك نحو الدائرة البيضاء
            </div>
          )}

          {!hud.pointerLocked && !effectiveIsMobile && (
            <div className="absolute top-[10%] bg-[#0c1015]/85 border border-white/15 text-slate-300 px-3 py-1 rounded text-[11px]">
              انقر داخل ساحة المعركة لقفل الماوس والتصويب الحر · زر الهروب للإيقاف
            </div>
          )}
        </div>
      )}

      {/* Global Cheer & Recall Notifications */}
      {cheerToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 bg-[#0c1015]/95 border border-amber-400/70 text-amber-200 px-4 py-1.5 rounded-lg text-xs font-extrabold shadow-xl z-30">
          {cheerToast}
        </div>
      )}
      {recallNotice && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 bg-cyan-950/95 border border-cyan-400/70 text-cyan-200 px-4 py-1.5 rounded-lg text-xs font-extrabold shadow-xl z-30">
          {recallNotice}
        </div>
      )}

      {/* Mini Team Quick Chat Log + Quick Chat Trigger */}
      {phase === 'playing' && !paused && (
        <div className="fixed left-3 sm:left-4 bottom-[14.5rem] sm:bottom-24 z-20 flex flex-col items-start gap-1.5 max-w-[235px] sm:max-w-[295px] pointer-events-none">
          {quickChatFeed.length > 0 && (
            <div className="w-full space-y-1">
              {quickChatFeed.slice(0, 4).map((msg) => {
                const badgeBorder =
                  msg.category === 'alert'
                    ? 'border-rose-400/60'
                    : msg.category === 'supply'
                    ? 'border-amber-400/60'
                    : msg.category === 'social'
                    ? 'border-violet-400/60'
                    : 'border-cyan-400/60';
                const textColor =
                  msg.category === 'alert'
                    ? 'text-rose-200'
                    : msg.category === 'supply'
                    ? 'text-amber-200'
                    : msg.category === 'social'
                    ? 'text-violet-200'
                    : 'text-cyan-200';
                return (
                  <div
                    key={msg.id}
                    className={`bg-[#0c1015]/88 border ${badgeBorder} rounded-lg px-2.5 py-1.5 flex items-center gap-2 shadow-lg backdrop-blur-sm`}
                  >
                    <AvatarBadge
                      avatarId={msg.avatarId}
                      customAvatarData={msg.customAvatarData}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1 text-right">
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span
                          className={`font-bold truncate ${
                            msg.senderId === localId ? 'text-amber-300' : 'text-cyan-300'
                          }`}
                        >
                          {msg.senderName}
                        </span>
                        <Radio className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                      </div>
                      <div className={`text-[11px] font-extrabold leading-snug ${textColor}`}>
                        {msg.textAr}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!effectiveIsMobile && hud.alive && (
            <button
              type="button"
              onClick={onOpenQuickChat}
              className="pointer-events-auto flex items-center gap-1.5 bg-[#0c1015]/84 hover:bg-[#141b24] border border-cyan-400/35 rounded-lg px-2.5 py-1 text-[11px] font-bold text-cyan-200 shadow cursor-pointer"
              title="فتح عجلة التواصل السريع"
            >
              <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
              <span>تواصل [B / Y]</span>
            </button>
          )}
        </div>
      )}

      {/* Bottom Center: Vehicle Driving Bar + Health, Armor Plates, Throwables & Weapon Ammo */}
      <div className="flex flex-col items-center gap-2">
        {hud.drivingVehicle && drivingSpec && (
          <div className="bg-[#0c1015]/90 border border-cyan-400/40 rounded-lg px-4 py-1.5 flex flex-wrap items-center justify-center gap-4 text-xs shadow-lg">
            <div className="flex items-center gap-1.5 text-cyan-300 font-bold">
              <Car className="w-4 h-4" />
              <span>{drivingSpec.nameAr}</span>
            </div>
            <div className="font-mono-num font-bold text-amber-400">
              {drivingSpeedKmh} كم/س
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-slate-400">المتانة</span>
              <div className="w-20 h-1.5 bg-white/10 rounded-sm overflow-hidden">
                <div
                  className={`h-full ${drivingHpPct < 30 ? 'bg-rose-500' : 'bg-cyan-400'}`}
                  style={{ width: `${drivingHpPct}%` }}
                />
              </div>
            </div>
            {hud.drivingVehicle.tiresFlat && (
              <span className="text-[11px] font-bold text-amber-300">إطارات مثقوبة!</span>
            )}
            {hud.drivingVehicle.burningAt && (
              <span className="text-[11px] font-extrabold text-rose-400 animate-pulse">تحترق — اخرج فوراً!</span>
            )}
            <span className="text-[11px] text-slate-300">
              اضغط <span className="font-mono-num text-amber-400">[G]</span> للنزول
            </span>
          </div>
        )}

        <div className="pointer-events-auto bg-[#0c1015]/90 border border-white/15 rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2.5 flex flex-wrap items-center justify-center gap-2 sm:gap-4 shadow-xl">
          {/* HP & Armor Bars */}
          <div className="flex flex-col gap-1 sm:gap-1.5 w-32 sm:w-44">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Shield className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <div className="flex-1 h-2 bg-white/10 rounded-sm overflow-hidden">
                <div className="h-full bg-indigo-400 transition-all duration-100" style={{ width: `${armorPct}%` }} />
              </div>
              <span className="font-mono-num text-[11px] text-indigo-300 w-7 sm:w-9 text-left">{hud.armor}</span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <Heart className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div className="flex-1 h-2.5 bg-white/10 rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${hud.hp < 30 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                  style={{ width: `${hud.hp}%` }}
                />
              </div>
              <span className="font-mono-num text-xs font-bold text-white w-7 sm:w-9 text-left">{hud.hp}</span>
            </div>
          </div>

          <div className="h-9 w-[1px] bg-white/12 hidden sm:block" />

          {/* Medkits & Armor Plates (clickable for touch devices) */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onUseMedkit}
              className="flex flex-col items-center px-1.5 py-0.5 rounded hover:bg-white/8 active:bg-white/15 cursor-pointer"
              title="استخدام حقيبة إسعاف"
            >
              <span className="text-[10px] text-slate-400">{effectiveIsMobile ? 'إسعاف' : '[H] إسعاف'}</span>
              <span className="font-mono-num text-xs sm:text-sm font-bold text-emerald-400">×{hud.medkits}</span>
            </button>
            <button
              type="button"
              onClick={onEquipArmorPlate}
              className="flex flex-col items-center px-1.5 py-0.5 rounded hover:bg-white/8 active:bg-white/15 cursor-pointer"
              title="تركيب لوح درع"
            >
              <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                <ShieldPlus className="w-3 h-3 text-indigo-400" />
                {effectiveIsMobile ? 'دروع' : '[T] دروع'}
              </span>
              <span className="font-mono-num text-xs sm:text-sm font-bold text-indigo-300">×{hud.armorPlates}</span>
            </button>
          </div>

          <div className="h-9 w-[1px] bg-white/12 hidden sm:block" />

          {/* Throwables Slots [3] Frag, [4] Smoke, [5] Molotov (clickable for touch devices) */}
          <div className="flex items-center gap-1 sm:gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => onSelectSlot(hud.activeSlot === 'grenade' ? 'weapon' : 'grenade')}
              className={`px-1.5 sm:px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
                hud.activeSlot === 'grenade'
                  ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                  : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Bomb className="w-3.5 h-3.5 text-rose-400" />
              <span className="font-mono-num font-bold">
                {effectiveIsMobile ? `×${hud.grenades}` : `[3] ×${hud.grenades}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSlot(hud.activeSlot === 'smoke' ? 'weapon' : 'smoke')}
              className={`px-1.5 sm:px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
                hud.activeSlot === 'smoke'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <CloudFog className="w-3.5 h-3.5 text-cyan-300" />
              <span className="font-mono-num font-bold">
                {effectiveIsMobile ? `×${hud.smokes}` : `[4] ×${hud.smokes}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSlot(hud.activeSlot === 'molotov' ? 'weapon' : 'molotov')}
              className={`px-1.5 sm:px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
                hud.activeSlot === 'molotov'
                  ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                  : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span className="font-mono-num font-bold">
                {effectiveIsMobile ? `×${hud.molotovs}` : `[5] ×${hud.molotovs}`}
              </span>
            </button>
          </div>

          <div className="h-9 w-[1px] bg-white/12 hidden sm:block" />

          {/* Active Weapon & Multi-Zoom Scope */}
          <button
            type="button"
            onClick={() => onSelectSlot('weapon')}
            className="flex items-center gap-2 sm:gap-3 min-w-[115px] sm:min-w-[165px] text-right cursor-pointer"
          >
            <Crosshair className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-xs sm:text-sm font-bold ${hud.activeSlot === 'weapon' ? 'text-white' : 'text-slate-400'}`}>
                  {activeWeapon.nameAr}
                </span>
                {hud.scopeZoomX > 1 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[10px] font-bold text-amber-300 font-mono-num">
                    {hud.scopeZoomX}x
                  </span>
                )}
                {hud.reserveWeaponId && (
                  <span className="hidden sm:inline text-[10px] text-slate-400">
                    [1/2] {WEAPONS[hud.reserveWeaponId]?.nameAr}
                  </span>
                )}
              </div>
              <div className="font-mono-num text-xs sm:text-sm font-bold text-amber-400">
                {hud.reloading ? (
                  <span className="text-xs text-slate-200">جاري التعبئة...</span>
                ) : (
                  <>
                    {hud.magAmmo}{' '}
                    <span className="text-xs text-slate-400">/ {hud.reserveAmmo[hud.weaponId] ?? 0}</span>
                  </>
                )}
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Pause / Full-Squad-Wiped Eliminated Modal (Never blocks Spectate Mode unless paused!) */}
      {(paused || (!hud.alive && !effectiveRespawnEnabled && phase === 'playing' && !hud.spectatingPlayer)) && (
        <div className="pointer-events-auto fixed inset-0 z-30 bg-black/72 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0e1319] border border-white/15 rounded-xl p-5 sm:p-6 max-w-lg w-full text-center space-y-4 shadow-2xl my-auto">
            {!hud.alive ? (
              <>
                <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/15 border border-rose-400/50 flex items-center justify-center">
                  <Skull className="w-6 h-6 text-rose-400" />
                </div>
                <h2 className="text-xl font-extrabold text-white">تم إقصاؤك</h2>
                <p className="text-xs text-slate-300">
                  {hud.spectatingPlayer
                    ? 'زميلك لا يزال في المعركة ويمكنه استدعاؤك عبر برج الإحياء!'
                    : 'تم إقصاء فرقتك في هذه الجولة — يمكنك بدء معركة جديدة أو العودة إلى اللوبي.'}
                </p>
              </>
            ) : (
              <>
                <div className="mx-auto w-12 h-12 rounded-full bg-white/8 border border-white/20 flex items-center justify-center">
                  <Pause className="w-6 h-6 text-amber-400" />
                </div>
                <h2 className="text-xl font-extrabold text-white">إيقاف مؤقت وإعدادات سريعة</h2>
              </>
            )}

            <div className="grid grid-cols-3 gap-2 bg-white/5 rounded-lg p-3 text-xs">
              <div>
                <div className="text-slate-400">الإقصاءات</div>
                <div className="font-mono-num text-base font-bold text-amber-400">{hud.kills}</div>
              </div>
              <div>
                <div className="text-slate-400">الضرر</div>
                <div className="font-mono-num text-base font-bold text-white">{hud.damageDealt}</div>
              </div>
              <div>
                <div className="text-slate-400">{effectiveRespawnEnabled ? 'مرات السقوط' : 'المتبقي'}</div>
                <div className="font-mono-num text-base font-bold text-emerald-400">
                  {effectiveRespawnEnabled ? hud.deaths : hud.aliveCount}
                </div>
              </div>
            </div>

            {paused && (
              <div className="space-y-2.5 text-right">
                <div className="bg-white/5 border border-white/10 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={onToggleMusic}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-bold border cursor-pointer ${
                      musicEnabled && !muted
                        ? 'bg-amber-500/18 border-amber-400/50 text-amber-200'
                        : 'bg-white/6 border-white/15 text-slate-300'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5 text-amber-400" />
                    <span>{musicEnabled ? 'موسيقى الحرب: شغّالة' : 'موسيقى الحرب: مقفولة'}</span>
                  </button>
                  <div className="flex items-center gap-2 text-slate-300">
                    <span>صوت الموسيقى:</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={musicEnabled ? musicVolume : 0}
                      onChange={(e) => onMusicVolumeChange(Number(e.target.value))}
                      className="accent-amber-500 cursor-pointer w-24"
                    />
                    <span className="font-mono-num text-amber-400 w-8 text-left">
                      {musicEnabled ? `${Math.round(musicVolume * 100)}%` : '0%'}
                    </span>
                  </div>
                </div>

                {/* Device Mode + Sensitivity + FOV Quick Switcher */}
                <div className="bg-white/5 border border-white/10 rounded-lg px-3.5 py-2.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-300 font-bold">وضع التحكم:</span>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'تلقائي' },
                          { id: 'pc', label: 'كمبيوتر', icon: Monitor },
                          { id: 'mobile', label: 'تليفون', icon: Smartphone },
                        ] as { id: DeviceControlMode; label: string; icon?: typeof Monitor }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateControlSettings({ deviceMode: opt.id })}
                          className={`px-2.5 py-1 rounded border font-bold flex items-center gap-1 cursor-pointer ${
                            controlSettings.deviceMode === opt.id
                              ? 'bg-amber-500 text-slate-950 border-amber-300'
                              : 'bg-white/5 text-slate-300 border-white/10'
                          }`}
                        >
                          {opt.icon && <opt.icon className="w-3 h-3" />}
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {effectiveIsMobile ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-300">حساسية اللمس:</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.5}
                            max={2.2}
                            step={0.1}
                            value={controlSettings.touchSensitivity}
                            onChange={(e) => onUpdateControlSettings({ touchSensitivity: Number(e.target.value) })}
                            className="accent-cyan-400 cursor-pointer w-28"
                          />
                          <span className="font-mono-num text-cyan-300 w-9 text-left">
                            {controlSettings.touchSensitivity.toFixed(1)}×
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-300">حجم عصا الحركة:</span>
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { id: 'small', label: 'صغير' },
                              { id: 'medium', label: 'متوسط' },
                              { id: 'large', label: 'كبير' },
                            ] as { id: JoystickSize; label: string }[]
                          ).map((sz) => (
                            <button
                              key={sz.id}
                              type="button"
                              onClick={() => onUpdateControlSettings({ joystickSize: sz.id })}
                              className={`px-2 py-0.5 rounded border text-[11px] font-bold cursor-pointer ${
                                controlSettings.joystickSize === sz.id
                                  ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                                  : 'bg-white/5 text-slate-300 border-white/10'
                              }`}
                            >
                              {sz.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-300">حساسية الماوس (Windows):</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.001}
                            max={0.005}
                            step={0.0002}
                            value={sensitivity}
                            onChange={(e) => onSensitivityChange(Number(e.target.value))}
                            className="accent-amber-500 cursor-pointer w-28"
                          />
                          <span className="font-mono-num text-amber-400 w-9 text-left">
                            {(sensitivity * 1000).toFixed(1)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-300">مجال الرؤية (FOV):</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={55}
                            max={85}
                            step={1}
                            value={fov}
                            onChange={(e) => onFovChange(Number(e.target.value))}
                            className="accent-amber-500 cursor-pointer w-28"
                          />
                          <span className="font-mono-num text-amber-400 w-9 text-left">{fov}°</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {paused && phase === 'playing' && (
                <button
                  type="button"
                  onClick={onResume}
                  className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg cursor-pointer"
                >
                  {hud.alive ? 'متابعة القتال' : 'متابعة المشاهدة'}
                </button>
              )}

              {!hud.alive && !effectiveRespawnEnabled && (
                <>
                  <button
                    type="button"
                    onClick={onRestartMatch}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>العب مجدداً بنفس الفريق</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNewMatchRoom}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>مباراة جديدة (غرفة جديدة)</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onReturnLobby}
                className="px-4 py-2 text-xs font-semibold bg-white/10 hover:bg-white/18 text-white rounded-lg cursor-pointer"
              >
                العودة إلى اللوبي
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
