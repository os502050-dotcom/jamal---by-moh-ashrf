import express from 'express';
import type { ApiUser, AuthenticatedRequest } from '../types/api';
export {
  GOVERNANCE_ROLES,
  ROLE_PERMISSIONS,
  isGovernanceRole,
  mergeEffectivePermissions,
  roleHasPermissionInMatrix
} from '../../shared/rbac';

const WORKFLOW_AUDIT_ROLES = new Set(['FinancialDirector', 'ExecutiveDirector', 'BoardMember']);

export function requirePermission(permission: string) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const user = (req as AuthenticatedRequest).user;
    if (!user) return res.status(401).json({ error: 'Authentication context is missing.' });
    if (!user.isSuperAdmin && !user.permissions.includes(permission)) {
      return res.status(403).json({ error: `Missing required permission: ${permission}` });
    }
    next();
  };
}

export function requireAnyPermission(...permissions: string[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const user = (req as AuthenticatedRequest).user;
    if (!user) return res.status(401).json({ error: 'Authentication context is missing.' });
    if (user.isSuperAdmin) return next();
    if (permissions.some(permission => user.permissions.includes(permission))) return next();
    return res.status(403).json({ error: `Missing one of required permissions: ${permissions.join(', ')}` });
  };
}

export function requireOrganizationAccess(req: express.Request, organizationId: string): ApiUser {
  const user = (req as AuthenticatedRequest).user;
  if (!user) throw new Error('Authentication context is missing.');
  if (!user.isSuperAdmin && user.organizationId !== organizationId) {
    const error = new Error('Cross-organization access is forbidden.');
    (error as Error & { status?: number }).status = 403;
    throw error;
  }
  return user;
}

export function canAccessWorkflowAudit(user: ApiUser): boolean {
  if (user.isSuperAdmin) return true;
  return WORKFLOW_AUDIT_ROLES.has(user.role);
}
