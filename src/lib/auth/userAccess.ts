import type { User, UserStatus } from '../../types';

export function normalizeUserStatus(value: unknown): UserStatus | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  if (normalized === 'Approved' || normalized === 'Pending' || normalized === 'Rejected') {
    return normalized;
  }
  const lower = normalized.toLowerCase();
  if (lower === 'approved') return 'Approved';
  if (lower === 'pending') return 'Pending';
  if (lower === 'rejected' || lower === 'suspended') return 'Rejected';
  return null;
}

/** Approval status from Firestore profile only — never from JWT claims or role. */
export function resolveStatusFromFirestoreDoc(
  rawUser: Record<string, unknown> | undefined,
  _firebaseEmail?: string | null
): UserStatus {
  const fromDoc = normalizeUserStatus(rawUser?.status);
  if (fromDoc) return fromDoc;
  return 'Pending';
}

/** True only when the user may enter the operational dashboard. */
export function isUserApprovedForAccess(
  user: Pick<User, 'status' | 'role' | 'email' | 'isSuperAdmin'> | null | undefined
): boolean {
  if (!user) return false;

  const status = normalizeUserStatus(user.status);
  if (status === 'Approved') return true;

  return false;
}

export function isUserRejected(
  user: Pick<User, 'status'> | null | undefined
): boolean {
  return normalizeUserStatus(user?.status) === 'Rejected';
}

export function isUserPendingApproval(
  user: Pick<User, 'status'> | null | undefined
): boolean {
  if (!user) return false;
  const status = normalizeUserStatus(user.status);
  return status !== 'Approved' && status !== 'Rejected';
}

export function resolveAccessStatus(
  user: Pick<User, 'status' | 'role' | 'email' | 'isSuperAdmin'>
): UserStatus {
  const normalized = normalizeUserStatus(user.status);
  if (normalized) return normalized;
  return 'Pending';
}
