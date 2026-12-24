/**
 * Security Rules Test Suite Specification for MyLuLab
 * Verifies the 12 "Dirty Dozen" adversarial payloads defined in security_spec.md.
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`) when testing locally.
 */

export interface SecurityTestCase {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenCases: SecurityTestCase[] = [
  {
    name: '1. Cross-Tenant Account Read',
    operation: 'get',
    path: '/users/bob',
    authUid: 'alice',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified Email Write',
    operation: 'create',
    path: '/users/alice',
    authUid: 'alice',
    emailVerified: false,
    payload: { ownerId: 'alice', displayName: 'Alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Owner Spoofing on Subcollection',
    operation: 'create',
    path: '/users/alice/services/music',
    authUid: 'alice',
    emailVerified: true,
    payload: { ownerId: 'bob', serviceKey: 'music', enabled: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Shadow Field Injection',
    operation: 'create',
    path: '/users/alice',
    authUid: 'alice',
    emailVerified: true,
    payload: { ownerId: 'alice', displayName: 'Alice', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. PII Leak Attempt',
    operation: 'get',
    path: '/users/alice/private/info',
    authUid: 'bob',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. ID Poisoning (>128 chars)',
    operation: 'create',
    path: `/users/alice/passkeys/${'invalid id '.repeat(15)}`,
    authUid: 'alice',
    emailVerified: true,
    payload: { ownerId: 'alice', label: 'Key', keyType: 'platform' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Timestamp Forgery',
    operation: 'create',
    path: '/users/alice/sessions/s1',
    authUid: 'alice',
    emailVerified: true,
    payload: {
      ownerId: 'alice',
      deviceName: 'Mac',
      browser: 'Chrome',
      location: 'Local',
      lastActiveLabel: 'Now',
      isCurrent: true,
      trusted: true,
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Value Poisoning on Update',
    operation: 'update',
    path: '/users/alice',
    authUid: 'alice',
    emailVerified: true,
    payload: { theme: 'rainbow' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Card Last4 Spoofing (16 digits)',
    operation: 'create',
    path: '/users/alice/paymentMethods/pm1',
    authUid: 'alice',
    emailVerified: true,
    payload: {
      ownerId: 'alice',
      brand: 'Visa',
      last4: '4242424242424242',
      expMonth: 12,
      expYear: 2029,
      holderName: 'Alice',
      isDefault: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Immutable Field Tampering (Invoice amountCents)',
    operation: 'update',
    path: '/users/alice/invoices/inv1',
    authUid: 'alice',
    emailVerified: true,
    payload: { amountCents: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. List Query Without Owner Match',
    operation: 'list',
    path: '/users/bob/aliases',
    authUid: 'alice',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Terminal Invoice Modification (refunded)',
    operation: 'update',
    path: '/users/alice/invoices/inv_refunded',
    authUid: 'alice',
    emailVerified: true,
    payload: { status: 'paid' },
    expected: 'PERMISSION_DENIED',
  },
];
