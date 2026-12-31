# Tillbook Security Specification

## 1. Data Invariants
1. Every document across `shops`, `products`, `customers`, `bills`, and `payments` belongs strictly to one verified authenticated shop owner (`ownerId == request.auth.uid`).
2. `shops/{shopId}` document ID must equal `request.auth.uid` and `ownerId` must remain immutable.
3. No unauthenticated or unverified-email writes are allowed.
4. Customer PII (`phone`, `email`, `address`) in `customers` and `bills` can only be read, listed, created, updated, or deleted by the owning `request.auth.uid`.
5. `payments` is an append-only ledger: once created, payments cannot be modified or deleted by clients.
6. All `bill.items` arrays are bounded between 1 and 50 items, and `bill.total`, `bill.paidAmount`, `bill.dueAmount` must be non-negative finite numbers.
7. `createdAt` and `updatedAt` timestamps must match server `request.time`.
8. Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.

## 2. Relationship Map
- Master Source of Truth: Authenticated Shop Owner (`request.auth.uid`).
- `/shops/{ownerId}` — 1:1 with shop owner.
- `/products/{productId}` — N:1 with shop owner (`ownerId`).
- `/customers/{customerId}` — N:1 with shop owner (`ownerId`).
- `/bills/{billId}` — N:1 with shop owner (`ownerId`), optional reference to `customerId`.
- `/payments/{paymentId}` — N:1 with shop owner (`ownerId`), references `billId`.

## 3. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Product Create**: `{ ownerId: "other-user-uid", sku: "SKU-1", name: "Item", ... }`
2. **Shadow Field Injection on Bill Create**: `{ ownerId: "<uid>", ..., isAdmin: true, verified: true }`
3. **Cross-Tenant List Query**: Unscoped `list` on `/customers` or `/bills` without `where('ownerId', '==', uid)`
4. **Unverified Email Write**: Authenticated user with `email_verified: false` creating a `/products` document
5. **Client Timestamp Forgery**: `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`
6. **Negative Price / Stock Poisoning**: `{ price: -50, stock: -10 }` on `/products`
7. **Unbounded Array / DoW on Bill**: `items` with 51+ entries or empty array `[]`
8. **ID Poisoning**: Document path `/products/bad$$id!!` or 200-character ID
9. **Immutable Field Overwrite on Update**: Updating `ownerId` or `createdAt` on `/products/{id}` or `/bills/{id}`
10. **Payment Ledger Tampering**: Calling `update` or `delete` on `/payments/{id}`
11. **Value Poisoning on Update**: Updating `paymentStatus` on `/bills/{id}` to `"hacked_status"`
12. **PII Cross-Owner Read**: Reading `/customers/{victimCustomerId}` as a different signed-in user
