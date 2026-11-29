# Security Specification — الساحة (Firebase Firestore)

## 1. Data Invariants
1. **Owner-Only Profile & PII Isolation**: `/users/{userId}` and `/users/{userId}/private/{docId}` are readable and writable strictly by `request.auth.uid == userId` with non-anonymous Firebase authentication (`sign_in_provider != 'anonymous'`). No cross-user reads or blanket `list` scraping is allowed.
2. **Master Gate & Scalable Subcollection Inventory**: `/users/{userId}/inventory/{itemId}` checks `existsAfter(/databases/$(database)/documents/users/$(userId))` and enforces `ownerId == request.auth.uid`, valid `itemType` (`outfit`, `helmet`, `armor`, `skin`), and bounded ID lengths.
3. **Economy & Stat Integrity**: `uid` and `createdAt` are immutable; `coins` cannot go negative or jump by more than 2500 in a single mutation; `xp`, `kills`, `assists`, `wins`, `matches` are monotonically non-decreasing and bounded per update.
4. **Strict Key Allowlists, Avatar Data Guard & Size Guards**: Every create requires exact keys (`hasAll` + `hasOnly`), every update specifies exact `affectedKeys().hasOnly(...)` action branches, and `customAvatarData` permits only empty string or bounded raster `data:image/(jpeg|png|webp);base64,...` (`<= 65000` chars).
5. **Non-PII Player Directory Lookup**: `/playerDirectory/{playerCode}` stores only `playerCode` (`^SH-[A-Z0-9]{6}$`), `uid`, `playerName`, `avatarId`, and `updatedAt` (zero email/phone/coins), permits single-doc `get` for authenticated players, forbids `list`, and restricts writes strictly to `uid == request.auth.uid`.
6. **Participant-Gated Friendships**: `/friendships/{friendshipId}` restricts `get` and `list` strictly to `request.auth.uid in resource.data.participants`, requires `participants.size() == 2`, forbids self-friending (`recipientUid != request.auth.uid`), verifies recipient `/users/{recipientUid}` exists, and restricts status transition `'pending' -> 'accepted'` strictly to `recipientUid`.
7. **Friend-Only Room Invitations & Terminal State Locking**: `/users/{userId}/invites/{inviteId}` requires an accepted `/friendships/{friendshipId}` containing both sender and recipient via `get()` on `create`, and locks `status` transitions so only `userId` can transition `'pending'` to `'accepted'` or `'declined'` once.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/users/u1` with `request.auth == null`.
2. **Anonymous Provider Spoof**: Creating `/users/u1` when `request.auth.token.firebase.sign_in_provider == 'anonymous'`.
3. **Cross-User Profile Hijack**: User `u2` reading or updating `/users/u1`.
4. **UID Spoofing on Create**: User `u1` writing `/users/u1` with `uid: "u2"`.
5. **Shadow / Ghost Field Injection**: User `u1` creating `/users/u1` with extra `isAdmin: true`.
6. **Infinite Coin Injection**: User `u1` updating `/users/u1` with `coins: 999999999`.
7. **Negative Coin / Underflow Exploit**: User `u1` updating `/users/u1` with `coins: -50`.
8. **Immutable Timestamp Tampering**: User `u1` updating `createdAt` on `/users/u1` or forging client `updatedAt != request.time`.
9. **Path ID Poisoning**: Creating `/users/u1/inventory/invalid$$id` or >128-char ID.
10. **Orphaned Inventory Write**: Creating `/users/u1/inventory/skin_1` before `/users/u1` exists.
11. **Unsafe SVG / Oversized Avatar Injection**: Writing `data:image/svg+xml;base64,...` or >65KB string into `customAvatarData`.
12. **Blanket User List Scrape**: Any user executing `list` on `/users` or `/playerDirectory`.
13. **Stranger Invite Spam / Non-Friend Room Invite**: User `u3` creating `/users/u1/invites/inv1` without an accepted `/friendships/{friendshipId}`.
14. **Self-Accept Friend Request Hijack**: Requester `u1` updating `/friendships/u1__u2` `status` from `'pending'` to `'accepted'`.
15. **Player Directory Hijack / Spoofed Code**: User `u2` overwriting `/playerDirectory/SH-AAAAAA` owned by `u1`.
