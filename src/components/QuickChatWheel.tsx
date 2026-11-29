import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Flame,
  HeartPulse,
  MessageSquare,
  Package,
  Radio,
  Shield,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { QUICK_CHAT_PRESETS, QuickChatPresetId } from '../shared/gameTypes';

interface QuickChatWheelProps {
  open: boolean;
  effectiveIsMobile: boolean;
  highlightedRef: React.MutableRefObject<QuickChatPresetId | null>;
  onSelect: (presetId: QuickChatPresetId) => void;
  onClose: () => void;
}

function getPresetIcon(id: QuickChatPresetId) {
  switch (id) {
    case 'enemy_ahead':
      return Crosshair;
    case 'attack_now':
      return Flame;
    case 'need_ammo':
      return Package;
    case 'need_medkit':
      return HeartPulse;
    case 'cover_me':
      return Shield;
    case 'regroup':
      return Users;
    case 'take_cover':
      return AlertTriangle;
    case 'roger_thanks':
      return ThumbsUp;
    default:
      return MessageSquare;
  }
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeSectorPath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
) {
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, endAngle);
  const p3 = polarToCartesian(cx, cy, innerR, endAngle);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const QuickChatWheel: React.FC<QuickChatWheelProps> = ({
  open,
  effectiveIsMobile,
  highlightedRef,
  onSelect,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [cursorOffset, setCursorOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const virtualCursorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const activeIdxRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      virtualCursorRef.current = { x: 0, y: 0 };
      activeIdxRef.current = null;
      highlightedRef.current = null;
      setActiveIndex(null);
      setCursorOffset({ x: 0, y: 0 });
      return;
    }

    const sectorAngle = (Math.PI * 2) / QUICK_CHAT_PRESETS.length;
    const updateSelectionFromOffset = (dx: number, dy: number) => {
      const dist = Math.hypot(dx, dy);
      if (dist < 26) {
        activeIdxRef.current = null;
        highlightedRef.current = null;
        setActiveIndex(null);
        return;
      }
      // Shift by +PI/2 (so index 0 is straight up) + half sector so slice borders align cleanly
      let norm = Math.atan2(dy, dx) + Math.PI / 2 + sectorAngle / 2;
      norm = ((norm % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const idx = Math.floor(norm / sectorAngle) % QUICK_CHAT_PRESETS.length;
      activeIdxRef.current = idx;
      highlightedRef.current = QUICK_CHAT_PRESETS[idx].id;
      setActiveIndex(idx);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement) {
        const nextX = virtualCursorRef.current.x + e.movementX;
        const nextY = virtualCursorRef.current.y + e.movementY;
        const d = Math.hypot(nextX, nextY);
        const maxR = 118;
        if (d > maxR) {
          virtualCursorRef.current = { x: (nextX / d) * maxR, y: (nextY / d) * maxR };
        } else {
          virtualCursorRef.current = { x: nextX, y: nextY };
        }
        setCursorOffset(virtualCursorRef.current);
        updateSelectionFromOffset(virtualCursorRef.current.x, virtualCursorRef.current.y);
      } else {
        const dx = e.clientX - window.innerWidth / 2;
        const dy = e.clientY - window.innerHeight / 2;
        const d = Math.hypot(dx, dy);
        const maxR = 118;
        setCursorOffset(d > maxR ? { x: (dx / d) * maxR, y: (dy / d) * maxR } : { x: dx, y: dy });
        updateSelectionFromOffset(dx, dy);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 2) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.button === 0 && document.pointerLockElement) {
        const idx = activeIdxRef.current;
        if (idx !== null) {
          onSelect(QUICK_CHAT_PRESETS[idx].id);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [highlightedRef, onClose, onSelect, open]);

  if (!open) return null;

  const size = effectiveIsMobile ? 290 : 352;
  const cx = size / 2;
  const cy = size / 2;
  const innerR = effectiveIsMobile ? 44 : 54;
  const outerR = effectiveIsMobile ? 140 : 170;
  const labelR = effectiveIsMobile ? 96 : 117;
  const sectorStep = (Math.PI * 2) / QUICK_CHAT_PRESETS.length;
  const activePreset = activeIndex !== null ? QUICK_CHAT_PRESETS[activeIndex] : null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/25 pointer-events-auto select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {/* Radial SVG Slices */}
        <svg width={size} height={size} className="overflow-visible drop-shadow-2xl">
          <circle
            cx={cx}
            cy={cy}
            r={outerR + 3}
            fill="rgba(10, 14, 20, 0.72)"
            stroke="rgba(255, 255, 255, 0.14)"
            strokeWidth="1.5"
          />
          {QUICK_CHAT_PRESETS.map((preset, idx) => {
            const centerAngle = -Math.PI / 2 + idx * sectorStep;
            const startAngle = centerAngle - sectorStep / 2 + 0.024;
            const endAngle = centerAngle + sectorStep / 2 - 0.024;
            const isSelected = activeIndex === idx;
            return (
              <path
                key={preset.id}
                d={describeSectorPath(cx, cy, innerR, outerR, startAngle, endAngle)}
                fill={isSelected ? `${preset.colorHex}40` : 'rgba(18, 24, 34, 0.88)'}
                stroke={isSelected ? preset.colorHex : 'rgba(255, 255, 255, 0.14)'}
                strokeWidth={isSelected ? 2.2 : 1}
                className="cursor-pointer transition-colors duration-100"
                onMouseEnter={() => {
                  activeIdxRef.current = idx;
                  highlightedRef.current = preset.id;
                  setActiveIndex(idx);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(preset.id);
                }}
              />
            );
          })}
        </svg>

        {/* Slice Labels & Icons */}
        {QUICK_CHAT_PRESETS.map((preset, idx) => {
          const angle = -Math.PI / 2 + idx * sectorStep;
          const pos = polarToCartesian(cx, cy, labelR, angle);
          const Icon = getPresetIcon(preset.id);
          const isSelected = activeIndex === idx;
          return (
            <button
              key={preset.id}
              type="button"
              onMouseEnter={() => {
                activeIdxRef.current = idx;
                highlightedRef.current = preset.id;
                setActiveIndex(idx);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(preset.id);
              }}
              style={{
                left: pos.x,
                top: pos.y,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute flex flex-col items-center justify-center text-center pointer-events-auto cursor-pointer px-1 rounded transition-transform duration-100 ${
                isSelected ? 'scale-110' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <Icon
                className={effectiveIsMobile ? 'w-4 h-4 mb-0.5' : 'w-5 h-5 mb-1'}
                style={{ color: preset.colorHex }}
              />
              <span
                className={`font-extrabold leading-tight whitespace-nowrap ${
                  effectiveIsMobile ? 'text-[10px]' : 'text-[11px]'
                } ${isSelected ? 'text-white' : 'text-slate-200'}`}
              >
                {preset.shortAr}
              </span>
              {!effectiveIsMobile && (
                <span className="font-mono-num text-[9px] text-slate-400 mt-0.5">
                  [{idx + 1}]
                </span>
              )}
            </button>
          );
        })}

        {/* Virtual Pointer Reticle (helpful when mouse is pointer-locked) */}
        {!effectiveIsMobile && (
          <div
            className="pointer-events-none absolute w-2.5 h-2.5 rounded-full border border-white bg-amber-400 shadow"
            style={{
              left: cx + cursorOffset.x,
              top: cy + cursorOffset.y,
              transform: 'translate(-50%, -50%)',
            }}
          />
        )}

        {/* Center Cancel / Active Preview Hub */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (activePreset) {
              onSelect(activePreset.id);
            } else {
              onClose();
            }
          }}
          style={{ width: innerR * 1.9, height: innerR * 1.9 }}
          className="absolute rounded-full bg-[#0c1015]/95 border-2 border-white/25 hover:border-amber-400/70 flex flex-col items-center justify-center text-center px-2 shadow-xl cursor-pointer"
        >
          {activePreset ? (
            <>
              <Radio className="w-4 h-4 mb-0.5" style={{ color: activePreset.colorHex }} />
              <span className="text-[10px] font-black text-white leading-tight">
                {activePreset.shortAr}
              </span>
            </>
          ) : (
            <>
              <X className="w-4 h-4 text-slate-400 mb-0.5" />
              <span className="text-[10px] font-bold text-slate-300">إلغاء</span>
            </>
          )}
        </button>

        {/* Bottom instruction strip */}
        <div className="pointer-events-none absolute -bottom-9 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#0c1015]/90 border border-white/15 rounded-md px-3 py-1 text-[11px] font-semibold text-slate-200">
          {effectiveIsMobile
            ? 'اختر رسالة سريعة لإرسالها لأعضاء فريقك'
            : 'حرّك الماوس أو اضغط [1–8] للإرسال · حرر [B] أو انقر للإرسال'}
        </div>
      </div>
    </div>
  );
};
