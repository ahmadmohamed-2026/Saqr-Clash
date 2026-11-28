import React, { useMemo, useState } from 'react';
import {
  Bomb,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudFog,
  Coins,
  Crosshair,
  Eye,
  Flame,
  HardHat,
  Lock,
  RotateCcw,
  Search,
  Shield,
  Shirt,
} from 'lucide-react';
import {
  ARMOR_VESTS,
  ArmorVestId,
  HELMETS,
  HelmetId,
  OUTFITS,
  OutfitCategory,
  OutfitId,
  SKINS,
  SkinId,
  SkinTarget,
} from '../shared/catalog';
import {
  EquippedSlotField,
  InventoryItemType,
  useFirebaseAuth,
} from '../contexts/FirebaseAuthContext';

export type ShopSection = 'outfits' | 'helmets' | 'armors' | 'skins';

export interface PreviewGearState {
  outfitId: OutfitId | null;
  helmetId: HelmetId | null;
  armorVestId: ArmorVestId | null;
  weaponSkinId: SkinId | null;
  grenadeSkinId: SkinId | null;
  smokeSkinId: SkinId | null;
  molotovSkinId: SkinId | null;
}

interface ShopAndLockerTabProps {
  previewGear: PreviewGearState;
  onPreviewGear: (patch: Partial<PreviewGearState>) => void;
  onResetPreview: () => void;
  onPreviewGearChanged: () => void;
  onNotify: (msg: string) => void;
}

const OUTFIT_CATEGORY_FILTERS: Array<{ id: 'all' | OutfitCategory; labelAr: string }> = [
  { id: 'all', labelAr: 'الكل' },
  { id: 'free', labelAr: 'مفتوح مجاناً' },
  { id: 'ocean', labelAr: 'أمواج البحر' },
  { id: 'gunslinger', labelAr: 'المسدسات' },
  { id: 'flame', labelAr: 'ناري' },
  { id: 'cyber', labelAr: 'سايبر' },
  { id: 'royal', labelAr: 'ملكي' },
  { id: 'legendary', labelAr: 'أسطوري' },
  { id: 'tactical', labelAr: 'تكتيكي' },
  { id: 'camo', labelAr: 'تخفّي' },
];

const SKIN_COUNT_BY_TARGET: Record<SkinTarget, number> = {
  weapon: SKINS.filter((s) => s.target === 'weapon').length,
  grenade: SKINS.filter((s) => s.target === 'grenade').length,
  smoke: SKINS.filter((s) => s.target === 'smoke').length,
  molotov: SKINS.filter((s) => s.target === 'molotov').length,
};

const SKIN_TARGETS: Array<{
  id: SkinTarget;
  labelAr: string;
  field: EquippedSlotField;
  previewField: keyof PreviewGearState;
}> = [
  { id: 'weapon', labelAr: `الأسلحة (${SKIN_COUNT_BY_TARGET.weapon})`, field: 'equippedWeaponSkinId', previewField: 'weaponSkinId' },
  { id: 'grenade', labelAr: `قنابل نيد (${SKIN_COUNT_BY_TARGET.grenade})`, field: 'equippedGrenadeSkinId', previewField: 'grenadeSkinId' },
  { id: 'smoke', labelAr: `سموك (${SKIN_COUNT_BY_TARGET.smoke})`, field: 'equippedSmokeSkinId', previewField: 'smokeSkinId' },
  { id: 'molotov', labelAr: `مولوتوف (${SKIN_COUNT_BY_TARGET.molotov})`, field: 'equippedMolotovSkinId', previewField: 'molotovSkinId' },
];

const PAGE_SIZE = 24;

export const ShopAndLockerTab: React.FC<ShopAndLockerTabProps> = ({
  previewGear,
  onPreviewGear,
  onResetPreview,
  onPreviewGearChanged,
  onNotify,
}) => {
  const { profile, ownedIds, equipCosmetic, purchaseItem } = useFirebaseAuth();

  const [section, setSection] = useState<ShopSection>('outfits');
  const [outfitCategory, setOutfitCategory] = useState<'all' | OutfitCategory>('all');
  const [skinTarget, setSkinTarget] = useState<SkinTarget>('weapon');
  const [query, setQuery] = useState('');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const coins = profile?.coins ?? 0;

  const activePreviewUnowned = Boolean(
    (previewGear.outfitId && !ownedIds.has(previewGear.outfitId)) ||
      (previewGear.helmetId && !ownedIds.has(previewGear.helmetId)) ||
      (previewGear.armorVestId && !ownedIds.has(previewGear.armorVestId)) ||
      (previewGear.weaponSkinId && !ownedIds.has(previewGear.weaponSkinId)) ||
      (previewGear.grenadeSkinId && !ownedIds.has(previewGear.grenadeSkinId)) ||
      (previewGear.smokeSkinId && !ownedIds.has(previewGear.smokeSkinId)) ||
      (previewGear.molotovSkinId && !ownedIds.has(previewGear.molotovSkinId)),
  );

  const filteredOutfits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OUTFITS.filter((o) => {
      if (outfitCategory !== 'all' && o.category !== outfitCategory) return false;
      if (ownedOnly && !ownedIds.has(o.id)) return false;
      if (q && !o.nameAr.toLowerCase().includes(q) && !o.tierAr.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [outfitCategory, ownedOnly, ownedIds, query]);

  const filteredHelmets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HELMETS.filter((h) => {
      if (ownedOnly && !ownedIds.has(h.id)) return false;
      if (q && !h.nameAr.toLowerCase().includes(q) && !h.tierAr.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ownedOnly, ownedIds, query]);

  const filteredArmors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ARMOR_VESTS.filter((a) => {
      if (ownedOnly && !ownedIds.has(a.id)) return false;
      if (q && !a.nameAr.toLowerCase().includes(q) && !a.tierAr.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ownedOnly, ownedIds, query]);

  const filteredSkins = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SKINS.filter((s) => {
      if (s.target !== skinTarget) return false;
      if (ownedOnly && !ownedIds.has(s.id)) return false;
      if (
        q &&
        !s.nameAr.toLowerCase().includes(q) &&
        !s.themeAr.toLowerCase().includes(q) &&
        !s.tierAr.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [skinTarget, ownedOnly, ownedIds, query]);

  const totalItems =
    section === 'outfits'
      ? filteredOutfits.length
      : section === 'helmets'
      ? filteredHelmets.length
      : section === 'armors'
      ? filteredArmors.length
      : filteredSkins.length;

  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const handleBuyOrEquip = async (
    itemType: InventoryItemType,
    itemId: string,
    nameAr: string,
    price: number,
    equipField: EquippedSlotField,
    previewField: keyof PreviewGearState,
  ) => {
    if (busyId) return;
    setBusyId(itemId);
    try {
      if (ownedIds.has(itemId)) {
        await equipCosmetic(equipField, itemId);
        onPreviewGear({ [previewField]: null });
        onPreviewGearChanged();
        onNotify(`تم تجهيز: ${nameAr}`);
      } else {
        if (coins < price) {
          onNotify(`معاينة تجريبية فقط — تحتاج ${price} عملة لشراء "${nameAr}" (رصيدك ${coins}).`);
          return;
        }
        const ok = await purchaseItem(itemType, itemId, price, equipField);
        if (ok) {
          onPreviewGear({ [previewField]: null });
          onPreviewGearChanged();
          onNotify(`تم الشراء والتجهيز: ${nameAr} (-${price} عملة)`);
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="pt-3 space-y-2.5">
      {/* Try-On Banner if previewing unowned gear */}
      {activePreviewUnowned && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-500/12 border border-amber-400/45 rounded-lg px-3 py-1.5 text-[11px] text-amber-200">
          <div className="flex items-center gap-1.5 font-bold">
            <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>وضع التجربة الحية: تشاهد قطعة غير مملوكة — عند الخروج من المتجر تعود ملابسك الأصلية تلقائياً.</span>
          </div>
          <button
            type="button"
            onClick={onResetPreview}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>العودة لمعداتي</span>
          </button>
        </div>
      )}

      {/* Top Sub-Navigation: 4 Store Categories + Balance + Search + Owned Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto tactical-scroll">
          <button
            type="button"
            onClick={() => {
              setSection('outfits');
              setPage(1);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded transition-colors cursor-pointer whitespace-nowrap ${
              section === 'outfits' ? 'bg-amber-500 text-slate-950' : 'bg-white/6 text-slate-300 hover:bg-white/12'
            }`}
          >
            <Shirt className="w-3.5 h-3.5" />
            <span>اللبسات ({OUTFITS.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('helmets');
              setPage(1);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded transition-colors cursor-pointer whitespace-nowrap ${
              section === 'helmets' ? 'bg-amber-500 text-slate-950' : 'bg-white/6 text-slate-300 hover:bg-white/12'
            }`}
          >
            <HardHat className="w-3.5 h-3.5" />
            <span>الخوذ ({HELMETS.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('armors');
              setPage(1);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded transition-colors cursor-pointer whitespace-nowrap ${
              section === 'armors' ? 'bg-amber-500 text-slate-950' : 'bg-white/6 text-slate-300 hover:bg-white/12'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>الدروع الواقية ({ARMOR_VESTS.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('skins');
              setPage(1);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded transition-colors cursor-pointer whitespace-nowrap ${
              section === 'skins' ? 'bg-amber-500 text-slate-950' : 'bg-white/6 text-slate-300 hover:bg-white/12'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>سكنات الأسلحة والقنابل ({SKINS.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOwnedOnly((v) => !v);
              setPage(1);
            }}
            className={`px-2.5 py-1 text-[11px] font-bold rounded border cursor-pointer ${
              ownedOnly
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-white/5 border-white/12 text-slate-300 hover:bg-white/10'
            }`}
          >
            المملوك فقط
          </button>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="ابحث بالاسم أو الندرة..."
              className="bg-white/6 border border-white/15 rounded-md pr-8 pl-2.5 py-1 text-xs text-white focus:outline-none focus:border-amber-400 w-40"
            />
          </div>

          <div className="flex items-center gap-1 bg-amber-500/15 border border-amber-400/40 rounded-md px-2.5 py-1 text-xs font-extrabold text-amber-300">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-mono-num">{coins}</span>
          </div>
        </div>
      </div>

      {/* Sub-Filters for Outfits or Skins */}
      {section === 'outfits' && (
        <div className="flex items-center gap-1 overflow-x-auto tactical-scroll pb-0.5">
          {OUTFIT_CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setOutfitCategory(cat.id);
                setPage(1);
              }}
              className={`px-2.5 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                outfitCategory === cat.id
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {cat.labelAr}
            </button>
          ))}
        </div>
      )}

      {section === 'skins' && (
        <div className="flex items-center gap-1.5 overflow-x-auto tactical-scroll pb-0.5">
          {SKIN_TARGETS.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setSkinTarget(st.id);
                setPage(1);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-bold rounded transition-colors cursor-pointer whitespace-nowrap ${
                skinTarget === st.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {st.id === 'weapon' && <Crosshair className="w-3 h-3" />}
              {st.id === 'grenade' && <Bomb className="w-3 h-3" />}
              {st.id === 'smoke' && <CloudFog className="w-3 h-3" />}
              {st.id === 'molotov' && <Flame className="w-3 h-3" />}
              <span>{st.labelAr}</span>
            </button>
          ))}
        </div>
      )}

      {/* Grid of Items (Paginated 40/page — Click ANY item to live-try on 3D character!) */}
      <div className="max-h-[146px] overflow-y-auto tactical-scroll grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 pr-1">
        {section === 'outfits' &&
          filteredOutfits.slice(startIdx, startIdx + PAGE_SIZE).map((outfit) => {
            const owned = ownedIds.has(outfit.id);
            const equipped = profile?.equippedOutfitId === outfit.id;
            const previewed = previewGear.outfitId === outfit.id;
            return (
              <div
                key={outfit.id}
                onClick={() => {
                  onPreviewGear({ outfitId: outfit.id });
                  onPreviewGearChanged();
                }}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-right transition-colors cursor-pointer ${
                  equipped
                    ? 'bg-emerald-500/12 border-emerald-400/60 text-white'
                    : previewed
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/8'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-8 h-8 rounded-md border border-white/25 shrink-0 flex items-center justify-center"
                    style={{
                      background: `linear-gradient(135deg, ${outfit.primaryColor} 52%, ${outfit.accentColor} 100%)`,
                    }}
                  >
                    {equipped ? (
                      <Check className="w-4 h-4 text-white drop-shadow" />
                    ) : previewed && !owned ? (
                      <Eye className="w-3.5 h-3.5 text-amber-200 drop-shadow" />
                    ) : !owned ? (
                      <Lock className="w-3 h-3 text-white/90 drop-shadow" />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold truncate">{outfit.nameAr}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {previewed && !owned ? 'معاينة تجريبية' : outfit.tierAr}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === outfit.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewGear({ outfitId: outfit.id });
                    void handleBuyOrEquip(
                      'outfit',
                      outfit.id,
                      outfit.nameAr,
                      outfit.price,
                      'equippedOutfitId',
                      'outfitId',
                    );
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-extrabold shrink-0 cursor-pointer ${
                    equipped
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : owned
                      ? 'bg-white/12 hover:bg-white/20 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {equipped ? 'مُجهّز' : owned ? 'تجهيز' : `${outfit.price} 🪙`}
                </button>
              </div>
            );
          })}

        {section === 'helmets' &&
          filteredHelmets.slice(startIdx, startIdx + PAGE_SIZE).map((h) => {
            const owned = ownedIds.has(h.id);
            const equipped = profile?.equippedHelmetId === h.id;
            const previewed = previewGear.helmetId === h.id;
            return (
              <div
                key={h.id}
                onClick={() => {
                  onPreviewGear({ helmetId: h.id });
                  onPreviewGearChanged();
                }}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-right transition-colors cursor-pointer ${
                  equipped
                    ? 'bg-emerald-500/12 border-emerald-400/60 text-white'
                    : previewed
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/8'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-8 h-8 rounded-md border border-white/25 shrink-0 flex items-center justify-center"
                    style={{ background: `linear-gradient(135deg, ${h.color} 55%, ${h.visorColor} 100%)` }}
                  >
                    <HardHat className="w-4 h-4 text-white drop-shadow" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold truncate">{h.nameAr}</div>
                    <div className="text-[10px] text-cyan-300 truncate">
                      {previewed && !owned
                        ? 'معاينة تجريبية على الخوذة'
                        : `حماية الرأس -${Math.round(h.headshotReduction * 100)}% · ${h.tierAr}`}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === h.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewGear({ helmetId: h.id });
                    void handleBuyOrEquip(
                      'helmet',
                      h.id,
                      h.nameAr,
                      h.price,
                      'equippedHelmetId',
                      'helmetId',
                    );
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-extrabold shrink-0 cursor-pointer ${
                    equipped
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : owned
                      ? 'bg-white/12 hover:bg-white/20 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {equipped ? 'مُجهّزة' : owned ? 'تجهيز' : `${h.price} 🪙`}
                </button>
              </div>
            );
          })}

        {section === 'armors' &&
          filteredArmors.slice(startIdx, startIdx + PAGE_SIZE).map((a) => {
            const owned = ownedIds.has(a.id);
            const equipped = profile?.equippedArmorId === a.id;
            const previewed = previewGear.armorVestId === a.id;
            return (
              <div
                key={a.id}
                onClick={() => {
                  onPreviewGear({ armorVestId: a.id });
                  onPreviewGearChanged();
                }}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-right transition-colors cursor-pointer ${
                  equipped
                    ? 'bg-emerald-500/12 border-emerald-400/60 text-white'
                    : previewed
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/8'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-8 h-8 rounded-md border border-white/25 shrink-0 flex items-center justify-center"
                    style={{ background: `linear-gradient(135deg, ${a.color} 55%, ${a.accentColor} 100%)` }}
                  >
                    <Shield className="w-4 h-4 text-white drop-shadow" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold truncate">{a.nameAr}</div>
                    <div className="text-[10px] text-indigo-300 truncate">
                      {previewed && !owned
                        ? 'معاينة تجريبية على الدرع'
                        : `صد الطلقات -${Math.round(a.bulletReduction * 100)}% · +${a.armorBonus} درع`}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === a.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewGear({ armorVestId: a.id });
                    void handleBuyOrEquip(
                      'armor',
                      a.id,
                      a.nameAr,
                      a.price,
                      'equippedArmorId',
                      'armorVestId',
                    );
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-extrabold shrink-0 cursor-pointer ${
                    equipped
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : owned
                      ? 'bg-white/12 hover:bg-white/20 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {equipped ? 'مُجهّز' : owned ? 'تجهيز' : `${a.price} 🪙`}
                </button>
              </div>
            );
          })}

        {section === 'skins' &&
          filteredSkins.slice(startIdx, startIdx + PAGE_SIZE).map((s) => {
            const owned = ownedIds.has(s.id);
            const targetCfg = SKIN_TARGETS.find((t) => t.id === s.target)!;
            const equipped = profile?.[targetCfg.field] === s.id;
            const previewed = previewGear[targetCfg.previewField] === s.id;
            return (
              <div
                key={s.id}
                onClick={() => {
                  onPreviewGear({ [targetCfg.previewField]: s.id });
                  onPreviewGearChanged();
                }}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-right transition-colors cursor-pointer ${
                  equipped
                    ? 'bg-emerald-500/12 border-emerald-400/60 text-white'
                    : previewed
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/8'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-8 h-8 rounded-md border border-white/25 shrink-0 flex items-center justify-center"
                    style={{ background: `linear-gradient(135deg, ${s.bodyColor} 48%, ${s.effectColor} 100%)` }}
                  >
                    {equipped ? (
                      <Check className="w-4 h-4 text-white drop-shadow" />
                    ) : previewed && !owned ? (
                      <Eye className="w-3.5 h-3.5 text-amber-200 drop-shadow" />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold truncate">{s.nameAr}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {previewed && !owned ? 'معاينة تجريبية' : `${s.themeAr} · ${s.tierAr}`}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewGear({ [targetCfg.previewField]: s.id });
                    void handleBuyOrEquip(
                      'skin',
                      s.id,
                      s.nameAr,
                      s.price,
                      targetCfg.field,
                      targetCfg.previewField,
                    );
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-extrabold shrink-0 cursor-pointer ${
                    equipped
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : owned
                      ? 'bg-white/12 hover:bg-white/20 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {equipped ? 'مُجهّز' : owned ? 'تجهيز' : `${s.price} 🪙`}
                </button>
              </div>
            );
          })}
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
          <span>
            عرض {startIdx + 1} – {Math.min(totalItems, startIdx + PAGE_SIZE)} من أصل{' '}
            <span className="font-mono-num text-white font-bold">{totalItems}</span>
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded bg-white/8 hover:bg-white/15 disabled:opacity-40 text-white cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-num text-amber-300 font-bold px-2">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1 rounded bg-white/8 hover:bg-white/15 disabled:opacity-40 text-white cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
