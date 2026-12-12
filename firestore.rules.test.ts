/**
 * Phase 0 Adversarial Rules Verification Spec for FlowThread
 * Verifies that all 12 Dirty Dozen payloads violate Firestore Security Rules
 * and produce PERMISSION_DENIED when executed against the Firebase Emulator.
 */

export interface DirtyDozenCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  reason: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01-shadow-admin-role',
    collection: 'users/userA',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', email: 'a@test.com', displayName: 'A', role: 'admin', isAdmin: true },
    reason: 'Blocks self-assigned admin role and shadow keys via hasOnly() and role enum guard.',
  },
  {
    id: 'DD-02-unverified-admin-email-spoof',
    collection: 'users/userA',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'isAdmin() requires request.auth.token.email_verified == true.',
  },
  {
    id: 'DD-03-pii-cross-user-get',
    collection: 'users/userA',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Private user PII restricted to isOwner(uid) || isAdmin().',
  },
  {
    id: 'DD-04-email-directory-list',
    collection: 'emailDirectory',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'emailDirectory disables list queries to prevent directory enumeration.',
  },
  {
    id: 'DD-05-id-poisoning',
    collection: `workPosts/${'a'.repeat(160)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId() enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$.',
  },
  {
    id: 'DD-06-thread-list-non-participant',
    collection: 'threads',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'allow list requires request.auth.uid in resource.data.participantIds.',
  },
  {
    id: 'DD-07-subcollection-message-intrusion',
    collection: 'threads/thread1/messages/msg1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { senderId: 'outsider', text: 'spam' },
    reason: 'Master Gate get() checks parent thread participantIds.',
  },
  {
    id: 'DD-08-negative-task-price',
    collection: 'threads/thread1/tasks/task1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { price: -100, status: 'pending' },
    reason: 'isValidTask() enforces price is number && price >= 0 && price <= 1000000.',
  },
  {
    id: 'DD-09-task-status-shortcut',
    collection: 'threads/thread1/tasks/task1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'completed' },
    reason: 'Task creation requires status == "pending".',
  },
  {
    id: 'DD-10-terminal-task-tampering',
    collection: 'threads/thread1/tasks/task1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'in_progress' },
    reason: 'Tasks in completed state are locked against non-admin updates.',
  },
  {
    id: 'DD-11-unbounded-skills-array',
    collection: 'publicProfiles/userA',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { skills: Array.from({ length: 20 }, (_, i) => `Skill ${i}`) },
    reason: 'Total array guarding enforces skills.size() <= 10.',
  },
  {
    id: 'DD-12-timestamp-forgery',
    collection: 'feedback/fb1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'userA', rating: 5, createdAt: '2020-01-01T00:00:00.000Z' },
    reason: 'Temporal integrity requires incoming().createdAt == request.time.',
  },
];
