# FlowThread Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: `users/{uid}` contains private user email and preferences and may only be read or updated by `uid == request.auth.uid` or a verified Admin (`mahjabeenismail5@gmail.com` with `email_verified == true`). Public collaboration fields live in `publicProfiles/{uid}` with zero PII.
2. **Thread Membership Gate**: Only participants (`clientId` or `freelancerId` in `participantIds`) or an Admin can read, create messages, create tasks, or view timeline logs under `/threads/{threadId}`.
3. **Immutable Ownership & Timestamps**: `createdAt`, `createdBy`, `clientId`, `freelancerId`, and `threadId` are immutable after creation, and `createdAt` / `updatedAt` must match `request.time` (`serverTimestamp()`).
4. **Milestone State Integrity**: Tasks cannot skip lifecycle states or assign negative prices; terminal `completed` tasks cannot be reopened except by an Admin.
5. **No Self-Assigned Admin Role**: Users can only choose `'client'` or `'freelancer'` during registration; `'admin'` role is strictly gated on verified Admin identity.
6. **Secure List & Lookup Enforcement**: `emailDirectory` permits single-document `get` by SHA-256 hash only (`allow list: if false;`), and `threads`, `notifications`, `transactions`, and `feedback` enforce `resource.data` ownership in `allow list`.

## 2. Dirty Dozen Adversarial Payloads
1. **Shadow Field Injection on User Create**: `{ uid, email, displayName, role: "admin", isAdmin: true }` -> Rejected (`role` cannot be `admin`, unknown key `isAdmin`).
2. **Unverified Email Spoof Admin**: `auth.token = { email: "mahjabeenismail5@gmail.com", email_verified: false }` -> Rejected (`email_verified == true` mandatory).
3. **PII Cross-User Read**: User B attempts `get(/users/UserA)` -> Rejected (owner-only PII boundary).
4. **Email Scraping via List**: User A attempts `list(/emailDirectory)` -> Rejected (`allow list: if false;`).
5. **Path ID Poisoning**: Document ID of 200+ chars or containing `/../` -> Rejected (`isValidId` regex + max length 128).
6. **Blanket Thread List**: User C queries `threads` without `participantIds` containing User C -> Rejected (`request.auth.uid in resource.data.participantIds`).
7. **Unauthorized Subcollection Message Write**: User C attempts to post in `/threads/T1/messages` -> Rejected (Master Gate `get()` on parent thread).
8. **Task Price Poisoning**: Task payload with `price: -500` or string `"100"` -> Rejected (`price is number && price > 0`).
9. **Task Status Shortcutting**: Task created directly with `status: "completed"` -> Rejected (must start as `"pending"`).
10. **Terminal Task Tampering**: Non-admin attempts to update a task where `existing().status == "completed"` -> Rejected.
11. **Unbounded Array Exhaustion**: `skills` array with 25 elements or non-string element -> Rejected (`skills.size() <= 10` and element check).
12. **Timestamp Forgery**: Payload with client-supplied `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> Rejected (`incoming().createdAt == request.time`).
