# AdSLiveTv Security Specification (Phase 0 — Payload-First TDD)

## 1. Data Invariants
1. **Default Deny**: All unmatched paths in Firestore reject reads and writes.
2. **PII Isolation**: Member emails are stored solely in `/users/{userId}/private/{docId}`, never in `/users/{userId}`.
3. **Role Protection**: Standard members cannot write `/admins/{adminId}`, cannot change `role` from `"USER"`, and cannot spoof `ownerId`.
4. **Ad Config Protection**: Only verified admins (`exists(/admins/{uid})` or verified email `iamadedolaposims@gmail.com` with `email_verified == true`) can create, update, or delete `/adConfig/{configId}` and `/adSlots/{slotId}`.
5. **Immutable Receipts**: `/users/{userId}/adEvents/{eventId}` documents are append-only (`update` and `delete` rejected for non-admins) and must satisfy strict server timestamp (`createdAt == request.time`), ID format, and numeric bounds.
6. **Parent Gate & Identity**: Subcollections `/users/{userId}/private/*` and `/users/{userId}/adEvents/*` require the parent `/users/{userId}` document to exist and `ownerId == request.auth.uid == userId`.
7. **Temporal & Size Bounds**: Every timestamp field enforces `== request.time`. Every string enforces explicit `.size()` limits matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return `PERMISSION_DENIED`)
1. **Role Escalation**: Write `/users/uid_a` with `{ role: "ADMIN" }` as a regular user.
2. **Shadow Field Injection**: Write `/users/uid_a` with extra ghost field `{ isVerified: true }`.
3. **Identity Spoofing**: Write `/users/uid_a` with `{ ownerId: "uid_victim" }` while signed in as `uid_a`.
4. **Unverified Admin Email Spoof**: Write `/adConfig/global` with `token.email == "iamadedolaposims@gmail.com"` and `email_verified == false`.
5. **Public Ad Config Tampering**: Write `/adSlots/top_leaderboard` as a regular verified user with `{ rewardImpressionNgn: 99999 }`.
6. **Cross-User PII Read**: `GET /users/uid_victim/private/info` as signed-in `uid_attacker`.
7. **Cross-User List Scraping**: `LIST /users` as a regular signed-in user.
8. **ID Poisoning**: Write `/users/uid_a/adEvents/` with a 500-character or `$bad!` document ID.
9. **Client Timestamp Forgery**: Create `/users/uid_a/adEvents/evt1` with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
10. **Negative / Inflated Payout Injection**: Create `/users/uid_a/adEvents/evt2` with `userShareNgn: 50000` (above max bound `500`) or `-10`.
11. **Receipt Mutation**: `UPDATE /users/uid_a/adEvents/evt1` changing `userShareNgn` after creation.
12. **Orphaned Subcollection Write**: Create `/users/uid_a/adEvents/evt3` when parent `/users/uid_a` does not exist.
