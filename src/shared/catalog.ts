export type OutfitId = string;
export type HelmetId = string;
export type ArmorVestId = string;
export type SkinId = string;

export type GarmentStyle =
  | 'tactical_jacket'
  | 'hooded_parka'
  | 'trench_coat'
  | 'armored_vest'
  | 'ghillie_cloak'
  | 'sport_jacket';

export type HeadgearStyle =
  | 'helmet_goggles'
  | 'nvg_tactical'
  | 'pharaoh_mask'
  | 'arctic_hood'
  | 'spetsnaz_lvl3'
  | 'crimson_beret'
  | 'falcon_crest'
  | 'ghillie_hood'
  | 'baseball_cap'
  | 'knit_beanie';

export type OutfitPattern =
  | 'desert_camo'
  | 'carbon_weave'
  | 'pharaoh_gold'
  | 'arctic_camo'
  | 'woodland_camo'
  | 'crimson_tech'
  | 'falcon_titanium'
  | 'ghillie_leaf'
  | 'hex_grid'
  | 'tiger_stripe'
  | 'digital_urban'
  | 'ember_circuit';

export type OutfitCategory =
  | 'free'
  | 'tactical'
  | 'camo'
  | 'ocean'
  | 'gunslinger'
  | 'flame'
  | 'cyber'
  | 'royal'
  | 'legendary'
  | 'mission';

export type AuraTheme =
  | 'none'
  | 'holster_guns'
  | 'ocean_wave'
  | 'flame_ember'
  | 'cyber_bolt'
  | 'royal_crown';

export interface OutfitSpec {
  id: OutfitId;
  nameAr: string;
  tierAr: string;
  category: OutfitCategory;
  garment: GarmentStyle;
  auraTheme: AuraTheme;
  price: number; // 0 = free light starter, >0 = coins or mission
  primaryColor: string;
  secondaryColor: string;
  pantsColor: string;
  armorColor: string;
  accentColor: string;
  helmetColor: string;
  visorColor: string;
  pattern: OutfitPattern;
  headgear: HeadgearStyle;
  metalness: number;
  roughness: number;
  unlockHintAr?: string;
}

export interface HelmetSpec {
  id: HelmetId;
  nameAr: string;
  tierAr: string;
  style: HeadgearStyle;
  color: string;
  visorColor: string;
  accentColor: string;
  headshotReduction: number; // 0.08 to 0.44
  price: number; // 0 = starter
}

export interface ArmorVestSpec {
  id: ArmorVestId;
  nameAr: string;
  tierAr: string;
  shape: 'light_rig' | 'kevlar_plate' | 'heavy_juggernaut' | 'cyber_exo' | 'royal_cuirass' | 'wave_carapace';
  color: string;
  accentColor: string;
  bulletReduction: number; // 0.08 to 0.40
  armorBonus: number; // extra max/starting armor
  price: number; // 0 = starter
}

export type SkinTarget = 'weapon' | 'grenade' | 'smoke' | 'molotov';

export interface SkinSpec {
  id: SkinId;
  target: SkinTarget;
  nameAr: string;
  themeAr: string;
  tierAr: string;
  bodyColor: string;
  accentColor: string;
  effectColor: string; // tracer/explosion/smoke/fire tint
  glow: boolean;
  price: number;
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lit = Math.max(0, Math.min(100, l)) / 100;
  const a = sat * Math.min(lit, 1 - lit);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const col = lit - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * col)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// 13 Starter & Iconic Signature Sets (exact IDs preserved for profile & mission compatibility)
const BASE_OUTFITS: OutfitSpec[] = [
  {
    id: 'desert_phantom',
    nameAr: 'جاكيت مجند الصحراء',
    tierAr: 'مفتوح مجاناً',
    category: 'free',
    garment: 'tactical_jacket',
    auraTheme: 'none',
    price: 0,
    primaryColor: '#b99c6b',
    secondaryColor: '#5c4b32',
    pantsColor: '#4a4031',
    armorColor: '#363129',
    accentColor: '#eab308',
    helmetColor: '#786649',
    visorColor: '#f59e0b',
    pattern: 'desert_camo',
    headgear: 'baseball_cap',
    metalness: 0.2,
    roughness: 0.72,
  },
  {
    id: 'night_ops',
    nameAr: 'هودي المبتدئ الليلي',
    tierAr: 'مفتوح مجاناً',
    category: 'free',
    garment: 'hooded_parka',
    auraTheme: 'none',
    price: 0,
    primaryColor: '#252c36',
    secondaryColor: '#13181f',
    pantsColor: '#181c22',
    armorColor: '#2d3642',
    accentColor: '#10b981',
    helmetColor: '#181e26',
    visorColor: '#34d399',
    pattern: 'carbon_weave',
    headgear: 'knit_beanie',
    metalness: 0.25,
    roughness: 0.65,
  },
  {
    id: 'urban_scout_free',
    nameAr: 'سترة الكشاف الخفيفة',
    tierAr: 'مفتوح مجاناً',
    category: 'free',
    garment: 'sport_jacket',
    auraTheme: 'none',
    price: 0,
    primaryColor: '#475569',
    secondaryColor: '#1e293b',
    pantsColor: '#334155',
    armorColor: '#1e293b',
    accentColor: '#38bdf8',
    helmetColor: '#334155',
    visorColor: '#38bdf8',
    pattern: 'digital_urban',
    headgear: 'baseball_cap',
    metalness: 0.18,
    roughness: 0.7,
  },
  {
    id: 'woodland_free',
    nameAr: 'بدلة الغابة الخفيفة',
    tierAr: 'مفتوح مجاناً',
    category: 'free',
    garment: 'tactical_jacket',
    auraTheme: 'none',
    price: 0,
    primaryColor: '#4d6639',
    secondaryColor: '#2c3d22',
    pantsColor: '#364729',
    armorColor: '#26331e',
    accentColor: '#a3e635',
    helmetColor: '#3d522f',
    visorColor: '#bef264',
    pattern: 'woodland_camo',
    headgear: 'helmet_goggles',
    metalness: 0.15,
    roughness: 0.78,
  },
  {
    id: 'sand_recruit_free',
    nameAr: 'طقم رمال خفيف',
    tierAr: 'مفتوح مجاناً',
    category: 'free',
    garment: 'sport_jacket',
    auraTheme: 'none',
    price: 0,
    primaryColor: '#a8906e',
    secondaryColor: '#66543d',
    pantsColor: '#524534',
    armorColor: '#3b3328',
    accentColor: '#fbbf24',
    helmetColor: '#756247',
    visorColor: '#fde68a',
    pattern: 'desert_camo',
    headgear: 'knit_beanie',
    metalness: 0.12,
    roughness: 0.76,
  },
  {
    id: 'steel_cadet_free',
    nameAr: 'سترة الفولاذ الأساسية',
    tierAr: 'مفتوح مجاناً',
    category: 'free',
    garment: 'armored_vest',
    auraTheme: 'none',
    price: 0,
    primaryColor: '#52525b',
    secondaryColor: '#27272a',
    pantsColor: '#27272a',
    armorColor: '#3f3f46',
    accentColor: '#f59e0b',
    helmetColor: '#3f3f46',
    visorColor: '#fbbf24',
    pattern: 'hex_grid',
    headgear: 'helmet_goggles',
    metalness: 0.3,
    roughness: 0.6,
  },
  {
    id: 'crimson_runner_free',
    nameAr: 'سترة العاصفة الرياضية',
    tierAr: 'مفتوح مجاناً',
    category: 'free',
    garment: 'sport_jacket',
    auraTheme: 'none',
    price: 0,
    primaryColor: '#7f1d1d',
    secondaryColor: '#1f2937',
    pantsColor: '#18181b',
    armorColor: '#27272a',
    accentColor: '#f43f5e',
    helmetColor: '#450a0a',
    visorColor: '#fb7185',
    pattern: 'crimson_tech',
    headgear: 'baseball_cap',
    metalness: 0.22,
    roughness: 0.65,
  },
  {
    id: 'arctic_rookie_free',
    nameAr: 'معطف الثلج البسيط',
    tierAr: 'مفتوح مجاناً',
    category: 'free',
    garment: 'hooded_parka',
    auraTheme: 'none',
    price: 0,
    primaryColor: '#cbd5e1',
    secondaryColor: '#64748b',
    pantsColor: '#475569',
    armorColor: '#334155',
    accentColor: '#38bdf8',
    helmetColor: '#94a3b8',
    visorColor: '#7dd3fc',
    pattern: 'arctic_camo',
    headgear: 'knit_beanie',
    metalness: 0.15,
    roughness: 0.72,
  },
  {
    id: 'ocean_tide_elite',
    nameAr: 'بدلة أمواج البحر المتلألئة',
    tierAr: 'أسطوري بحري',
    category: 'ocean',
    garment: 'trench_coat',
    auraTheme: 'ocean_wave',
    price: 1800,
    primaryColor: '#0c4a6e',
    secondaryColor: '#0284c7',
    pantsColor: '#082f49',
    armorColor: '#0369a1',
    accentColor: '#22d3ee',
    helmetColor: '#075985',
    visorColor: '#67e8f9',
    pattern: 'hex_grid',
    headgear: 'falcon_crest',
    metalness: 0.62,
    roughness: 0.28,
  },
  {
    id: 'gunslinger_dual',
    nameAr: 'طقم فارس المسدسات المزدوجة',
    tierAr: 'ملحمي ناري',
    category: 'gunslinger',
    garment: 'trench_coat',
    auraTheme: 'holster_guns',
    price: 2200,
    primaryColor: '#292524',
    secondaryColor: '#78350f',
    pantsColor: '#1c1917',
    armorColor: '#92400e',
    accentColor: '#f59e0b',
    helmetColor: '#451a03',
    visorColor: '#fbbf24',
    pattern: 'tiger_stripe',
    headgear: 'crimson_beret',
    metalness: 0.58,
    roughness: 0.34,
  },
  {
    id: 'golden_pharaoh',
    nameAr: 'معطف الفرعون الذهبي',
    tierAr: 'ملكي',
    category: 'royal',
    garment: 'trench_coat',
    auraTheme: 'royal_crown',
    price: 3500,
    primaryColor: '#1a1816',
    secondaryColor: '#3b301f',
    pantsColor: '#1f1b16',
    armorColor: '#d4af37',
    accentColor: '#fbbf24',
    helmetColor: '#c99e2c',
    visorColor: '#38bdf8',
    pattern: 'pharaoh_gold',
    headgear: 'pharaoh_mask',
    metalness: 0.85,
    roughness: 0.24,
  },
  {
    id: 'cyber_falcon',
    nameAr: 'جاكيت الصقر السايبر',
    tierAr: 'مهمة خاصة',
    category: 'mission',
    garment: 'sport_jacket',
    auraTheme: 'cyber_bolt',
    price: 1200,
    primaryColor: '#0f172a',
    secondaryColor: '#1e1b4b',
    pantsColor: '#090d16',
    armorColor: '#312e81',
    accentColor: '#38bdf8',
    helmetColor: '#1e293b',
    visorColor: '#f43f5e',
    pattern: 'ember_circuit',
    headgear: 'falcon_crest',
    metalness: 0.72,
    roughness: 0.28,
    unlockHintAr: 'شراء بالعملات أو إكمال المهام',
  },
  {
    id: 'emerald_ghillie',
    nameAr: 'عباءة القناص الشبحية',
    tierAr: 'مهمة خاصة',
    category: 'mission',
    garment: 'ghillie_cloak',
    auraTheme: 'none',
    price: 1400,
    primaryColor: '#2d4727',
    secondaryColor: '#1b2e17',
    pantsColor: '#243620',
    armorColor: '#3b5932',
    accentColor: '#84cc16',
    helmetColor: '#253b20',
    visorColor: '#a3e635',
    pattern: 'ghillie_leaf',
    headgear: 'ghillie_hood',
    metalness: 0.1,
    roughness: 0.92,
    unlockHintAr: 'شراء بالعملات أو إكمال المهام',
  },
];

const OUTFIT_GARMENTS: Array<{ garment: GarmentStyle; prefixAr: string }> = [
  { garment: 'tactical_jacket', prefixAr: 'جاكيت قتالي' },
  { garment: 'hooded_parka', prefixAr: 'هودي تكتيكي' },
  { garment: 'trench_coat', prefixAr: 'معطف عمليات' },
  { garment: 'armored_vest', prefixAr: 'درع ميداني' },
  { garment: 'ghillie_cloak', prefixAr: 'عباءة شبحية' },
  { garment: 'sport_jacket', prefixAr: 'سترة اقتحام' },
];

const OUTFIT_HEADGEARS: HeadgearStyle[] = [
  'helmet_goggles',
  'nvg_tactical',
  'spetsnaz_lvl3',
  'falcon_crest',
  'baseball_cap',
  'knit_beanie',
  'crimson_beret',
  'arctic_hood',
  'pharaoh_mask',
  'ghillie_hood',
];

const OUTFIT_PATTERNS: OutfitPattern[] = [
  'desert_camo',
  'carbon_weave',
  'woodland_camo',
  'crimson_tech',
  'falcon_titanium',
  'hex_grid',
  'tiger_stripe',
  'digital_urban',
  'ember_circuit',
  'arctic_camo',
  'pharaoh_gold',
  'ghillie_leaf',
];

const OUTFIT_THEMES: Array<{
  category: OutfitCategory;
  aura: AuraTheme;
  hueStart: number;
  hueSpan: number;
  satRange: [number, number];
  litRange: [number, number];
  titlesAr: string[];
  basePrice: number;
  tierAr: string;
}> = [
  {
    category: 'ocean',
    aura: 'ocean_wave',
    hueStart: 185,
    hueSpan: 42,
    satRange: [58, 88],
    litRange: [20, 42],
    titlesAr: ['أمواج المحيط', 'أعماق الأطلسي', 'تسونامي الليل', 'المد الفيروزي', 'نسيم الخليج', 'مرجان البحار', 'تيار الكريستال', 'حارس المرجان'],
    basePrice: 820,
    tierAr: 'طقم بحري',
  },
  {
    category: 'gunslinger',
    aura: 'holster_guns',
    hueStart: 24,
    hueSpan: 28,
    satRange: [32, 65],
    litRange: [18, 36],
    titlesAr: ['المسدسات المزدوجة', 'حامل السلاحين', 'صائد الجوائز', 'رامي الحدود', 'عاصفة البارود', 'قناص البراري', 'سريع السحب', 'فارس الرصاص'],
    basePrice: 920,
    tierAr: 'طقم مسدسات',
  },
  {
    category: 'flame',
    aura: 'flame_ember',
    hueStart: 350,
    hueSpan: 38,
    satRange: [65, 92],
    litRange: [22, 44],
    titlesAr: ['لهب البركان', 'جمر الحرب', 'نار التنين', 'شعلة العنقاء', 'انفجار الحمم', 'غضب الشمس', 'رماد النيزك', 'شرارة الإعصار'],
    basePrice: 1080,
    tierAr: 'طقم ناري',
  },
  {
    category: 'cyber',
    aura: 'cyber_bolt',
    hueStart: 245,
    hueSpan: 65,
    satRange: [64, 92],
    litRange: [20, 42],
    titlesAr: ['البرق السايبر', 'نيون المستقبل', 'شيفرة البلازما', 'صقر المدار', 'ليزر أوميغا', 'ماتريكس 2099', 'نبض الفوتون', 'شبح الشبكة'],
    basePrice: 1220,
    tierAr: 'طقم سايبر',
  },
  {
    category: 'royal',
    aura: 'royal_crown',
    hueStart: 38,
    hueSpan: 22,
    satRange: [58, 86],
    litRange: [20, 40],
    titlesAr: ['التاج الملكي', 'سلطان الصحراء', 'الفرعون الخالد', 'قيصر الذهب', 'فارس الأباطرة', 'أمير الساحة', 'عظمة الملوك', 'هيبة القصور'],
    basePrice: 1580,
    tierAr: 'طقم ملكي',
  },
  {
    category: 'tactical',
    aura: 'none',
    hueStart: 205,
    hueSpan: 45,
    satRange: [12, 34],
    litRange: [18, 38],
    titlesAr: ['العمليات الخاصة', 'الصاعقة الليلية', 'الكتيبة السرية', 'الوحدة الحديدية', 'درع النخبة', 'الشبح التكتيكي', 'فريق الاقتحام', 'ظل الفولاذ'],
    basePrice: 320,
    tierAr: 'طقم تكتيكي',
  },
  {
    category: 'camo',
    aura: 'none',
    hueStart: 78,
    hueSpan: 62,
    satRange: [24, 52],
    litRange: [24, 46],
    titlesAr: ['تمويه الصحراء', 'غابات الأمازون', 'ثلوج الشمال', 'صخور الوادي', 'عشب المستنقع', 'رمال العاصفة', 'أدغال الظل', 'أوراق الخريف'],
    basePrice: 380,
    tierAr: 'طقم تمويه',
  },
  {
    category: 'legendary',
    aura: 'royal_crown',
    hueStart: 280,
    hueSpan: 75,
    satRange: [62, 90],
    litRange: [16, 36],
    titlesAr: ['الأسطورة المطلقة', 'مقاتل المجرة', 'سيد المعركة', 'فارس السديم', 'حارس العرش', 'بطل الأبطال', 'تنين الكون', 'قائد الساحة'],
    basePrice: 2250,
    tierAr: 'طقم أسطوري',
  },
];

// Exactly 300 genuinely distinct outfits — zero duplicates
function buildAllOutfits(): OutfitSpec[] {
  const list: OutfitSpec[] = [...BASE_OUTFITS];
  const targetTotal = 300;
  const usedSignatures = new Set<string>(
    list.map((o) => `${o.primaryColor}|${o.secondaryColor}|${o.accentColor}|${o.garment}`),
  );

  for (let i = list.length; i < targetTotal; i++) {
    const idx = i - BASE_OUTFITS.length;
    const theme = OUTFIT_THEMES[idx % OUTFIT_THEMES.length];
    const g = OUTFIT_GARMENTS[(idx + Math.floor(idx / OUTFIT_THEMES.length) * 5) % OUTFIT_GARMENTS.length];
    const titleWord = theme.titlesAr[Math.floor(idx / OUTFIT_THEMES.length) % theme.titlesAr.length];

    // Golden-ratio distribution within theme hue window + guaranteed contrast
    const frac = ((idx * 0.6180339887) % 1 + 1) % 1;
    const h1 = (theme.hueStart + frac * theme.hueSpan + (idx % 7) * 5) % 360;
    const s1 = theme.satRange[0] + ((idx * 11) % Math.max(1, theme.satRange[1] - theme.satRange[0]));
    const l1 = theme.litRange[0] + ((idx * 7) % Math.max(1, theme.litRange[1] - theme.litRange[0]));

    const h2 = (h1 + 28 + (idx % 5) * 19) % 360;
    const hAccent = (h1 + 145 + (idx % 6) * 23) % 360;

    let pColor = hslToHex(h1, s1, l1);
    const sColor = hslToHex(h2, Math.max(14, s1 - 16), Math.max(10, l1 - 12));
    const pantsColor = hslToHex((h2 + 12) % 360, Math.max(10, s1 - 22), Math.max(11, l1 - 10));
    const armorColor = hslToHex((h1 + 18) % 360, Math.min(88, s1 + 8), Math.max(14, l1 - 4));
    const aColor = hslToHex(hAccent, 86, 56 + (idx % 12));
    const visorColor = hslToHex((hAccent + 24) % 360, 92, 62);

    let sig = `${pColor}|${sColor}|${aColor}|${g.garment}`;
    let nudge = 1;
    while (usedSignatures.has(sig)) {
      pColor = hslToHex((h1 + nudge * 17) % 360, s1, l1 + (nudge % 6));
      sig = `${pColor}|${sColor}|${aColor}|${g.garment}`;
      nudge++;
    }
    usedSignatures.add(sig);

    const headgear = OUTFIT_HEADGEARS[(idx * 3 + Math.floor(idx / 10)) % OUTFIT_HEADGEARS.length];
    const pattern = OUTFIT_PATTERNS[(idx * 5 + Math.floor(idx / 12)) % OUTFIT_PATTERNS.length];
    const tierMult = 1 + (idx % 11) * 0.22;
    const price = Math.round((theme.basePrice * tierMult) / 10) * 10;

    list.push({
      id: `outfit_${i}`,
      nameAr: `${g.prefixAr} ${titleWord} · طراز ${idx + 1}`,
      tierAr: theme.tierAr,
      category: theme.category,
      garment: g.garment,
      auraTheme: theme.aura,
      price,
      primaryColor: pColor,
      secondaryColor: sColor,
      pantsColor,
      armorColor,
      accentColor: aColor,
      helmetColor: armorColor,
      visorColor,
      pattern,
      headgear,
      metalness: theme.category === 'royal' || theme.category === 'legendary' ? 0.76 : 0.34,
      roughness: theme.category === 'royal' || theme.category === 'cyber' ? 0.3 : 0.62,
    });
  }
  return list;
}

export const OUTFITS: OutfitSpec[] = buildAllOutfits();

// 30 Distinct Helmets with varied 3D styles, unique colors, & headshot mitigation
export const HELMETS: HelmetSpec[] = [
  { id: 'helmet_starter_cap', nameAr: 'كاب المجند الخفيف', tierAr: 'مفتوح مجاناً', style: 'baseball_cap', color: '#4b5563', visorColor: '#1f2937', accentColor: '#eab308', headshotReduction: 0.08, price: 0 },
  { id: 'helmet_starter_beanie', nameAr: 'طاقية صوف تكتيكية', tierAr: 'مفتوح مجاناً', style: 'knit_beanie', color: '#334155', visorColor: '#1e293b', accentColor: '#38bdf8', headshotReduction: 0.08, price: 0 },
  { id: 'helmet_lvl1_desert', nameAr: 'خوذة الصحراء مستوى 1', tierAr: 'شائع', style: 'helmet_goggles', color: '#a88c5f', visorColor: '#f59e0b', accentColor: '#78623d', headshotReduction: 0.14, price: 200 },
  { id: 'helmet_lvl1_olive', nameAr: 'خوذة الغابة مستوى 1', tierAr: 'شائع', style: 'helmet_goggles', color: '#3f5233', visorColor: '#84cc16', accentColor: '#27361f', headshotReduction: 0.14, price: 220 },
  { id: 'helmet_urban_cap', nameAr: 'كاب الصاعقة الرمادي', tierAr: 'شائع', style: 'baseball_cap', color: '#374151', visorColor: '#94a3b8', accentColor: '#f97316', headshotReduction: 0.15, price: 260 },
  { id: 'helmet_winter_beanie', nameAr: 'طاقية الجليد البيضاء', tierAr: 'شائع', style: 'knit_beanie', color: '#e2e8f0', visorColor: '#38bdf8', accentColor: '#0284c7', headshotReduction: 0.15, price: 280 },
  { id: 'helmet_crimson_beret', nameAr: 'بيريه القائد القرمزي', tierAr: 'نادر', style: 'crimson_beret', color: '#991b1b', visorColor: '#f43f5e', accentColor: '#fbbf24', headshotReduction: 0.16, price: 320 },
  { id: 'helmet_emerald_beret', nameAr: 'بيريه الحرس الزمردي', tierAr: 'نادر', style: 'crimson_beret', color: '#065f46', visorColor: '#34d399', accentColor: '#fde047', headshotReduction: 0.17, price: 360 },
  { id: 'helmet_ocean_cap', nameAr: 'طاقية أمواج المحيط', tierAr: 'بحري', style: 'baseball_cap', color: '#0369a1', visorColor: '#22d3ee', accentColor: '#67e8f9', headshotReduction: 0.18, price: 420 },
  { id: 'helmet_arctic_hood', nameAr: 'قلنسوة القطب الواقية', tierAr: 'نادر', style: 'arctic_hood', color: '#cbd5e1', visorColor: '#38bdf8', accentColor: '#94a3b8', headshotReduction: 0.2, price: 480 },
  { id: 'helmet_storm_hood', nameAr: 'قلنسوة العاصفة الداكنة', tierAr: 'نادر', style: 'arctic_hood', color: '#1e293b', visorColor: '#f59e0b', accentColor: '#fbbf24', headshotReduction: 0.21, price: 520 },
  { id: 'helmet_ghillie_snipe', nameAr: 'غطاء القناص الشجري', tierAr: 'نادر', style: 'ghillie_hood', color: '#2e4727', visorColor: '#a3e635', accentColor: '#4d7c0f', headshotReduction: 0.22, price: 550 },
  { id: 'helmet_ghillie_sand', nameAr: 'غطاء قناص الرمال', tierAr: 'نادر', style: 'ghillie_hood', color: '#927954', visorColor: '#fde047', accentColor: '#b45309', headshotReduction: 0.23, price: 620 },
  { id: 'helmet_nvg_night', nameAr: 'خوذة الرؤية الليلية NVG', tierAr: 'ملحمي', style: 'nvg_tactical', color: '#181e26', visorColor: '#10b981', accentColor: '#34d399', headshotReduction: 0.25, price: 780 },
  { id: 'helmet_nvg_crimson', nameAr: 'خوذة ليلية حمراء', tierAr: 'ملحمي', style: 'nvg_tactical', color: '#271316', visorColor: '#ef4444', accentColor: '#f43f5e', headshotReduction: 0.26, price: 850 },
  { id: 'helmet_nvg_desert', nameAr: 'خوذة ليلية صحراوية', tierAr: 'ملحمي', style: 'nvg_tactical', color: '#785a3a', visorColor: '#fbbf24', accentColor: '#f59e0b', headshotReduction: 0.27, price: 940 },
  { id: 'helmet_spetsnaz_steel', nameAr: 'خوذة الفولاذ مستوى 3', tierAr: 'ملحمي', style: 'spetsnaz_lvl3', color: '#3f3f46', visorColor: '#f59e0b', accentColor: '#e4e4e7', headshotReduction: 0.3, price: 1100 },
  { id: 'helmet_spetsnaz_ocean', nameAr: 'خوذة الأعماق المصفحة', tierAr: 'بحري', style: 'spetsnaz_lvl3', color: '#0c4a6e', visorColor: '#22d3ee', accentColor: '#38bdf8', headshotReduction: 0.31, price: 1250 },
  { id: 'helmet_spetsnaz_blaze', nameAr: 'خوذة الجحيم مستوى 3', tierAr: 'ناري', style: 'spetsnaz_lvl3', color: '#7f1d1d', visorColor: '#fb923c', accentColor: '#f97316', headshotReduction: 0.32, price: 1400 },
  { id: 'helmet_spetsnaz_cobalt', nameAr: 'خوذة الكوبالت المصفحة', tierAr: 'بحري', style: 'spetsnaz_lvl3', color: '#1e3a8a', visorColor: '#60a5fa', accentColor: '#93c5fd', headshotReduction: 0.32, price: 1520 },
  { id: 'helmet_falcon_cyber', nameAr: 'خوذة الصقر التكتيكية', tierAr: 'سايبر', style: 'falcon_crest', color: '#1e1b4b', visorColor: '#38bdf8', accentColor: '#e879f9', headshotReduction: 0.33, price: 1650 },
  { id: 'helmet_falcon_onyx', nameAr: 'خوذة الأونيكس القتالية', tierAr: 'سايبر', style: 'falcon_crest', color: '#18181b', visorColor: '#a855f7', accentColor: '#c084fc', headshotReduction: 0.34, price: 1850 },
  { id: 'helmet_falcon_gold', nameAr: 'خوذة الصقر الذهبية', tierAr: 'ملكي', style: 'falcon_crest', color: '#713f12', visorColor: '#38bdf8', accentColor: '#fbbf24', headshotReduction: 0.35, price: 2100 },
  { id: 'helmet_pharaoh_gold', nameAr: 'قناع الفرعون المدرع', tierAr: 'ملكي', style: 'pharaoh_mask', color: '#b45309', visorColor: '#22d3ee', accentColor: '#fde047', headshotReduction: 0.37, price: 2600 },
  { id: 'helmet_pharaoh_crimson', nameAr: 'قناع الياقوت الملكي', tierAr: 'ملكي', style: 'pharaoh_mask', color: '#881337', visorColor: '#fda4af', accentColor: '#fbbf24', headshotReduction: 0.37, price: 2900 },
  { id: 'helmet_pharaoh_obsidian', nameAr: 'قناع الأوبسيديان الأسود', tierAr: 'أسطوري', style: 'pharaoh_mask', color: '#09090b', visorColor: '#f43f5e', accentColor: '#fbbf24', headshotReduction: 0.38, price: 3200 },
  { id: 'helmet_jugg_emerald', nameAr: 'خوذة الجاجرنوت الزمردية', tierAr: 'أسطوري', style: 'spetsnaz_lvl3', color: '#064e3b', visorColor: '#34d399', accentColor: '#a3e635', headshotReduction: 0.39, price: 3600 },
  { id: 'helmet_cyber_apex', nameAr: 'خوذة البلازما المتقدمة', tierAr: 'سايبر', style: 'nvg_tactical', color: '#0f172a', visorColor: '#22d3ee', accentColor: '#a855f7', headshotReduction: 0.4, price: 4200 },
  { id: 'helmet_marshal_crest', nameAr: 'خوذة المارشال الفضية', tierAr: 'أسطوري', style: 'falcon_crest', color: '#cbd5e1', visorColor: '#0ea5e9', accentColor: '#f59e0b', headshotReduction: 0.41, price: 4700 },
  { id: 'helmet_royal_titan', nameAr: 'خوذة التيتان الملكية', tierAr: 'أسطوري', style: 'falcon_crest', color: '#18181b', visorColor: '#facc15', accentColor: '#f59e0b', headshotReduction: 0.42, price: 5200 },
];

// 30 Distinct Armor Vests (أرمي الحماية من الطلقات)
export const ARMOR_VESTS: ArmorVestSpec[] = [
  { id: 'armor_starter_light', nameAr: 'سترة مجند خفيفة', tierAr: 'مفتوح مجاناً', shape: 'light_rig', color: '#363129', accentColor: '#eab308', bulletReduction: 0.08, armorBonus: 0, price: 0 },
  { id: 'armor_starter_urban', nameAr: 'درع كشاف خفيف', tierAr: 'مفتوح مجاناً', shape: 'light_rig', color: '#334155', accentColor: '#38bdf8', bulletReduction: 0.08, armorBonus: 0, price: 0 },
  { id: 'armor_light_olive', nameAr: 'سترة استطلاع خفيفة', tierAr: 'شائع', shape: 'light_rig', color: '#3f5233', accentColor: '#a3e635', bulletReduction: 0.11, armorBonus: 5, price: 150 },
  { id: 'armor_light_slate', nameAr: 'سترة مهام سريعة', tierAr: 'شائع', shape: 'light_rig', color: '#475569', accentColor: '#f97316', bulletReduction: 0.12, armorBonus: 8, price: 190 },
  { id: 'armor_kevlar_sand', nameAr: 'درع كيفلار الصحراء', tierAr: 'شائع', shape: 'kevlar_plate', color: '#8a7350', accentColor: '#f59e0b', bulletReduction: 0.14, armorBonus: 10, price: 240 },
  { id: 'armor_kevlar_forest', nameAr: 'درع كيفلار الغابة', tierAr: 'شائع', shape: 'kevlar_plate', color: '#354a2c', accentColor: '#84cc16', bulletReduction: 0.14, armorBonus: 10, price: 260 },
  { id: 'armor_kevlar_arctic', nameAr: 'درع كيفلار القطب', tierAr: 'نادر', shape: 'kevlar_plate', color: '#cbd5e1', accentColor: '#0284c7', bulletReduction: 0.16, armorBonus: 12, price: 340 },
  { id: 'armor_kevlar_crimson', nameAr: 'درع الصدام الأحمر', tierAr: 'نادر', shape: 'kevlar_plate', color: '#7f1d1d', accentColor: '#fb7185', bulletReduction: 0.17, armorBonus: 14, price: 400 },
  { id: 'armor_kevlar_black', nameAr: 'درع القوات الخاصة الأسود', tierAr: 'نادر', shape: 'kevlar_plate', color: '#18181b', accentColor: '#10b981', bulletReduction: 0.18, armorBonus: 15, price: 450 },
  { id: 'armor_wave_azure', nameAr: 'درع أمواج البحر الأزرق', tierAr: 'بحري', shape: 'wave_carapace', color: '#0369a1', accentColor: '#22d3ee', bulletReduction: 0.21, armorBonus: 18, price: 680 },
  { id: 'armor_wave_coral', nameAr: 'درع أعماق المرجان', tierAr: 'بحري', shape: 'wave_carapace', color: '#0f766e', accentColor: '#67e8f9', bulletReduction: 0.22, armorBonus: 20, price: 780 },
  { id: 'armor_wave_cobalt', nameAr: 'درع المد الكوبالتي', tierAr: 'بحري', shape: 'wave_carapace', color: '#1d4ed8', accentColor: '#38bdf8', bulletReduction: 0.23, armorBonus: 22, price: 890 },
  { id: 'armor_wave_abyss', nameAr: 'درع الهاوية الفيروزي', tierAr: 'بحري', shape: 'wave_carapace', color: '#164e63', accentColor: '#a5f3fc', bulletReduction: 0.24, armorBonus: 23, price: 960 },
  { id: 'armor_heavy_crimson', nameAr: 'درع القلعة القرمزي', tierAr: 'ملحمي', shape: 'heavy_juggernaut', color: '#7f1d1d', accentColor: '#f43f5e', bulletReduction: 0.25, armorBonus: 25, price: 1050 },
  { id: 'armor_heavy_emerald', nameAr: 'درع الحرس الزمردي الثقيل', tierAr: 'ملحمي', shape: 'heavy_juggernaut', color: '#064e3b', accentColor: '#34d399', bulletReduction: 0.26, armorBonus: 25, price: 1150 },
  { id: 'armor_heavy_titanium', nameAr: 'درع التيتانيوم الثقيل', tierAr: 'ملحمي', shape: 'heavy_juggernaut', color: '#3f3f46', accentColor: '#f59e0b', bulletReduction: 0.27, armorBonus: 25, price: 1250 },
  { id: 'armor_heavy_bronze', nameAr: 'درع البرونز المدرع', tierAr: 'ملحمي', shape: 'heavy_juggernaut', color: '#78350f', accentColor: '#fbbf24', bulletReduction: 0.28, armorBonus: 27, price: 1420 },
  { id: 'armor_cyber_neon', nameAr: 'درع الإكسو النيوني', tierAr: 'سايبر', shape: 'cyber_exo', color: '#1e1b4b', accentColor: '#38bdf8', bulletReduction: 0.29, armorBonus: 30, price: 1600 },
  { id: 'armor_cyber_emerald', nameAr: 'درع الماتريكس الأخضر', tierAr: 'سايبر', shape: 'cyber_exo', color: '#022c22', accentColor: '#4ade80', bulletReduction: 0.29, armorBonus: 30, price: 1720 },
  { id: 'armor_cyber_violet', nameAr: 'درع البلازما البنفسجي', tierAr: 'سايبر', shape: 'cyber_exo', color: '#3b0764', accentColor: '#e879f9', bulletReduction: 0.3, armorBonus: 30, price: 1850 },
  { id: 'armor_cyber_magma', nameAr: 'درع النواة المنصهرة', tierAr: 'سايبر', shape: 'cyber_exo', color: '#271313', accentColor: '#fb923c', bulletReduction: 0.31, armorBonus: 32, price: 2020 },
  { id: 'armor_blaze_lava', nameAr: 'درع الحمم المصهور', tierAr: 'ناري', shape: 'heavy_juggernaut', color: '#450a0a', accentColor: '#fb923c', bulletReduction: 0.32, armorBonus: 35, price: 2200 },
  { id: 'armor_blaze_solar', nameAr: 'درع التوهج الشمسي', tierAr: 'ناري', shape: 'wave_carapace', color: '#9a3412', accentColor: '#facc15', bulletReduction: 0.33, armorBonus: 35, price: 2450 },
  { id: 'armor_royal_sapphire', nameAr: 'صدرية الياقوت الملكية', tierAr: 'ملكي', shape: 'royal_cuirass', color: '#1e3a8a', accentColor: '#fde047', bulletReduction: 0.33, armorBonus: 36, price: 2680 },
  { id: 'armor_royal_gold', nameAr: 'صدرية الفارس الذهبية', tierAr: 'ملكي', shape: 'royal_cuirass', color: '#92400e', accentColor: '#fde047', bulletReduction: 0.34, armorBonus: 38, price: 2900 },
  { id: 'armor_royal_amethyst', nameAr: 'صدرية السلطان البنفسجية', tierAr: 'ملكي', shape: 'royal_cuirass', color: '#581c87', accentColor: '#fbbf24', bulletReduction: 0.35, armorBonus: 40, price: 3350 },
  { id: 'armor_royal_obsidian', nameAr: 'درع الإمبراطور الأسود', tierAr: 'أسطوري', shape: 'royal_cuirass', color: '#09090b', accentColor: '#fbbf24', bulletReduction: 0.36, armorBonus: 42, price: 3800 },
  { id: 'armor_apex_platinum', nameAr: 'درع البلاتينيوم الأسطوري', tierAr: 'أسطوري', shape: 'heavy_juggernaut', color: '#cbd5e1', accentColor: '#0ea5e9', bulletReduction: 0.37, armorBonus: 43, price: 4350 },
  { id: 'armor_apex_dragon', nameAr: 'درع حراشف التنين', tierAr: 'أسطوري', shape: 'wave_carapace', color: '#450a0a', accentColor: '#facc15', bulletReduction: 0.38, armorBonus: 44, price: 4850 },
  { id: 'armor_apex_falcon', nameAr: 'درع الصقر الأسطوري المضاد', tierAr: 'أسطوري', shape: 'cyber_exo', color: '#0c4a6e', accentColor: '#facc15', bulletReduction: 0.39, armorBonus: 45, price: 5400 },
];

// 300 Genuinely Distinct Skins: Weapons (180), Frag Grenades (40), Smokes (40), Molotovs (40)
const SKIN_THEMES: Array<{
  themeAr: string;
  tierAr: string;
  hueBase: number;
  hueSpan: number;
  glow: boolean;
  basePrice: number;
}> = [
  { themeAr: 'أمواج البحر', tierAr: 'بحري', hueBase: 192, hueSpan: 34, glow: true, basePrice: 350 },
  { themeAr: 'المسدسات الذهبية', tierAr: 'نادر', hueBase: 36, hueSpan: 20, glow: true, basePrice: 450 },
  { themeAr: 'جحيم النار', tierAr: 'ناري', hueBase: 8, hueSpan: 26, glow: true, basePrice: 420 },
  { themeAr: 'سايبر نيون', tierAr: 'سايبر', hueBase: 265, hueSpan: 55, glow: true, basePrice: 520 },
  { themeAr: 'زمرد التنين', tierAr: 'ملحمي', hueBase: 140, hueSpan: 32, glow: true, basePrice: 480 },
  { themeAr: 'جليد القطب', tierAr: 'شائع', hueBase: 205, hueSpan: 24, glow: false, basePrice: 220 },
  { themeAr: 'عاصفة الصحراء', tierAr: 'شائع', hueBase: 32, hueSpan: 22, glow: false, basePrice: 180 },
  { themeAr: 'العرش الملكي', tierAr: 'أسطوري', hueBase: 44, hueSpan: 18, glow: true, basePrice: 780 },
];

function buildAllSkins(): SkinSpec[] {
  const list: SkinSpec[] = [
    // 4 Free starter default skins (one per slot)
    { id: 'skin_weapon_default', target: 'weapon', nameAr: 'طلاء عسكري قياسي', themeAr: 'قياسي', tierAr: 'مفتوح مجاناً', bodyColor: '#1f2937', accentColor: '#eab308', effectColor: '#fbbf24', glow: false, price: 0 },
    { id: 'skin_grenade_default', target: 'grenade', nameAr: 'قنبلة نيد زيتونية قياسية', themeAr: 'قياسي', tierAr: 'مفتوح مجاناً', bodyColor: '#3f5233', accentColor: '#ef4444', effectColor: '#f97316', glow: false, price: 0 },
    { id: 'skin_smoke_default', target: 'smoke', nameAr: 'سموك رمادي قياسي', themeAr: 'قياسي', tierAr: 'مفتوح مجاناً', bodyColor: '#475569', accentColor: '#cbd5e1', effectColor: '#e2e8f0', glow: false, price: 0 },
    { id: 'skin_molotov_default', target: 'molotov', nameAr: 'مولوتوف نار قياسية', themeAr: 'قياسي', tierAr: 'مفتوح مجاناً', bodyColor: '#78350f', accentColor: '#f97316', effectColor: '#f97316', glow: true, price: 0 },
  ];

  // 4 + 179 + 39 + 39 + 39 = 300 exact total distinct skins
  const counts: Array<{ target: SkinTarget; count: number; labelAr: string; offset: number }> = [
    { target: 'weapon', count: 179, labelAr: 'سكن سلاح', offset: 0 },
    { target: 'grenade', count: 39, labelAr: 'سكن نيد', offset: 180 },
    { target: 'smoke', count: 39, labelAr: 'سكن سموك', offset: 220 },
    { target: 'molotov', count: 39, labelAr: 'سكن مولوتوف', offset: 260 },
  ];

  for (const group of counts) {
    for (let i = 0; i < group.count; i++) {
      const theme = SKIN_THEMES[(i + group.offset) % SKIN_THEMES.length];
      const frac = ((i * 0.6180339887) % 1 + 1) % 1;
      const bodyHue = (theme.hueBase + frac * theme.hueSpan + (i % 5) * 6) % 360;
      const accentHue = (bodyHue + 135 + (i % 7) * 18) % 360;
      const effectHue = (accentHue + 22) % 360;

      const bodyColor = hslToHex(bodyHue, 48 + (i % 34), 18 + (i % 24));
      const accentColor = hslToHex(accentHue, 78 + (i % 18), 52 + (i % 16));
      const effectColor = hslToHex(effectHue, 88, 58 + (i % 14));
      const tierMult = 1 + (i % 10) * 0.22;
      const price = Math.round((theme.basePrice * tierMult) / 10) * 10;

      list.push({
        id: `skin_${group.target}_${i + 1}`,
        target: group.target,
        nameAr: `${group.labelAr} ${theme.themeAr} · طراز ${i + 1}`,
        themeAr: theme.themeAr,
        tierAr: theme.tierAr,
        bodyColor,
        accentColor,
        effectColor,
        glow: theme.glow,
        price,
      });
    }
  }

  return list;
}

export const SKINS: SkinSpec[] = buildAllSkins();

const OUTFIT_MAP = new Map(OUTFITS.map((o) => [o.id, o]));
const HELMET_MAP = new Map(HELMETS.map((h) => [h.id, h]));
const ARMOR_MAP = new Map(ARMOR_VESTS.map((a) => [a.id, a]));
const SKIN_MAP = new Map(SKINS.map((s) => [s.id, s]));

export function getOutfitById(id?: string): OutfitSpec {
  return (id && OUTFIT_MAP.get(id)) || OUTFITS[0];
}

export function getHelmetById(id?: string): HelmetSpec {
  return (id && HELMET_MAP.get(id)) || HELMETS[0];
}

export function getArmorVestById(id?: string): ArmorVestSpec {
  return (id && ARMOR_MAP.get(id)) || ARMOR_VESTS[0];
}

export function getSkinById(id?: string): SkinSpec {
  return (id && SKIN_MAP.get(id)) || SKINS[0];
}
