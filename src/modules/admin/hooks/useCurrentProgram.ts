import { useMemo, useCallback } from 'react';
import { useOrganization } from '../../../components/dashboard/OrganizationContext';
import { User } from '../../../types';
import { UserRole } from '../../../constants/roles';
import { isSystemAdminRole } from '../../../constants/roles';
import {
  ProgramDefinition,
  ProgramId,
  PRIMARY_PROGRAM,
  PROGRAM_LIST,
  resolveProgramByOrganizationId,
  resolveProgramById,
  normalizeOrganizationId
} from '../config/programsConfig';

export type AdminScopeRole =
  | 'SUPER_ADMIN'
  | 'BOARD_CHAIRMAN'
  | 'EXECUTIVE_DIRECTOR'
  | 'BOARD_MEMBER'
  | 'PROGRAM_EXECUTIVE'
  | 'STANDARD';

export interface CurrentProgramContext {
  /** Active Firestore organization id (tenant scope) */
  organizationId: string | null;
  program: ProgramDefinition;
  programId: ProgramId;
  isPrimaryProgram: boolean;
  isSuperAdmin: boolean;
  scopeRole: AdminScopeRole;
  /** Board umbrella — cross-program read (with masking) */
  canAccessBoardGovernance: boolean;
  /** Program-local executive ops — strict tenant isolation */
  canAccessExecutiveOperations: boolean;
  canSwitchProgram: boolean;
  /** Unmask sovereign / special-case payloads */
  canUnmaskSpecialCases: boolean;
  switchProgram: (programId: ProgramId) => Promise<void>;
  programs: ProgramDefinition[];
}

function resolveScopeRole(user: User | null, isSuperAdmin: boolean): AdminScopeRole {
  if (!user) return 'STANDARD';
  if (isSuperAdmin || isSystemAdminRole(user.role)) return 'SUPER_ADMIN';
  if (user.role === UserRole.ExecutiveDirector) return 'EXECUTIVE_DIRECTOR';
  if (user.organizationRole === 'BOARD_CHAIRMAN' || user.organizationRole === 'BoardChairman') {
    return 'BOARD_CHAIRMAN';
  }
  if (user.role === UserRole.BoardMember || String(user.role).includes('Board')) return 'BOARD_MEMBER';
  if (
    user.role === UserRole.AdministrativeDirector ||
    user.role === UserRole.FinancialDirector
  ) {
    return 'PROGRAM_EXECUTIVE';
  }
  return 'STANDARD';
}

function canUnmaskSpecialCases(scopeRole: AdminScopeRole): boolean {
  return (
    scopeRole === 'SUPER_ADMIN' ||
    scopeRole === 'BOARD_CHAIRMAN' ||
    scopeRole === 'EXECUTIVE_DIRECTOR'
  );
}

export function useCurrentProgram(user: User | null): CurrentProgramContext {
  const {
    activeOrgId,
    switchOrganization,
    isSuperAdmin: orgSuperAdmin
  } = useOrganization();

  const isSuperAdmin =
    orgSuperAdmin ||
    user?.isSuperAdmin === true ||
    isSystemAdminRole(user?.role);

  const program = useMemo(
    () => resolveProgramByOrganizationId(activeOrgId) ?? PRIMARY_PROGRAM,
    [activeOrgId]
  );

  const canonicalOrgId = program.organizationId;

  const scopeRole = useMemo(
    () => resolveScopeRole(user, isSuperAdmin),
    [user, isSuperAdmin]
  );

  const canAccessBoardGovernance = useMemo(
    () =>
      isSuperAdmin ||
      scopeRole === 'BOARD_CHAIRMAN' ||
      scopeRole === 'EXECUTIVE_DIRECTOR' ||
      scopeRole === 'BOARD_MEMBER',
    [isSuperAdmin, scopeRole]
  );

  const canAccessExecutiveOperations = useMemo(() => {
    if (isSuperAdmin) return true;
    const userOrg = normalizeOrganizationId(user?.organizationId);
    if (!userOrg || !canonicalOrgId) return false;
    const accessible = (user?.accessibleOrganizations || [])
      .map(id => normalizeOrganizationId(id))
      .filter(Boolean) as string[];
    return userOrg === canonicalOrgId || accessible.includes(canonicalOrgId);
  }, [isSuperAdmin, user, canonicalOrgId]);

  const switchProgram = useCallback(
    async (programId: ProgramId) => {
      const target = resolveProgramById(programId);
      if (!target) return;
      await switchOrganization(target.organizationId);
    },
    [switchOrganization]
  );

  return {
    organizationId: canonicalOrgId,
    program,
    programId: program.id,
    isPrimaryProgram: program.isPrimary,
    isSuperAdmin,
    scopeRole,
    canAccessBoardGovernance,
    canAccessExecutiveOperations,
    canSwitchProgram: isSuperAdmin,
    canUnmaskSpecialCases: canUnmaskSpecialCases(scopeRole),
    switchProgram,
    programs: PROGRAM_LIST
  };
}
