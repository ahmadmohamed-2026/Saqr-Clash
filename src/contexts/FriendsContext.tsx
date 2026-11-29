import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { MatchMode } from '../shared/gameTypes';
import { DEFAULT_AVATAR_ID, sanitizeAvatarId } from '../shared/avatars';
import {
  FriendEntry,
  RoomInviteEntry,
  makeFriendshipDocId,
  normalizePlayerIdInput,
} from '../shared/playerId';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { useFirebaseAuth } from './FirebaseAuthContext';

export interface SocialActionResult {
  ok: boolean;
  message: string;
}

interface FriendsContextValue {
  myPlayerId: string;
  friends: FriendEntry[];
  incomingRequests: FriendEntry[];
  outgoingRequests: FriendEntry[];
  incomingInvites: RoomInviteEntry[];
  loading: boolean;
  canUseSocial: boolean;
  sendFriendRequestById: (rawPlayerId: string) => Promise<SocialActionResult>;
  acceptFriendRequest: (friendshipId: string) => Promise<SocialActionResult>;
  declineOrRemoveFriend: (friendshipId: string) => Promise<SocialActionResult>;
  sendRoomInvite: (friend: FriendEntry, roomCode: string, mode: MatchMode) => Promise<SocialActionResult>;
  respondToRoomInvite: (inviteId: string, action: 'accepted' | 'declined') => Promise<void>;
}

const FriendsContext = createContext<FriendsContextValue | null>(null);

function sanitizeShortName(raw: string | undefined | null): string {
  const cleaned = (raw || '').replace(/[<>]/g, '').trim().slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'مقاتل الساحة';
}

function sanitizeRoomCodeForInvite(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'SAHA-1';
}

function toTimestampMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export const FriendsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, isOfflineSession, isPhoneSession, phoneToken, myPlayerId } = useFirebaseAuth();

  const [allFriendships, setAllFriendships] = useState<FriendEntry[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<RoomInviteEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const isFirebaseSocial = Boolean(user && !isOfflineSession && profile && profile.uid === user.uid);
  const isServerPhoneSocial = Boolean(!user && !isOfflineSession && isPhoneSession && phoneToken);
  const canUseSocial = isFirebaseSocial || isServerPhoneSocial;

  // Real-time Firestore listeners for Firebase-authenticated accounts
  useEffect(() => {
    if (!isFirebaseSocial || !user) {
      if (!isServerPhoneSocial) {
        setAllFriendships([]);
        setIncomingInvites([]);
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    const fsPath = 'friendships';
    const fsQuery = query(collection(db, 'friendships'), where('participants', 'array-contains', user.uid));
    const unsubFriends = onSnapshot(
      fsQuery,
      (snapshot) => {
        const list: FriendEntry[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          const iAmRequester = d.requesterUid === user.uid;
          const friendUid = String(iAmRequester ? d.recipientUid : d.requesterUid);
          const status = d.status === 'accepted' ? 'accepted' : 'pending';
          const direction =
            status === 'accepted' ? 'mutual' : iAmRequester ? 'outgoing' : 'incoming';
          list.push({
            friendshipId: docSnap.id,
            friendUid,
            friendPlayerId: String(iAmRequester ? d.recipientPlayerId : d.requesterPlayerId),
            friendName: sanitizeShortName(String(iAmRequester ? d.recipientName : d.requesterName)),
            friendAvatarId: sanitizeAvatarId(String(iAmRequester ? d.recipientAvatarId : d.requesterAvatarId)),
            status,
            direction,
            updatedAtMs: toTimestampMs(d.updatedAt),
          });
        });
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setAllFriendships(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, fsPath);
      },
    );

    const invPath = `users/${user.uid}/invites`;
    const invQuery = query(
      collection(db, 'users', user.uid, 'invites'),
      where('toUid', '==', user.uid),
      where('status', '==', 'pending'),
    );
    const unsubInvites = onSnapshot(
      invQuery,
      (snapshot) => {
        const list: RoomInviteEntry[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            friendshipId: String(d.friendshipId || ''),
            fromUid: String(d.fromUid || ''),
            fromPlayerId: String(d.fromPlayerId || ''),
            fromName: sanitizeShortName(String(d.fromName || 'صديق')),
            fromAvatarId: sanitizeAvatarId(String(d.fromAvatarId || DEFAULT_AVATAR_ID)),
            toUid: String(d.toUid || user.uid),
            roomCode: sanitizeRoomCodeForInvite(String(d.roomCode || 'SAHA-1')),
            mode: (d.mode as MatchMode) || 'custom_room',
            status: 'pending',
            createdAtMs: toTimestampMs(d.createdAt),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setIncomingInvites(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, invPath);
      },
    );

    return () => {
      unsubFriends();
      unsubInvites();
    };
  }, [isFirebaseSocial, isServerPhoneSocial, user]);

  // Authenticated polling for server-backed Phone accounts
  const refreshPhoneSocial = useCallback(async () => {
    if (!isServerPhoneSocial || !phoneToken) return;
    try {
      const res = await fetch('/api/social/state', {
        headers: { Authorization: `Bearer ${phoneToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        friendships?: FriendEntry[];
        incomingInvites?: RoomInviteEntry[];
      };
      if (Array.isArray(data.friendships)) setAllFriendships(data.friendships);
      if (Array.isArray(data.incomingInvites)) setIncomingInvites(data.incomingInvites);
    } catch {
      // Non-fatal transient fetch failure
    }
  }, [isServerPhoneSocial, phoneToken]);

  useEffect(() => {
    if (!isServerPhoneSocial) return;
    void refreshPhoneSocial();
    const timer = window.setInterval(() => {
      void refreshPhoneSocial();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isServerPhoneSocial, refreshPhoneSocial]);

  const friends = useMemo(
    () => allFriendships.filter((f) => f.status === 'accepted'),
    [allFriendships],
  );
  const incomingRequests = useMemo(
    () => allFriendships.filter((f) => f.status === 'pending' && f.direction === 'incoming'),
    [allFriendships],
  );
  const outgoingRequests = useMemo(
    () => allFriendships.filter((f) => f.status === 'pending' && f.direction === 'outgoing'),
    [allFriendships],
  );

  const sendFriendRequestById = useCallback(
    async (rawPlayerId: string): Promise<SocialActionResult> => {
      const targetCode = normalizePlayerIdInput(rawPlayerId);
      if (!targetCode) {
        return { ok: false, message: 'اكتب معرف اللاعب بشكل صحيح (مثال: SH-7K4M9P).' };
      }
      if (targetCode === myPlayerId) {
        return { ok: false, message: 'لا يمكنك إضافة نفسك إلى قائمة الأصدقاء.' };
      }

      if (isServerPhoneSocial && phoneToken) {
        try {
          const res = await fetch('/api/social/request', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({ playerId: targetCode }),
          });
          const data = (await res.json()) as { error?: string; message?: string };
          if (!res.ok) {
            return { ok: false, message: data.error || 'تعذر إرسال طلب الصداقة.' };
          }
          await refreshPhoneSocial();
          return { ok: true, message: data.message || 'تم إرسال طلب الصداقة!' };
        } catch {
          return { ok: false, message: 'تعذر الاتصال بالسيرفر.' };
        }
      }

      if (!isFirebaseSocial || !user || !profile) {
        return {
          ok: false,
          message: 'إضافة الأصدقاء عبر الإنترنت متاحة بعد تسجيل الدخول بحساب Google أو الهاتف.',
        };
      }

      const dirPath = `playerDirectory/${targetCode}`;
      let targetSnap;
      try {
        targetSnap = await getDocFromServer(doc(db, 'playerDirectory', targetCode));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, dirPath);
      }

      if (!targetSnap || !targetSnap.exists()) {
        return {
          ok: false,
          message: 'لم يتم العثور على لاعب بهذا المعرف. تأكد من كتابة المعرف الصحيح (SH-XXXXXX).',
        };
      }

      const targetData = targetSnap.data();
      const targetUid = String(targetData.uid || '');
      if (!targetUid || targetUid === user.uid) {
        return { ok: false, message: 'معرف اللاعب غير متاح للإضافة.' };
      }

      const friendshipId = makeFriendshipDocId(user.uid, targetUid);
      const existing = allFriendships.find((f) => f.friendshipId === friendshipId);
      if (existing) {
        if (existing.status === 'accepted') {
          return { ok: false, message: `${existing.friendName} موجود بالفعل في قائمة أصدقائك.` };
        }
        if (existing.direction === 'incoming') {
          const fsRef = doc(db, 'friendships', friendshipId);
          try {
            await updateDoc(fsRef, {
              status: 'accepted',
              recipientName: sanitizeShortName(profile.playerName),
              recipientAvatarId: sanitizeAvatarId(profile.avatarId),
              updatedAt: serverTimestamp(),
            });
            return { ok: true, message: `تم قبول صداقة ${existing.friendName}!` };
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `friendships/${friendshipId}`);
          }
        }
        return { ok: false, message: 'تم إرسال طلب صداقة مسبقاً وهو بانتظار الموافقة.' };
      }

      const fsPath = `friendships/${friendshipId}`;
      try {
        await setDoc(doc(db, 'friendships', friendshipId), {
          id: friendshipId,
          requesterUid: user.uid,
          recipientUid: targetUid,
          participants: [user.uid, targetUid],
          requesterPlayerId: myPlayerId,
          requesterName: sanitizeShortName(profile.playerName),
          requesterAvatarId: sanitizeAvatarId(profile.avatarId),
          recipientPlayerId: targetCode,
          recipientName: sanitizeShortName(String(targetData.playerName || 'مقاتل')),
          recipientAvatarId: sanitizeAvatarId(String(targetData.avatarId || DEFAULT_AVATAR_ID)),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          ok: true,
          message: `تم إرسال طلب الصداقة إلى ${sanitizeShortName(String(targetData.playerName || 'المقاتل'))}!`,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, fsPath);
      }
    },
    [
      allFriendships,
      isFirebaseSocial,
      isServerPhoneSocial,
      myPlayerId,
      phoneToken,
      profile,
      refreshPhoneSocial,
      user,
    ],
  );

  const acceptFriendRequest = useCallback(
    async (friendshipId: string): Promise<SocialActionResult> => {
      if (isServerPhoneSocial && phoneToken) {
        try {
          const res = await fetch('/api/social/respond', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({ friendshipId, action: 'accept' }),
          });
          if (!res.ok) return { ok: false, message: 'تعذر قبول الطلب.' };
          await refreshPhoneSocial();
          return { ok: true, message: 'تمت إضافة الصديق إلى قائمتك!' };
        } catch {
          return { ok: false, message: 'تعذر الاتصال بالسيرفر.' };
        }
      }

      if (!isFirebaseSocial || !user || !profile) {
        return { ok: false, message: 'يرجى تسجيل الدخول أولاً.' };
      }

      const fsPath = `friendships/${friendshipId}`;
      try {
        await updateDoc(doc(db, 'friendships', friendshipId), {
          status: 'accepted',
          recipientName: sanitizeShortName(profile.playerName),
          recipientAvatarId: sanitizeAvatarId(profile.avatarId),
          updatedAt: serverTimestamp(),
        });
        return { ok: true, message: 'تم قبول طلب الصداقة!' };
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, fsPath);
      }
    },
    [isFirebaseSocial, isServerPhoneSocial, phoneToken, profile, refreshPhoneSocial, user],
  );

  const declineOrRemoveFriend = useCallback(
    async (friendshipId: string): Promise<SocialActionResult> => {
      if (isServerPhoneSocial && phoneToken) {
        try {
          const res = await fetch('/api/social/respond', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({ friendshipId, action: 'remove' }),
          });
          if (!res.ok) return { ok: false, message: 'تعذر تحديث قائمة الأصدقاء.' };
          await refreshPhoneSocial();
          return { ok: true, message: 'تم الحذف من القائمة.' };
        } catch {
          return { ok: false, message: 'تعذر الاتصال بالسيرفر.' };
        }
      }

      if (!isFirebaseSocial || !user) {
        return { ok: false, message: 'يرجى تسجيل الدخول أولاً.' };
      }

      const fsPath = `friendships/${friendshipId}`;
      try {
        await deleteDoc(doc(db, 'friendships', friendshipId));
        return { ok: true, message: 'تم التحديث.' };
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, fsPath);
      }
    },
    [isFirebaseSocial, isServerPhoneSocial, phoneToken, refreshPhoneSocial, user],
  );

  const sendRoomInvite = useCallback(
    async (friend: FriendEntry, roomCode: string, mode: MatchMode): Promise<SocialActionResult> => {
      const cleanCode = sanitizeRoomCodeForInvite(roomCode);

      if (isServerPhoneSocial && phoneToken) {
        try {
          const res = await fetch('/api/social/invite', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({
              friendUid: friend.friendUid,
              roomCode: cleanCode,
              mode,
            }),
          });
          const data = (await res.json()) as { error?: string };
          if (!res.ok) {
            return { ok: false, message: data.error || 'تعذر إرسال الدعوة.' };
          }
          return { ok: true, message: `تم إرسال دعوة الغرفة (${cleanCode}) إلى ${friend.friendName}!` };
        } catch {
          return { ok: false, message: 'تعذر الاتصال بالسيرفر.' };
        }
      }

      if (!isFirebaseSocial || !user || !profile) {
        return { ok: false, message: 'دعوة الأصدقاء متاحة عند تسجيل الدخول عبر الإنترنت.' };
      }

      const inviteId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const invPath = `users/${friend.friendUid}/invites/${inviteId}`;
      try {
        await setDoc(doc(db, 'users', friend.friendUid, 'invites', inviteId), {
          id: inviteId,
          friendshipId: friend.friendshipId,
          fromUid: user.uid,
          fromPlayerId: myPlayerId,
          fromName: sanitizeShortName(profile.playerName),
          fromAvatarId: sanitizeAvatarId(profile.avatarId),
          toUid: friend.friendUid,
          roomCode: cleanCode,
          mode,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true, message: `تمت دعوة ${friend.friendName} إلى الغرفة الخاصة (${cleanCode})!` };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, invPath);
      }
    },
    [isFirebaseSocial, isServerPhoneSocial, myPlayerId, phoneToken, profile, user],
  );

  const respondToRoomInvite = useCallback(
    async (inviteId: string, action: 'accepted' | 'declined') => {
      if (isServerPhoneSocial && phoneToken) {
        try {
          await fetch('/api/social/invite/respond', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${phoneToken}`,
            },
            body: JSON.stringify({ inviteId, action }),
          });
          await refreshPhoneSocial();
        } catch {
          // Non-fatal
        }
        return;
      }

      if (!isFirebaseSocial || !user) return;
      const invPath = `users/${user.uid}/invites/${inviteId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'invites', inviteId), {
          status: action,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, invPath);
      }
    },
    [isFirebaseSocial, isServerPhoneSocial, phoneToken, refreshPhoneSocial, user],
  );

  return (
    <FriendsContext.Provider
      value={{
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
        sendRoomInvite,
        respondToRoomInvite,
      }}
    >
      {children}
    </FriendsContext.Provider>
  );
};

export function useFriends(): FriendsContextValue {
  const ctx = useContext(FriendsContext);
  if (!ctx) {
    throw new Error('useFriends must be used inside FriendsProvider');
  }
  return ctx;
}
