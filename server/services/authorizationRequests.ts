import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from './firebaseAdmin';

/**
 * Maker-checker gate for sensitive permission grants (see
 * shared/rbac/sensitivePermissions.ts). A PATCH /users/:uid/authorization or
 * POST /users call that would newly grant a sensitive permission never
 * applies it directly — it stages the grant here and a *different*
 * manage_users holder must approve it before the permission takes effect.
 * Mirrors the append-only audit pattern already used for financial writes in
 * server/routes/finance.routes.ts.
 */

export type AuthorizationRequestStatus = 'PendingApproval' | 'Approved' | 'Rejected';

/**
 * True when a manage_users holder is attempting to change their own
 * role/permissions/status via PATCH /admin/users/:uid/authorization. Kept as
 * a standalone predicate (rather than an inline `===` in the route) so the
 * self-escalation guard is independently unit-testable.
 */
export function isSelfAuthorizationEdit(targetUid: string, callerUid: string): boolean {
  return targetUid === callerUid;
}

export type CreatePendingAuthorizationRequestInput = {
  organizationId: string;
  targetUid: string;
  requestedBy: string;
  role: string;
  accountStatus: string;
  accessibleOrganizations: string[];
  /** Full permission set that will apply once every pending grant is approved. */
  finalPermissions: string[];
  /** What's actually live right now (finalPermissions minus pendingSensitivePermissions). */
  immediatePermissions: string[];
  pendingSensitivePermissions: string[];
};

export async function createPendingAuthorizationRequest(
  input: CreatePendingAuthorizationRequestInput
): Promise<string> {
  const ref = getAdminDb()
    .collection('organizations')
    .doc(input.organizationId)
    .collection('authorization_change_requests')
    .doc();

  await ref.set({
    organizationId: input.organizationId,
    targetUid: input.targetUid,
    requestedBy: input.requestedBy,
    role: input.role,
    accountStatus: input.accountStatus,
    accessibleOrganizations: input.accessibleOrganizations,
    finalPermissions: input.finalPermissions,
    immediatePermissions: input.immediatePermissions,
    pendingSensitivePermissions: input.pendingSensitivePermissions,
    status: 'PendingApproval' satisfies AuthorizationRequestStatus,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeGovernanceAuditLog({
    organizationId: input.organizationId,
    action: 'REQUEST_SENSITIVE_PERMISSIONS',
    actorId: input.requestedBy,
    targetUid: input.targetUid,
    details: { requestId: ref.id, pendingSensitivePermissions: input.pendingSensitivePermissions }
  });

  return ref.id;
}

export async function writeGovernanceAuditLog(input: {
  organizationId: string;
  action: string;
  actorId: string;
  targetUid?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  const ref = getAdminDb()
    .collection('organizations')
    .doc(input.organizationId)
    .collection('governance_audit_logs')
    .doc();

  await ref.create({
    organizationId: input.organizationId,
    action: input.action,
    actorId: input.actorId,
    targetUid: input.targetUid || null,
    details: input.details || {},
    createdAt: FieldValue.serverTimestamp()
  });
}

class AuthorizationRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function loadPendingRequestOrThrow(organizationId: string, requestId: string) {
  const orgRef = getAdminDb().collection('organizations').doc(organizationId);
  const requestRef = orgRef.collection('authorization_change_requests').doc(requestId);
  const snap = await requestRef.get();
  if (!snap.exists) throw new AuthorizationRequestError('Authorization request not found.', 404);
  const data = snap.data() as Record<string, unknown>;
  if (data.status !== 'PendingApproval') {
    throw new AuthorizationRequestError('Authorization request is not pending.', 409);
  }
  return { orgRef, requestRef, data };
}

export async function approvePendingAuthorizationRequest(input: {
  organizationId: string;
  requestId: string;
  approverUid: string;
}): Promise<{ targetUid: string; grantedPermissions: string[] }> {
  const { orgRef, requestRef, data } = await loadPendingRequestOrThrow(input.organizationId, input.requestId);

  const requestedBy = String(data.requestedBy || '');
  const targetUid = String(data.targetUid || '');
  // Two-person rule: the requester can't approve their own request, and the
  // beneficiary of the grant can't approve it either.
  if (requestedBy === input.approverUid) {
    throw new AuthorizationRequestError('A different administrator must approve this request.', 403);
  }
  if (targetUid === input.approverUid) {
    throw new AuthorizationRequestError('The target user cannot approve their own permission grant.', 403);
  }

  const finalPermissions = Array.isArray(data.finalPermissions) ? data.finalPermissions.map(String) : [];
  const role = String(data.role || '');
  const organizationId = String(data.organizationId || input.organizationId);
  const accessibleOrganizations = Array.isArray(data.accessibleOrganizations)
    ? data.accessibleOrganizations.map(String)
    : [organizationId];
  const accountStatus = String(data.accountStatus || 'Approved');

  await getAdminDb().runTransaction(async tx => {
    const requestSnap = await tx.get(requestRef);
    if (!requestSnap.exists || requestSnap.get('status') !== 'PendingApproval') {
      throw new AuthorizationRequestError('Authorization request is no longer pending.', 409);
    }
    tx.update(requestRef, {
      status: 'Approved' satisfies AuthorizationRequestStatus,
      approvedBy: input.approverUid,
      approvedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.set(
      getAdminDb().collection('users').doc(targetUid),
      { permissions: finalPermissions, updatedBy: input.approverUid, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
    tx.create(orgRef.collection('governance_audit_logs').doc(), {
      organizationId: input.organizationId,
      action: 'APPROVE_SENSITIVE_PERMISSIONS',
      actorId: input.approverUid,
      targetUid,
      details: { requestId: input.requestId, requestedBy, grantedPermissions: data.pendingSensitivePermissions || [] },
      createdAt: FieldValue.serverTimestamp()
    });
  });

  // Firebase Auth custom claims are a separate API from Firestore and can't
  // be written inside the transaction above — set them right after commit.
  await getAdminAuth().setCustomUserClaims(targetUid, {
    role,
    organizationId,
    accessibleOrganizations,
    permissions: finalPermissions,
    isSuperAdmin: false,
    status: accountStatus
  });

  return { targetUid, grantedPermissions: finalPermissions };
}

export async function rejectPendingAuthorizationRequest(input: {
  organizationId: string;
  requestId: string;
  approverUid: string;
}): Promise<void> {
  const { orgRef, requestRef, data } = await loadPendingRequestOrThrow(input.organizationId, input.requestId);

  const requestedBy = String(data.requestedBy || '');
  if (requestedBy === input.approverUid) {
    throw new AuthorizationRequestError('A different administrator must review this request.', 403);
  }

  await getAdminDb().runTransaction(async tx => {
    const requestSnap = await tx.get(requestRef);
    if (!requestSnap.exists || requestSnap.get('status') !== 'PendingApproval') {
      throw new AuthorizationRequestError('Authorization request is no longer pending.', 409);
    }
    tx.update(requestRef, {
      status: 'Rejected' satisfies AuthorizationRequestStatus,
      rejectedBy: input.approverUid,
      rejectedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.create(orgRef.collection('governance_audit_logs').doc(), {
      organizationId: input.organizationId,
      action: 'REJECT_SENSITIVE_PERMISSIONS',
      actorId: input.approverUid,
      targetUid: String(data.targetUid || ''),
      details: { requestId: input.requestId, requestedBy, deniedPermissions: data.pendingSensitivePermissions || [] },
      createdAt: FieldValue.serverTimestamp()
    });
  });
}
