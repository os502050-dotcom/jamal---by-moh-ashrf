import { isGovernanceRole } from './governanceRoles';
import { ROLE_PERMISSIONS } from './rolePermissionMatrix';

/**
 * Permissions that touch money movement. Granting one of these to a user
 * outside of their role's own defaults requires a second administrator's
 * sign-off (see server/services/authorizationRequests.ts) — the same
 * maker-checker principle already enforced for financial transitions in
 * server/requestWorkflow.ts.
 */
export const SENSITIVE_PERMISSIONS = [
  'manage_finance',
  'approve_finance',
  'manage_budget',
  'manage_payroll'
] as const;

export type SensitivePermission = (typeof SENSITIVE_PERMISSIONS)[number];

export function isSensitivePermission(permission: string): permission is SensitivePermission {
  return (SENSITIVE_PERMISSIONS as readonly string[]).includes(permission);
}

/**
 * A custom permission grant only needs a second approver when it (a) is
 * sensitive, (b) isn't already implied by the target's own role defaults —
 * assigning a role is a separate, already-gated action — and (c) isn't
 * something the user already effectively had before this request.
 */
export function computePendingSensitiveGrants(
  role: string,
  requestedCustomPermissions: readonly string[],
  previousEffectivePermissions: readonly string[]
): string[] {
  const roleDefaults = new Set<string>(isGovernanceRole(role) ? ROLE_PERMISSIONS[role] : []);
  const previous = new Set(previousEffectivePermissions);
  return [...new Set(requestedCustomPermissions)].filter(
    permission => isSensitivePermission(permission) && !roleDefaults.has(permission) && !previous.has(permission)
  );
}
