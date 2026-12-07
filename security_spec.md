# CaixaStock Security Specification (Phase 0)

## Data Invariants
1. A merchant can only read or write `/stores/{userId}` when `request.auth.uid == userId` and `email_verified == true`.
2. A merchant creating `/users/{userId}` MUST start with `subscriptionStatus == 'none'` and `planMonths == 0` (cannot self-grant active access).
3. A merchant can ONLY transition `/users/{userId}` to `subscriptionStatus == 'active'` atomically in the same batch that redeems an `'unused'` document in `/activation_keys/{keyCode}` matching their email (if assigned) and exact `planMonths`.
4. Only verified admin (`paizadigital3@gmail.com` with `email_verified == true` or `/admins/{uid}`) can create/update `/app_config/subscription`, issue/revoke `/activation_keys`, list all `/activation_requests` or `/users`, or approve/delete payment comprovativos.
5. Customers can only list/read their own `/activation_requests` (`resource.data.uid == request.auth.uid`).
6. Each `/activation_requests/{requestId}` comprovativo can transition from `'pending'` to `'approved'` at most once and cannot generate more than one activation key or double activation.
7. Only verified admin can read or create `/subscription_earnings/{earningId}` (with immutable `id == requestId` matching an activation request so earnings are never forged or duplicated by non-admins).

## Dirty Dozen Attack Vectors (Must All Fail with PERMISSION_DENIED)
1. Unauthenticated read/write to `/stores/{uid}` or `/users/{uid}`.
2. User creating `/users/{uid}` with `subscriptionStatus: 'active'`.
3. User updating `/users/{uid}` `subscriptionStatus` to `'active'` without redeeming a valid key in `/activation_keys`.
4. User redeeming an already `'used'` or `'revoked'` key in `/activation_keys`.
5. User redeeming a key whose `assignedEmail` belongs to a different user.
6. Spoofed admin email with `email_verified: false`.
7. User adding a ghost field (`isAdmin: true`) on `/users/{uid}` or `/activation_requests/{id}`.
8. User reading another merchant's `/stores/{otherUid}` or `/users/{otherUid}` PII.
9. User listing `/activation_keys` to scrape unused keys.
10. User modifying `/app_config/subscription` IBAN or prices without admin verification.
11. User injecting >128 char path IDs or oversized payloads.
12. Generating a second key for an already-approved `/activation_requests/{requestId}` comprovativo or forging timestamps.
