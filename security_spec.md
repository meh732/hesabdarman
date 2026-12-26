# Security Specification & Payload-First TDD

## 1. Data Invariants
1. `app_presence/{deviceId}` contains ZERO personal or financial data — strictly `deviceId`, `platform`, `appVersion`, `firstSeenAt`, and `lastSeenAt`.
2. Non-admin clients may only write their own heartbeat document (`create`/`update`) with exact allowlisted keys and server timestamps (`request.time`); they can never `get`, `list`, or `delete` any presence document.
3. Only the verified administrator (`email == 'meh732@gmail.com' && email_verified == true`) or a UID present in `/admins/{uid}` can `get`, `list`, or `delete` `app_presence` documents.
4. `app_presence.firstSeenAt` and `app_presence.deviceId` are immutable after creation.
5. `app_config/community` is publicly readable (`get` only; `list` denied) and writable only by a verified admin with strict `https://t.me/...` URL validation.
6. `/admins/{uid}` is strictly read-only for the owner/admin; all client writes are denied.
7. Telegram Bot API token and admin chat ID live exclusively in server-side environment variables and are never shipped in client bundles or APK builds.

## 2. Dirty Dozen Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated `list` on `/app_presence`.
2. Non-admin signed-in user `list` on `/app_presence`.
3. Spoofed admin token (`email == 'meh732@gmail.com'`, `email_verified == false`) `list` on `/app_presence`.
4. Shadow field injection on `/app_presence/{id}` create (extra key `isAdmin: true`).
5. Client-forged `firstSeenAt` / `lastSeenAt` timestamp not equal to `request.time`.
6. Invalid `deviceId` path poisoning (too short, >64 chars, or special characters).
7. Mismatched `deviceId` field vs document path ID.
8. Invalid `platform` enum value (e.g. `"ios_fake"`).
9. Update attempting to mutate immutable `firstSeenAt` or `deviceId`.
10. Non-admin write attempt to `/app_config/community`.
11. Malicious non-Telegram URL (`javascript:alert(1)` or `https://evil.example`) in `app_config/community.telegramChannelUrl`.
12. Client write attempt to `/admins/{uid}` for self-promotion.
