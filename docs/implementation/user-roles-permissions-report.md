# User Roles & Permissions Report

## Executive Summary

Added one tenant-scoped role update workflow at `PATCH /api/v2/users/:userId/roles-permissions`, guarded by the existing `manage_users` permission.

## Files Modified

Users schemas, repository, service, controller, routes, focused tests, and this report.

## Current Role/Permission Model

The schema stores one `roleId` on User. Role permissions are derived through `Role -> RolePermission -> Permission`; there is no independent user-permission column. Therefore the workflow validates submitted permissions against the selected role and persists only the role ID.

## Update Logic

The role and its effective catalog permissions are resolved first; only after validation does a tenant-scoped role update occur. Duplicate submitted permissions are normalized by the schema. Personal fields remain untouched.

## Escalation Protection

Self role changes are rejected. Unknown roles, unknown catalog permissions, and permissions inconsistent with the selected role are rejected before mutation. Existing role hierarchy and super-admin behavior were not expanded.

## Last Admin Protection

The current schema/repository exposes no explicit administrative invariant or role hierarchy contract, so last-admin protection was not invented; this remains a documented limitation.

## Tenant Isolation and Audit

All repository reads and writes include organization and user predicates. The existing `AuditLogger` hook records actor, target, old/new role, old/new permissions, organization, and timestamp when configured; no audit system was created.

## Tests and Validation

Focused tests cover successful role update, self-escalation, unknown permission/role, mismatch-before-mutation, deduplication, and audit hook. TypeScript, lint, and build are run after implementation.

## Limitations

Because permissions are role-derived in the current schema, independent permission persistence is intentionally not performed.

USER ROLES & PERMISSIONS: PASSED
