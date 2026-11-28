import React from 'react';
import {
  ActiveFieldEffect,
  CombatantSnapshot,
  LootItemState,
  MAP_BUILDINGS,
  MAP_OBSTACLES,
  MAP_REGIONS,
  MatchMode,
  RecallTowerState,
  TEAM_COLORS,
  VehicleState,
  ZoneState,
  getMapRadius,
} from '../shared/gameTypes';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  localId: string;
  localTeamId: number;
  matchMode: MatchMode;
  players: CombatantSnapshot[];
  loot: LootItemState[];
  vehicles: VehicleState[];
  recallTowers?: RecallTowerState[];
  activeEffects?: ActiveFieldEffect[];
  zone: ZoneState;
  regionNameAr: string;
}

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  localId,
  localTeamId,
  matchMode,
  players,
  loot,
  vehicles,
  recallTowers = [],
  activeEffects = [],
  zone,
  regionNameAr,
}) => {
  const size = 152;
  const half = size / 2;
  const mapRadius = getMapRadius(matchMode);
  const scale = (size * 0.45) / mapRadius;

  const toMapX = (wx: number) => half + wx * scale;
  const toMapY = (wz: number) => half + wz * scale;

  const deg = ((-playerYaw * 180) / Math.PI) % 360;
  const airdrops = loot.filter((l) => l.kind === 'airdrop');
  const teammates = players.filter(
    (p) => p.alive && p.id !== localId && p.teamId === localTeamId,
  );
  const teamHex = TEAM_COLORS[localTeamId]?.hex || '#22d3ee';
  const showBr100 = matchMode === 'br_100';

  return (
    <div className="relative rounded-lg border border-white/15 bg-[#0c1015]/88 overflow-hidden shadow-lg w-[96px] h-[96px] sm:w-[152px] sm:h-[152px]">
      <svg className="w-full h-full" viewBox={`0 0 ${size} ${size}`}>
        {/* Island perimeter */}
        <circle
          cx={half}
          cy={half}
          r={mapRadius * scale}
          fill="#222b23"
          stroke="#4b5563"
          strokeWidth={1}
        />

        {/* Main Crossroads */}
        <line
          x1={half}
          y1={toMapY(-mapRadius * 0.88)}
          x2={half}
          y2={toMapY(mapRadius * 0.88)}
          stroke="#374151"
          strokeWidth={2.2}
        />
        <line
          x1={toMapX(-mapRadius * 0.88)}
          y1={half}
          x2={toMapX(mapRadius * 0.88)}
          y2={half}
          stroke="#374151"
          strokeWidth={2.2}
        />

        {/* Compounds & obstacles */}
        {MAP_OBSTACLES.map((ob) => {
          if (ob.br100Only && !showBr100) return null;
          return (
            <rect
              key={ob.id}
              x={toMapX(ob.x - ob.halfW)}
              y={toMapY(ob.z - ob.halfD)}
              width={Math.max(1.8, ob.halfW * 2 * scale)}
              height={Math.max(1.8, ob.halfD * 2 * scale)}
              fill="#64748b"
              opacity={0.72}
            />
          );
        })}

        {/* Multi-story climbable buildings */}
        {MAP_BUILDINGS.map((b) => {
          if (b.br100Only && !showBr100) return null;
          return (
            <rect
              key={b.id}
              x={toMapX(b.x - b.halfW)}
              y={toMapY(b.z - b.halfD)}
              width={Math.max(2.6, b.halfW * 2 * scale)}
              height={Math.max(2.6, b.halfD * 2 * scale)}
              fill="#b49a74"
              stroke="#fbbf24"
              strokeWidth={0.5}
              opacity={0.92}
            />
          );
        })}

        {/* Region markers on 100-player map */}
        {showBr100 &&
          MAP_REGIONS.map((reg) => (
            <circle
              key={reg.id}
              cx={toMapX(reg.x)}
              cy={toMapY(reg.z)}
              r={1.6}
              fill={reg.color}
              opacity={0.65}
            />
          ))}

        {/* Active Smoke & Fire Field Effects */}
        {activeEffects.map((eff) => (
          <circle
            key={eff.id}
            cx={toMapX(eff.x)}
            cy={toMapY(eff.z)}
            r={Math.max(2.5, eff.radius * scale)}
            fill={eff.kind === 'fire' ? '#f97316' : eff.color || '#cbd5e1'}
            opacity={eff.kind === 'fire' ? 0.65 : 0.45}
          />
        ))}

        {/* Zone Circles (BR Classic, BR 100 & 4-Squad) */}
        {(matchMode === 'br_classic' || matchMode === 'br_100' || matchMode === 'quad_squad') && (
          <>
            <circle
              cx={toMapX(zone.targetX)}
              cy={toMapY(zone.targetZ)}
              r={Math.max(2, zone.targetRadius * scale)}
              fill="none"
              stroke="#f8fafc"
              strokeWidth={1}
              strokeDasharray="3 3"
              opacity={0.7}
            />
            <circle
              cx={toMapX(zone.currentX)}
              cy={toMapY(zone.currentZ)}
              r={Math.max(2, zone.currentRadius * scale)}
              fill="none"
              stroke="#3b82f6"
              strokeWidth={1.6}
            />
          </>
        )}

        {/* Drivable Vehicles */}
        {vehicles.map((v) => {
          if (v.hp <= 0) return null;
          return (
            <rect
              key={v.id}
              x={toMapX(v.x) - 2}
              y={toMapY(v.z) - 1.5}
              width={4}
              height={3}
              rx={0.6}
              fill={v.driverId ? '#38bdf8' : '#f59e0b'}
              stroke="#0c1015"
              strokeWidth={0.5}
            />
          );
        })}

        {/* Recall Towers */}
        {recallTowers.map((tower) => {
          const tx = toMapX(tower.x);
          const ty = toMapY(tower.z);
          return (
            <g key={tower.id}>
              <circle cx={tx} cy={ty} r={5.2} fill="none" stroke="#22d3ee" strokeWidth={0.9} opacity={0.7} />
              <polygon
                points={`${tx},${ty - 3.6} ${tx + 3.6},${ty} ${tx},${ty + 3.6} ${tx - 3.6},${ty}`}
                fill="#22d3ee"
                stroke="#083344"
                strokeWidth={0.7}
              />
            </g>
          );
        })}

        {/* Airdrops */}
        {airdrops.map((ad) => (
          <rect
            key={ad.id}
            x={toMapX(ad.x) - 3}
            y={toMapY(ad.z) - 3}
            width={6}
            height={6}
            fill="#ef4444"
            stroke="#fbbf24"
            strokeWidth={1}
          />
        ))}

        {/* Teammates (Knocked shown in bright orange) */}
        {teammates.map((tm) => (
          <circle
            key={tm.id}
            cx={toMapX(tm.x)}
            cy={toMapY(tm.z)}
            r={tm.knocked ? 3.5 : 3.0}
            fill={tm.knocked ? '#f97316' : teamHex}
            stroke={tm.knocked ? '#fff' : '#083344'}
            strokeWidth={1}
          />
        ))}

        {/* Local player arrow */}
        <g transform={`translate(${toMapX(playerX)}, ${toMapY(playerZ)}) rotate(${deg})`}>
          <polygon points="0,-5 3.6,4 0,2 -3.6,4" fill="#f59e0b" stroke="#0b0e12" strokeWidth={0.8} />
        </g>
      </svg>

      {/* Current Region Label */}
      <div className="absolute bottom-1 inset-x-1 text-center pointer-events-none">
        <span className="inline-block bg-[#0b0e12]/85 border border-white/15 rounded px-1.5 py-0.5 text-[9px] font-bold text-amber-300 truncate max-w-full">
          {regionNameAr}
        </span>
      </div>
    </div>
  );
};
