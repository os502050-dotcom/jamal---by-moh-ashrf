import { BRANDING } from '../../config/branding';
import { isSystemAdminRole } from '../../constants/roles';
import {
  getAllProgramOrganizationIds,
  normalizeOrganizationId
} from '../../modules/admin/config/programsConfig';
import type { User } from '../../types';

type RawUserRecord = Record<string, unknown>;

const pushOrgCandidate = (candidates: string[], value: unknown) => {
  if (typeof value === 'string' && value.trim()) {
    candidates.push(value.trim());
  }
};

/** Collect organization id candidates from Firestore user fields and custom claims. */
export function extractOrganizationCandidates(raw: RawUserRecord): string[] {
  const candidates: string[] = [];

  pushOrgCandidate(candidates, raw.organizationId);
  pushOrgCandidate(candidates, raw.primaryOrganizationId);
  pushOrgCandidate(candidates, raw.orgId);

  const organizations = raw.organizations;
  if (Array.isArray(organizations)) {
    for (const entry of organizations) {
      if (typeof entry === 'string') {
        pushOrgCandidate(candidates, entry);
      } else if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        pushOrgCandidate(candidates, record.organizationId);
        pushOrgCandidate(candidates, record.id);
        pushOrgCandidate(candidates, record.orgId);
      }
    }
  }

  const accessible = raw.accessibleOrganizations;
  if (Array.isArray(accessible)) {
    for (const entry of accessible) {
      pushOrgCandidate(candidates, entry);
    }
  }

  return candidates;
}

export function resolvePrimaryOrganizationId(
  raw: RawUserRecord,
  options?: { isSuperAdmin?: boolean; isAdminRole?: boolean }
): string | null {
  for (const candidate of extractOrganizationCandidates(raw)) {
    const normalized = normalizeOrganizationId(candidate);
    if (normalized) return normalized;
  }

  if (options?.isSuperAdmin || options?.isAdminRole) {
    return BRANDING.legacyOrgId;
  }

  const status = typeof raw.status === 'string' ? raw.status : undefined;
  if (status === 'Approved' || status === 'Pending') {
    return BRANDING.legacyOrgId;
  }

  return null;
}

export function resolveAccessibleOrganizations(
  raw: RawUserRecord,
  primaryOrgId: string | null,
  options?: { isSuperAdmin?: boolean }
): string[] {
  const merged = new Set<string>();

  for (const candidate of extractOrganizationCandidates(raw)) {
    const normalized = normalizeOrganizationId(candidate);
    if (normalized) merged.add(normalized);
  }

  if (primaryOrgId) merged.add(primaryOrgId);

  if (options?.isSuperAdmin) {
    for (const orgId of getAllProgramOrganizationIds()) {
      merged.add(orgId);
    }
  }

  return [...merged];
}

/** Immediate in-memory org id from claims/cache/admin defaults — no server round-trip. */
export function resolveProvisionalOrganizationId(
  _firebaseUser: { email?: string | null },
  partialUserRecord?: RawUserRecord
): string | null {
  if (partialUserRecord) {
    const role = typeof partialUserRecord.role === 'string' ? partialUserRecord.role : undefined;
    const fromRecord = resolvePrimaryOrganizationId(partialUserRecord, {
      isSuperAdmin: partialUserRecord.isSuperAdmin === true,
      isAdminRole: isSystemAdminRole(role),
    });
    if (fromRecord) return fromRecord;
  }

  if (typeof localStorage !== 'undefined') {
    const storedRaw = localStorage.getItem('active_org_id')?.trim();
    if (storedRaw) {
      const normalized = normalizeOrganizationId(storedRaw);
      if (normalized) return normalized;
    }
  }

  const programIds = getAllProgramOrganizationIds();
  if (programIds.length === 1) {
    return programIds[0];
  }

  return BRANDING.legacyOrgId;
}

/** Align tenant fields on the in-memory user object after Firestore + claims merge. */
export function normalizeUserTenantFields(
  raw: RawUserRecord,
  uid: string
): Pick<User, 'uid' | 'organizationId' | 'accessibleOrganizations' | 'isSuperAdmin'> {
  const role = typeof raw.role === 'string' ? raw.role : undefined;
  const isSuperAdmin =
    raw.isSuperAdmin === true ||
    isSystemAdminRole(role);
  const isAdminRole = isSystemAdminRole(role);
  const organizationId = resolvePrimaryOrganizationId(raw, { isSuperAdmin, isAdminRole });
  let accessibleOrganizations = resolveAccessibleOrganizations(raw, organizationId, {
    isSuperAdmin
  });

  if (organizationId && !accessibleOrganizations.includes(organizationId)) {
    accessibleOrganizations = [...accessibleOrganizations, organizationId];
  }

  return {
    uid,
    organizationId: organizationId ?? undefined,
    accessibleOrganizations,
    isSuperAdmin: isSuperAdmin || undefined
  };
}
