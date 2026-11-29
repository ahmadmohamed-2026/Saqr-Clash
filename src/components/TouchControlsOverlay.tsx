import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bomb,
  Car,
  CloudFog,
  Crosshair,
  Eye,
  Flame,
  Hand,
  HeartHandshake,
  MessageSquare,
  Radio,
  Repeat,
  RotateCw,
  ZoomIn,
} from 'lucide-react';
import { ControlSettings, WEAPONS } from '../shared/gameTypes';
import { ActiveEquipmentSlot, HudSnapshot } from '../game/GameEngine';

interface TouchControlsOverlayProps {
  hud: HudSnapshot;
  settings: ControlSettings;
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
  onOpenQuickChat: () => void;
}

export const TouchControlsOverlay: React.FC<TouchControlsOverlayProps> = ({
  hud,
  settings,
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
  onOpenQuickChat,
}) => {
  const padSizePx =
    settings.joystickSize === 'small' ? 102 : settings.joystickSize === 'large' ? 146 : 124;
  const maxRadius = padSizePx * 0.38;

  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const lookPointerIdRef = useRef<number | null>(null);
  const lastLookPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const firePointerIdRef = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joySprinting, setJoySprinting] = useState(false);
  const [driveState, setDriveState] = useState<{
    gas: boolean;
    brake: boolean;
    left: boolean;
    right: boolean;
  }>({ gas: false, brake: false, left: false, right: false });

  useEffect(() => {
    const throttle = (driveState.gas ? 1 : 0) - (driveState.brake ? 1 : 0);
    const steer = (driveState.left ? 1 : 0) - (driveState.right ? 1 : 0);
    onVirtualDrive(throttle, steer);
  }, [driveState, onVirtualDrive]);

  useEffect(() => {
    return () => {
      onVirtualMove(0, 0, false);
      onVirtualDrive(0, 0);
      onVirtualFire(false);
    };
  }, [onVirtualDrive, onVirtualFire, onVirtualMove]);

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });

    const normX = dx / maxRadius;
    const normY = -dy / maxRadius; // up on screen = forward (+1)
    const sprint = normY > 0.78 && dist > maxRadius * 0.8;
    setJoySprinting(sprint);
    onVirtualMove(normX, normY, sprint);
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    setJoySprinting(false);
    onVirtualMove(0, 0, false);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== null) return;
    lookPointerIdRef.current = e.pointerId;
    lastLookPosRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture issues on some iOS Safari views
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPosRef.current.x;
    const dy = e.clientY - lastLookPosRef.current.y;
    lastLookPosRef.current = { x: e.clientX, y: e.clientY };
    onTouchLookDelta(dx * settings.touchSensitivity, dy * settings.touchSensitivity);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current === e.pointerId) {
      lookPointerIdRef.current = null;
    }
  };

  const btnStyle: React.CSSProperties = {
    opacity: settings.touchOpacity,
  };

  const activeWeapon = WEAPONS[hud.weaponId];
  const canCycleZoom = activeWeapon && activeWeapon.scopeZoomX >= 2 && hud.isAds && hud.activeSlot === 'weapon';

  const FireIcon =
    hud.activeSlot === 'grenade'
      ? Bomb
      : hud.activeSlot === 'smoke'
      ? CloudFog
      : hud.activeSlot === 'molotov'
      ? Flame
      : Crosshair;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none touch-none overflow-hidden">
      {/* Open Camera Drag Aim Surface (multi-touch safe behind buttons) */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="pointer-events-auto fixed inset-0 touch-none"
      />

      {hud.drivingVehicle ? (
        /* Mobile Vehicle Steering & Pedals */
        <>
          <div
            style={btnStyle}
            className="pointer-events-auto fixed bottom-24 left-4 flex items-center gap-2.5 z-20 touch-none"
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                setDriveState((d) => ({ ...d, left: true }));
              }}
              onPointerUp={() => setDriveState((d) => ({ ...d, left: false }))}
              onPointerCancel={() => setDriveState((d) => ({ ...d, left: false }))}
              onPointerLeave={() => setDriveState((d) => ({ ...d, left: false }))}
              className="w-16 h-16 rounded-2xl bg-[#0c1015]/85 border-2 border-cyan-400/50 active:bg-cyan-500/30 text-white flex flex-col items-center justify-center shadow-xl"
            >
              <ArrowLeft className="w-6 h-6 text-cyan-300" />
              <span className="text-[10px] font-bold">يسار</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                setDriveState((d) => ({ ...d, right: true }));
              }}
              onPointerUp={() => setDriveState((d) => ({ ...d, right: false }))}
              onPointerCancel={() => setDriveState((d) => ({ ...d, right: false }))}
              onPointerLeave={() => setDriveState((d) => ({ ...d, right: false }))}
              className="w-16 h-16 rounded-2xl bg-[#0c1015]/85 border-2 border-cyan-400/50 active:bg-cyan-500/30 text-white flex flex-col items-center justify-center shadow-xl"
            >
              <ArrowRight className="w-6 h-6 text-cyan-300" />
              <span className="text-[10px] font-bold">يمين</span>
            </button>
          </div>

          <div
            style={btnStyle}
            className="pointer-events-auto fixed bottom-24 right-4 flex flex-col items-end gap-2.5 z-20 touch-none"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleVehicle();
              }}
              className="px-4 py-2 rounded-xl bg-rose-600/85 border border-rose-300/70 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg"
            >
              <Car className="w-4 h-4" />
              <span>نزول من السيارة</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDriveState((d) => ({ ...d, brake: true }));
                }}
                onPointerUp={() => setDriveState((d) => ({ ...d, brake: false }))}
                onPointerCancel={() => setDriveState((d) => ({ ...d, brake: false }))}
                onPointerLeave={() => setDriveState((d) => ({ ...d, brake: false }))}
                className="w-16 h-16 rounded-2xl bg-[#0c1015]/85 border-2 border-rose-400/50 active:bg-rose-500/30 text-white flex flex-col items-center justify-center shadow-xl"
              >
                <ArrowDown className="w-6 h-6 text-rose-300" />
                <span className="text-[10px] font-bold">رجوع</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDriveState((d) => ({ ...d, gas: true }));
                }}
                onPointerUp={() => setDriveState((d) => ({ ...d, gas: false }))}
                onPointerCancel={() => setDriveState((d) => ({ ...d, gas: false }))}
                onPointerLeave={() => setDriveState((d) => ({ ...d, gas: false }))}
                className="w-18 h-20 rounded-2xl bg-emerald-600/80 border-2 border-emerald-300/75 active:bg-emerald-500 text-white flex flex-col items-center justify-center shadow-xl"
              >
                <ArrowUp className="w-7 h-7" />
                <span className="text-[11px] font-extrabold">بنزين</span>
              </button>
            </div>
          </div>
        </>
      ) : (
        /* On-Foot Mobile Analog Stick & Action Cluster */
        <>
          {/* Bottom-Left Analog Joystick */}
          <div
            ref={joyRef}
            style={{ width: padSizePx, height: padSizePx, opacity: settings.touchOpacity }}
            onPointerDown={(e) => {
              e.stopPropagation();
              joyPointerIdRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Safe fallback
              }
              updateJoystickFromClient(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joyPointerIdRef.current !== e.pointerId) return;
              updateJoystickFromClient(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (joyPointerIdRef.current === e.pointerId) resetJoystick();
            }}
            onPointerCancel={(e) => {
              if (joyPointerIdRef.current === e.pointerId) resetJoystick();
            }}
            className={`pointer-events-auto fixed bottom-24 left-4 rounded-full border-2 flex items-center justify-center z-20 touch-none ${
              joySprinting
                ? 'bg-amber-500/22 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.35)]'
                : 'bg-[#0c1015]/78 border-white/25'
            }`}
          >
            <div className="absolute inset-2 rounded-full border border-white/10 pointer-events-none" />
            <div
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
              className={`w-12 h-12 rounded-full border-2 pointer-events-none transition-transform duration-75 flex items-center justify-center ${
                joySprinting
                  ? 'bg-amber-400 border-white text-slate-950'
                  : 'bg-white/25 border-white/70 text-white'
              }`}
            >
              <span className="text-[9px] font-extrabold">{joySprinting ? 'ركض' : ''}</span>
            </div>
          </div>

          {/* Contextual Action Buttons (Loot / Revive / Recall / Vehicle Enter) */}
          <div
            style={btnStyle}
            className="pointer-events-auto fixed bottom-56 right-4 flex flex-col items-end gap-2 z-20 touch-none"
          >
            {hud.nearbyKnockedTeammate && !hud.knocked && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInteract();
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600/90 border border-emerald-300 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl"
              >
                <HeartHandshake className="w-4 h-4" />
                <span>إنعاش {hud.nearbyKnockedTeammate.name}</span>
              </button>
            )}

            {!hud.nearbyKnockedTeammate && hud.nearbyRecallTower && !hud.knocked && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInteract();
                }}
                className="px-3.5 py-2 rounded-xl bg-cyan-600/90 border border-cyan-300 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl"
              >
                <Radio className="w-4 h-4" />
                <span>تشغيل {hud.nearbyRecallTower.nameAr}</span>
              </button>
            )}

            {!hud.nearbyKnockedTeammate && !hud.nearbyRecallTower && hud.nearbyLoot && !hud.knocked && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInteract();
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-500/90 border border-amber-200 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-xl"
              >
                <Hand className="w-4 h-4" />
                <span>التقاط</span>
              </button>
            )}

            {hud.nearbyVehicle && !hud.knocked && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVehicle();
                }}
                className="px-3.5 py-2 rounded-xl bg-cyan-500/90 border border-white/60 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-xl"
              >
                <Car className="w-4 h-4" />
                <span>ركوب السيارة</span>
              </button>
            )}
          </div>

          {/* Bottom-Right Tactical Fire, Scope, Jump, Crouch, Reload & Swap Cluster */}
          {!hud.knocked && (
            <div
              style={btnStyle}
              className="pointer-events-auto fixed bottom-24 right-3 flex items-end gap-2.5 z-20 touch-none"
            >
              {/* Left side of cluster: Utility Actions */}
              <div className="flex flex-col items-end gap-2">
                <div className="flex items-center gap-2">
                  {canCycleZoom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCycleZoom();
                      }}
                      className="w-11 h-11 rounded-full bg-[#0c1015]/88 border border-amber-400/70 text-amber-300 flex flex-col items-center justify-center shadow-lg"
                    >
                      <ZoomIn className="w-4 h-4" />
                      <span className="text-[9px] font-mono-num font-bold">{hud.scopeZoomX}x</span>
                    </button>
                  )}

                  {hud.reserveWeaponId && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSwapWeapon();
                      }}
                      className="w-11 h-11 rounded-full bg-[#0c1015]/85 border border-white/25 text-slate-100 flex items-center justify-center shadow-lg"
                      title="تبديل السلاح"
                    >
                      <Repeat className="w-4 h-4 text-amber-300" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenQuickChat();
                    }}
                    className="w-11 h-11 rounded-full bg-[#0c1015]/85 border border-cyan-400/50 text-cyan-300 flex items-center justify-center shadow-lg"
                    title="عجلة التواصل السريع"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReload();
                    }}
                    className="w-11 h-11 rounded-full bg-[#0c1015]/85 border border-white/25 text-slate-100 flex items-center justify-center shadow-lg"
                    title="تعبئة"
                  >
                    <RotateCw className="w-4 h-4 text-cyan-300" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCrouch();
                    }}
                    className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center text-[10px] font-bold shadow-lg ${
                      hud.sliding
                        ? 'bg-cyan-400 border-white text-slate-950 scale-95'
                        : joySprinting
                        ? 'bg-amber-500/85 border-amber-200 text-slate-950'
                        : hud.crouching
                        ? 'bg-amber-500/85 border-amber-200 text-slate-950'
                        : 'bg-[#0c1015]/85 border-white/25 text-white'
                    }`}
                  >
                    <span>{hud.sliding ? 'يتزحلق' : joySprinting ? 'تزحلق' : 'انحناء'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onJump();
                    }}
                    className="w-12 h-12 rounded-full bg-[#0c1015]/85 border border-white/25 active:bg-white/20 text-white flex flex-col items-center justify-center text-[10px] font-bold shadow-lg"
                  >
                    <ArrowUp className="w-4 h-4" />
                    <span>قفز</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleAds();
                    }}
                    className={`w-13 h-13 rounded-full border-2 flex flex-col items-center justify-center text-[10px] font-extrabold shadow-lg ${
                      hud.isAds
                        ? 'bg-cyan-500/85 border-white text-slate-950'
                        : 'bg-[#0c1015]/85 border-cyan-400/60 text-cyan-200'
                    }`}
                  >
                    <Eye className="w-4 h-4" />
                    <span>منظار</span>
                  </button>
                </div>
              </div>

              {/* Large Primary Fire / Throw Thumb Button */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  firePointerIdRef.current = e.pointerId;
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Safe fallback
                  }
                  onVirtualFire(true);
                }}
                onPointerUp={(e) => {
                  if (firePointerIdRef.current === e.pointerId) {
                    firePointerIdRef.current = null;
                    onVirtualFire(false);
                  }
                }}
                onPointerCancel={(e) => {
                  if (firePointerIdRef.current === e.pointerId) {
                    firePointerIdRef.current = null;
                    onVirtualFire(false);
                  }
                }}
                className={`w-20 h-20 rounded-full border-2 flex flex-col items-center justify-center shadow-2xl active:scale-95 transition-transform ${
                  hud.activeSlot !== 'weapon'
                    ? 'bg-rose-600/90 border-rose-200 text-white'
                    : 'bg-amber-500/90 border-amber-200 text-slate-950'
                }`}
              >
                <FireIcon className="w-7 h-7" />
                <span className="text-[11px] font-black mt-0.5">
                  {hud.activeSlot === 'weapon' ? 'إطلاق' : 'رمي'}
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
