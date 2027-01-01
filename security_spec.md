# CircuitForge Security Specification

## Core Data Ownership & Access Model
- **Default-Deny Catch-All:** `match /{document=**} { allow read, write: if false; }` is declared first.
- **No Public Reads:** All user data (`users/{userId}`, saved projects, and learning progress) is strictly private to the authenticated owner (`request.auth.uid == userId`).
- **Verified Writes Only:** Every `create`, `update`, and `delete` requires `request.auth != null` and `request.auth.token.email_verified == true` (for writes).
- **Zero Self-Privilege Escalation:** No role fields, admin flags, or billing entitlements exist in client-writable documents.

## Collections & Invariants
1. **`/users/{userId}` (`UserProfile`)**
   - `read`: owner only (`isOwner(userId)`).
   - `create` / `update`: owner only + `email_verified == true` + `uid == userId` + strict `hasAll`/`hasOnly` + `updatedAt == request.time`.
   - `delete`: owner only + `email_verified == true`.
2. **`/users/{userId}/projects/{projectId}` (`SavedProject`)**
   - `read`: owner only (`isOwner(userId)`).
   - `create`: owner only + `email_verified == true` + valid ID + `ownerId == request.auth.uid` + `id == projectId` + bounded `title`, `tags`, `componentCount`, `wireCount`, native map `project` (`components` list <= 300, `wires` list <= 500) + `createdAt == request.time` + `updatedAt == request.time`.
   - `update`: owner only + `email_verified == true` + `ownerId` and `createdAt` immutable + `affectedKeys().hasOnly(...)` + `updatedAt == request.time`.
   - `delete`: owner only + `email_verified == true`.
3. **`/users/{userId}/progress/{docId}` (`LearningProgress`)**
   - `docId` must equal `'main'`.
   - `read`: owner only.
   - `create` / `update`: owner only + `email_verified == true` + `ownerId == request.auth.uid` + bounded lists (`<= 50`) + non-negative bounded counters + `lastActiveDate` matching `YYYY-MM-DD` (or empty string) + `updatedAt == request.time`.
   - `delete`: owner only + `email_verified == true`.

## Dirty Dozen Adversarial Payloads Mitigated
1. Unauthenticated read/write of `/users/{victim}/projects/{id}` → DENIED.
2. Cross-user read/write (`uid = attacker` accessing `users/victim`) → DENIED.
3. Forging `ownerId` on project create (`ownerId: victim`) → DENIED.
4. Mutating `ownerId` or `createdAt` on project update → DENIED.
5. Client-supplied fake timestamps (`updatedAt: 2099-01-01`) → DENIED (`== request.time`).
6. Injecting extra/admin fields (`isAdmin: true`, `role: 'admin'`) → DENIED (`hasOnly` / `affectedKeys().hasOnly`).
7. Unbounded title/string DoS (100KB title or 5000 wires) → DENIED (size caps).
8. Path traversal or malformed document IDs → DENIED (`isValidId`).
9. Creating arbitrary progress document IDs (`progress/hacked`) → DENIED (`docId == 'main'`).
10. Unverified email attempting writes → DENIED (`email_verified == true`).
11. Negative streak/XP corruption (`xp: -9999`) → DENIED (range checks).
12. Querying root collections or listing all users (`allow list` on `/users`) → DENIED (`match /users/{userId}` only, no collection list).
