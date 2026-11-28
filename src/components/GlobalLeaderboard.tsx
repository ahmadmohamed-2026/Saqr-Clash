import React from 'react';
import { Award, RefreshCw, Skull, Trophy } from 'lucide-react';
import { LeaderboardEntry, OUTFITS } from '../shared/gameTypes';

interface GlobalLeaderboardProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
  currentPlayerName: string;
  onRefresh: () => void;
}

export const GlobalLeaderboard: React.FC<GlobalLeaderboardProps> = ({
  entries,
  loading,
  error,
  currentPlayerName,
  onRefresh,
}) => {
  const normalizedMe = currentPlayerName.trim().toLowerCase();

  return (
    <div className="pt-3 space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Trophy className="w-3.5 h-3.5 text-amber-400" />
          <span>أفضل 10 مقاتلين عالمياً حسب إجمالي الانتصارات والإقصاءات</span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-white/8 hover:bg-white/14 text-slate-200 rounded transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {error ? (
        <div className="py-4 text-center text-xs text-rose-400 bg-white/4 rounded-lg border border-white/10">
          {error}
        </div>
      ) : loading && entries.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-400 bg-white/4 rounded-lg border border-white/10">
          جاري تحميل لوحة الصدارة...
        </div>
      ) : entries.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-400 bg-white/4 rounded-lg border border-white/10">
          لا توجد نتائج مسجلة بعد — ابدأ أول معركة لتتصدر القائمة!
        </div>
      ) : (
        <div className="max-h-[168px] overflow-y-auto tactical-scroll rounded-lg border border-white/10 bg-white/3">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[11px] text-slate-400 bg-white/4 sticky top-0 bg-[#10151c]">
                <th className="py-1.5 px-3 font-medium w-12">#</th>
                <th className="py-1.5 px-2 font-medium">المقاتل</th>
                <th className="py-1.5 px-2 font-medium text-center">الانتصارات</th>
                <th className="py-1.5 px-2 font-medium text-center">الإقصاءات</th>
                <th className="py-1.5 px-2 font-medium text-center">المباريات</th>
                <th className="py-1.5 px-3 font-medium text-center">المعدل</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, idx) => {
                const rank = idx + 1;
                const outfit = OUTFITS.find((o) => o.id === entry.outfitId);
                const isMe = entry.playerKey === normalizedMe;
                const avgKills = entry.matches > 0 ? (entry.kills / entry.matches).toFixed(1) : '0.0';
                const rankColor =
                  rank === 1
                    ? 'text-amber-400'
                    : rank === 2
                    ? 'text-slate-200'
                    : rank === 3
                    ? 'text-orange-400'
                    : 'text-slate-400';

                return (
                  <tr
                    key={entry.playerKey}
                    className={`border-b border-white/6 last:border-b-0 ${
                      isMe ? 'bg-amber-500/12' : 'hover:bg-white/4'
                    }`}
                  >
                    <td className={`py-1.5 px-3 font-mono-num font-bold ${rankColor}`}>
                      <span className="inline-flex items-center gap-1">
                        {rank <= 3 && <Award className="w-3.5 h-3.5" />}
                        {rank}
                      </span>
                    </td>
                    <td className="py-1.5 px-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20"
                          style={{ backgroundColor: outfit?.accentColor || '#f59e0b' }}
                        />
                        <span className={`font-semibold truncate max-w-[150px] ${isMe ? 'text-amber-300' : 'text-white'}`}>
                          {entry.name} {isMe ? '(أنت)' : ''}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-2 text-center font-mono-num font-bold text-amber-400">
                      {entry.wins}
                    </td>
                    <td className="py-1.5 px-2 text-center font-mono-num font-bold text-emerald-400">
                      <span className="inline-flex items-center gap-1 justify-center">
                        <Skull className="w-3 h-3 opacity-75" />
                        {entry.kills}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 text-center font-mono-num text-slate-300">
                      {entry.matches}
                    </td>
                    <td className="py-1.5 px-3 text-center font-mono-num text-cyan-300">
                      {avgKills}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
