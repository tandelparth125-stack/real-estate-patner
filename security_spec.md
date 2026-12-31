# Security Specification — pr369 Real Estate CRM

## 1. Data Invariants
1. Every document in `properties`, `clients`, and `reminders` belongs strictly to one authenticated, email-verified agent via `ownerId == request.auth.uid`.
2. Client phone numbers (`clients.phone` and `reminders.clientPhone`) are PII and are never readable, listable, or writable by any user other than `ownerId`.
3. `reminders.clientId` must reference an existing `/clients/{clientId}` document owned by the same `request.auth.uid` on creation.
4. `ownerId` and `createdAt` are immutable across all updates; `createdAt == request.time` on create and `updatedAt == request.time` on create and update.
5. Terminal state protection: a `sold` property, a `closed`/`lost` client, and a `completed`/`cancelled` reminder cannot be mutated by subsequent client updates.
6. Every document ID matches `^[a-zA-Z0-9_\-]+$` with length <= 128.
7. Strict schema key enforcement (`hasAll` + `hasOnly`) on `create`, and action-based `affectedKeys().hasOnly(...)` wrapped inside `isValid[Entity](incoming())` on `update`.
8. Every `list` query explicitly enforces `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Property Create**: `{ ownerId: "victim-uid", ... }` -> DENIED (`incoming().ownerId == request.auth.uid`).
2. **Unverified Email Write**: Valid client payload with `email_verified: false` -> DENIED (`isVerified()` gate).
3. **Shadow Field Injection on Client Create**: Valid client payload plus `{ isAdmin: true }` -> DENIED (`data.keys().hasOnly(...)`).
4. **Cross-User Client PII Read**: Authenticated User B performs `get /clients/{userAClientId}` -> DENIED (`existing().ownerId == request.auth.uid`).
5. **Blanket List Query Scraping**: Authenticated User B lists `/clients` without `where('ownerId', '==', uid)` -> DENIED (`resource.data.ownerId == request.auth.uid`).
6. **Orphaned Reminder Create**: `{ clientId: "non-existent-id", ... }` -> DENIED (`exists()` + owner check on parent client).
7. **Cross-Owner Reminder Hijack**: User B creates a reminder pointing to User A's `clientId` -> DENIED (`get(/clients/$(clientId)).data.ownerId == request.auth.uid`).
8. **ID Poisoning**: Creating `/properties/<1500-char string with spaces>` -> DENIED (`isValidId(propertyId)`).
9. **Immutable Owner Tampering**: Updating `/clients/{id}` with `{ ownerId: "other-uid" }` -> DENIED (`incoming().ownerId == existing().ownerId` + `affectedKeys().hasOnly(...)`).
10. **Forged Timestamp**: Creating `/properties/{id}` with client-supplied `createdAt: "2020-01-01T00:00:00Z"` -> DENIED (`incoming().createdAt == request.time`).
11. **Terminal State Mutation**: Updating a `completed` reminder back to `pending` -> DENIED (`existing().status == 'pending'`).
12. **Value Poisoning / Unbounded Array**: Updating property `highlights` with 50 items or non-string first element, or `description` with 20,000 chars -> DENIED (`isValidProperty(incoming())`).
