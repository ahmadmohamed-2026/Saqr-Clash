import { OUTFITS, OutfitId } from '../shared/gameTypes';

export type MissionMetric =
  | 'eliminations'
  | 'survive_sec'
  | 'headshots'
  | 'pickups'
  | 'damage'
  | 'matches_played'
  | 'wins';

export interface DailyMissionDef {
  id: string;
  titleAr: string;
  descAr: string;
  metric: MissionMetric;
  target: number;
  xpReward: number;
  cosmeticRewardId?: OutfitId;
}

const MISSION_POOL: DailyMissionDef[] = [
  {
    id: 'pool_elim_5',
    titleAr: 'صياد المعركة',
    descAr: 'أقصِ 5 مقاتلين في أي طور لعب',
    metric: 'eliminations',
    target: 5,
    xpReward: 250,
  },
  {
    id: 'pool_elim_10',
    titleAr: 'قوة الصاعقة',
    descAr: 'أقصِ 10 مقاتلين في الساحة',
    metric: 'eliminations',
    target: 10,
    xpReward: 420,
    cosmeticRewardId: 'cyber_falcon',
  },
  {
    id: 'pool_elim_15',
    titleAr: 'سيد الاشتباك',
    descAr: 'حقق 15 إقصاءً اليوم',
    metric: 'eliminations',
    target: 15,
    xpReward: 550,
  },
  {
    id: 'pool_survive_5m',
    titleAr: 'صمود تكتيكي',
    descAr: 'ابقَ على قيد الحياة لمدة 5 دقائق إجمالاً',
    metric: 'survive_sec',
    target: 300,
    xpReward: 220,
  },
  {
    id: 'pool_survive_10m',
    titleAr: 'البقاء للأقوى',
    descAr: 'ابقَ على قيد الحياة لمدة 10 دقائق إجمالاً',
    metric: 'survive_sec',
    target: 600,
    xpReward: 340,
    cosmeticRewardId: 'cyber_falcon',
  },
  {
    id: 'pool_headshots_2',
    titleAr: 'قناص محترف',
    descAr: 'سجّل إصابتَي رأس قاتلتين',
    metric: 'headshots',
    target: 2,
    xpReward: 240,
  },
  {
    id: 'pool_headshots_4',
    titleAr: 'تصويب قاتل',
    descAr: 'سجّل 4 إصابات رأس حاسمة',
    metric: 'headshots',
    target: 4,
    xpReward: 390,
  },
  {
    id: 'pool_pickups_6',
    titleAr: 'جامع الإمدادات',
    descAr: 'التقط 6 أسلحة أو دروع أو حقائب إسعاف',
    metric: 'pickups',
    target: 6,
    xpReward: 180,
  },
  {
    id: 'pool_pickups_12',
    titleAr: 'تجهيز كامل',
    descAr: 'التقط 12 قطعة عتاد وإمداد من الأرض',
    metric: 'pickups',
    target: 12,
    xpReward: 300,
  },
  {
    id: 'pool_damage_400',
    titleAr: 'عاصفة النيران',
    descAr: 'ألحق 400 نقطة ضرر بالأعداء',
    metric: 'damage',
    target: 400,
    xpReward: 350,
    cosmeticRewardId: 'emerald_ghillie',
  },
  {
    id: 'pool_damage_800',
    titleAr: 'مطرقة الساحة',
    descAr: 'ألحق 800 نقطة ضرر إجمالية',
    metric: 'damage',
    target: 800,
    xpReward: 480,
    cosmeticRewardId: 'emerald_ghillie',
  },
  {
    id: 'pool_matches_2',
    titleAr: 'جاهز للقتال',
    descAr: 'خُض معركتَين كاملتَين اليوم',
    metric: 'matches_played',
    target: 2,
    xpReward: 200,
  },
  {
    id: 'pool_matches_4',
    titleAr: 'مقاتل مخضرم',
    descAr: 'شارك في 4 معارك اليوم',
    metric: 'matches_played',
    target: 4,
    xpReward: 340,
  },
  {
    id: 'pool_wins_1',
    titleAr: 'طعم الانتصار',
    descAr: 'حقّق الفوز في معركة واحدة اليوم',
    metric: 'wins',
    target: 1,
    xpReward: 360,
  },
  {
    id: 'pool_wins_2',
    titleAr: 'بطل الساحة',
    descAr: 'انتصر في معركتَين اليوم',
    metric: 'wins',
    target: 2,
    xpReward: 560,
  },
];

const DEFAULT_UNLOCKED: OutfitId[] = OUTFITS.filter((o) => !o.unlockHintAr).map((o) => o.id);
const STORAGE_KEY = 'al_saqr_daily_missions_v2';

export interface PlayerProgressionState {
  xp: number;
  unlockedOutfits: OutfitId[];
  dayKey: string;
  progress: Record<string, number>;
  claimed: Record<string, boolean>;
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDayKey(dayKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dayKey.length; i++) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Deterministically pick 6 genuinely rotating missions per calendar date
export function getDailyMissionsForDate(dayKey = getTodayKey()): DailyMissionDef[] {
  let seed = hashDayKey(dayKey);
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const shuffled = [...MISSION_POOL];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  // Ensure diverse metrics (no duplicate metrics in the same day's 6 missions)
  const picked: DailyMissionDef[] = [];
  const usedMetrics = new Set<MissionMetric>();
  for (const m of shuffled) {
    if (!usedMetrics.has(m.metric)) {
      usedMetrics.add(m.metric);
      picked.push(m);
    }
    if (picked.length === 6) break;
  }
  return picked;
}

export function getNextResetCountdownAr(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function loadProgression(): PlayerProgressionState {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProgressionState>;
      const unlocked = Array.isArray(parsed.unlockedOutfits)
        ? Array.from(new Set([...DEFAULT_UNLOCKED, ...parsed.unlockedOutfits]))
        : [...DEFAULT_UNLOCKED];

      if (parsed.dayKey === today) {
        return {
          xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? parsed.xp : 0,
          unlockedOutfits: unlocked,
          dayKey: today,
          progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
          claimed: parsed.claimed && typeof parsed.claimed === 'object' ? parsed.claimed : {},
        };
      }

      const resetState: PlayerProgressionState = {
        xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? parsed.xp : 0,
        unlockedOutfits: unlocked,
        dayKey: today,
        progress: {},
        claimed: {},
      };
      saveProgression(resetState);
      return resetState;
    }
  } catch {
    // Ignore corrupt storage
  }

  return {
    xp: 0,
    unlockedOutfits: [...DEFAULT_UNLOCKED],
    dayKey: today,
    progress: {},
    claimed: {},
  };
}

export function saveProgression(state: PlayerProgressionState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function applyMissionProgress(
  state: PlayerProgressionState,
  deltas: Partial<Record<MissionMetric, number>>,
): { nextState: PlayerProgressionState; newlyCompleted: DailyMissionDef[] } {
  const today = getTodayKey();
  const base: PlayerProgressionState =
    state.dayKey === today
      ? state
      : {
          xp: state.xp,
          unlockedOutfits: state.unlockedOutfits,
          dayKey: today,
          progress: {},
          claimed: {},
        };

  const todayMissions = getDailyMissionsForDate(today);
  const nextProgress = { ...base.progress };
  const newlyCompleted: DailyMissionDef[] = [];

  for (const mission of todayMissions) {
    const add = deltas[mission.metric] || 0;
    if (add <= 0) continue;

    const prev = nextProgress[mission.id] || 0;
    const updated = Math.min(mission.target, prev + add);
    nextProgress[mission.id] = updated;

    if (prev < mission.target && updated >= mission.target) {
      newlyCompleted.push(mission);
    }
  }

  const nextState: PlayerProgressionState = {
    ...base,
    progress: nextProgress,
  };
  saveProgression(nextState);
  return { nextState, newlyCompleted };
}

export function claimMissionReward(
  state: PlayerProgressionState,
  missionId: string,
): { nextState: PlayerProgressionState; unlockedOutfitNameAr?: string } | null {
  const todayMissions = getDailyMissionsForDate(state.dayKey);
  const mission = todayMissions.find((m) => m.id === missionId);
  if (!mission) return null;

  const val = state.progress[mission.id] || 0;
  if (val < mission.target || state.claimed[mission.id]) return null;

  const unlockedSet = new Set<OutfitId>(state.unlockedOutfits);
  let unlockedOutfitNameAr: string | undefined;

  if (mission.cosmeticRewardId && !unlockedSet.has(mission.cosmeticRewardId)) {
    unlockedSet.add(mission.cosmeticRewardId);
    unlockedOutfitNameAr = OUTFITS.find((o) => o.id === mission.cosmeticRewardId)?.nameAr;
  }

  const nextState: PlayerProgressionState = {
    ...state,
    xp: state.xp + mission.xpReward,
    unlockedOutfits: Array.from(unlockedSet),
    claimed: { ...state.claimed, [mission.id]: true },
  };
  saveProgression(nextState);
  return { nextState, unlockedOutfitNameAr };
}

const RANK_TITLES = [
  'مجند',
  'جندي أول',
  'عريف',
  'رقيب',
  'رقيب أول',
  'ملازم',
  'نقيب',
  'رائد',
  'عقيد',
  'لواء الساحة',
];

export function getRankInfo(xp: number): {
  level: number;
  titleAr: string;
  currentLevelXp: number;
  nextLevelXp: number;
  pct: number;
} {
  const xpPerLevel = 300;
  const level = Math.floor(xp / xpPerLevel) + 1;
  const currentLevelXp = xp % xpPerLevel;
  const titleAr = RANK_TITLES[Math.min(RANK_TITLES.length - 1, level - 1)];
  return {
    level,
    titleAr,
    currentLevelXp,
    nextLevelXp: xpPerLevel,
    pct: Math.round((currentLevelXp / xpPerLevel) * 100),
  };
}

export function formatMissionProgress(mission: DailyMissionDef, val: number): string {
  const clamped = Math.min(mission.target, Math.floor(val));
  if (mission.metric === 'survive_sec') {
    const mins = Math.floor(clamped / 60);
    const secs = String(clamped % 60).padStart(2, '0');
    const tMins = Math.floor(mission.target / 60);
    return `${mins}:${secs} / ${tMins}:00`;
  }
  return `${clamped} / ${mission.target}`;
}
