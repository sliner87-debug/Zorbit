/**
 * Security TDD Specification Runner for Orbit Firestore Rules.
 * Verifies the "Dirty Dozen" adversarial payloads documented in security_spec.md.
 * Run against Firebase Rules Unit Testing / Firestore Emulator when validating rules.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Profile Read',
    operation: 'get',
    path: 'users/alice',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User Profile Hijack',
    operation: 'create',
    path: 'users/alice',
    auth: { uid: 'bob', email_verified: true },
    payload: {
      uid: 'bob',
      displayName: 'Bob',
      themeId: 'studio-paper',
      transitionStyle: 'fluid-slide',
      density: 'comfort',
      pinnedServiceIds: ['gemini'],
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Profile',
    operation: 'create',
    path: 'users/alice',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      uid: 'alice',
      displayName: 'Alice',
      themeId: 'studio-paper',
      transitionStyle: 'fluid-slide',
      density: 'comfort',
      pinnedServiceIds: ['gemini'],
      isAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Write',
    operation: 'create',
    path: 'users/alice/documents/doc1',
    auth: { uid: 'alice', email_verified: false },
    payload: {
      ownerId: 'alice',
      title: 'Brief',
      content: 'Draft',
      serviceType: 'docs',
      category: 'Work',
      offlinePinned: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'ID Poisoning Attack',
    operation: 'create',
    path: `users/alice/documents/${'a'.repeat(200)}`,
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'alice',
      title: 'Poisoned ID',
      content: 'Body',
      serviceType: 'docs',
      category: 'Work',
      offlinePinned: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: 'users/alice/documents/doc1',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'alice',
      title: 'Forged Time',
      content: 'Body',
      serviceType: 'docs',
      category: 'Work',
      offlinePinned: true,
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Denial-of-Wallet Oversized Document',
    operation: 'create',
    path: 'users/alice/documents/doc2',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'alice',
      title: 'Huge Payload',
      content: 'x'.repeat(50001),
      serviceType: 'docs',
      category: 'Work',
      offlinePinned: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable Owner Mutation on Workspace',
    operation: 'update',
    path: 'workspaces/ORBIT-1001',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'bob',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Violation on Archived Workspace',
    operation: 'update',
    path: 'workspaces/ORBIT-ARCHIVED',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      content: 'Attempting edit after archive',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Non-Member Comment Injection (Master Gate Bypass)',
    operation: 'create',
    path: 'workspaces/ORBIT-1001/comments/c1',
    auth: { uid: 'eve', email_verified: true },
    payload: {
      workspaceId: 'ORBIT-1001',
      authorId: 'eve',
      authorName: 'Eve',
      body: 'Unauthorized comment',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning on Allowed Key',
    operation: 'update',
    path: 'workspaces/ORBIT-1001',
    auth: { uid: 'bob', email_verified: true },
    payload: {
      content: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket Workspace Listing Scrape',
    operation: 'list',
    path: 'workspaces',
    auth: { uid: 'eve', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
];
