import React, { useState } from 'react';
import {
  Check,
  Copy,
  DoorOpen,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { MODE_CONFIGS, MatchMode } from '../shared/gameTypes';
import { FriendEntry, RoomInviteEntry } from '../shared/playerId';
import { useFriends } from '../contexts/FriendsContext';
import { AvatarBadge } from './AvatarBadge';

interface FriendsTabProps {
  currentRoomCode: string;
  currentMode: MatchMode;
  onInviteFriendToPrivateRoom: (friend: FriendEntry) => Promise<void>;
  onAcceptRoomInvite: (invite: RoomInviteEntry) => Promise<void>;
}

export const FriendsTab: React.FC<FriendsTabProps> = ({
  currentRoomCode,
  currentMode,
  onInviteFriendToPrivateRoom,
  onAcceptRoomInvite,
}) => {
  const {
    myPlayerId,
    friends,
    incomingRequests,
    outgoingRequests,
    incomingInvites,
    loading,
    canUseSocial,
    sendFriendRequestById,
    acceptFriendRequest,
    declineOrRemoveFriend,
    respondToRoomInvite,
  } = useFriends();

  const [playerIdDraft, setPlayerIdDraft] = useState('');
  const [submittingAdd, setSubmittingAdd] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedMyId, setCopiedMyId] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleCopyMyId = () => {
    if (!myPlayerId) return;
    navigator.clipboard?.writeText(myPlayerId).catch(() => {});
    setCopiedMyId(true);
    window.setTimeout(() => setCopiedMyId(false), 1800);
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingAdd || !playerIdDraft.trim()) return;
    setSubmittingAdd(true);
    setFeedback(null);
    try {
      const res = await sendFriendRequestById(playerIdDraft);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setPlayerIdDraft('');
      }
    } finally {
      setSubmittingAdd(false);
    }
  };

  const handleAcceptRequest = async (friendshipId: string) => {
    setBusyId(friendshipId);
    setFeedback(null);
    try {
      const res = await acceptFriendRequest(friendshipId);
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (friendshipId: string) => {
    setBusyId(friendshipId);
    setFeedback(null);
    try {
      const res = await declineOrRemoveFriend(friendshipId);
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleInvite = async (friend: FriendEntry) => {
    setBusyId(friend.friendshipId);
    setFeedback(null);
    try {
      await onInviteFriendToPrivateRoom(friend);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="pt-3 space-y-3">
      {/* Row 1: My Player ID + Add Friend by Player ID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        <div className="lg:col-span-5 bg-white/5 border border-amber-400/35 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] text-slate-400 font-semibold">معرف اللاعب الخاص بك (Player ID)</div>
            <div className="font-mono-num text-base font-black text-amber-300 tracking-wider mt-0.5">
              {myPlayerId || '---'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyMyId}
            disabled={!myPlayerId}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-amber-500/18 hover:bg-amber-500/28 disabled:opacity-40 text-amber-200 border border-amber-400/45 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {copiedMyId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedMyId ? 'تم النسخ!' : 'نسخ ID'}</span>
          </button>
        </div>

        <form
          onSubmit={(e) => void handleAddFriend(e)}
          className="lg:col-span-7 bg-white/5 border border-white/12 rounded-xl px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300 shrink-0">
            <UserPlus className="w-4 h-4" />
            <span>إضافة صديق بالمعرف:</span>
          </div>
          <input
            type="text"
            dir="ltr"
            value={playerIdDraft}
            onChange={(e) => setPlayerIdDraft(e.target.value)}
            maxLength={16}
            placeholder="SH-7K4M9P"
            className="font-mono-num flex-1 min-w-[140px] bg-[#0c1015]/90 border border-white/15 rounded-lg px-3 py-1.5 text-xs font-bold text-amber-300 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 text-left uppercase"
          />
          <button
            type="submit"
            disabled={submittingAdd || !canUseSocial}
            className="px-4 py-1.5 text-xs font-extrabold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-45 text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {submittingAdd ? 'جاري الإرسال...' : 'إرسال طلب صداقة'}
          </button>
        </form>
      </div>

      {!canUseSocial && (
        <div className="text-xs text-amber-200 bg-amber-500/12 border border-amber-400/35 rounded-xl px-3.5 py-2.5">
          أنت حالياً في وضع اللعب المحلي. سجل الدخول بحساب Google أو برقم الهاتف عبر الإنترنت لتتمكن من إضافة الأصدقاء ودعوتهم لغرفتك الخاصة.
        </div>
      )}

      {feedback && (
        <div
          className={`text-xs font-bold px-3.5 py-2 rounded-lg border ${
            feedback.ok
              ? 'bg-emerald-500/12 border-emerald-400/45 text-emerald-300'
              : 'bg-rose-500/12 border-rose-500/40 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Row 2: Incoming Private Room Invites */}
      {incomingInvites.length > 0 && (
        <div className="bg-emerald-500/10 border border-emerald-400/45 rounded-xl p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-300">
            <DoorOpen className="w-4 h-4" />
            <span>دعوات غرف خاصة ({incomingInvites.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {incomingInvites.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-2 bg-[#0c1015]/85 border border-emerald-400/35 rounded-lg p-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarBadge avatarId={inv.fromAvatarId} name={inv.fromName} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">{inv.fromName}</div>
                    <div className="text-[11px] text-emerald-300 truncate">
                      غرفة <span className="font-mono-num font-bold text-amber-300">{inv.roomCode}</span> ·{' '}
                      {MODE_CONFIGS[inv.mode]?.shortAr || 'روم الأصدقاء'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onAcceptRoomInvite(inv)}
                    className="px-3 py-1.5 text-[11px] font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-md cursor-pointer"
                  >
                    قبول ودخول
                  </button>
                  <button
                    type="button"
                    onClick={() => void respondToRoomInvite(inv.id, 'declined')}
                    className="p-1.5 bg-white/8 hover:bg-rose-500/25 text-slate-300 hover:text-rose-300 rounded-md cursor-pointer"
                    title="رفض الدعوة"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 3: Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <div className="bg-cyan-500/8 border border-cyan-400/35 rounded-xl p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-cyan-300">
            <UserCheck className="w-4 h-4" />
            <span>طلبات صداقة واردة ({incomingRequests.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {incomingRequests.map((req) => (
              <div
                key={req.friendshipId}
                className="flex items-center justify-between gap-2 bg-[#0c1015]/85 border border-white/12 rounded-lg p-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AvatarBadge avatarId={req.friendAvatarId} name={req.friendName} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{req.friendName}</div>
                    <div className="font-mono-num text-[10px] text-amber-300">{req.friendPlayerId}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === req.friendshipId}
                    onClick={() => void handleAcceptRequest(req.friendshipId)}
                    className="px-2.5 py-1 text-[11px] font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded cursor-pointer"
                  >
                    قبول
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.friendshipId}
                    onClick={() => void handleRemove(req.friendshipId)}
                    className="px-2 py-1 text-[11px] font-bold bg-white/8 hover:bg-rose-500/25 text-slate-300 hover:text-rose-200 rounded cursor-pointer"
                  >
                    رفض
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 4: Accepted Friends List */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-extrabold text-white">
            <Users className="w-4 h-4 text-amber-400" />
            <span>قائمة الأصدقاء ({friends.length})</span>
          </div>
          <span className="text-[11px] text-slate-400">
            غرفتك الحالية:{' '}
            <span className="font-mono-num font-bold text-amber-300">{currentRoomCode}</span>{' '}
            · {MODE_CONFIGS[currentMode]?.shortAr}
          </span>
        </div>

        {loading && friends.length === 0 ? (
          <div className="text-xs text-slate-400 py-4 text-center bg-white/4 border border-white/10 rounded-xl">
            جاري تحميل قائمة الأصدقاء...
          </div>
        ) : friends.length === 0 ? (
          <div className="text-xs text-slate-400 py-5 px-4 text-center bg-white/4 border border-white/10 rounded-xl">
            لا يوجد أصدقاء في قائمتك بعد. انسخ معرف اللاعب الخاص بك <span className="font-mono-num text-amber-300 font-bold">{myPlayerId}</span> وأرسله لصديقك أو أضفه عبر معرفه أعلاه.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {friends.map((friend) => (
              <div
                key={friend.friendshipId}
                className="flex items-center justify-between gap-2 bg-white/5 border border-white/12 rounded-xl p-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarBadge avatarId={friend.friendAvatarId} name={friend.friendName} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">{friend.friendName}</div>
                    <div className="font-mono-num text-[10px] text-amber-300">{friend.friendPlayerId}</div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === friend.friendshipId}
                    onClick={() => void handleInvite(friend)}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3 h-3" />
                    <span>دعوة لغرفة خاصة</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === friend.friendshipId}
                    onClick={() => void handleRemove(friend.friendshipId)}
                    title="إزالة الصديق"
                    className="p-1.5 bg-white/6 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Outgoing Friend Requests */}
      {outgoingRequests.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10 text-[11px] text-slate-400">
          <span>طلبات مرسلة بانتظار الموافقة:</span>
          {outgoingRequests.map((req) => (
            <span
              key={req.friendshipId}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/6 border border-white/12 text-slate-200"
            >
              <span>{req.friendName}</span>
              <span className="font-mono-num text-amber-300">({req.friendPlayerId})</span>
              <button
                type="button"
                onClick={() => void handleRemove(req.friendshipId)}
                className="text-slate-400 hover:text-rose-300 cursor-pointer"
                title="إلغاء الطلب"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
