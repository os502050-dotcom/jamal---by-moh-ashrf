export { GOVERNANCE_ROLES, isGovernanceRole, type GovernanceRole } from './governanceRoles';
export { ROLE_PERMISSIONS } from './rolePermissionMatrix';
export {
  PERMISSION_LABELS_AR,
  formatPermissionLabelAr,
  formatPermissionLabelsAr
} from './permissionLabelsAr';
export {
  SENSITIVE_PERMISSIONS,
  isSensitivePermission,
  computePendingSensitiveGrants,
  type SensitivePermission
} from './sensitivePermissions';

import { isGovernanceRole } from './governanceRoles';
import { ROLE_PERMISSIONS } from './rolePermissionMatrix';

/** Merge role defaults with user-specific custom permissions (deduplicated). */
export function mergeEffectivePermissions(role: string, customPermissions: string[] = []): string[] {
  const roleDefaults = isGovernanceRole(role) ? [...ROLE_PERMISSIONS[role]] : [];
  const custom = customPermissions.filter(value => typeof value === 'string' && value.length <= 80);
  return [...new Set([...roleDefaults, ...custom])];
}

export function roleHasPermissionInMatrix(role: string, permission: string): boolean {
  return mergeEffectivePermissions(role, []).includes(permission);
}
