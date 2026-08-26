import type { Firestore } from 'firebase/firestore';
import { doc as firestoreDoc, setDoc } from 'firebase/firestore';
import { BRANDING } from '../../config/branding';
import { UserRole, type User, type UserStatus } from '../../types';
import {
  classifyFirestoreAuthError,
  type FirestoreAuthErrorKind,
} from './firestoreAuthErrors';
import { normalizeOrganizationId } from '../../modules/admin/config/programsConfig';
import {
  normalizeUserTenantFields,
  resolveAccessibleOrganizations,
  resolvePrimaryOrganizationId,
} from '../tenant/resolveUserOrganization';

export const REGISTRATION_ORG_STORAGE_KEY = 'pending_registration_org_id';

type FirebaseAuthUser = {
  uid: string;
  email?: string | null;
  displayName?: string | null;
};

type RepairOptions = {
  existingData?: Record<string, unknown>;
  tokenClaims?: Record<string, unknown>;
  /** When false, write payload is shaped for Firestore userCreateIsSafe. */
  docExists?: boolean;
};

export type RepairOrphanUserResult = {
  user: User | null;
  repaired: boolean;
  writeFailed: boolean;
  errorKind?: FirestoreAuthErrorKind;
};

export function readRegistrationOrganizationId(): string | null {
  if (typeof localStorage === 'undefined') return null;

  const registrationRaw = localStorage.getItem(REGISTRATION_ORG_STORAGE_KEY)?.trim();
  if (registrationRaw) {
    const normalized = normalizeOrganizationId(registrationRaw);
    if (normalized) return normalized;
  }

  const activeRaw = localStorage.getItem('active_org_id')?.trim();
  if (activeRaw) {
    const normalized = normalizeOrganizationId(activeRaw);
    if (normalized) return normalized;
  }

  return null;
}

export function persistRegistrationOrganizationId(organizationId: string): void {
  if (typeof localStorage === 'undefined') return;
  const normalized = normalizeOrganizationId(organizationId);
  if (normalized) {
    localStorage.setItem(REGISTRATION_ORG_STORAGE_KEY, normalized);
  }
}

export function clearRegistrationOrganizationId(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(REGISTRATION_ORG_STORAGE_KEY);
}

/** Resolve org id for profile repair: registration storage → default main program. */
export function resolveRepairOrganizationId(
  partialRecord?: Record<string, unknown>
): string {
  if (partialRecord) {
    const fromRecord = resolvePrimaryOrganizationId(partialRecord);
    if (fromRecord) return fromRecord;
  }

  const fromStorage = readRegistrationOrganizationId();
  if (fromStorage) return fromStorage;

  return BRANDING.legacyOrgId;
}

export function profileNeedsRepair(
  docExists: boolean,
  rawUser?: Record<string, unknown>
): boolean {
  if (!docExists) return true;
  if (!rawUser) return true;

  const tenantFields = normalizeUserTenantFields(rawUser, String(rawUser.uid || ''));
  return !tenantFields.organizationId;
}

function resolveRepairStatus(
  existingData: Record<string, unknown>
): UserStatus {
  const docStatus = typeof existingData.status === 'string' ? existingData.status.trim() : '';
  if (docStatus === 'Approved' || docStatus === 'approved') return 'Approved';
  if (docStatus === 'Rejected' || docStatus === 'rejected' || docStatus === 'Suspended' || docStatus === 'suspended') {
    return 'Rejected';
  }
  if (docStatus === 'Pending' || docStatus === 'pending') return 'Pending';

  return 'Pending';
}

export function buildRepairedUserProfile(
  firebaseUser: FirebaseAuthUser,
  options?: RepairOptions
): User {
  const existingData = options?.existingData ?? {};
  const tokenClaims = options?.tokenClaims ?? {};
  const mergedRecord = { ...existingData, ...tokenClaims };
  const organizationId = resolveRepairOrganizationId(mergedRecord);
  const status = resolveRepairStatus(existingData);
  const role =
    (typeof mergedRecord.role === 'string' ? mergedRecord.role : undefined) ||
    UserRole.DataEntry;

  const accessibleOrganizations = resolveAccessibleOrganizations(
    {
      ...mergedRecord,
      organizationId,
      accessibleOrganizations: mergedRecord.accessibleOrganizations ?? [organizationId],
    },
    organizationId
  );

  return {
    uid: firebaseUser.uid,
    name: String(
      existingData.name ||
        existingData.fullName ||
        tokenClaims.name ||
        firebaseUser.displayName ||
        firebaseUser.email ||
        'User'
    ),
    email: String(existingData.email || firebaseUser.email || ''),
    username: typeof existingData.username === 'string' ? existingData.username : undefined,
    phone: typeof existingData.phone === 'string' ? existingData.phone : undefined,
    role: role as UserRole,
    status,
    organizationId,
    accessibleOrganizations,
    permissions: Array.isArray(existingData.permissions)
      ? (existingData.permissions as string[])
      : [],
    createdAt: String(existingData.createdAt || new Date().toISOString()),
    isSuperAdmin: existingData.isSuperAdmin === true || undefined,
  };
}

export function buildFirestoreRepairWritePayload(
  user: User,
  options: { docExists: boolean; existingData: Record<string, unknown> }
): User {
  const { docExists, existingData } = options;

  if (!docExists) {
    return {
      ...user,
      role: UserRole.DataEntry,
      status: 'Pending',
      permissions: [],
    };
  }

  const hadOrganizationId = Boolean(
    existingData.organizationId ||
      existingData.primaryOrganizationId ||
      existingData.orgId
  );

  if (!hadOrganizationId && user.organizationId) {
    // Self-update rules block setting organizationId — only merge safe profile fields.
    const { organizationId: _org, accessibleOrganizations: _orgs, ...safeFields } = user;
    return safeFields as User;
  }

  return user;
}

/**
 * Firestore rejects a write outright when any field holds `undefined`, and the
 * profile builder leaves username, phone and isSuperAdmin undefined whenever the
 * source data has nothing for them — which is always true for a first-time
 * sign-in. Dropping those keys keeps the write valid; a missing key and an
 * undefined one mean the same thing to a merge.
 */
export function stripUndefinedFields<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}

export async function repairOrphanUserProfile(
  db: Firestore,
  firebaseUser: FirebaseAuthUser,
  options?: RepairOptions
): Promise<RepairOrphanUserResult> {
  const existingData = options?.existingData ?? {};
  const docExists = options?.docExists ?? Object.keys(existingData).length > 0;
  const user = buildRepairedUserProfile(firebaseUser, options);
  const writePayload = buildFirestoreRepairWritePayload(user, { docExists, existingData });

  try {
    await setDoc(firestoreDoc(db, 'users', firebaseUser.uid), stripUndefinedFields(writePayload), {
      merge: true,
    });
    clearRegistrationOrganizationId();
    return { user, repaired: true, writeFailed: false };
  } catch (error) {
    console.error('Failed to repair orphan user profile:', error);
    const errorKind = classifyFirestoreAuthError(error);
    return { user, repaired: false, writeFailed: true, errorKind };
  }
}
