# MyLuLab Security Specification

## 1. Data Invariants

1. Every account record and subcollection document is strictly scoped under `/users/{userId}` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. PII (`email`, `recoveryEmail`, `phone`, `birthDate`, `country`, `billingAddress`) is strictly isolated in `/users/{userId}/private/info`.
3. Every subcollection operation passes the Master Gate (`exists(/databases/$(database)/documents/users/$(userId))`) and checks `ownerId == request.auth.uid`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
5. Every write validates complete payload shape via `isValid[Entity](incoming())`, forbidding shadow fields via `hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
6. Immutable fields (`ownerId`, `createdAt`, `serviceKey`, `invoiceNumber`, `amountCents`, `currency`) cannot be changed after creation.
7. Server timestamps (`request.time`) are strictly enforced for `createdAt` on create and `updatedAt` on create/update.
8. Refunds (`status: 'refunded'`) on billing invoices are terminal and prevent subsequent updates.

## 2. The "Dirty Dozen" Payloads

1. **Cross-Tenant Account Read**: User `alice` tries to `get` `/users/bob`. -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Auth token has `email_verified: false` attempting `create` on `/users/alice`. -> `PERMISSION_DENIED`.
3. **Owner Spoofing**: User `alice` creates `/users/alice/services/music` with `ownerId: "bob"`. -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User `alice` creates `/users/alice` with extra field `isAdmin: true`. -> `PERMISSION_DENIED`.
5. **PII Leak Attempt**: User `bob` attempts `get` on `/users/alice/private/info`. -> `PERMISSION_DENIED`.
6. **ID Poisoning**: User `alice` writes to `/users/alice/passkeys/` with a 150-character invalid ID containing spaces. -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User `alice` creates `/users/alice/sessions/s1` with client timestamp instead of `request.time`. -> `PERMISSION_DENIED`.
8. **Value Poisoning on Update**: User `alice` updates `theme` on `/users/alice` to `"rainbow"`. -> `PERMISSION_DENIED`.
9. **Card Last4 Spoofing**: User `alice` creates `/users/alice/paymentMethods/pm1` with full 16-digit PAN in `last4`. -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: User `alice` attempts to change `amountCents` on `/users/alice/invoices/inv1`. -> `PERMISSION_DENIED`.
11. **List Query Without Owner Match**: User `alice` attempts `list` on `/users/bob/aliases`. -> `PERMISSION_DENIED`.
12. **Terminal Invoice Modification**: User `alice` tries to update an invoice whose existing `status` is `'refunded'`. -> `PERMISSION_DENIED`.

## 3. Relationship Map

- Master Source of Truth: `/users/{userId}`
- Subcollections (`/private`, `/services`, `/sessions`, `/passkeys`, `/paymentMethods`, `/invoices`, `/family`, `/aliases`) inherit ownership strictly from `{userId}` matching `request.auth.uid` and require the parent `/users/{userId}` document to exist.
