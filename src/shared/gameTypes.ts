export * from './catalog';
import type { ArmorVestId, HelmetId, OutfitId, SkinId } from './catalog';

// 27 Varied Weapons across AR, SMG, Sniper (4x/6x/8x scopes), DMR (4x/6x), LMG, and Shotguns
export type WeaponId =
  | 'm416'
  | 'akm'
  | 'scar_l'
  | 'groza'
  | 'beryl'
  | 'aug'
  | 'qbz'
  | 'g36c'
  | 'ump45'
  | 'vector'
  | 'mp5k'
  | 'uzi'
  | 'p90'
  | 'thompson'
  | 'awm'
  | 'kar98k'
  | 'm24'
  | 'barrett'
  | 'mosin'
  | 'sks'
  | 'mini14'
  | 'mk14'
  | 'm249'
  | 'dp28'
  | 'mg3'
  | 's12k'
  | 'dbs';

export type WeaponShape = 'ar' | 'smg' | 'sniper' | 'dmr' | 'lmg' | 'shotgun';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  nameAr: string;
  categoryAr: string;
  shape: WeaponShape;
  damage: number;
  headshotMult: number;
  fireRateMs: number;
  magSize: number;
  reloadMs: number;
  spreadRad: number;
  adsSpreadRad: number;
  range: number;
  scopeZoomFov: number;
  scopeZoomX: number;
  scopeLabelAr: string;
  isSniper: boolean;
  pellets?: number;
  recoilKick: number;
  bodyColor: string;
  accentColor: string;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  // Assault Rifles (8)
  m416: {
    id: 'm416',
    name: 'M416',
    nameAr: 'بندقية M416',
    categoryAr: 'بندقية هجومية',
    shape: 'ar',
    damage: 13,
    headshotMult: 1.4,
    fireRateMs: 100,
    magSize: 30,
    reloadMs: 1550,
    spreadRad: 0.018,
    adsSpreadRad: 0.004,
    range: 210,
    scopeZoomFov: 40,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.012,
    bodyColor: '#2b3038',
    accentColor: '#b48a5a',
  },
  akm: {
    id: 'akm',
    name: 'AKM-47',
    nameAr: 'كلاشينكوف AKM',
    categoryAr: 'هجوم ثقيل 7.62',
    shape: 'ar',
    damage: 16,
    headshotMult: 1.45,
    fireRateMs: 128,
    magSize: 30,
    reloadMs: 1800,
    spreadRad: 0.024,
    adsSpreadRad: 0.006,
    range: 195,
    scopeZoomFov: 42,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.017,
    bodyColor: '#1f2329',
    accentColor: '#7c4a26',
  },
  scar_l: {
    id: 'scar_l',
    name: 'SCAR-L',
    nameAr: 'سكار SCAR-L',
    categoryAr: 'بندقية هجومية',
    shape: 'ar',
    damage: 13,
    headshotMult: 1.4,
    fireRateMs: 108,
    magSize: 30,
    reloadMs: 1600,
    spreadRad: 0.016,
    adsSpreadRad: 0.0038,
    range: 210,
    scopeZoomFov: 38,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.011,
    bodyColor: '#a38d65',
    accentColor: '#292524',
  },
  groza: {
    id: 'groza',
    name: 'Groza',
    nameAr: 'جروزا الملكية',
    categoryAr: 'هجوم فائق 7.62',
    shape: 'ar',
    damage: 17,
    headshotMult: 1.45,
    fireRateMs: 92,
    magSize: 30,
    reloadMs: 1700,
    spreadRad: 0.02,
    adsSpreadRad: 0.005,
    range: 195,
    scopeZoomFov: 42,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.015,
    bodyColor: '#27272a',
    accentColor: '#d97706',
  },
  beryl: {
    id: 'beryl',
    name: 'Beryl M762',
    nameAr: 'بيريل M762',
    categoryAr: 'هجوم ثقيل 7.62',
    shape: 'ar',
    damage: 16,
    headshotMult: 1.42,
    fireRateMs: 98,
    magSize: 30,
    reloadMs: 1750,
    spreadRad: 0.025,
    adsSpreadRad: 0.0065,
    range: 195,
    scopeZoomFov: 40,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.018,
    bodyColor: '#18181b',
    accentColor: '#991b1b',
  },
  aug: {
    id: 'aug',
    name: 'AUG A3',
    nameAr: 'أوج AUG A3',
    categoryAr: 'بندقية تكتيكية',
    shape: 'ar',
    damage: 14,
    headshotMult: 1.4,
    fireRateMs: 96,
    magSize: 30,
    reloadMs: 1550,
    spreadRad: 0.015,
    adsSpreadRad: 0.0032,
    range: 220,
    scopeZoomFov: 32,
    scopeZoomX: 3,
    scopeLabelAr: 'منظار 3x',
    isSniper: false,
    recoilKick: 0.01,
    bodyColor: '#3f4f3c',
    accentColor: '#1f2937',
  },
  qbz: {
    id: 'qbz',
    name: 'QBZ-95',
    nameAr: 'كيو بي زد QBZ',
    categoryAr: 'بندقية هجومية',
    shape: 'ar',
    damage: 13,
    headshotMult: 1.4,
    fireRateMs: 104,
    magSize: 30,
    reloadMs: 1600,
    spreadRad: 0.017,
    adsSpreadRad: 0.0042,
    range: 200,
    scopeZoomFov: 40,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.011,
    bodyColor: '#334155',
    accentColor: '#64748b',
  },
  g36c: {
    id: 'g36c',
    name: 'G36C',
    nameAr: 'بندقية G36C',
    categoryAr: 'بندقية هجومية',
    shape: 'ar',
    damage: 13,
    headshotMult: 1.4,
    fireRateMs: 102,
    magSize: 30,
    reloadMs: 1520,
    spreadRad: 0.016,
    adsSpreadRad: 0.0039,
    range: 205,
    scopeZoomFov: 38,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.011,
    bodyColor: '#1e293b',
    accentColor: '#38bdf8',
  },

  // SMGs (6)
  ump45: {
    id: 'ump45',
    name: 'UMP-45',
    nameAr: 'رشاش UMP-45',
    categoryAr: 'رشاش قريب',
    shape: 'smg',
    damage: 10,
    headshotMult: 1.35,
    fireRateMs: 78,
    magSize: 35,
    reloadMs: 1300,
    spreadRad: 0.02,
    adsSpreadRad: 0.006,
    range: 135,
    scopeZoomFov: 46,
    scopeZoomX: 1,
    scopeLabelAr: 'نقطة حمراء',
    isSniper: false,
    recoilKick: 0.008,
    bodyColor: '#252a30',
    accentColor: '#475569',
  },
  vector: {
    id: 'vector',
    name: 'Kriss Vector',
    nameAr: 'فيكتور فائق السرعة',
    categoryAr: 'رشاش سريع',
    shape: 'smg',
    damage: 9,
    headshotMult: 1.32,
    fireRateMs: 56,
    magSize: 33,
    reloadMs: 1250,
    spreadRad: 0.022,
    adsSpreadRad: 0.0065,
    range: 120,
    scopeZoomFov: 46,
    scopeZoomX: 1,
    scopeLabelAr: 'نقطة حمراء',
    isSniper: false,
    recoilKick: 0.007,
    bodyColor: '#1e293b',
    accentColor: '#f59e0b',
  },
  mp5k: {
    id: 'mp5k',
    name: 'MP5K',
    nameAr: 'رشاش MP5K',
    categoryAr: 'رشاش تكتيكي',
    shape: 'smg',
    damage: 10,
    headshotMult: 1.35,
    fireRateMs: 70,
    magSize: 30,
    reloadMs: 1250,
    spreadRad: 0.019,
    adsSpreadRad: 0.0055,
    range: 130,
    scopeZoomFov: 44,
    scopeZoomX: 1,
    scopeLabelAr: 'نقطة حمراء',
    isSniper: false,
    recoilKick: 0.0075,
    bodyColor: '#1f2937',
    accentColor: '#94a3b8',
  },
  uzi: {
    id: 'uzi',
    name: 'Micro UZI',
    nameAr: 'أوزي السريع',
    categoryAr: 'رشاش خفيف',
    shape: 'smg',
    damage: 8,
    headshotMult: 1.32,
    fireRateMs: 52,
    magSize: 35,
    reloadMs: 1150,
    spreadRad: 0.026,
    adsSpreadRad: 0.009,
    range: 105,
    scopeZoomFov: 48,
    scopeZoomX: 1,
    scopeLabelAr: 'نقطة حمراء',
    isSniper: false,
    recoilKick: 0.0065,
    bodyColor: '#27272a',
    accentColor: '#71717a',
  },
  p90: {
    id: 'p90',
    name: 'P90',
    nameAr: 'رشاش P90',
    categoryAr: 'رشاش 50 طلقة',
    shape: 'smg',
    damage: 10,
    headshotMult: 1.35,
    fireRateMs: 65,
    magSize: 50,
    reloadMs: 1650,
    spreadRad: 0.021,
    adsSpreadRad: 0.006,
    range: 145,
    scopeZoomFov: 42,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار مدمج',
    isSniper: false,
    recoilKick: 0.008,
    bodyColor: '#111827',
    accentColor: '#06b6d4',
  },
  thompson: {
    id: 'thompson',
    name: 'Tommy Gun',
    nameAr: 'تومي جان',
    categoryAr: 'رشاش كلاسيكي',
    shape: 'smg',
    damage: 11,
    headshotMult: 1.35,
    fireRateMs: 84,
    magSize: 50,
    reloadMs: 1700,
    spreadRad: 0.025,
    adsSpreadRad: 0.008,
    range: 130,
    scopeZoomFov: 46,
    scopeZoomX: 1,
    scopeLabelAr: 'نقطة حمراء',
    isSniper: false,
    recoilKick: 0.01,
    bodyColor: '#262626',
    accentColor: '#92400e',
  },

  // Snipers with 6x / 8x Scopes (5)
  awm: {
    id: 'awm',
    name: 'AWM',
    nameAr: 'قناصة AWM',
    categoryAr: 'قناصة 8x',
    shape: 'sniper',
    damage: 50,
    headshotMult: 1.65,
    fireRateMs: 920,
    magSize: 5,
    reloadMs: 2100,
    spreadRad: 0.03,
    adsSpreadRad: 0.0004,
    range: 520,
    scopeZoomFov: 12,
    scopeZoomX: 8,
    scopeLabelAr: 'منظار 8x',
    isSniper: true,
    recoilKick: 0.044,
    bodyColor: '#3e4c36',
    accentColor: '#111827',
  },
  kar98k: {
    id: 'kar98k',
    name: 'Kar98k',
    nameAr: 'قناصة كار 98',
    categoryAr: 'قناصة 6x',
    shape: 'sniper',
    damage: 42,
    headshotMult: 1.6,
    fireRateMs: 860,
    magSize: 5,
    reloadMs: 2000,
    spreadRad: 0.032,
    adsSpreadRad: 0.0006,
    range: 460,
    scopeZoomFov: 16,
    scopeZoomX: 6,
    scopeLabelAr: 'منظار 6x',
    isSniper: true,
    recoilKick: 0.038,
    bodyColor: '#1e293b',
    accentColor: '#78350f',
  },
  m24: {
    id: 'm24',
    name: 'M24',
    nameAr: 'قناصة M24',
    categoryAr: 'قناصة 8x',
    shape: 'sniper',
    damage: 46,
    headshotMult: 1.62,
    fireRateMs: 850,
    magSize: 7,
    reloadMs: 1950,
    spreadRad: 0.03,
    adsSpreadRad: 0.0005,
    range: 490,
    scopeZoomFov: 13,
    scopeZoomX: 8,
    scopeLabelAr: 'منظار 8x',
    isSniper: true,
    recoilKick: 0.04,
    bodyColor: '#334155',
    accentColor: '#ca8a04',
  },
  barrett: {
    id: 'barrett',
    name: 'Barrett M82',
    nameAr: 'باريت الثقيلة',
    categoryAr: 'قناصة 8x مضادة للدروع',
    shape: 'sniper',
    damage: 56,
    headshotMult: 1.7,
    fireRateMs: 1050,
    magSize: 5,
    reloadMs: 2300,
    spreadRad: 0.034,
    adsSpreadRad: 0.0005,
    range: 560,
    scopeZoomFov: 11,
    scopeZoomX: 8,
    scopeLabelAr: 'منظار 8x',
    isSniper: true,
    recoilKick: 0.052,
    bodyColor: '#18181b',
    accentColor: '#d97706',
  },
  mosin: {
    id: 'mosin',
    name: 'Mosin-Nagant',
    nameAr: 'موسين 6x',
    categoryAr: 'قناصة 6x',
    shape: 'sniper',
    damage: 41,
    headshotMult: 1.6,
    fireRateMs: 840,
    magSize: 5,
    reloadMs: 1950,
    spreadRad: 0.032,
    adsSpreadRad: 0.0007,
    range: 450,
    scopeZoomFov: 17,
    scopeZoomX: 6,
    scopeLabelAr: 'منظار 6x',
    isSniper: true,
    recoilKick: 0.036,
    bodyColor: '#27272a',
    accentColor: '#92400e',
  },

  // DMRs with 4x / 6x Scopes (3)
  sks: {
    id: 'sks',
    name: 'SKS',
    nameAr: 'بندقية قناص SKS',
    categoryAr: 'قناصة نصف آلية 4x',
    shape: 'dmr',
    damage: 25,
    headshotMult: 1.5,
    fireRateMs: 260,
    magSize: 15,
    reloadMs: 1750,
    spreadRad: 0.022,
    adsSpreadRad: 0.0016,
    range: 340,
    scopeZoomFov: 23,
    scopeZoomX: 4,
    scopeLabelAr: 'منظار 4x',
    isSniper: true,
    recoilKick: 0.022,
    bodyColor: '#3f3f46',
    accentColor: '#7c2d12',
  },
  mini14: {
    id: 'mini14',
    name: 'Mini-14',
    nameAr: 'ميني 14',
    categoryAr: 'قناصة سريعة 4x',
    shape: 'dmr',
    damage: 22,
    headshotMult: 1.45,
    fireRateMs: 210,
    magSize: 20,
    reloadMs: 1600,
    spreadRad: 0.018,
    adsSpreadRad: 0.0013,
    range: 350,
    scopeZoomFov: 23,
    scopeZoomX: 4,
    scopeLabelAr: 'منظار 4x',
    isSniper: true,
    recoilKick: 0.016,
    bodyColor: '#475569',
    accentColor: '#1e293b',
  },
  mk14: {
    id: 'mk14',
    name: 'Mk14 EBR',
    nameAr: 'Mk14 القتالية',
    categoryAr: 'قناصة إمداد 6x',
    shape: 'dmr',
    damage: 30,
    headshotMult: 1.52,
    fireRateMs: 220,
    magSize: 15,
    reloadMs: 1850,
    spreadRad: 0.02,
    adsSpreadRad: 0.0012,
    range: 380,
    scopeZoomFov: 17,
    scopeZoomX: 6,
    scopeLabelAr: 'منظار 6x',
    isSniper: true,
    recoilKick: 0.024,
    bodyColor: '#292524',
    accentColor: '#eab308',
  },

  // LMGs (3)
  m249: {
    id: 'm249',
    name: 'M249',
    nameAr: 'رشاش ثقيل M249',
    categoryAr: 'رشاش خفيف 100 طلقة',
    shape: 'lmg',
    damage: 13,
    headshotMult: 1.38,
    fireRateMs: 88,
    magSize: 100,
    reloadMs: 2600,
    spreadRad: 0.026,
    adsSpreadRad: 0.007,
    range: 220,
    scopeZoomFov: 40,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.014,
    bodyColor: '#27302a',
    accentColor: '#b45309',
  },
  dp28: {
    id: 'dp28',
    name: 'DP-28',
    nameAr: 'رشاش الصحن DP-28',
    categoryAr: 'رشاش ثقيل',
    shape: 'lmg',
    damage: 16,
    headshotMult: 1.4,
    fireRateMs: 120,
    magSize: 47,
    reloadMs: 2200,
    spreadRad: 0.022,
    adsSpreadRad: 0.005,
    range: 225,
    scopeZoomFov: 38,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.014,
    bodyColor: '#1f242b',
    accentColor: '#78350f',
  },
  mg3: {
    id: 'mg3',
    name: 'MG3',
    nameAr: 'رشاش MG3',
    categoryAr: 'رشاش إمداد سريع',
    shape: 'lmg',
    damage: 14,
    headshotMult: 1.4,
    fireRateMs: 74,
    magSize: 75,
    reloadMs: 2400,
    spreadRad: 0.024,
    adsSpreadRad: 0.006,
    range: 220,
    scopeZoomFov: 40,
    scopeZoomX: 2,
    scopeLabelAr: 'منظار 2x',
    isSniper: false,
    recoilKick: 0.015,
    bodyColor: '#18181b',
    accentColor: '#ef4444',
  },

  // Shotguns (2)
  s12k: {
    id: 's12k',
    name: 'S12K',
    nameAr: 'شوتجن S12K',
    categoryAr: 'شوتجن قتالي',
    shape: 'shotgun',
    damage: 9,
    headshotMult: 1.25,
    fireRateMs: 320,
    magSize: 8,
    reloadMs: 1850,
    spreadRad: 0.068,
    adsSpreadRad: 0.042,
    range: 45,
    scopeZoomFov: 50,
    scopeZoomX: 1,
    scopeLabelAr: 'نقطة حمراء',
    isSniper: false,
    pellets: 6,
    recoilKick: 0.032,
    bodyColor: '#1f2937',
    accentColor: '#94a3b8',
  },
  dbs: {
    id: 'dbs',
    name: 'DBS',
    nameAr: 'شوتجن DBS',
    categoryAr: 'شوتجن مزدوج',
    shape: 'shotgun',
    damage: 10,
    headshotMult: 1.3,
    fireRateMs: 380,
    magSize: 14,
    reloadMs: 2050,
    spreadRad: 0.06,
    adsSpreadRad: 0.035,
    range: 48,
    scopeZoomFov: 50,
    scopeZoomX: 1,
    scopeLabelAr: 'نقطة حمراء',
    isSniper: false,
    pellets: 6,
    recoilKick: 0.036,
    bodyColor: '#292524',
    accentColor: '#f59e0b',
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

// Modes 1-4 stay compact (165m); Mode 5 (br_100) expands 5x+ in area to a 5.6km x 5.6km mega-island!
export const MAP_RADIUS = 165;
export const MAP_RADIUS_BR100 = 2800;

export function getMapRadius(mode: MatchMode): number {
  return mode === 'br_100' ? MAP_RADIUS_BR100 : MAP_RADIUS;
}

export interface MapRegionDef {
  id: string;
  nameAr: string;
  x: number;
  z: number;
  radius: number;
  color: string;
  br100Only?: boolean;
}

export const MAP_REGIONS: MapRegionDef[] = [
  { id: 'central', nameAr: 'القاعدة المركزية', x: 0, z: 0, radius: 52, color: '#f59e0b' },
  { id: 'boshinki', nameAr: 'بوشنكي الصحراء', x: -86, z: -84, radius: 58, color: '#eab308' },
  { id: 'airport', nameAr: 'المطار العسكري', x: 92, z: -86, radius: 60, color: '#38bdf8' },
  { id: 'port', nameAr: 'ميناء الحاويات', x: -92, z: 86, radius: 56, color: '#22d3ee' },
  { id: 'village', nameAr: 'القرية القديمة', x: 88, z: 86, radius: 56, color: '#fb923c' },
  { id: 'east_forest', nameAr: 'الغابة الشرقية', x: 480, z: 30, radius: 180, color: '#4ade80', br100Only: true },
  { id: 'falcon_hills', nameAr: 'تلال الساحة', x: -480, z: -30, radius: 180, color: '#a3e635', br100Only: true },
  { id: 'north_dunes', nameAr: 'كثبان الشمال', x: 15, z: -520, radius: 180, color: '#fbbf24', br100Only: true },
  { id: 'south_coast', nameAr: 'الساحل الجنوبي', x: -15, z: 520, radius: 180, color: '#60a5fa', br100Only: true },
  { id: 'school_city', nameAr: 'الجامعة والمدرسة', x: -920, z: -860, radius: 240, color: '#f472b6', br100Only: true },
  { id: 'military_island', nameAr: 'المعسكر الكبير', x: 920, z: 880, radius: 250, color: '#f87171', br100Only: true },
  { id: 'hospital_zone', nameAr: 'المستشفى العسكري', x: 940, z: -860, radius: 240, color: '#34d399', br100Only: true },
  { id: 'quarry_zone', nameAr: 'محجر الصخور', x: -940, z: 860, radius: 240, color: '#a78bfa', br100Only: true },
  { id: 'villa_district', nameAr: 'منطقة الفلل', x: 1450, z: -50, radius: 260, color: '#fbbf24', br100Only: true },
  { id: 'oasis_palms', nameAr: 'واحة النخيل', x: -1450, z: 50, radius: 260, color: '#2dd4bf', br100Only: true },
  { id: 'north_fortress', nameAr: 'حصن الشمال البعيد', x: 40, z: -1750, radius: 280, color: '#38bdf8', br100Only: true },
  { id: 'south_harbor', nameAr: 'الميناء الجنوبي العملاق', x: -40, z: 1750, radius: 280, color: '#06b6d4', br100Only: true },
  { id: 'east_citadel', nameAr: 'قلعة الشرق', x: 2050, z: 680, radius: 280, color: '#fb923c', br100Only: true },
  { id: 'west_canyon', nameAr: 'وادي الغرب', x: -2050, z: -680, radius: 280, color: '#c084fc', br100Only: true },
  { id: 'storm_dunes', nameAr: 'صحراء العاصفة', x: 1650, z: -1580, radius: 280, color: '#f59e0b', br100Only: true },
  { id: 'emerald_bay', nameAr: 'خليج الزمرد', x: -1650, z: 1580, radius: 280, color: '#10b981', br100Only: true },
];

export function getRegionNameAr(x: number, z: number): string {
  let best = MAP_REGIONS[0];
  let bestDist = Infinity;
  for (const r of MAP_REGIONS) {
    const d = Math.hypot(x - r.x, z - r.z);
    if (d < r.radius && d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  if (bestDist < Infinity) return best.nameAr;
  let closest = MAP_REGIONS[0];
  let cDist = Infinity;
  for (const r of MAP_REGIONS) {
    const d = Math.hypot(x - r.x, z - r.z);
    if (d < cDist) {
      cDist = d;
      closest = r;
    }
  }
  return closest.nameAr;
}

export function groundHeightAt(_x: number, _z: number): number {
  return 0;
}

export type ObstacleKind =
  | 'hangar'
  | 'container_red'
  | 'container_blue'
  | 'container_olive'
  | 'bunker'
  | 'crate_stack'
  | 'watchtower'
  | 'wall';

export interface MapObstacle {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
  kind: ObstacleKind;
  br100Only?: boolean;
}

export const MAP_OBSTACLES: MapObstacle[] = [
  // Central Compound
  { id: 'hangar_n', x: 0, z: -42, halfW: 11.5, halfD: 6, height: 6.5, kind: 'hangar' },
  { id: 'watchtower_ne', x: 32, z: -28, halfW: 2.8, halfD: 2.8, height: 9.2, kind: 'watchtower' },
  { id: 'watchtower_sw', x: -32, z: 30, halfW: 2.8, halfD: 2.8, height: 9.2, kind: 'watchtower' },
  { id: 'c_red_1', x: -22, z: -15, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_red' },
  { id: 'c_blue_1', x: -22, z: -9, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_blue' },
  { id: 'c_olive_1', x: 22, z: 12, halfW: 1.5, halfD: 3.4, height: 2.9, kind: 'container_olive' },
  { id: 'c_red_2', x: 27, z: 16, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_red' },
  { id: 'crate_c1', x: -11, z: 12, halfW: 1.6, halfD: 1.6, height: 1.8, kind: 'crate_stack' },
  { id: 'crate_c2', x: 12, z: -12, halfW: 1.6, halfD: 1.6, height: 1.8, kind: 'crate_stack' },
  { id: 'wall_s1', x: -12, z: 26, halfW: 4.5, halfD: 0.7, height: 2.1, kind: 'wall' },
  { id: 'wall_s2', x: 12, z: 26, halfW: 4.5, halfD: 0.7, height: 2.1, kind: 'wall' },

  // Boshinki NW
  { id: 'bunker_nw', x: -72, z: -64, halfW: 5.5, halfD: 4.5, height: 4.2, kind: 'bunker' },
  { id: 'c_blue_nw', x: -58, z: -72, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_blue' },
  { id: 'crate_nw', x: -82, z: -50, halfW: 1.6, halfD: 1.6, height: 1.8, kind: 'crate_stack' },

  // Airport NE
  { id: 'hangar_ne', x: 78, z: -72, halfW: 9.5, halfD: 5.5, height: 6.0, kind: 'hangar' },
  { id: 'c_olive_ne', x: 58, z: -54, halfW: 1.5, halfD: 3.4, height: 2.9, kind: 'container_olive' },
  { id: 'wall_ne', x: 88, z: -52, halfW: 4.5, halfD: 0.7, height: 2.1, kind: 'wall' },

  // Village SE
  { id: 'bunker_se', x: 70, z: 66, halfW: 5.5, halfD: 4.5, height: 4.2, kind: 'bunker' },
  { id: 'watchtower_se', x: 84, z: 52, halfW: 2.8, halfD: 2.8, height: 9.2, kind: 'watchtower' },
  { id: 'c_red_se', x: 52, z: 72, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_red' },

  // Port SW
  { id: 'c_blue_sw', x: -70, z: 68, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_blue' },
  { id: 'c_olive_sw', x: -70, z: 75, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_olive' },
  { id: 'c_red_sw', x: -86, z: 68, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_red' },
  { id: 'crate_sw', x: -56, z: 58, halfW: 1.6, halfD: 1.6, height: 1.8, kind: 'crate_stack' },

  // Outer Massive 100-Player Compounds across the 5.6km Island (5x larger)
  { id: 'hangar_ef', x: 455, z: -26, halfW: 11, halfD: 6, height: 6.4, kind: 'hangar', br100Only: true },
  { id: 'wt_ef', x: 505, z: 32, halfW: 2.8, halfD: 2.8, height: 9.2, kind: 'watchtower', br100Only: true },
  { id: 'bunker_fh', x: -455, z: 22, halfW: 5.5, halfD: 4.5, height: 4.2, kind: 'bunker', br100Only: true },
  { id: 'c_red_fh', x: -495, z: -28, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_red', br100Only: true },
  { id: 'hangar_nd', x: 25, z: -505, halfW: 10, halfD: 5.5, height: 6.2, kind: 'hangar', br100Only: true },
  { id: 'c_blue_sc', x: -24, z: 505, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_blue', br100Only: true },
  { id: 'wt_sc', x: 34, z: 535, halfW: 2.8, halfD: 2.8, height: 9.2, kind: 'watchtower', br100Only: true },
  { id: 'hangar_mil1', x: 890, z: 850, halfW: 12, halfD: 6.5, height: 6.8, kind: 'hangar', br100Only: true },
  { id: 'bunker_mil1', x: 945, z: 905, halfW: 6, halfD: 5, height: 4.5, kind: 'bunker', br100Only: true },
  { id: 'c_olive_mil', x: 865, z: 910, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_olive', br100Only: true },
  { id: 'bunker_sch', x: -890, z: -840, halfW: 5.5, halfD: 4.5, height: 4.2, kind: 'bunker', br100Only: true },
  { id: 'c_red_hosp', x: 915, z: -835, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_red', br100Only: true },
  { id: 'c_blue_quar', x: -915, z: 835, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_blue', br100Only: true },
  { id: 'wt_villa', x: 1425, z: -22, halfW: 2.8, halfD: 2.8, height: 9.2, kind: 'watchtower', br100Only: true },
  { id: 'bunker_oasis', x: -1425, z: 22, halfW: 5.5, halfD: 4.5, height: 4.2, kind: 'bunker', br100Only: true },
  { id: 'hangar_nf', x: 40, z: -1720, halfW: 12, halfD: 6.5, height: 6.5, kind: 'hangar', br100Only: true },
  { id: 'hangar_sh', x: -40, z: 1720, halfW: 12, halfD: 6.5, height: 6.5, kind: 'hangar', br100Only: true },
  { id: 'c_red_sh', x: -75, z: 1745, halfW: 3.4, halfD: 1.5, height: 2.9, kind: 'container_red', br100Only: true },
  { id: 'bunker_ec', x: 2020, z: 650, halfW: 6, halfD: 5, height: 4.4, kind: 'bunker', br100Only: true },
  { id: 'wt_wc', x: -2020, z: -650, halfW: 2.8, halfD: 2.8, height: 9.2, kind: 'watchtower', br100Only: true },
  { id: 'bunker_storm', x: 1620, z: -1550, halfW: 6, halfD: 5, height: 4.4, kind: 'bunker', br100Only: true },
  { id: 'hangar_bay', x: -1620, z: 1550, halfW: 11, halfD: 6, height: 6.4, kind: 'hangar', br100Only: true },
];

export interface MapTreeDef {
  id: string;
  kind: 'pine' | 'oak';
  x: number;
  z: number;
  scale: number;
  rotY: number;
  trunkRadius: number;
  height: number;
  br100Only?: boolean;
}

export interface MapRockDef {
  id: string;
  x: number;
  z: number;
  sx: number;
  sy: number;
  rotX: number;
  rotY: number;
  collisionRadius: number;
  height: number;
  br100Only?: boolean;
}

function isNearRoadOrStructure(x: number, z: number, pad: number): boolean {
  if (Math.hypot(x, z) < 26) return true; // Keep central helipad/plaza clear
  if (Math.abs(x) < 9.5 + pad || Math.abs(z) < 9.5 + pad) return true; // Keep N-S & E-W highways clear
  for (const ob of MAP_OBSTACLES) {
    if (Math.abs(x - ob.x) < ob.halfW + pad + 1.2 && Math.abs(z - ob.z) < ob.halfD + pad + 1.2) {
      return true;
    }
  }
  return false;
}

function buildDeterministicTrees(): MapTreeDef[] {
  const trees: MapTreeDef[] = [];
  const pineCount = 340;
  for (let i = 0; i < pineCount; i++) {
    const angle = (i / pineCount) * Math.PI * 2 + (i % 7) * 0.27;
    const isInner = i < 105;
    const dist = isInner ? 32 + ((i * 29.3) % 124) : 176 + ((i * 63.7) % (MAP_RADIUS_BR100 - 210));
    let tx = Math.cos(angle) * dist;
    let tz = Math.sin(angle) * dist;
    if (Math.abs(tx) < 12) tx += tx >= 0 ? 14 : -14;
    if (Math.abs(tz) < 12) tz += tz >= 0 ? 14 : -14;
    if (isNearRoadOrStructure(tx, tz, 1.4)) continue;
    const scale = 0.85 + ((i * 7) % 38) * 0.014;
    trees.push({
      id: `pine_${i}`,
      kind: 'pine',
      x: Number(tx.toFixed(2)),
      z: Number(tz.toFixed(2)),
      scale,
      rotY: (i * 1.1) % Math.PI,
      trunkRadius: Number((0.46 * scale).toFixed(2)),
      height: Number((6.2 * scale).toFixed(2)),
      br100Only: !isInner,
    });
  }

  const oakCount = 115;
  for (let i = 0; i < oakCount; i++) {
    const angle = (i / oakCount) * Math.PI * 2 + 0.4;
    const isInner = i < 38;
    const dist = isInner ? 38 + ((i * 37.1) % 116) : 182 + ((i * 81.3) % (MAP_RADIUS_BR100 - 215));
    let ox = Math.cos(angle) * dist;
    let oz = Math.sin(angle) * dist;
    if (Math.abs(ox) < 12) ox += ox >= 0 ? 14 : -14;
    if (Math.abs(oz) < 12) oz += oz >= 0 ? 14 : -14;
    if (isNearRoadOrStructure(ox, oz, 1.6)) continue;
    const scale = 0.88 + ((i * 5) % 28) * 0.016;
    trees.push({
      id: `oak_${i}`,
      kind: 'oak',
      x: Number(ox.toFixed(2)),
      z: Number(oz.toFixed(2)),
      scale,
      rotY: i * 0.7,
      trunkRadius: Number((0.52 * scale).toFixed(2)),
      height: Number((5.2 * scale).toFixed(2)),
      br100Only: !isInner,
    });
  }
  return trees;
}

function buildDeterministicRocks(): MapRockDef[] {
  const rocks: MapRockDef[] = [];
  const rockCount = 145;
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + 0.5;
    const isInner = i < 48;
    const dist = isInner ? 30 + ((i * 33) % 126) : 178 + ((i * 91) % (MAP_RADIUS_BR100 - 205));
    let rx = Math.cos(angle) * dist;
    let rz = Math.sin(angle) * dist;
    if (Math.abs(rx) < 11) rx += rx >= 0 ? 13 : -13;
    if (Math.abs(rz) < 11) rz += rz >= 0 ? 13 : -13;
    if (isNearRoadOrStructure(rx, rz, 2.2)) continue;
    const sx = 0.85 + ((i * 13) % 30) * 0.028;
    const sy = 0.72 + ((i * 11) % 20) * 0.028;
    rocks.push({
      id: `rock_${i}`,
      x: Number(rx.toFixed(2)),
      z: Number(rz.toFixed(2)),
      sx,
      sy,
      rotX: i * 0.4,
      rotY: i * 0.9,
      collisionRadius: Number((1.28 * sx).toFixed(2)),
      height: Number((1.95 * sy).toFixed(2)),
      br100Only: !isInner,
    });
  }
  return rocks;
}

export const MAP_TREES: MapTreeDef[] = buildDeterministicTrees();
export const MAP_ROCKS: MapRockDef[] = buildDeterministicRocks();

// Multi-Floor Climbable Buildings with Guarded Staircases ("حارم السلالم")
export interface BuildingDef {
  id: string;
  nameAr: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  floors: 1 | 2 | 3;
  floorHeight: number;
  rampSide: 'east' | 'west';
  style: 'desert_villa' | 'apartment' | 'military_hq';
  wallColor: string;
  br100Only?: boolean;
}

export const MAP_BUILDINGS: BuildingDef[] = [
  { id: 'hq_center_east', nameAr: 'مبنى القيادة المركزي', x: 24, z: -16, halfW: 5.4, halfD: 4.6, floors: 2, floorHeight: 3.5, rampSide: 'east', style: 'military_hq', wallColor: '#7a756c' },
  { id: 'house_center_west', nameAr: 'برج المراقبة الغربي', x: -26, z: 18, halfW: 5.2, halfD: 4.4, floors: 2, floorHeight: 3.5, rampSide: 'west', style: 'desert_villa', wallColor: '#b59c7a' },
  { id: 'villa_boshinki', nameAr: 'عمارة بوشنكي', x: -88, z: -86, halfW: 6.4, halfD: 5.2, floors: 3, floorHeight: 3.4, rampSide: 'east', style: 'apartment', wallColor: '#c2a67d' },
  { id: 'tower_airport', nameAr: 'برج المطار', x: 102, z: -94, halfW: 5.6, halfD: 4.8, floors: 3, floorHeight: 3.4, rampSide: 'west', style: 'military_hq', wallColor: '#737d87' },
  { id: 'apt_port', nameAr: 'مبنى الميناء', x: -94, z: 92, halfW: 5.8, halfD: 4.8, floors: 2, floorHeight: 3.5, rampSide: 'east', style: 'apartment', wallColor: '#6d7c8a' },
  { id: 'house_village', nameAr: 'بيت القرية الكبير', x: 92, z: 90, halfW: 5.6, halfD: 4.8, floors: 2, floorHeight: 3.5, rampSide: 'west', style: 'desert_villa', wallColor: '#c4a478' },

  // Massive BR100 Island Multi-Story Compounds across 5.6km
  { id: 'villa_east_outer', nameAr: 'مبنى الغابة الشرقية', x: 480, z: 28, halfW: 6.4, halfD: 5.2, floors: 3, floorHeight: 3.4, rampSide: 'west', style: 'apartment', wallColor: '#8d8779', br100Only: true },
  { id: 'villa_west_outer', nameAr: 'مرصد تلال الساحة', x: -480, z: -28, halfW: 6.4, halfD: 5.2, floors: 3, floorHeight: 3.4, rampSide: 'east', style: 'desert_villa', wallColor: '#b59870', br100Only: true },
  { id: 'house_north_outer', nameAr: 'حصن كثبان الشمال', x: 14, z: -520, halfW: 6.0, halfD: 5.0, floors: 2, floorHeight: 3.5, rampSide: 'east', style: 'military_hq', wallColor: '#7b8087', br100Only: true },
  { id: 'house_south_outer', nameAr: 'استراحة الساحل', x: -14, z: 520, halfW: 6.0, halfD: 5.0, floors: 2, floorHeight: 3.5, rampSide: 'west', style: 'desert_villa', wallColor: '#bda074', br100Only: true },

  { id: 'school_main', nameAr: 'مجمع الجامعة الرئيسي', x: -920, z: -860, halfW: 7.5, halfD: 5.8, floors: 3, floorHeight: 3.4, rampSide: 'east', style: 'apartment', wallColor: '#9c7c66', br100Only: true },
  { id: 'school_dorm', nameAr: 'سكن الجامعة', x: -955, z: -885, halfW: 6.2, halfD: 5.0, floors: 2, floorHeight: 3.4, rampSide: 'west', style: 'apartment', wallColor: '#8b8378', br100Only: true },

  { id: 'military_hq_big', nameAr: 'قيادة المعسكر الكبير', x: 920, z: 880, halfW: 7.4, halfD: 5.6, floors: 3, floorHeight: 3.5, rampSide: 'west', style: 'military_hq', wallColor: '#66707a', br100Only: true },
  { id: 'military_barrack', nameAr: 'ثكنات المعسكر', x: 955, z: 855, halfW: 6.0, halfD: 4.8, floors: 2, floorHeight: 3.4, rampSide: 'east', style: 'military_hq', wallColor: '#757870', br100Only: true },

  { id: 'hospital_main', nameAr: 'المستشفى العسكري', x: 940, z: -860, halfW: 7.2, halfD: 5.6, floors: 3, floorHeight: 3.4, rampSide: 'east', style: 'apartment', wallColor: '#b8bfc7', br100Only: true },
  { id: 'quarry_tower', nameAr: 'برج المحجر', x: -940, z: 860, halfW: 6.2, halfD: 5.0, floors: 3, floorHeight: 3.4, rampSide: 'west', style: 'military_hq', wallColor: '#7e766b', br100Only: true },

  { id: 'villa_east_1', nameAr: 'فيلا النخبة 1', x: 1450, z: -50, halfW: 6.4, halfD: 5.2, floors: 3, floorHeight: 3.4, rampSide: 'west', style: 'desert_villa', wallColor: '#d1b386', br100Only: true },
  { id: 'villa_east_2', nameAr: 'فيلا النخبة 2', x: 1485, z: -78, halfW: 5.8, halfD: 4.8, floors: 2, floorHeight: 3.4, rampSide: 'east', style: 'desert_villa', wallColor: '#c4a678', br100Only: true },
  { id: 'oasis_palace', nameAr: 'قصر واحة النخيل', x: -1450, z: 50, halfW: 6.6, halfD: 5.4, floors: 3, floorHeight: 3.4, rampSide: 'east', style: 'desert_villa', wallColor: '#cfb282', br100Only: true },
  { id: 'oasis_tower', nameAr: 'برج الواحة', x: -1485, z: 78, halfW: 5.4, halfD: 4.6, floors: 2, floorHeight: 3.4, rampSide: 'west', style: 'military_hq', wallColor: '#7d786f', br100Only: true },

  { id: 'north_fort_hq', nameAr: 'قلعة الشمال البعيد', x: 40, z: -1750, halfW: 7.2, halfD: 5.6, floors: 3, floorHeight: 3.4, rampSide: 'east', style: 'military_hq', wallColor: '#6b7280', br100Only: true },
  { id: 'south_harbor_hq', nameAr: 'برج الميناء الجنوبي', x: -40, z: 1750, halfW: 6.8, halfD: 5.2, floors: 3, floorHeight: 3.4, rampSide: 'west', style: 'apartment', wallColor: '#64748b', br100Only: true },
  { id: 'east_citadel_hq', nameAr: 'حصن الشرق', x: 2050, z: 680, halfW: 6.8, halfD: 5.4, floors: 3, floorHeight: 3.4, rampSide: 'west', style: 'military_hq', wallColor: '#8d7b68', br100Only: true },
  { id: 'west_canyon_hq', nameAr: 'مبنى وادي الغرب', x: -2050, z: -680, halfW: 6.4, halfD: 5.0, floors: 2, floorHeight: 3.4, rampSide: 'east', style: 'desert_villa', wallColor: '#c2a67d', br100Only: true },
  { id: 'storm_dunes_villa', nameAr: 'قصر العاصفة', x: 1650, z: -1580, halfW: 6.6, halfD: 5.2, floors: 3, floorHeight: 3.4, rampSide: 'east', style: 'desert_villa', wallColor: '#b99c6b', br100Only: true },
  { id: 'emerald_bay_hq', nameAr: 'فندق خليج الزمرد', x: -1650, z: 1580, halfW: 6.8, halfD: 5.4, floors: 3, floorHeight: 3.4, rampSide: 'west', style: 'apartment', wallColor: '#78909c', br100Only: true },
];

export interface AABB3D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  kind?: 'slab' | 'wall' | 'parapet' | 'rail';
}

export interface StairFlightGeom {
  floorIdx: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startZ: number;
  endZ: number;
  baseY: number;
  topY: number;
}

export function getBuildingStairFlights(b: BuildingDef): StairFlightGeom[] {
  const groundY = groundHeightAt(b.x, b.z);
  const rampW = 2.6;
  const minX = b.rampSide === 'east' ? b.x + b.halfW : b.x - b.halfW - rampW;
  const maxX = b.rampSide === 'east' ? b.x + b.halfW + rampW : b.x - b.halfW;
  const flights: StairFlightGeom[] = [];

  for (let f = 0; f < b.floors; f++) {
    const baseY = groundY + f * b.floorHeight;
    const topY = baseY + b.floorHeight;
    // Switchback direction on alternating floors so you climb naturally floor -> landing -> next floor!
    const goingNorth = f % 2 === 0;
    const startZ = goingNorth ? b.z + b.halfD - 0.5 : b.z - b.halfD + 0.5;
    const endZ = goingNorth ? b.z - b.halfD + 0.5 : b.z + b.halfD - 0.5;
    flights.push({
      floorIdx: f,
      minX,
      maxX,
      minZ: Math.min(startZ, endZ),
      maxZ: Math.max(startZ, endZ),
      startZ,
      endZ,
      baseY,
      topY,
    });
  }
  return flights;
}

export function getBuildingWallAABBs(b: BuildingDef): AABB3D[] {
  const groundY = groundHeightAt(b.x, b.z);
  const t = 0.44;
  const doorHalf = 1.45;
  const boxes: AABB3D[] = [];

  // Floor slabs for each upper floor + rooftop (f = 1 .. b.floors)
  for (let f = 1; f <= b.floors; f++) {
    const slabY = groundY + f * b.floorHeight;
    boxes.push({
      minX: b.x - b.halfW,
      maxX: b.x + b.halfW,
      minY: slabY - 0.28,
      maxY: slabY,
      minZ: b.z - b.halfD,
      maxZ: b.z + b.halfD,
      kind: 'slab',
    });

    // Side landing platform connecting the staircase top to this floor / roof
    const rampW = 2.6;
    const lMinX = b.rampSide === 'east' ? b.x + b.halfW : b.x - b.halfW - rampW;
    const lMaxX = b.rampSide === 'east' ? b.x + b.halfW + rampW : b.x - b.halfW;
    const landAtNorth = (f - 1) % 2 === 0;
    const lMinZ = landAtNorth ? b.z - b.halfD - 1.2 : b.z + b.halfD - 1.4;
    const lMaxZ = landAtNorth ? b.z - b.halfD + 1.4 : b.z + b.halfD + 1.2;
    boxes.push({
      minX: lMinX,
      maxX: lMaxX,
      minY: slabY - 0.28,
      maxY: slabY,
      minZ: lMinZ,
      maxZ: lMaxZ,
      kind: 'slab',
    });
  }

  // Interior walls per floor (0 .. b.floors - 1) with doorways
  for (let f = 0; f < b.floors; f++) {
    const fBase = groundY + f * b.floorHeight;
    const fTop = fBase + b.floorHeight - 0.28;

    // North & South walls with center doorways
    const segW = Math.max(0.8, b.halfW - doorHalf);
    for (const sz of [b.z - b.halfD, b.z + b.halfD]) {
      boxes.push({
        minX: b.x - b.halfW,
        maxX: b.x - b.halfW + segW,
        minY: fBase - (f === 0 ? 0.5 : 0),
        maxY: fTop,
        minZ: sz - t * 0.5,
        maxZ: sz + t * 0.5,
        kind: 'wall',
      });
      boxes.push({
        minX: b.x + b.halfW - segW,
        maxX: b.x + b.halfW,
        minY: fBase - (f === 0 ? 0.5 : 0),
        maxY: fTop,
        minZ: sz - t * 0.5,
        maxZ: sz + t * 0.5,
        kind: 'wall',
      });
    }

    // East & West walls: leave doorway on the stair side so players walk directly in from stair landings!
    for (const sx of [b.x - b.halfW, b.x + b.halfW]) {
      const isStairWall = (b.rampSide === 'east' && sx > b.x) || (b.rampSide === 'west' && sx < b.x);
      if (isStairWall && f > 0) {
        // Leave center/landing opening
        boxes.push({
          minX: sx - t * 0.5,
          maxX: sx + t * 0.5,
          minY: fBase,
          maxY: fTop,
          minZ: b.z - 1.6,
          maxZ: b.z + 1.6,
          kind: 'wall',
        });
      } else {
        boxes.push({
          minX: sx - t * 0.5,
          maxX: sx + t * 0.5,
          minY: fBase - (f === 0 ? 0.5 : 0),
          maxY: fTop,
          minZ: b.z - b.halfD,
          maxZ: b.z + b.halfD,
          kind: 'wall',
        });
      }
    }
  }

  // Staircase Guardrails ("حارم السلالم") on outer side of stair shaft & rooftop waist-high parapets
  const roofY = groundY + b.floors * b.floorHeight;
  const outerRailX = b.rampSide === 'east' ? b.x + b.halfW + 2.52 : b.x - b.halfW - 2.52;
  boxes.push({
    minX: outerRailX - 0.12,
    maxX: outerRailX + 0.12,
    minY: groundY,
    maxY: roofY + 1.05,
    minZ: b.z - b.halfD - 1.2,
    maxZ: b.z + b.halfD + 1.2,
    kind: 'rail',
  });

  // Rooftop cover parapets (north & south & far side)
  for (const sz of [b.z - b.halfD + 0.18, b.z + b.halfD - 0.18]) {
    boxes.push({
      minX: b.x - b.halfW + 0.4,
      maxX: b.x + b.halfW - 0.4,
      minY: roofY,
      maxY: roofY + 0.95,
      minZ: sz - 0.18,
      maxZ: sz + 0.18,
      kind: 'parapet',
    });
  }
  const farRoofX = b.rampSide === 'east' ? b.x - b.halfW + 0.18 : b.x + b.halfW - 0.18;
  boxes.push({
    minX: farRoofX - 0.18,
    maxX: farRoofX + 0.18,
    minY: roofY,
    maxY: roofY + 0.95,
    minZ: b.z - b.halfD + 0.4,
    maxZ: b.z + b.halfD - 0.4,
    kind: 'parapet',
  });

  return boxes;
}

export function surfaceHeightAt(x: number, z: number, currentFootY: number, mode: MatchMode): number {
  let y = groundHeightAt(x, z);
  const includeBr100 = mode === 'br_100';

  for (const b of MAP_BUILDINGS) {
    if (b.br100Only && !includeBr100) continue;
    if (Math.abs(x - b.x) > b.halfW + 4.5 || Math.abs(z - b.z) > b.halfD + 3.0) continue;
    const groundY = groundHeightAt(b.x, b.z);

    // 1. Exterior multi-flight stair ramps
    const flights = getBuildingStairFlights(b);
    for (const st of flights) {
      if (x >= st.minX - 0.25 && x <= st.maxX + 0.25 && z >= st.minZ - 0.4 && z <= st.maxZ + 0.4) {
        const span = st.startZ - st.endZ;
        const progress = Math.max(0, Math.min(1, (st.startZ - z) / span));
        const rampY = st.baseY + progress * (st.topY - st.baseY);
        if (currentFootY >= rampY - 1.5 && currentFootY <= st.topY + 1.3) {
          y = Math.max(y, rampY);
        }
      }
    }

    // 2. Floor slabs & stair landings for floors 1..b.floors
    const rampW = 2.6;
    const lMinX = b.rampSide === 'east' ? b.x + b.halfW : b.x - b.halfW - rampW;
    const lMaxX = b.rampSide === 'east' ? b.x + b.halfW + rampW : b.x - b.halfW;
    for (let f = 1; f <= b.floors; f++) {
      const slabY = groundY + f * b.floorHeight;
      const inBuildingDeck =
        x >= b.x - b.halfW - 0.25 &&
        x <= b.x + b.halfW + 0.25 &&
        z >= b.z - b.halfD - 0.25 &&
        z <= b.z + b.halfD + 0.25;
      const landAtNorth = (f - 1) % 2 === 0;
      const lMinZ = landAtNorth ? b.z - b.halfD - 1.25 : b.z + b.halfD - 1.45;
      const lMaxZ = landAtNorth ? b.z - b.halfD + 1.45 : b.z + b.halfD + 1.25;
      const inLanding = x >= lMinX - 0.2 && x <= lMaxX + 0.2 && z >= lMinZ && z <= lMaxZ;

      if ((inBuildingDeck || inLanding) && currentFootY >= slabY - 1.45) {
        y = Math.max(y, slabY);
      }
    }

    // 3. Ground floor pad
    if (
      x >= b.x - b.halfW + 0.2 &&
      x <= b.x + b.halfW - 0.2 &&
      z >= b.z - b.halfD + 0.2 &&
      z <= b.z + b.halfD - 0.2
    ) {
      y = Math.max(y, groundY + 0.12);
    }
  }

  return y;
}

export function resolveMovementCollisions(
  nx: number,
  nz: number,
  footY: number,
  radius: number,
  mode: MatchMode,
): { x: number; z: number } {
  let x = nx;
  let z = nz;
  const includeBr100 = mode === 'br_100';

  const pushAABB = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const cx = Math.max(minX, Math.min(x, maxX));
    const cz = Math.max(minZ, Math.min(z, maxZ));
    const dx = x - cx;
    const dz = z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < radius * radius) {
      const d = Math.sqrt(dSq);
      if (d > 0.0001) {
        const push = radius - d;
        x += (dx / d) * push;
        z += (dz / d) * push;
      } else {
        x += radius;
      }
    }
  };

  const pushCircle = (cx: number, cz: number, cRadius: number) => {
    const dx = x - cx;
    const dz = z - cz;
    const minDist = radius + cRadius;
    if (Math.abs(dx) >= minDist || Math.abs(dz) >= minDist) return;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist) {
      const d = Math.sqrt(dSq);
      if (d > 0.0001) {
        const push = minDist - d;
        x += (dx / d) * push;
        z += (dz / d) * push;
      } else {
        x += minDist;
      }
    }
  };

  for (const ob of MAP_OBSTACLES) {
    if (ob.br100Only && !includeBr100) continue;
    if (Math.abs(x - ob.x) > ob.halfW + radius + 1 || Math.abs(z - ob.z) > ob.halfD + radius + 1) continue;
    const baseY = groundHeightAt(ob.x, ob.z);
    if (footY >= baseY + ob.height - 0.35) continue;
    pushAABB(ob.x - ob.halfW, ob.x + ob.halfW, ob.z - ob.halfD, ob.z + ob.halfD);
  }

  for (const b of MAP_BUILDINGS) {
    if (b.br100Only && !includeBr100) continue;
    if (Math.abs(x - b.x) > b.halfW + radius + 4 || Math.abs(z - b.z) > b.halfD + radius + 3) continue;
    const boxes = getBuildingWallAABBs(b);
    for (const w of boxes) {
      if (w.kind === 'slab') continue;
      if (footY >= w.maxY - 0.32 || footY + 1.65 <= w.minY) continue;
      pushAABB(w.minX, w.maxX, w.minZ, w.maxZ);
    }
  }

  for (const tree of MAP_TREES) {
    if (tree.br100Only && !includeBr100) continue;
    if (footY >= groundHeightAt(tree.x, tree.z) + tree.height) continue;
    pushCircle(tree.x, tree.z, tree.trunkRadius);
  }

  for (const rock of MAP_ROCKS) {
    if (rock.br100Only && !includeBr100) continue;
    if (footY >= groundHeightAt(rock.x, rock.z) + rock.height - 0.2) continue;
    pushCircle(rock.x, rock.z, rock.collisionRadius);
  }

  const maxR = getMapRadius(mode) - 3;
  const r = Math.hypot(x, z);
  if (r > maxR) {
    x = (x / r) * maxR;
    z = (z / r) * maxR;
  }
  return { x, z };
}

export type MatchMode = 'tdm' | 'quad_squad' | 'duel_1v1' | 'br_classic' | 'br_100' | 'custom_room';
export type BrFormat = 'squad4' | 'solo';
export type CustomRoomRule = 'respawn' | 'elimination';
export type RoomPhase = 'lobby' | 'playing' | 'finished';

export type DeviceControlMode = 'auto' | 'pc' | 'mobile';
export type JoystickSize = 'small' | 'medium' | 'large';

export interface ControlSettings {
  deviceMode: DeviceControlMode;
  touchSensitivity: number;
  joystickSize: JoystickSize;
  touchOpacity: number;
  pcAutoSprint: boolean;
}

export interface ModeConfig {
  id: MatchMode;
  stageNum: number;
  nameAr: string;
  shortAr: string;
  descAr: string;
  respawnEnabled: boolean;
  respawnDelayMs: number;
  durationSec: number;
  maxCombatants: number;
  teamCount: number;
  hasVehicles: boolean;
}

export const MODE_CONFIGS: Record<MatchMode, ModeConfig> = {
  tdm: {
    id: 'tdm',
    stageNum: 1,
    nameAr: 'المرحلة 1 · حرب الفرق',
    shortAr: 'حرب الفرق (عودة)',
    descAr: 'عدة فرق، عند الموت تعود للمعركة حتى انتهاء الوقت. الأكثر إقصاءً يفوز.',
    respawnEnabled: true,
    respawnDelayMs: 3000,
    durationSec: 180,
    maxCombatants: 10,
    teamCount: 4,
    hasVehicles: true,
  },
  quad_squad: {
    id: 'quad_squad',
    stageNum: 2,
    nameAr: 'المرحلة 2 · صراع الـ 4 فرق',
    shortAr: '4 فرق متنافسة',
    descAr: '4 فرق تتنافس على السيطرة في الساحة، الفريق صاحب أعلى إقصاءات ينتصر.',
    respawnEnabled: true,
    respawnDelayMs: 3500,
    durationSec: 180,
    maxCombatants: 10,
    teamCount: 4,
    hasVehicles: true,
  },
  duel_1v1: {
    id: 'duel_1v1',
    stageNum: 3,
    nameAr: 'المرحلة 3 · مبارزة الأبطال',
    shortAr: 'مبارزة الأبطال (1 ضد 1)',
    descAr: 'مبارزة الأبطال وجهاً لوجه مع عودة فورية حتى انتهاء الوقت، والأكثر إقصاءً ينتصر.',
    respawnEnabled: true,
    respawnDelayMs: 2500,
    durationSec: 120,
    maxCombatants: 2,
    teamCount: 2,
    hasVehicles: false,
  },
  br_classic: {
    id: 'br_classic',
    stageNum: 4,
    nameAr: 'المرحلة 4 · البقاء الكلاسيكي',
    shortAr: 'البقاء الكلاسيكي',
    descAr: 'قانون الإقصاء الحقيقي: من يموت يخسر، والناجي الأخير يحقق عشاء الدجاج.',
    respawnEnabled: false,
    respawnDelayMs: 0,
    durationSec: 0,
    maxCombatants: 10,
    teamCount: 2,
    hasVehicles: true,
  },
  br_100: {
    id: 'br_100',
    stageNum: 5,
    nameAr: 'المرحلة 5 · جزيرة الخمسين العملاقة',
    shortAr: 'جزيرة 50 لاعب',
    descAr: 'جزيرة عملاقة بـ 50 لاعباً و21 منطقة، سيارات حربية، 3 أبراج إحياء، ومبانٍ من 3 أدوار!',
    respawnEnabled: false,
    respawnDelayMs: 0,
    durationSec: 0,
    maxCombatants: 50,
    teamCount: 4,
    hasVehicles: true,
  },
  custom_room: {
    id: 'custom_room',
    stageNum: 6,
    nameAr: 'المرحلة 6 · روم الأصدقاء (1v1 / 2v2)',
    shortAr: 'روم الأصدقاء',
    descAr: 'غرفة مخصصة للأصدقاء (2 إلى 4 لاعبين): اختر فريقك بالعلامة + للعب 1v1 أو 2v2 أو 2v1!',
    respawnEnabled: true,
    respawnDelayMs: 2500,
    durationSec: 300,
    maxCombatants: 4,
    teamCount: 2,
    hasVehicles: false,
  },
};

export const TEAM_COLORS: Record<number, { nameAr: string; hex: string }> = {
  1: { nameAr: 'الفريق الأزرق', hex: '#22d3ee' },
  2: { nameAr: 'الفريق الأحمر', hex: '#f43f5e' },
  3: { nameAr: 'الفريق الأخضر', hex: '#4ade80' },
  4: { nameAr: 'الفريق الذهبي', hex: '#facc15' },
};

export type VehicleKind = 'suv' | 'jeep' | 'buggy' | 'pickup';

export interface VehicleSpec {
  kind: VehicleKind;
  nameAr: string;
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  maxHp: number;
  bodyColor: string;
  accentColor: string;
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  suv: {
    kind: 'suv',
    nameAr: 'دفع رباعي مصفح',
    maxSpeed: 32,
    accel: 22,
    turnSpeed: 2.2,
    maxHp: 380,
    bodyColor: '#2f3d2e',
    accentColor: '#eab308',
  },
  jeep: {
    kind: 'jeep',
    nameAr: 'جيب عسكري',
    maxSpeed: 34,
    accel: 24,
    turnSpeed: 2.5,
    maxHp: 300,
    bodyColor: '#7a6949',
    accentColor: '#1f2937',
  },
  buggy: {
    kind: 'buggy',
    nameAr: 'باجي صحراوي سريع',
    maxSpeed: 39,
    accel: 28,
    turnSpeed: 2.9,
    maxHp: 220,
    bodyColor: '#991b1b',
    accentColor: '#f59e0b',
  },
  pickup: {
    kind: 'pickup',
    nameAr: 'بيك أب تكتيكي',
    maxSpeed: 31,
    accel: 21,
    turnSpeed: 2.1,
    maxHp: 340,
    bodyColor: '#334155',
    accentColor: '#38bdf8',
  },
};

export interface VehicleState {
  id: string;
  kind: VehicleKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  hp: number;
  maxHp: number;
  tireHits: number;
  tiresFlat: boolean;
  burningAt?: number | null;
  exploded?: boolean;
  driverId: string | null;
}

export interface RecallTowerState {
  id: string;
  x: number;
  y: number;
  z: number;
  nameAr: string;
}

export type CheerGiftKind = 'nice' | 'rose' | 'crown' | 'fire';

export interface CheerGiftSpec {
  kind: CheerGiftKind;
  labelAr: string;
  emoji: string;
  coins: number;
}

export const CHEER_GIFTS: CheerGiftSpec[] = [
  { kind: 'nice', labelAr: 'عاش!', emoji: '🔥', coins: 5 },
  { kind: 'rose', labelAr: 'وردة', emoji: '🌹', coins: 10 },
  { kind: 'crown', labelAr: 'تاج البطل', emoji: '👑', coins: 25 },
  { kind: 'fire', labelAr: 'أسطورة', emoji: '⚡', coins: 50 },
];

export interface CheerGiftEvent {
  id: string;
  fromPlayerId: string;
  fromName: string;
  toPlayerId: string;
  toName: string;
  kind: CheerGiftKind;
  labelAr: string;
  emoji: string;
  coins: number;
  timestamp: number;
}

export type ThrowableKind = 'grenade' | 'smoke' | 'molotov';

export interface ThrownProjectileState {
  id: string;
  kind: ThrowableKind;
  ownerId: string;
  skinId: SkinId;
  x: number;
  y: number;
  z: number;
  explodeAt: number;
}

export interface ActiveFieldEffect {
  id: string;
  kind: 'smoke' | 'fire';
  ownerId: string;
  color: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  expiresAt: number;
}

export interface ExplosionEvent {
  id: string;
  kind: 'grenade' | 'molotov' | 'vehicle';
  x: number;
  y: number;
  z: number;
  color: string;
  radius: number;
}

export type LootKind =
  | `weapon_${WeaponId}`
  | 'medkit'
  | 'armor'
  | 'ammo'
  | 'grenade'
  | 'smoke'
  | 'molotov'
  | 'airdrop';

export interface LootItemState {
  id: string;
  kind: LootKind;
  x: number;
  y: number;
  z: number;
}

export interface CombatantSnapshot {
  id: string;
  name: string;
  isBot: boolean;
  teamId: number;
  avatarId: string;
  customAvatarData?: string;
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
  revivingTargetId?: string | null;
  recallsUsed: number;
  respawnAt?: number;
  kills: number;
  assists: number;
  deaths: number;
  damageDealt: number;
  weaponId: WeaponId;
  crouching: boolean;
  movingSpeed: number;
  vehicleId?: string | null;
  ready?: boolean;
}

export interface ZoneState {
  currentX: number;
  currentZ: number;
  currentRadius: number;
  targetX: number;
  targetZ: number;
  targetRadius: number;
  phase: number;
  phaseTimerSec: number;
  shrinking: boolean;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  victimName: string;
  weaponId: WeaponId | 'zone' | 'grenade' | 'molotov' | 'vehicle' | 'recall';
  headshot: boolean;
  timestamp: number;
}

export interface LobbyMember {
  id: string;
  name: string;
  avatarId: string;
  customAvatarData?: string;
  outfitId: OutfitId;
  helmetId: HelmetId;
  armorVestId: ArmorVestId;
  weaponSkinId: SkinId;
  teamId: number;
  ready: boolean;
  isHost: boolean;
}

export interface PublicRoomSummary {
  roomCode: string;
  mode: MatchMode;
  phase: RoomPhase;
  humanCount: number;
  totalCombatants: number;
}

export interface RoomStatePayload {
  roomCode: string;
  mode: MatchMode;
  brFormat: BrFormat;
  customRule?: CustomRoomRule;
  phase: RoomPhase;
  hostId: string;
  members: LobbyMember[];
  aliveCount: number;
  totalCombatants: number;
  warmupRemainingSec?: number;
  matchRemainingSec?: number;
  teamScores?: Record<number, number>;
  winnerTextAr?: string;
  winnerTeamId?: number;
  winnerPlayerId?: string;
}

export interface MatchSnapshotPayload {
  serverTime: number;
  phase: RoomPhase;
  mode: MatchMode;
  customRule?: CustomRoomRule;
  aliveCount: number;
  totalCombatants: number;
  warmupRemainingSec?: number;
  matchRemainingSec?: number;
  teamScores?: Record<number, number>;
  players: CombatantSnapshot[];
  loot: LootItemState[];
  vehicles: VehicleState[];
  recallTowers: RecallTowerState[];
  projectiles: ThrownProjectileState[];
  activeEffects: ActiveFieldEffect[];
  zone: ZoneState;
  winnerTextAr?: string;
  winnerTeamId?: number;
  winnerPlayerId?: string;
}

export interface ShotEventPayload {
  shooterId: string;
  weaponId: WeaponId;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  hitPlayerId?: string;
  headshot?: boolean;
}

export type ClientToServerMsg =
  | {
      type: 'join_room';
      roomCode: string;
      name: string;
      avatarId?: string;
      customAvatarData?: string;
      outfitId: OutfitId;
      helmetId?: HelmetId;
      armorVestId?: ArmorVestId;
      weaponSkinId?: SkinId;
      mode?: MatchMode;
      brFormat?: BrFormat;
      customRule?: CustomRoomRule;
      teamId?: number;
    }
  | {
      type: 'update_profile';
      name: string;
      avatarId?: string;
      customAvatarData?: string;
      outfitId: OutfitId;
      helmetId?: HelmetId;
      armorVestId?: ArmorVestId;
      weaponSkinId?: SkinId;
      teamId?: number;
    }
  | { type: 'set_mode'; mode: MatchMode; brFormat?: BrFormat; customRule?: CustomRoomRule }
  | { type: 'toggle_ready' }
  | { type: 'start_match' }
  | { type: 'return_to_lobby' }
  | {
      type: 'player_state';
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
    }
  | {
      type: 'fire_shot';
      originX: number;
      originY: number;
      originZ: number;
      dirX: number;
      dirY: number;
      dirZ: number;
      weaponId: WeaponId;
    }
  | {
      type: 'throw_item';
      kind: ThrowableKind;
      originX: number;
      originY: number;
      originZ: number;
      dirX: number;
      dirY: number;
      dirZ: number;
      skinId: SkinId;
    }
  | { type: 'pickup_loot'; lootId: string }
  | { type: 'use_medkit' }
  | { type: 'equip_armor_plate' }
  | { type: 'toggle_vehicle'; vehicleId?: string }
  | { type: 'revive_teammate'; targetId: string | null }
  | { type: 'activate_recall_tower'; towerId: string }
  | { type: 'send_cheer'; toPlayerId: string; kind: CheerGiftKind }
  | { type: 'quick_chat'; presetId: QuickChatPresetId };

export type QuickChatPresetId =
  | 'enemy_ahead'
  | 'need_ammo'
  | 'need_medkit'
  | 'attack_now'
  | 'cover_me'
  | 'regroup'
  | 'take_cover'
  | 'roger_thanks';

export type QuickChatCategory = 'alert' | 'supply' | 'tactic' | 'social';

export interface QuickChatPreset {
  id: QuickChatPresetId;
  textAr: string;
  shortAr: string;
  category: QuickChatCategory;
  colorHex: string;
}

export const QUICK_CHAT_PRESETS: QuickChatPreset[] = [
  { id: 'enemy_ahead', textAr: 'عدو في الأفق!', shortAr: 'عدو في الأفق', category: 'alert', colorHex: '#f43f5e' },
  { id: 'attack_now', textAr: 'هجوم الآن!', shortAr: 'هجوم!', category: 'tactic', colorHex: '#ef4444' },
  { id: 'need_ammo', textAr: 'نحتاج ذخيرة!', shortAr: 'نحتاج ذخيرة', category: 'supply', colorHex: '#f59e0b' },
  { id: 'need_medkit', textAr: 'أحتاج إسعافاً!', shortAr: 'أحتاج إسعافاً', category: 'supply', colorHex: '#10b981' },
  { id: 'cover_me', textAr: 'غطّوني!', shortAr: 'غطّوني!', category: 'tactic', colorHex: '#38bdf8' },
  { id: 'regroup', textAr: 'تجمّعوا عندي!', shortAr: 'تجمّعوا عندي', category: 'tactic', colorHex: '#60a5fa' },
  { id: 'take_cover', textAr: 'احتموا بالساتر!', shortAr: 'احتموا بالساتر', category: 'alert', colorHex: '#fb923c' },
  { id: 'roger_thanks', textAr: 'مفهوم / شكراً!', shortAr: 'مفهوم / شكراً', category: 'social', colorHex: '#a78bfa' },
];

export interface QuickChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  avatarId?: string;
  customAvatarData?: string;
  teamId: number;
  presetId: QuickChatPresetId;
  textAr: string;
  category: QuickChatCategory;
  timestamp: number;
}

export interface LeaderboardEntry {
  playerKey: string;
  name: string;
  outfitId: OutfitId;
  kills: number;
  wins: number;
  matches: number;
  updatedAt: number;
}

export type ServerToClientMsg =
  | { type: 'welcome'; playerId: string; roomState: RoomStatePayload }
  | { type: 'room_state'; roomState: RoomStatePayload }
  | {
      type: 'match_started';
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
    }
  | { type: 'snapshot'; snapshot: MatchSnapshotPayload }
  | { type: 'shot_fired'; shot: ShotEventPayload }
  | { type: 'explosion_event'; explosion: ExplosionEvent }
  | { type: 'hit_confirm'; targetId: string; damage: number; headshot: boolean; killed: boolean; knocked?: boolean }
  | { type: 'damage_taken'; fromX: number; fromZ: number; damage: number; newHp: number; newArmor: number }
  | {
      type: 'inventory_sync';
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
    }
  | { type: 'vehicle_sync'; vehicleId: string | null; x?: number; y?: number; z?: number; yaw?: number }
  | { type: 'vehicle_alert'; message: string; severity: 'warn' | 'danger' }
  | { type: 'cheer_gift'; cheer: CheerGiftEvent }
  | { type: 'quick_chat_msg'; msg: QuickChatMessage }
  | { type: 'recall_notice'; callerName: string; recalledNames: string[]; teamId: number }
  | { type: 'kill_feed'; entry: KillFeedEntry }
  | { type: 'leaderboard_update'; entries: LeaderboardEntry[] }
  | { type: 'error_msg'; message: string };
