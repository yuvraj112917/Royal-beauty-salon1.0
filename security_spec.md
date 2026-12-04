# Security Specification — Royal Beauty Salon Firestore

## 1. Data Invariants

1. **Owner & Admin Booking Access (PII Isolation)**: Every document in `/bookings/{bookingId}` stores client PII (`clientName`, `clientEmail`, `clientPhone`, `notes`) and MUST be readable and deletable strictly by `request.auth.uid == resource.data.userId` or a verified studio admin (`isAdmin()`).
2. **Atomic Booking + Slot Lock**: A booking in `/bookings/{bookingId}` starts with `status: 'pending'` and cannot be created without atomically creating its corresponding slot lock in `/bookedSlots/{slotId}`, and a slot lock cannot be created without an accompanying `/bookings/{bookingId}` document owned by `request.auth.uid`.
3. **Approval & Terminal Cancellation Lock**: Only a verified studio admin (`isAdmin()`) can approve or decline bookings; non-admin owners can only cancel their own `'pending'` or `'approved'` reservations, and cannot self-approve or re-open cancelled bookings.
4. **Verified Author Attribution**: Every review in `/reviews/{reviewId}` must have `authorId == request.auth.uid`, `verified == true`, and server-enforced `createdAt == request.time`.
5. **Bounded Payloads**: Every string field, numeric range, enum value, and optional compressed image URL (`<= 450000` bytes) is strictly validated to prevent resource exhaustion and shadow fields.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Booking Create**: Anonymous caller tries to create `/bookings/bk-101` without `request.auth`. Expected: `PERMISSION_DENIED`.
2. **Identity Spoofing on Booking**: Signed-in user `uid-A` attempts to create `/bookings/bk-102` with `userId: "uid-B"`. Expected: `PERMISSION_DENIED`.
3. **Orphaned Booking Without Slot Lock**: User `uid-A` creates `/bookings/bk-103` without writing `/bookedSlots/{slotId}` in the same atomic batch. Expected: `PERMISSION_DENIED`.
4. **Slot Lock Hijack Without Booking**: User `uid-A` creates `/bookedSlots/spec-elena_2026-12-10_1100` without an accompanying `/bookings/{bookingId}` write. Expected: `PERMISSION_DENIED`.
5. **Shadow Field Injection on Booking**: User `uid-A` creates a booking including an undeclared `"isVipDiscount": true` key. Expected: `PERMISSION_DENIED`.
6. **Client Timestamp Forgery**: User `uid-A` creates `/bookings/bk-104` or `/reviews/rev-104` with a backdated `createdAt` timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
7. **PII Cross-User Read / Blanket List**: User `uid-B` attempts `get(/bookings/bk-owned-by-A)` or `list(/bookings)` without `where('userId', '==', 'uid-B')`. Expected: `PERMISSION_DENIED`.
8. **Booking Price / Service Tampering on Update**: User `uid-A` updates `/bookings/bk-101` changing `price` from `245` to `1` alongside `status: 'cancelled'`. Expected: `PERMISSION_DENIED`.
9. **Re-opening Cancelled Terminal State**: User `uid-A` updates a booking whose existing `status == 'cancelled'` back to `'confirmed'`. Expected: `PERMISSION_DENIED`.
10. **Path ID Poisoning**: Caller attempts `get` or `create` at `/bookings/` with a 200-character or special-character document ID (`../admin`). Expected: `PERMISSION_DENIED`.
11. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create a booking or publish a review. Expected: `PERMISSION_DENIED`.
12. **Oversized Review Photo / Invalid Rating**: User `uid-A` attempts to publish `/reviews/rev-105` with `rating: 99` or a `photoUrl` exceeding 450,000 characters. Expected: `PERMISSION_DENIED`.
