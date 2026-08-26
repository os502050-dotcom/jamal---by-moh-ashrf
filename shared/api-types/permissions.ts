import { z } from 'zod';
import { GOVERNANCE_ROLES } from '../rbac/governanceRoles';
import { ROLE_PERMISSIONS } from '../rbac/rolePermissionMatrix';
import { PERMISSION_LABELS_AR } from '../rbac/permissionLabelsAr';

/**
 * Every permission identifier the system recognizes: everything a role grants
 * by default, plus every permission that has an Arabic label (i.e. can be
 * handed out as an extra, role-independent grant from the admin UI). Custom
 * permission grants must name one of these — an arbitrary string is rejected,
 * closing the path where a `manage_users` holder could hand out a made-up or
 * unintended permission id via PATCH /admin/users/:uid/authorization.
 */
const knownPermissionIds = [
  ...new Set([...Object.values(ROLE_PERMISSIONS).flat(), ...Object.keys(PERMISSION_LABELS_AR)])
] as const;

export type KnownPermissionId = (typeof knownPermissionIds)[number];
export type PermissionId = KnownPermissionId | (string & {});

export const governanceRoleSchema = z.enum(GOVERNANCE_ROLES);

export const KNOWN_PERMISSION_IDS: readonly string[] = knownPermissionIds;

export const permissionIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(80, 'Permission identifier is too long.')
  .refine(value => KNOWN_PERMISSION_IDS.includes(value), {
    message: 'Unknown permission identifier — not in the recognized permission whitelist.'
  });

export const permissionsListSchema = z.array(permissionIdSchema).max(100).default([]);
