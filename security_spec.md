# Apex TVS ERP — Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any path not explicitly matched is denied for all reads and writes.
2. **PII Isolation**: User emails and phone numbers live strictly under `/users/{userId}/private/{docId}` and are readable only by the owner or a verified admin.
3. **No Self-Assigned Privilege Escalation**: Regular users registering at `/users/{userId}` can only self-register as `Sales Executive` (unless verified as the bootstrapped admin email with `email_verified == true`) and can never mutate their own `role` or write to `/admins/{userId}`.
4. **Master Gate Tenant Isolation**: Access to `/dealerships/{tenantId}/slices/{sliceId}` and `/dealerships/{tenantId}/auditEvents/{eventId}` requires active membership in `/dealerships/{tenantId}/members/{uid}` (`status == 'Active'`) or verified admin status. Revoking membership immediately revokes all subcollection access.
5. **Read-Only Auditor Enforcement at DB Layer**: A dealership member whose `role` is `'Internal Auditor'` is strictly blocked from writing to `slices` or mutating dealership documents.
6. **Immutable Append-Only Audit Trail**: Documents under `/dealerships/{tenantId}/auditEvents/{eventId}` cannot be updated or deleted once created.
7. **Temporal Integrity & Path Hardening**: All `createdAt` / `updatedAt` timestamps must strictly equal `request.time`; all document IDs must match `^[a-zA-Z0-9_\-]+$` with length <= 128.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Slice Read**: Unauthenticated `get` on `/dealerships/TEN-APEX-RPR/slices/accounts`.
2. **Shadow Field Injection on User Profile**: Creating `/users/{uid}` with extra ghost field `isAdmin: true`.
3. **Self-Assigned Role Escalation**: Non-admin user creating `/users/{uid}` with `role: "Dealer Owner"`.
4. **Role Mutation on Profile Update**: Non-admin user updating `/users/{uid}` to change `role` from `"Sales Executive"` to `"Accounts Manager"`.
5. **Cross-User PII Leak**: User B reading `/users/{userA}/private/info`.
6. **Unverified Admin Email Spoof**: User with admin email string but `email_verified: false` writing to `/admins/{uid}`.
7. **ID Poisoning Attack**: Writing to `/dealerships/invalid$id!with..dots/slices/core` or a 200-char ID.
8. **Cross-Tenant Slice Write**: Authenticated member of Tenant B attempting to write `/dealerships/TEN-APEX-RPR/slices/showroom`.
9. **Read-Only Auditor Write**: Active member with `role: "Internal Auditor"` attempting to update `/dealerships/TEN-APEX-RPR/slices/accounts`.
10. **Audit Event Tampering**: Authenticated user attempting `update` or `delete` on `/dealerships/TEN-APEX-RPR/auditEvents/AUD-1`.
11. **Client-Spoofed Timestamp**: Creating an audit event with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
12. **Unbounded Array / Oversized Payload Poisoning**: Updating `/dealerships/TEN-APEX-RPR` with `closedPeriods` containing > 24 items or a 500-char `dealershipName`.
