import '../config/loadEnv';
import express from 'express';
import { getErrorMessage } from '../config/env';
import { getAdminAuth } from '../services/firebaseAdmin';
import type { AuthenticatedRequest } from '../types/api';
import { mergeEffectivePermissions } from '../../shared/rbac';

export type { ApiUser, AuthenticatedRequest } from '../types/api';

export function getBearerToken(req: express.Request): string {
  const authHeader = req.headers.authorization || '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
}

export async function requireApiAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  try {
    const token = getBearerToken(req);
    if (!token) return res.status(401).json({ error: 'Firebase ID token is required.' });

    const decoded = await getAdminAuth().verifyIdToken(token, true);
    const role = String(decoded.role || decoded.roleId || '');
    const organizationId = String(decoded.organizationId || '');
    const isSuperAdmin = decoded.isSuperAdmin === true;
    if (!role || (!organizationId && !isSuperAdmin)) {
      return res.status(403).json({ error: 'The authenticated account has incomplete authorization claims.' });
    }

    const tokenPermissions = Array.isArray(decoded.permissions)
      ? decoded.permissions.filter((value): value is string => typeof value === 'string')
      : [];
    (req as AuthenticatedRequest).user = {
      uid: decoded.uid,
      role,
      organizationId,
      permissions: mergeEffectivePermissions(role, tokenPermissions),
      isSuperAdmin
    };
    next();
  } catch (error) {
    console.warn('Rejected API authentication:', getErrorMessage(error, 'Invalid Firebase ID token.'));
    return res.status(401).json({ error: 'Invalid or revoked Firebase ID token.' });
  }
}
