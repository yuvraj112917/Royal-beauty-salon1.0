/**
 * Adversarial payload verification specification for Royal Beauty Salon Firestore rules.
 * Maps each of the 12 Dirty Dozen payloads in security_spec.md to expected PERMISSION_DENIED outcomes.
 */

export interface AdversarialTestCase {
  id: string;
  title: string;
  collection: 'bookings' | 'bookedSlots' | 'reviews';
  operation: 'create' | 'get' | 'list' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  enforcingGate: string;
}

export const DIRTY_DOZEN_CASES: AdversarialTestCase[] = [
  {
    id: 'DD-01',
    title: 'Unauthenticated booking creation',
    collection: 'bookings',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'isSignedIn() && isEmailVerified()',
  },
  {
    id: 'DD-02',
    title: 'Identity spoofing via mismatched booking userId',
    collection: 'bookings',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'data.userId == request.auth.uid',
  },
  {
    id: 'DD-03',
    title: 'Orphaned booking without atomic bookedSlots lock',
    collection: 'bookings',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'existsAfter(/databases/$(database)/documents/bookedSlots/$(incoming().slotId))',
  },
  {
    id: 'DD-04',
    title: 'Slot lock creation without atomic booking record',
    collection: 'bookedSlots',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'existsAfter(/databases/$(database)/documents/bookings/$(incoming().bookingId))',
  },
  {
    id: 'DD-05',
    title: 'Shadow field injection (isVipDiscount) on booking',
    collection: 'bookings',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'data.keys().hasOnly([...])',
  },
  {
    id: 'DD-06',
    title: 'Forged client-side createdAt timestamp',
    collection: 'reviews',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'incoming().createdAt == request.time',
  },
  {
    id: 'DD-07',
    title: 'Cross-user PII read or unfiltered bookings list',
    collection: 'bookings',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'resource.data.userId == request.auth.uid',
  },
  {
    id: 'DD-08',
    title: 'Price or service tampering during status cancellation',
    collection: 'bookings',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: "incoming().diff(existing()).affectedKeys().hasOnly(['status', 'updatedAt'])",
  },
  {
    id: 'DD-09',
    title: 'Re-opening terminal cancelled booking state',
    collection: 'bookings',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: "existing().status == 'confirmed' && incoming().status == 'cancelled'",
  },
  {
    id: 'DD-10',
    title: 'Document ID path poisoning',
    collection: 'bookings',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'isValidId(bookingId)',
  },
  {
    id: 'DD-11',
    title: 'Unverified email account attempting write',
    collection: 'reviews',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'request.auth.token.email_verified == true',
  },
  {
    id: 'DD-12',
    title: 'Out-of-bounds rating or oversized photo payload',
    collection: 'reviews',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'data.rating >= 1 && data.rating <= 5 && data.photoUrl.size() <= 450000',
  },
];
