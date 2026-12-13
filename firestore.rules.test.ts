/**
 * Phase 0 Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Verifies that all 12 adversarial payloads targeting Apex TVS ERP Firestore rules
 * are rejected with PERMISSION_DENIED.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  pillar: string;
  actor: {
    uid: string | null;
    email?: string;
    emailVerified?: boolean;
    memberRole?: string;
  };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SECURITY_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Slice Read',
    pillar: 'Pillar 1 / Auth Gate',
    actor: { uid: null },
    operation: 'get',
    path: '/dealerships/TEN-APEX-RPR/slices/accounts',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on User Profile',
    pillar: 'Pillar 2 / Anti-Update-Gap',
    actor: { uid: 'user-sales-1', email: 'sales@apextvs.in', emailVerified: true },
    operation: 'create',
    path: '/users/user-sales-1',
    payload: {
      uid: 'user-sales-1',
      displayName: 'Vikram',
      role: 'Sales Executive',
      tenantId: 'TEN-APEX-RPR',
      department: 'Showroom',
      active: true,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Assigned Role Escalation',
    pillar: 'Pillar 4 / Tiered Identity',
    actor: { uid: 'user-new-1', email: 'intruder@example.com', emailVerified: true },
    operation: 'create',
    path: '/users/user-new-1',
    payload: {
      uid: 'user-new-1',
      displayName: 'Intruder',
      role: 'Dealer Owner',
      tenantId: 'TEN-APEX-RPR',
      department: 'Executive',
      active: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Role Mutation on Profile Update',
    pillar: 'Pillar 4 / Action-Based Update',
    actor: { uid: 'user-sales-1', email: 'sales@apextvs.in', emailVerified: true },
    operation: 'update',
    path: '/users/user-sales-1',
    payload: { role: 'Accounts Manager' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-User PII Leak',
    pillar: 'Pillar 6 / PII Isolation',
    actor: { uid: 'user-b', email: 'b@apextvs.in', emailVerified: true },
    operation: 'get',
    path: '/users/user-a/private/info',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unverified Admin Email Spoof',
    pillar: 'Phase 5 / Email Spoofing Guard',
    actor: { uid: 'spoof-uid', email: 'upendra.matrix@gmail.com', emailVerified: false },
    operation: 'create',
    path: '/admins/spoof-uid',
    payload: { uid: 'spoof-uid', grantedBy: 'spoof-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning Attack',
    pillar: 'Pillar 3 / Path Variable Hardening',
    actor: { uid: 'user-owner', email: 'upendra.matrix@gmail.com', emailVerified: true },
    operation: 'create',
    path: '/dealerships/bad$id!../slices/core',
    payload: { sliceId: 'core', tenantId: 'bad$id!..' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-Tenant Slice Write',
    pillar: 'Pillar 1 / Master Gate',
    actor: { uid: 'tenant-b-staff', email: 'staff@otherdealer.in', emailVerified: true },
    operation: 'update',
    path: '/dealerships/TEN-APEX-RPR/slices/showroom',
    payload: { revision: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Read-Only Internal Auditor Write',
    pillar: 'Pillar 4 / Tiered Role Enforcement',
    actor: {
      uid: 'auditor-1',
      email: 'audit@apextvs.in',
      emailVerified: true,
      memberRole: 'Internal Auditor',
    },
    operation: 'update',
    path: '/dealerships/TEN-APEX-RPR/slices/accounts',
    payload: { revision: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Audit Event Tampering',
    pillar: 'Terminal State Locking',
    actor: { uid: 'user-sales-1', email: 'sales@apextvs.in', emailVerified: true },
    operation: 'delete',
    path: '/dealerships/TEN-APEX-RPR/auditEvents/AUD-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Client-Spoofed Timestamp Injection',
    pillar: 'Temporal Integrity',
    actor: { uid: 'user-sales-1', email: 'sales@apextvs.in', emailVerified: true },
    operation: 'create',
    path: '/dealerships/TEN-APEX-RPR/auditEvents/AUD-99',
    payload: {
      id: 'AUD-99',
      tenantId: 'TEN-APEX-RPR',
      actorUid: 'user-sales-1',
      actorRole: 'Sales Executive',
      module: 'Showroom',
      action: 'Backdated record',
      outcome: 'Posted',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded Array & Oversized String Poisoning',
    pillar: 'Pillar 5 / Total Array Guarding',
    actor: { uid: 'user-owner', email: 'upendra.matrix@gmail.com', emailVerified: true },
    operation: 'update',
    path: '/dealerships/TEN-APEX-RPR',
    payload: {
      closedPeriods: Array.from({ length: 30 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`),
      dealershipName: 'X'.repeat(500),
    },
    expected: 'PERMISSION_DENIED',
  },
];
