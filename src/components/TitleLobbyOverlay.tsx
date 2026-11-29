import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Crosshair,
  DoorOpen,
  Edit3,
  Gamepad2,
  Globe,
  LogOut,
  Monitor,
  Music,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sliders,
  Smartphone,
  Target,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BrFormat,
  ControlSettings,
  CustomRoomRule,
  DeviceControlMode,
  JoystickSize,
  LeaderboardEntry,
  MODE_CONFIGS,
  MatchMode,
  OUTFITS,
  PublicRoomSummary,
  RoomStatePayload,
  TEAM_COLORS,
} from '../shared/gameTypes';
import { ANIMAL_AVATARS, DEFAULT_AVATAR_ID } from '../shared/avatars';
import { FriendEntry, RoomInviteEntry } from '../shared/playerId';
import {
  PlayerProgressionState,
  formatMissionProgress,
  getDailyMissionsForDate,
  getNextResetCountdownAr,
  getRankInfo,
} from '../game/missions';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { useFriends } from '../contexts/FriendsContext';
import { AvatarBadge } from './AvatarBadge';
import { compressAvatarFile } from './AuthGateModal';
import { FriendsTab } from './FriendsTab';
import { GlobalLeaderboard } from './GlobalLeaderboard';
import { PWAInstallButton } from './PWAInstallButton';
import { PreviewGearState, ShopAndLockerTab } from './ShopAndLockerTab';

import stageTdmImg from '../assets/images/stage_tdm_arena_1795816265730.jpg';
import stageQuadImg from '../assets/images/stage_quad_squad_1795816265269.jpg';
import stageDuelImg from '../assets/images/stage_duel_1v1_1795816264750.jpg';
import stageBrClassicImg from '../assets/images/stage_br_classic_1795816265192.jpg';
import stageBr100Img from '../assets/images/stage_br_100_island_1795816265201.jpg';
import stageCustomRoomImg from '../assets/images/stage_custom_room_1795877912165.jpg';

interface TitleLobbyOverlayProps {
  playerName: string;
  onNameChange: (name: string) => void;
  previewGear: PreviewGearState;
  onPreviewGear: (patch: Partial<PreviewGearState>) => void;
  onResetPreview: () => void;
  onPreviewGearChanged: () => void;
  onShopNotify: (msg: string) => void;
  progression: PlayerProgressionState;
  onClaimMission: (missionId: string) => void;
  claimToast: string | null;
  roomInput: string;
  onRoomInputChange: (code: string) => void;
  onJoinRoom: (code: string, overrideMode?: MatchMode) => void;
  roomState: RoomStatePayload | null;
  publicRooms: PublicRoomSummary[];
  onRefreshRooms: () => void;
  localId: string;
  localTeamId: number;
  onChangeTeam: (teamId: number) => void;
  onToggleReady: () => void;
  onChangeMode: (mode: MatchMode, brFormat?: BrFormat, customRule?: CustomRoomRule) => void;
  onStartMatch: () => void;
  muted: boolean;
  onToggleMute: () => void;
  musicEnabled: boolean;
  onToggleMusic: () => void;
  musicVolume: number;
  onMusicVolumeChange: (val: number) => void;
  sensitivity: number;
  onSensitivityChange: (val: number) => void;
  fov: number;
  onFovChange: (val: number) => void;
  controlSettings: ControlSettings;
  effectiveIsMobile: boolean;
  onUpdateControlSettings: (patch: Partial<ControlSettings>) => void;
  wsConnected: boolean;
  offlineMode: boolean;
  leaderboardEntries: LeaderboardEntry[];
  leaderboardLoading: boolean;
  leaderboardError: string | null;
  onRefreshLeaderboard: () => void;
}

type DockTab = 'stages' | 'friends' | 'shop' | 'missions' | 'leaderboard' | 'squad' | 'settings';

const STAGE_ORDER: MatchMode[] = ['tdm', 'quad_squad', 'duel_1v1', 'br_classic', 'br_100', 'custom_room'];

const STAGE_IMAGES: Record<MatchMode, string> = {
  tdm: stageTdmImg,
  quad_squad: stageQuadImg,
  duel_1v1: stageDuelImg,
  br_classic: stageBrClassicImg,
  br_100: stageBr100Img,
  custom_room: stageCustomRoomImg,
};

const MissionResetCountdown: React.FC = () => {
  const [countdown, setCountdown] = useState(() => getNextResetCountdownAr());
  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getNextResetCountdownAr());
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return <span>التجديد خلال {countdown}</span>;
};

export const TitleLobbyOverlay: React.FC<TitleLobbyOverlayProps> = ({
  playerName,
  onNameChange,
  previewGear,
  onPreviewGear,
  onResetPreview,
  onPreviewGearChanged,
  onShopNotify,
  progression,
  onClaimMission,
  claimToast,
  roomInput,
  onRoomInputChange,
  onJoinRoom,
  roomState,
  publicRooms,
  onRefreshRooms,
  localId,
  localTeamId,
  onChangeTeam,
  onToggleReady,
  onChangeMode,
  onStartMatch,
  muted,
  onToggleMute,
  musicEnabled,
  onToggleMusic,
  musicVolume,
  onMusicVolumeChange,
  sensitivity,
  onSensitivityChange,
  fov,
  onFovChange,
  controlSettings,
  effectiveIsMobile,
  onUpdateControlSettings,
  wsConnected,
  offlineMode,
  leaderboardEntries,
  leaderboardLoading,
  leaderboardError,
  onRefreshLeaderboard,
}) => {
  const { profile, logout, updateIdentity } = useFirebaseAuth();
  const {
    myPlayerId,
    friends,
    incomingRequests,
    incomingInvites,
    sendRoomInvite,
    respondToRoomInvite,
  } = useFriends();
  const [dockTab, setDockTab] = useState<DockTab>('stages');
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedPlayerId, setCopiedPlayerId] = useState(false);
  const [joinCodeDraft, setJoinCodeDraft] = useState('');

  // Inline Identity Editor Modal ("تعديل الاسم والصورة")
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState(playerName);
  const [editAvatarId, setEditAvatarId] = useState(profile?.avatarId || DEFAULT_AVATAR_ID);
  const [editCustomData, setEditCustomData] = useState(profile?.customAvatarData || '');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const switchDockTab = (next: DockTab) => {
    if (dockTab === 'shop' && next !== 'shop') {
      onResetPreview();
    }
    setDockTab(next);
  };

  const openIdentityEditor = () => {
    setEditName(profile?.playerName || playerName);
    setEditAvatarId(profile?.avatarId || DEFAULT_AVATAR_ID);
    setEditCustomData(profile?.customAvatarData || '');
    setEditError(null);
    setEditModalOpen(true);
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editName.trim();
    if (trimmed.length < 2) {
      setEditError('يرجى كتابة اسم من حرفين على الأقل.');
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await updateIdentity(trimmed, editAvatarId, editCustomData, true);
      onShopNotify(`تم تحديث هويتك: ${trimmed}`);
      setEditModalOpen(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'تعذر حفظ التعديل.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleEditAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditError(null);
    try {
      const compressed = await compressAvatarFile(file);
      setEditCustomData(compressed);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'تعذر تحميل الصورة.');
    } finally {
      e.target.value = '';
    }
  };

  const isHost = !roomState || roomState.hostId === localId || roomState.members.length <= 1;
  const activeMode: MatchMode = roomState?.mode || 'tdm';
  const activeBrFormat: BrFormat = roomState?.brFormat || 'squad4';
  const activeCustomRule: CustomRoomRule = roomState?.customRule || 'respawn';
  const activeModeCfg = MODE_CONFIGS[activeMode];
  const members = roomState?.members || [];
  const localMember = members.find((m) => m.id === localId);
  const readyCount = members.filter((m) => m.ready).length;
  const team1Members = members.filter((m) => m.teamId === 1).slice(0, 4);
  const team2Members = members.filter((m) => m.teamId === 2).slice(0, 4);
  const customMatchupLabel =
    members.length <= 1
      ? 'جاهز للدخول (أو بانتظار أصحابك)'
      : team1Members.length > 0 && team2Members.length > 0
      ? `${team1Members.length} ضد ${team2Members.length}`
      : `${members.length} في نفس الفريق · جاهز للدخول`;
  const totalXp = Math.max(progression.xp, profile?.xp ?? 0);
  const rank = getRankInfo(totalXp);

  const dailyMissions = useMemo(
    () => getDailyMissionsForDate(progression.dayKey),
    [progression.dayKey],
  );

  const claimableCount = dailyMissions.filter(
    (m) => (progression.progress[m.id] || 0) >= m.target && !progression.claimed[m.id],
  ).length;

  const extractRoomCode = (raw: string): string => {
    const trimmed = raw.trim();
    const match = trimmed.match(/[?&]room=([a-zA-Z0-9-]+)/);
    const extracted = match ? match[1] : trimmed;
    return extracted.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  };

  const submitDirectRoomJoin = (raw: string) => {
    const clean = extractRoomCode(raw);
    if (clean.length < 2) {
      onShopNotify('اكتب كود الغرفة الصحيح للدخول (مثال: SAHA-1).');
      return;
    }
    onRoomInputChange(clean);
    onJoinRoom(clean);
    setJoinCodeDraft('');
    onShopNotify(`تم الدخول إلى الغرفة: ${clean}`);
  };

  const copyRoomCode = () => {
    const code = roomState?.roomCode || roomInput || 'SAHA-1';
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInviteLink = () => {
    const code = roomState?.roomCode || roomInput || 'SAHA-1';
    const isFile =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'file:' || !window.location.origin || window.location.origin === 'null');
    const url = isFile ? code : `${window.location.origin}?room=${encodeURIComponent(code)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const copyMyPlayerId = () => {
    if (!myPlayerId) return;
    navigator.clipboard?.writeText(myPlayerId).catch(() => {});
    setCopiedPlayerId(true);
    setTimeout(() => setCopiedPlayerId(false), 1800);
  };

  const handleInviteFriendToPrivateRoom = async (friend: FriendEntry) => {
    const currentCode = roomState?.roomCode || roomInput || 'SAHA-1';
    let targetCode = currentCode;
    let targetMode: MatchMode = activeMode;
    if (currentCode === 'SAHA-1') {
      targetCode = `PRIV-${Math.floor(1000 + Math.random() * 9000)}`;
      targetMode = 'custom_room';
      onJoinRoom(targetCode, 'custom_room');
    }
    const res = await sendRoomInvite(friend, targetCode, targetMode);
    onShopNotify(res.message);
  };

  const handleAcceptRoomInvite = async (invite: RoomInviteEntry) => {
    await respondToRoomInvite(invite.id, 'accepted');
    onJoinRoom(invite.roomCode, invite.mode);
    onShopNotify(`تم الدخول إلى غرفة ${invite.fromName} الخاصة: ${invite.roomCode}`);
  };

  const friendsBadgeCount = incomingRequests.length + incomingInvites.length;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-5">
      {/* Top Row: Brand & Controls (Top-Right in RTL) + Name, Avatar & Level (Pinned Top-Left in RTL) */}
      <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
        <div className="pointer-events-auto flex flex-col items-start gap-2 min-w-0 max-w-md lg:max-w-lg">
          <div className="flex items-center gap-3 flex-wrap">
            <svg
              width="40"
              height="40"
              viewBox="0 0 42 42"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <polygon
                points="21,2 39,11 35,33 21,40 7,33 3,11"
                fill="#11161d"
                stroke="#f59e0b"
                strokeWidth="2"
              />
              <path d="M21 9L29 22H23.5L26 32L13 19H18.5L21 9Z" fill="#f59e0b" />
            </svg>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-none">
                الساحة
              </h1>
              <p className="text-xs font-bold text-amber-400 mt-1 flex items-center gap-2">
                <span>اللوبي · ساحة المعركة الملكية</span>
                {offlineMode ? (
                  <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[10px] text-cyan-200 font-extrabold">
                    وضع الأوفلاين (بوتات)
                  </span>
                ) : !wsConnected ? (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-[10px] text-amber-200 font-extrabold">
                    جاري الاتصال بالسيرفر...
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <p className="hidden md:block text-[11px] text-slate-200/90 bg-[#0b0e12]/82 px-3 py-1.5 rounded border border-white/10 leading-relaxed">
            التحرك: <span className="font-mono-num text-amber-300">WASD</span> · تزحلق أثناء الركض:{' '}
            <span className="font-mono-num text-cyan-300">C / Ctrl</span> · انحناء:{' '}
            <span className="font-mono-num text-amber-300">E / C</span> · سيارة:{' '}
            <span className="font-mono-num text-amber-300">G</span> · إنعاش/التقاط/برج:{' '}
            <span className="font-mono-num text-amber-300">F</span> · درع:{' '}
            <span className="font-mono-num text-amber-300">T</span> · تعبئة:{' '}
            <span className="font-mono-num text-amber-300">R</span> · أسلحة:{' '}
            <span className="font-mono-num text-amber-300">1/2</span> · قنابل:{' '}
            <span className="font-mono-num text-amber-300">3/4/5 / Q</span> · منظار:{' '}
            <span className="font-mono-num text-amber-300">Z</span> · تواصل:{' '}
            <span className="font-mono-num text-cyan-300">B / Y</span>
          </p>
        </div>

        {/* Pinned Top-Left Cluster: Player Name + Avatar + Coins + Level/Rank */}
        <div className="pointer-events-auto flex items-start gap-2 shrink-0">
          {profile && (
            <div className="bg-[#0c1015]/90 border border-amber-400/35 rounded-lg px-2.5 py-1.5 flex items-center gap-2 shadow-lg">
              <button
                type="button"
                onClick={openIdentityEditor}
                title="تعديل الاسم والصورة"
                className="flex items-center gap-2 text-right hover:bg-white/6 rounded-md px-1 py-0.5 transition-colors cursor-pointer"
              >
                <AvatarBadge
                  avatarId={profile.avatarId}
                  customAvatarData={profile.customAvatarData}
                  name={profile.playerName}
                  size="sm"
                />
                <div>
                  <div className="flex items-center gap-1 text-xs font-extrabold text-white leading-tight whitespace-nowrap">
                    <span>{profile.playerName}</span>
                    <Edit3 className="w-3 h-3 text-amber-400" />
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-bold text-amber-300 font-mono-num">
                    <Coins className="w-3 h-3 text-amber-400" />
                    <span>{profile.coins}</span>
                    <span className="text-[10px] text-slate-400 font-sans">عملة</span>
                  </div>
                </div>
              </button>

              {myPlayerId && (
                <>
                  <span className="text-white/15">|</span>
                  <button
                    type="button"
                    onClick={copyMyPlayerId}
                    title="نسخ معرف اللاعب الخاص بك"
                    className="flex items-center gap-1 px-2 py-1 rounded bg-white/6 hover:bg-amber-500/20 border border-white/10 text-[11px] font-mono-num font-bold text-amber-300 transition-colors cursor-pointer"
                  >
                    <span>{copiedPlayerId ? 'نُسخ!' : myPlayerId}</span>
                    {copiedPlayerId ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-slate-400" />
                    )}
                  </button>
                </>
              )}

              <span className="text-white/15">|</span>

              <button
                type="button"
                onClick={() => void logout()}
                title="تسجيل الخروج"
                className="p-1.5 rounded bg-white/6 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="bg-[#0c1015]/90 border border-white/15 rounded-lg px-3 py-1.5 min-w-[185px] shadow-lg">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-white whitespace-nowrap">
                <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{rank.titleAr}</span>
              </div>
              <span className="font-mono-num text-[11px] text-amber-400 font-bold whitespace-nowrap">
                المستوى {rank.level}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full bg-white/10 rounded-sm overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-200"
                style={{ width: `${rank.pct}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
              <span className="font-mono-num">
                {rank.currentLevelXp} / {rank.nextLevelXp}
              </span>
              <span className="font-mono-num text-slate-300">{totalXp} XP</span>
            </div>
          </div>
        </div>
      </div>

      {/* Reward / Purchase Toast */}
      {claimToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 bg-[#0c1015]/95 border border-emerald-400/60 text-emerald-300 px-4 py-2 rounded-lg text-xs font-bold shadow-xl z-20">
          {claimToast}
        </div>
      )}

      {/* Real-time Incoming Private Room Invite Banner */}
      {incomingInvites.length > 0 && (
        <div className="pointer-events-auto fixed top-28 left-1/2 -translate-x-1/2 z-30 w-[min(480px,92vw)] bg-[#0f1620]/96 border border-emerald-400/60 rounded-2xl p-3 shadow-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AvatarBadge
              avatarId={incomingInvites[0].fromAvatarId}
              name={incomingInvites[0].fromName}
              size="sm"
            />
            <div className="min-w-0">
              <div className="text-xs font-black text-white flex items-center gap-1.5">
                <DoorOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{incomingInvites[0].fromName} يدعوك لغرفته الخاصة</span>
              </div>
              <div className="text-[11px] text-slate-300 truncate mt-0.5">
                غرفة <span className="font-mono-num font-bold text-amber-300">{incomingInvites[0].roomCode}</span> ·{' '}
                {MODE_CONFIGS[incomingInvites[0].mode]?.shortAr || 'روم الأصدقاء'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleAcceptRoomInvite(incomingInvites[0])}
              className="px-3 py-1.5 text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              قبول ودخول
            </button>
            <button
              type="button"
              onClick={() => void respondToRoomInvite(incomingInvites[0].id, 'declined')}
              className="p-1.5 bg-white/8 hover:bg-rose-500/25 text-slate-300 hover:text-rose-200 rounded-lg transition-colors cursor-pointer"
              title="رفض"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Inline Name & Avatar Edit Modal */}
      {editModalOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveIdentity(e)}
            className="bg-[#0f141c] border border-amber-400/45 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-white">تعديل الاسم والصورة في الساحة</h2>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <AvatarBadge
                avatarId={editAvatarId}
                customAvatarData={editCustomData}
                name={editName || 'مقاتل'}
                size="lg"
              />
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={24}
                placeholder="اكتب اسمك الجديد..."
                className="flex-1 bg-white/8 border border-white/20 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-amber-300 font-bold">اختر صورة حيوان أو ارفع صورة:</span>
                <div className="flex items-center gap-1.5">
                  {editCustomData && (
                    <button
                      type="button"
                      onClick={() => setEditCustomData('')}
                      className="flex items-center gap-1 px-2 py-1 text-[11px] bg-rose-500/18 text-rose-300 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>إزالة</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 rounded cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>صورة خاصة</span>
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleEditAvatarFile(e)}
                    className="hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {ANIMAL_AVATARS.map((av) => {
                  const active = !editCustomData && editAvatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => {
                        setEditCustomData('');
                        setEditAvatarId(av.id);
                      }}
                      className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border cursor-pointer ${
                        active
                          ? 'bg-amber-500/18 border-amber-400 text-amber-200'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <AvatarBadge avatarId={av.id} size="sm" />
                      <span className="text-[10px] font-bold truncate w-full text-center">{av.nameAr}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {editError && <div className="text-xs text-rose-300 text-center">{editError}</div>}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="px-4 py-2 text-xs font-bold bg-white/8 hover:bg-white/14 text-slate-200 rounded-lg cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 text-xs font-extrabold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-lg cursor-pointer"
              >
                {savingEdit ? 'جاري الحفظ...' : 'حفظ الاسم والصورة'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Unified Collapsible Bottom Dock */}
      <div
        className={`pointer-events-auto fixed bottom-5 left-1/2 -translate-x-1/2 w-[min(1100px,96vw)] transition-transform duration-200 ${
          collapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center mb-1">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-200 bg-[#0c1015]/92 border border-white/15 rounded-t-md hover:text-amber-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{collapsed ? 'إظهار القائمة' : 'إخفاء القائمة'}</span>
          </button>
        </div>

        <div className="bg-[#0c1015]/92 border border-white/15 rounded-xl p-2.5 sm:p-3.5 shadow-2xl max-h-[68dvh] overflow-y-auto tactical-scroll">
          {/* Dock Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-white/10">
            <div className="flex items-center gap-1.5 overflow-x-auto tactical-scroll pb-0.5">
              <button
                type="button"
                onClick={() => switchDockTab('stages')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dockTab === 'stages'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>المراحل (6)</span>
              </button>

              <button
                type="button"
                onClick={() => switchDockTab('friends')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dockTab === 'friends'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>الأصدقاء ({friends.length})</span>
                {friendsBadgeCount > 0 && (
                  <span className="font-mono-num px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-500 text-slate-950 leading-none">
                    {friendsBadgeCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => switchDockTab('shop')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dockTab === 'shop'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>المتجر والخزانة (2075+)</span>
              </button>

              <button
                type="button"
                onClick={() => switchDockTab('missions')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dockTab === 'missions'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                <span>المهام اليومية</span>
                {claimableCount > 0 && (
                  <span className="font-mono-num px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-500 text-slate-950 leading-none">
                    {claimableCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => switchDockTab('leaderboard')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dockTab === 'leaderboard'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>لوحة الصدارة</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  switchDockTab('squad');
                  onRefreshRooms();
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dockTab === 'squad'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>العب مع أصحابك ({members.length || 1})</span>
              </button>

              <button
                type="button"
                onClick={() => switchDockTab('settings')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dockTab === 'settings'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>الإعدادات</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Direct Room Code Quick Join (Always visible in Lobby Dock) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitDirectRoomJoin(joinCodeDraft);
                }}
                className="flex items-center gap-1 bg-white/5 border border-white/15 rounded-lg p-1"
              >
                <input
                  type="text"
                  value={joinCodeDraft}
                  onChange={(e) => setJoinCodeDraft(e.target.value)}
                  placeholder="أدخل كود الروم..."
                  className="font-mono-num bg-transparent px-2 py-1 text-xs text-amber-300 placeholder:text-slate-400 focus:outline-none w-28 sm:w-32"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 text-[11px] font-extrabold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  دخول للروم
                </button>
              </form>

              <div className="hidden xl:flex items-center gap-1.5 text-xs text-slate-400">
                <span className="text-amber-400 font-semibold">{activeModeCfg.shortAr}</span>
                <span>·</span>
                <span className="font-mono-num text-slate-200 font-bold">
                  {roomState?.roomCode || roomInput}
                </span>
              </div>

              {members.length > 1 && (
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    localMember?.ready
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-white/8 border-white/20 text-slate-200 hover:bg-white/14'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{localMember?.ready ? 'موافق وجاهز' : 'موافقة على الدخول'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onResetPreview();
                  onStartMatch();
                }}
                className="flex items-center gap-2 px-5 py-2 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Crosshair className="w-4 h-4" />
                <span>
                  {members.length > 1
                    ? `ابدأ المعركة (${readyCount}/${members.length})`
                    : offlineMode
                    ? 'ابدأ المعركة (أوفلاين بوتات)'
                    : 'ابدأ المعركة'}
                </span>
              </button>
            </div>
          </div>

          {/* Tab 1: 6 Battle Stages */}
          {dockTab === 'stages' && (
            <div className="pt-3 space-y-2.5">
              {(activeMode === 'br_100' || activeMode === 'br_classic') && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs">
                  <span className="font-bold text-amber-300">نظام معركة البقاء:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() => onChangeMode(activeMode, 'squad4', activeCustomRule)}
                      className={`px-3 py-1 rounded font-bold transition-colors cursor-pointer ${
                        activeBrFormat === 'squad4'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-white/8 text-slate-300 hover:bg-white/14'
                      }`}
                    >
                      فرق من 4 لاعبين (4 ضد الجميع)
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() => onChangeMode(activeMode, 'solo', activeCustomRule)}
                      className={`px-3 py-1 rounded font-bold transition-colors cursor-pointer ${
                        activeBrFormat === 'solo'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-white/8 text-slate-300 hover:bg-white/14'
                      }`}
                    >
                      فردي (آخر ناجٍ يربح)
                    </button>
                  </div>
                </div>
              )}

              {/* Stage 6: Custom Friends Room (Open Teams + Instant Code Join) */}
              {activeMode === 'custom_room' && (
                <div className="bg-[#0e141d] border border-amber-400/45 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 font-extrabold text-amber-300">
                        روم الأصدقاء · {customMatchupLabel}
                      </span>
                      <span className="text-[11px] text-slate-300">
                        كود الروم الحالي:{' '}
                        <span className="font-mono-num font-bold text-white">
                          {roomState?.roomCode || roomInput}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={copyRoomCode}
                        className="flex items-center gap-1 px-2 py-1 text-[11px] font-bold bg-white/8 hover:bg-white/15 text-cyan-200 border border-white/15 rounded cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedCode ? 'نُسخ الكود!' : 'نسخ الكود'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={copyInviteLink}
                        className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-amber-500/18 hover:bg-amber-500/28 text-amber-200 border border-amber-400/40 rounded cursor-pointer"
                      >
                        {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copied ? 'تم النسخ!' : 'نسخ رابط الغرفة'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400">نظام اللعب:</span>
                      <button
                        type="button"
                        disabled={!isHost}
                        onClick={() => onChangeMode('custom_room', activeBrFormat, 'respawn')}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          activeCustomRule === 'respawn'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-white/8 text-slate-300 hover:bg-white/14'
                        }`}
                      >
                        نقاط وعودة (5 دقائق)
                      </button>
                      <button
                        type="button"
                        disabled={!isHost}
                        onClick={() => onChangeMode('custom_room', activeBrFormat, 'elimination')}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          activeCustomRule === 'elimination'
                            ? 'bg-rose-500 text-white'
                            : 'bg-white/8 text-slate-300 hover:bg-white/14'
                        }`}
                      >
                        إقصاء جولة واحدة
                      </button>
                    </div>
                  </div>

                  {/* Direct Friend Code / Invite Link Entry inside Stage 6 */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitDirectRoomJoin(joinCodeDraft);
                    }}
                    className="flex flex-wrap items-center gap-2 bg-white/4 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-[11px] font-bold text-cyan-300">لديك كود غرفة من صديقك؟</span>
                    <input
                      type="text"
                      value={joinCodeDraft}
                      onChange={(e) => setJoinCodeDraft(e.target.value)}
                      placeholder="اكتب كود الروم أو الصق الرابط هنا..."
                      className="font-mono-num flex-1 min-w-[160px] bg-white/8 border border-white/15 rounded px-2.5 py-1 text-xs text-amber-300 placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1 text-[11px] font-extrabold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded cursor-pointer whitespace-nowrap"
                    >
                      ادخل للروم على طول
                    </button>
                  </form>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Team 1 (Right in RTL) — Open slots up to 4 */}
                    <div className="bg-cyan-500/8 border border-cyan-400/35 rounded-lg p-2.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-cyan-300 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400" />
                          الفريق الأول (اليمين)
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-300">
                          {team1Members.length} لاعبين
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {Array.from({ length: Math.min(4, Math.max(2, team1Members.length + 1)) }).map((_, slotIdx) => {
                          const occupant = team1Members[slotIdx];
                          if (occupant) {
                            return (
                              <div
                                key={occupant.id}
                                className={`flex items-center gap-2 p-2 rounded-lg border ${
                                  occupant.id === localId
                                    ? 'bg-cyan-500/18 border-cyan-400'
                                    : 'bg-white/6 border-white/12'
                                }`}
                              >
                                <AvatarBadge
                                  avatarId={occupant.avatarId}
                                  customAvatarData={occupant.customAvatarData}
                                  name={occupant.name}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <div className="text-[11px] font-bold text-white truncate">
                                    {occupant.name} {occupant.id === localId ? '(أنت)' : ''}
                                  </div>
                                  <div className="text-[10px] text-emerald-300">
                                    {occupant.ready ? 'جاهز' : 'في الفريق'}
                                  </div>
                                </div>
                              </div>
                            );
                          }
                          const alreadyOnTeam1 = localMember?.teamId === 1 || (!localMember && localTeamId === 1);
                          return (
                            <button
                              key={`t1_open_${slotIdx}`}
                              type="button"
                              onClick={() => (alreadyOnTeam1 ? copyInviteLink() : onChangeTeam(1))}
                              className="flex items-center justify-center gap-1.5 p-2 rounded-lg border border-dashed border-cyan-400/55 bg-cyan-500/10 hover:bg-cyan-500/22 text-cyan-200 text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>{alreadyOnTeam1 ? 'مفتوح لصديق' : 'انضم هنا'}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Team 2 (Left in RTL) — Open slots up to 4 */}
                    <div className="bg-rose-500/8 border border-rose-400/35 rounded-lg p-2.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-rose-300 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                          الفريق الثاني (اليسار)
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-300">
                          {team2Members.length} لاعبين
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {Array.from({ length: Math.min(4, Math.max(2, team2Members.length + 1)) }).map((_, slotIdx) => {
                          const occupant = team2Members[slotIdx];
                          if (occupant) {
                            return (
                              <div
                                key={occupant.id}
                                className={`flex items-center gap-2 p-2 rounded-lg border ${
                                  occupant.id === localId
                                    ? 'bg-rose-500/18 border-rose-400'
                                    : 'bg-white/6 border-white/12'
                                }`}
                              >
                                <AvatarBadge
                                  avatarId={occupant.avatarId}
                                  customAvatarData={occupant.customAvatarData}
                                  name={occupant.name}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <div className="text-[11px] font-bold text-white truncate">
                                    {occupant.name} {occupant.id === localId ? '(أنت)' : ''}
                                  </div>
                                  <div className="text-[10px] text-emerald-300">
                                    {occupant.ready ? 'جاهز' : 'في الفريق'}
                                  </div>
                                </div>
                              </div>
                            );
                          }
                          const alreadyOnTeam2 = localMember?.teamId === 2 || (!localMember && localTeamId === 2);
                          return (
                            <button
                              key={`t2_open_${slotIdx}`}
                              type="button"
                              onClick={() => (alreadyOnTeam2 ? copyInviteLink() : onChangeTeam(2))}
                              className="flex items-center justify-center gap-1.5 p-2 rounded-lg border border-dashed border-rose-400/55 bg-rose-500/10 hover:bg-rose-500/22 text-rose-200 text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>{alreadyOnTeam2 ? 'مفتوح لصديق' : 'انضم هنا'}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
                {STAGE_ORDER.map((modeId) => {
                  const cfg = MODE_CONFIGS[modeId];
                  const selected = activeMode === modeId;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onChangeMode(modeId, activeBrFormat, activeCustomRule)}
                      className={`flex flex-col justify-between overflow-hidden rounded-lg border text-right transition-colors ${
                        selected
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/8'
                      } ${!isHost ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <div>
                        <div className="relative h-20 w-full overflow-hidden bg-slate-900">
                          <img
                            src={STAGE_IMAGES[modeId]}
                            alt={cfg.nameAr}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0c1015] via-transparent to-black/35" />
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#0c1015]/85 border border-white/15 text-[10px] font-bold text-amber-300">
                            المرحلة {cfg.stageNum}
                          </span>
                          {selected && (
                            <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>

                        <div className="p-2.5 pb-1.5">
                          <div className="text-xs font-extrabold text-white truncate">{cfg.shortAr}</div>
                          <p className="text-[10px] text-slate-400 mt-0.5 leading-snug line-clamp-2">
                            {cfg.descAr}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] px-2.5 py-1.5 border-t border-white/8 bg-black/20">
                        <span className={cfg.respawnEnabled ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                          {modeId === 'custom_room'
                            ? activeCustomRule === 'respawn'
                              ? 'عودة 5 د'
                              : 'إقصاء مباشر'
                            : cfg.respawnEnabled
                            ? 'عودة فورية'
                            : 'إقصاء نهائي'}
                        </span>
                        <span className="font-mono-num text-slate-300">
                          {cfg.maxCombatants} مقاتل
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab 2: Friends List & Private Room Invites */}
          {dockTab === 'friends' && (
            <FriendsTab
              currentRoomCode={roomState?.roomCode || roomInput || 'SAHA-1'}
              currentMode={activeMode}
              onInviteFriendToPrivateRoom={handleInviteFriendToPrivateRoom}
              onAcceptRoomInvite={handleAcceptRoomInvite}
            />
          )}

          {/* Tab 3: Store & Locker */}
          {dockTab === 'shop' && (
            <ShopAndLockerTab
              previewGear={previewGear}
              onPreviewGear={onPreviewGear}
              onResetPreview={onResetPreview}
              onPreviewGearChanged={onPreviewGearChanged}
              onNotify={onShopNotify}
            />
          )}

          {/* Tab 3: Daily Missions */}
          {dockTab === 'missions' && (
            <div className="pt-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>6 مهام يومية متجددة تلقائياً كل يوم لجمع الخبرة وفتح الأطقم الحصرية</span>
                <div className="flex items-center gap-2 font-mono-num text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <MissionResetCountdown />
                  <span className="text-white/20">|</span>
                  <span>{progression.dayKey}</span>
                </div>
              </div>

              <div className="flex items-stretch gap-2.5 overflow-x-auto tactical-scroll pb-1">
                {dailyMissions.map((mission) => {
                  const val = progression.progress[mission.id] || 0;
                  const done = val >= mission.target;
                  const claimed = Boolean(progression.claimed[mission.id]);
                  const pct = Math.min(100, Math.round((val / mission.target) * 100));
                  const cosmetic = mission.cosmeticRewardId
                    ? OUTFITS.find((o) => o.id === mission.cosmeticRewardId)
                    : null;

                  return (
                    <div
                      key={mission.id}
                      className={`flex flex-col justify-between gap-2 p-2.5 rounded-lg border shrink-0 w-[215px] ${
                        claimed
                          ? 'bg-white/3 border-white/10 opacity-70'
                          : done
                          ? 'bg-emerald-500/10 border-emerald-400/50'
                          : 'bg-white/5 border-white/10'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate">{mission.titleAr}</span>
                          <span className="font-mono-num text-[11px] font-bold text-amber-400 shrink-0">
                            +{mission.xpReward} خبرة
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {mission.descAr}
                        </p>
                        {cosmetic && (
                          <div className="mt-1 text-[11px] font-semibold text-cyan-300">
                            جائزة خاصة: {cosmetic.nameAr}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono-num text-slate-300">
                            {formatMissionProgress(mission, val)}
                          </span>
                          <span className="font-mono-num text-slate-400">{pct}%</span>
                        </div>
                        <div className="h-1.5 bg-white/10 rounded-sm overflow-hidden">
                          <div
                            className={`h-full transition-all duration-200 ${
                              done ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        {claimed ? (
                          <div className="text-[11px] font-semibold text-emerald-400 text-center py-1">
                            تم استلام المكافأة
                          </div>
                        ) : done ? (
                          <button
                            type="button"
                            onClick={() => onClaimMission(mission.id)}
                            className="w-full py-1 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded transition-colors cursor-pointer"
                          >
                            استلام المكافأة
                          </button>
                        ) : (
                          <div className="text-[11px] text-slate-500 text-center py-1">
                            قيد التنفيذ
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab 4: Global Leaderboard */}
          {dockTab === 'leaderboard' && (
            <GlobalLeaderboard
              entries={leaderboardEntries}
              loading={leaderboardLoading}
              error={leaderboardError}
              currentPlayerName={playerName}
              onRefresh={onRefreshLeaderboard}
            />
          )}

          {/* Tab 5: Social Squads & Consent */}
          {dockTab === 'squad' && (
            <div className="pt-3 space-y-2.5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                <div className="md:col-span-7 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => onNameChange(e.target.value)}
                    maxLength={24}
                    placeholder="اسم المقاتل"
                    className="bg-white/6 border border-white/15 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400 w-32"
                  />

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onJoinRoom(roomInput);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={roomInput}
                      onChange={(e) => onRoomInputChange(e.target.value)}
                      maxLength={80}
                      placeholder="كود الغرفة أو الرابط"
                      className="font-mono-num bg-white/6 border border-white/15 rounded-md px-2.5 py-1.5 text-xs text-amber-300 focus:outline-none focus:border-amber-400 w-32"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      دخول الغرفة
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={copyInviteLink}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-amber-500/18 hover:bg-amber-500/28 text-amber-300 border border-amber-400/40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'تم نسخ رابط اللعب!' : 'نسخ رابط دعوة الأصدقاء'}</span>
                  </button>

                  <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-md border border-white/10">
                    {[1, 2, 3, 4].map((tid) => {
                      const active = localTeamId === tid;
                      return (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => onChangeTeam(tid)}
                          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                            active ? 'bg-white/18 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-sm"
                            style={{ backgroundColor: TEAM_COLORS[tid].hex }}
                          />
                          <span>ف{tid}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Connected Squad Members with Avatars & Explicit Consent Status */}
                <div className="md:col-span-5 flex items-center gap-2 overflow-x-auto tactical-scroll">
                  {members.length === 0 ? (
                    <span className="text-xs text-slate-400">
                      {offlineMode ? 'وضع اللعب المحلي جاهز — اضغط ابدأ المعركة للعب ضد البوتات.' : 'جاري الاتصال بسيرفر الغرفة...'}
                    </span>
                  ) : (
                    members.map((m) => {
                      return (
                        <div
                          key={m.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border shrink-0 ${
                            m.ready
                              ? 'bg-emerald-500/10 border-emerald-400/45'
                              : 'bg-white/6 border-white/12'
                          }`}
                        >
                          <AvatarBadge
                            avatarId={m.avatarId}
                            customAvatarData={m.customAvatarData}
                            name={m.name}
                            size="sm"
                          />
                          <div className="text-xs leading-tight">
                            <div className="font-semibold text-white flex items-center gap-1">
                              <span
                                className="w-2 h-2 rounded-sm inline-block"
                                style={{ backgroundColor: TEAM_COLORS[m.teamId]?.hex || '#22d3ee' }}
                              />
                              <span>
                                {m.name} {m.id === localId ? '(أنت)' : ''}
                              </span>
                            </div>
                            <div
                              className={`text-[10px] font-bold ${
                                m.ready ? 'text-emerald-300' : 'text-slate-400'
                              }`}
                            >
                              {m.ready ? 'موافق وجاهز' : 'لم يوافق بعد'}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 bg-white/4 border border-white/8 rounded-md px-3 py-1.5">
                <span>يدخل المعركة اللاعبون الموافقون فقط؛ من لم يوافق على الدخول يبقى في غرفة اللوبي بأمان.</span>
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`px-3 py-1 rounded font-bold cursor-pointer ${
                    localMember?.ready
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                      : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {localMember?.ready ? 'إلغاء جاهزيتي' : 'موافقة وجاهز للدخول'}
                </button>
              </div>

              {/* Live Public Social Rooms Browser */}
              <div className="flex items-center gap-2 pt-1.5 border-t border-white/10 overflow-x-auto tactical-scroll">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 shrink-0">
                  <Globe className="w-3.5 h-3.5 text-cyan-400" />
                  <span>غرف الأصدقاء واللاعبين النشطة:</span>
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    className="p-1 hover:text-white cursor-pointer"
                    title="تحديث الغرف"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>

                {publicRooms.length === 0 ? (
                  <span className="text-[11px] text-slate-500">لا توجد غرف أخرى حالياً — أرسل رابط الدعوة لأصحابك!</span>
                ) : (
                  publicRooms.map((r) => (
                    <button
                      key={r.roomCode}
                      type="button"
                      onClick={() => onJoinRoom(r.roomCode)}
                      className={`flex items-center gap-2 px-2.5 py-1 rounded border text-[11px] transition-colors cursor-pointer shrink-0 ${
                        r.roomCode === roomState?.roomCode
                          ? 'bg-amber-500/15 border-amber-400/60 text-amber-300'
                          : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/12'
                      }`}
                    >
                      <span className="font-mono-num font-bold">{r.roomCode}</span>
                      <span className="text-slate-400">· {MODE_CONFIGS[r.mode]?.shortAr}</span>
                      <span className="font-mono-num text-emerald-400">{r.humanCount} لاعب</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab 6: Windows (PC) & Phone (Android / iPhone) Controls, Audio & App Download */}
          {dockTab === 'settings' && (
            <div className="pt-3 space-y-3">
              {/* Device Selector + App Install Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-extrabold text-amber-300">وضع التحكم:</span>
                  {(
                    [
                      { id: 'auto', label: 'تلقائي حسب الجهاز' },
                      { id: 'pc', label: 'كمبيوتر (ويندوز)' },
                      { id: 'mobile', label: 'تليفون (أندرويد / آيفون)' },
                    ] as Array<{ id: DeviceControlMode; label: string }>
                  ).map((opt) => {
                    const active = controlSettings.deviceMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateControlSettings({ deviceMode: opt.id })}
                        className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/8 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                  <span className="text-[11px] text-emerald-300 font-bold">
                    · الفعّال: {effectiveIsMobile ? 'أزرار اللمس للتليفون' : 'ماوس ولوحة مفاتيح الكمبيوتر'}
                  </span>
                </div>

                <PWAInstallButton />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {/* Windows / PC Settings */}
                <div className="bg-white/4 border border-white/10 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-cyan-300">
                    <Monitor className="w-4 h-4" />
                    <span>إعدادات الكمبيوتر (Windows / Mac)</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300">
                    <div className="flex items-center justify-between gap-2">
                      <span>حساسية الماوس:</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0.0008}
                          max={0.005}
                          step={0.0002}
                          value={sensitivity}
                          onChange={(e) => onSensitivityChange(Number(e.target.value))}
                          className="accent-amber-500 cursor-pointer w-24"
                        />
                        <span className="font-mono-num text-amber-400 w-9 text-left">
                          {Math.round((sensitivity / 0.0022) * 100)}%
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span>زاوية الرؤية:</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={56}
                          max={78}
                          step={2}
                          value={fov}
                          onChange={(e) => onFovChange(Number(e.target.value))}
                          className="accent-amber-500 cursor-pointer w-24"
                        />
                        <span className="font-mono-num text-amber-400 w-9 text-left">{fov}°</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/8 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onUpdateControlSettings({ pcAutoSprint: !controlSettings.pcAutoSprint })}
                      className={`px-3 py-1 rounded font-bold border cursor-pointer ${
                        controlSettings.pcAutoSprint
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-white/6 border-white/15 text-slate-300'
                      }`}
                    >
                      {controlSettings.pcAutoSprint ? 'الركض التلقائي للأمام: مفعّل' : 'الركض التلقائي للأمام: يدوي (Shift)'}
                    </button>
                    <span className="text-slate-400">
                      WASD حركة · Shift+C/Ctrl تزحلق · Space قفز · E/C انحناء · F التقاط/إنعاش · G سيارة · 1-5 أسلحة
                    </span>
                  </div>
                </div>

                {/* Mobile (Android & iPhone) Touch Settings */}
                <div className="bg-white/4 border border-white/10 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
                    <Smartphone className="w-4 h-4" />
                    <span>إعدادات التليفون (Android & iPhone)</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300">
                    <div className="flex items-center justify-between gap-2">
                      <span>حساسية اللمس:</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0.4}
                          max={2.2}
                          step={0.1}
                          value={controlSettings.touchSensitivity}
                          onChange={(e) =>
                            onUpdateControlSettings({ touchSensitivity: Number(e.target.value) })
                          }
                          className="accent-amber-500 cursor-pointer w-24"
                        />
                        <span className="font-mono-num text-amber-400 w-9 text-left">
                          {Math.round(controlSettings.touchSensitivity * 100)}%
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span>شفافية الأزرار:</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0.45}
                          max={1}
                          step={0.05}
                          value={controlSettings.touchOpacity}
                          onChange={(e) =>
                            onUpdateControlSettings({ touchOpacity: Number(e.target.value) })
                          }
                          className="accent-amber-500 cursor-pointer w-24"
                        />
                        <span className="font-mono-num text-amber-400 w-9 text-left">
                          {Math.round(controlSettings.touchOpacity * 100)}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/8 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-300 font-bold">حجم عصا الحركة:</span>
                      {(
                        [
                          { id: 'small', label: 'صغير' },
                          { id: 'medium', label: 'متوسط' },
                          { id: 'large', label: 'كبير' },
                        ] as Array<{ id: JoystickSize; label: string }>
                      ).map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => onUpdateControlSettings({ joystickSize: sz.id })}
                          className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                            controlSettings.joystickSize === sz.id
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-white/8 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-slate-400">
                      اليسار للحركة (اسحب للأعلى للركض ثم اضغط تزحلق) · اليمين للتصويب والإطلاق
                    </span>
                  </div>
                </div>
              </div>

              {/* Audio & War Music Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white/4 border border-white/10 rounded-xl px-3.5 py-2">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-white/8 hover:bg-white/14 text-white rounded-md transition-colors cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                    <span>{muted ? 'الصوت مكتوم' : 'الصوت مفعّل'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleMusic}
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer border ${
                      musicEnabled && !muted
                        ? 'bg-amber-500/18 border-amber-400/50 text-amber-200 hover:bg-amber-500/28'
                        : 'bg-white/6 border-white/15 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <Music className={`w-4 h-4 ${musicEnabled && !muted ? 'text-amber-400' : 'text-slate-400'}`} />
                    <span>{musicEnabled ? 'موسيقى الحرب: شغّالة' : 'موسيقى الحرب: مقفولة'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2.5 text-xs text-slate-300">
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
                  <span className="font-mono-num text-amber-400 w-9">
                    {musicEnabled ? `${Math.round(musicVolume * 100)}%` : '0%'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
