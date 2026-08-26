import { Router } from 'express';
import crypto from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  AID_STATUSES,
  assertTransitionAllowed,
  buildDisbursementDigest,
  normalizeWorkflowStatus,
  persistWorkflowStatus,
  readRequestAmountPiasters,
  requiresIdempotencyKey,
  sha256Hex
} from '../requestWorkflow';
import {
  aidRequestIdParamSchema,
  orphanRequestDeleteQuerySchema,
  requestTransitionBodySchema,
  workflowAuditQuerySchema,
  type OrphanRequestDeleteQuery,
  type RequestTransitionBody,
  type WorkflowAuditQuery
} from '../../shared/api-types';
import { getErrorMessage } from '../config/env';
import { requireApiAuth, type AuthenticatedRequest } from '../middleware/auth';
import { canAccessWorkflowAudit, requireOrganizationAccess } from '../middleware/permissions';
import { validateBody, validateParams, validateQuery, type ValidatedRequest } from '../middleware/validateRequest';
import { getAdminDb } from '../services/firebaseAdmin';
import { serializeFirestoreTimestamp } from '../utils/firestore';
import { resolveActorSignatureForApproval } from '../utils/personalSignature';
import { paginateOrderedQuery, sliceArrayPage } from '../utils/pagination';
import type { ApiUser } from '../types/api';

const TERMINAL_DELETE_BLOCKED = new Set(['Paid', 'paid', 'Disbursement', 'Archived', 'archived']);

function canPurgeOrphanRequest(user: ApiUser): boolean {
  if (user.isSuperAdmin) return true;
  if (user.role === 'Admin') return true;
  return user.permissions.includes('delete_aid_requests');
}

async function isOrphanAidRequest(orgId: string, beneficiaryId: unknown): Promise<boolean> {
  const bid = typeof beneficiaryId === 'string' ? beneficiaryId.trim() : '';
  if (!bid) return true;
  const beneficiarySnap = await getAdminDb()
    .collection('organizations')
    .doc(orgId)
    .collection('beneficiaries')
    .doc(bid)
    .get();
  return !beneficiarySnap.exists;
}

export const requestsRouter = Router();

requestsRouter.delete(
  '/:id',
  requireApiAuth,
  validateParams(aidRequestIdParamSchema),
  validateQuery(orphanRequestDeleteQuerySchema),
  async (req, res) => {
    try {
      const user = (req as AuthenticatedRequest).user!;
      if (!canPurgeOrphanRequest(user)) {
        return res.status(403).json({ error: 'صلاحية delete_aid_requests أو مدير النظام مطلوبة لحذف السجلات اليتيمة.' });
      }

      const { id: requestId } = (req as ValidatedRequest<unknown, { id: string }, OrphanRequestDeleteQuery>).validatedParams!;
      const { organizationId } = (req as ValidatedRequest<unknown, { id: string }, OrphanRequestDeleteQuery>).validatedQuery!;
      requireOrganizationAccess(req, organizationId);

      const orgRef = getAdminDb().collection('organizations').doc(organizationId);
      const requestRef = orgRef.collection('aidRequests').doc(requestId);
      const requestSnap = await requestRef.get();
      if (!requestSnap.exists) {
        return res.status(404).json({ error: 'Aid request not found.' });
      }

      const requestData = requestSnap.data() as Record<string, unknown>;
      const status = String(requestData.status || '');
      if (TERMINAL_DELETE_BLOCKED.has(status)) {
        return res.status(403).json({
          error: `لا يمكن حذف طلب في حالة «${status}» — تم الصرف أو الإغلاق نهائياً.`
        });
      }

      const orphan = await isOrphanAidRequest(organizationId, requestData.beneficiaryId);
      if (!orphan) {
        return res.status(403).json({
          error: 'الطلب مرتبط بمستفيد موجود — استخدم حذف المسودة من جدول الطلبات.'
        });
      }

      const budgetSnapshot = await orgRef.collection('budgets').where('requestId', '==', requestId).get();
      const auditRef = orgRef.collection('financial_audit_logs').doc();

      await getAdminDb().runTransaction(async firestoreTransaction => {
        budgetSnapshot.docs.forEach(docSnap => firestoreTransaction.delete(docSnap.ref));
        firestoreTransaction.delete(requestRef);
        firestoreTransaction.create(auditRef, {
          organizationId,
          action: 'ORPHAN_AID_REQUEST_PURGE',
          requestId,
          removedBudgetEntries: budgetSnapshot.size,
          previousStatus: status,
          beneficiaryId: requestData.beneficiaryId || null,
          actorId: user.uid,
          actorRole: user.role,
          appendOnly: true,
          createdAt: FieldValue.serverTimestamp()
        });
      });

      return res.status(200).json({
        deleted: true,
        requestId,
        removedBudgetEntries: budgetSnapshot.size
      });
    } catch (error: unknown) {
      const status = Number((error as { status?: number })?.status) || 500;
      console.error('Orphan aid request purge failed:', error);
      return res.status(status).json({ error: getErrorMessage(error, 'Failed to purge orphan aid request.') });
    }
  }
);
requestsRouter.post(
  '/:id/transition',
  requireApiAuth,
  validateParams(aidRequestIdParamSchema),
  validateBody(requestTransitionBodySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { id: requestId } = (req as ValidatedRequest<RequestTransitionBody, { id: string }>).validatedParams!;
    const { targetStatus, idempotencyKey, comments, organizationId: bodyOrgId } = (
      req as ValidatedRequest<RequestTransitionBody>
    ).validatedBody!;

    const organizationId = String(bodyOrgId || user.organizationId || '').trim();
    if (!organizationId) {
      return res.status(400).json({ error: 'organizationId is required.' });
    }
    requireOrganizationAccess(req, organizationId);

    const toCanonical = normalizeWorkflowStatus(targetStatus.trim());
    if (requiresIdempotencyKey(toCanonical)) {
      if (!idempotencyKey) {
        return res.status(400).json({ error: 'A valid idempotencyKey (16–128 chars) is required for approval/disbursement.' });
      }
    }

    const orgRef = getAdminDb().collection('organizations').doc(organizationId);
    const requestRef = orgRef.collection('aidRequests').doc(requestId);
    const idempotencyRef = typeof idempotencyKey === 'string'
      ? orgRef.collection('workflow_idempotency').doc(idempotencyKey)
      : null;

    const actorDoc = await getAdminDb().collection('users').doc(user.uid).get();
    const actorData = (actorDoc.data() || {}) as Record<string, unknown>;
    const actorName = String(actorData.name || user.uid);
    const actorSignature = resolveActorSignatureForApproval(actorData);

    const result = await getAdminDb().runTransaction(async firestoreTransaction => {
      if (idempotencyRef) {
        const existing = await firestoreTransaction.get(idempotencyRef);
        if (existing.exists) {
          const cachedRequestId = String(existing.get('requestId') || '');
          const cachedStatus = String(existing.get('resultStatus') || '');
          if (cachedRequestId === requestId) {
            return {
              idempotent: true,
              requestId,
              status: cachedStatus,
              disbursementSerial: existing.get('disbursementSerial') || null,
              disbursementHash: existing.get('disbursementHash') || null,
              approvalIdempotencyKey: existing.get('approvalIdempotencyKey') || idempotencyKey
            };
          }
          throw Object.assign(new Error('Idempotency key already used for a different request.'), { status: 409 });
        }
      }

      const requestSnap = await firestoreTransaction.get(requestRef);
      if (!requestSnap.exists) {
        throw Object.assign(new Error('Aid request not found.'), { status: 404 });
      }

      const requestData = requestSnap.data() as Record<string, unknown>;
      const currentStatus = String(requestData.status || '');
      const fromCanonical = normalizeWorkflowStatus(currentStatus);
      const useApprovedAmount =
        (fromCanonical === AID_STATUSES.Finance && toCanonical === AID_STATUSES.Approved) ||
        (fromCanonical === AID_STATUSES.Approved && toCanonical === AID_STATUSES.Disbursement);
      const amountPiasters = readRequestAmountPiasters(requestData, {
        useApprovedValues: useApprovedAmount
      });

      const validation = assertTransitionAllowed(user, currentStatus, toCanonical, amountPiasters);
      if (validation.allowed === false) {
        throw Object.assign(new Error(validation.reason), { status: validation.httpStatus });
      }

      const storedStatus = persistWorkflowStatus(toCanonical);
      const timestamp = new Date().toISOString();

      const transitionEntry = {
        id: `wft_${crypto.randomUUID()}`,
        requestId,
        fromStatus: currentStatus,
        toStatus: storedStatus,
        actorId: user.uid,
        actorName,
        actorRole: user.role,
        timestamp,
        comments: typeof comments === 'string' ? comments.slice(0, 2000) : '',
        amount: amountPiasters
      };

      const existingHistory = Array.isArray(requestData.workflowHistory)
        ? requestData.workflowHistory
        : [];

      const payloadUpdate: Record<string, unknown> = {
        status: storedStatus,
        updatedAt: timestamp,
        updatedBy: user.uid,
        updatedByName: actorName,
        workflowHistory: [...existingHistory, transitionEntry],
        committeeNotes:
          typeof comments === 'string' && comments.trim()
            ? comments.slice(0, 2000)
            : requestData.committeeNotes || ''
      };

      let disbursementSerial: string | null = null;
      let disbursementHash: string | null = null;
      let approvalKey: string | null = null;

      if (toCanonical === AID_STATUSES.Approved) {
        approvalKey = idempotencyKey as string;
        payloadUpdate.approvalIdempotencyKey = approvalKey;
        payloadUpdate.approvedAt = timestamp;
        const approvalBlock = {
          userId: user.uid,
          userName: actorName,
          timestamp,
          signature: actorSignature
        };
        payloadUpdate.financeApproval = approvalBlock;
        payloadUpdate.adminApproval = approvalBlock;
      }

      if (toCanonical === AID_STATUSES.Disbursement) {
        if (requestData.disbursementSerial || requestData.disbursementHash) {
          throw Object.assign(new Error('Disbursement seal already issued — append-only record.'), { status: 409 });
        }

        const year = new Date().getFullYear();
        const counterRef = orgRef.collection('counters').doc(`disbursement_${year}`);
        const counterSnap = await firestoreTransaction.get(counterRef);
        const nextSeq = (Number(counterSnap.get('seq') || 0) || 0) + 1;
        firestoreTransaction.set(
          counterRef,
          { seq: nextSeq, year, updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );

        disbursementSerial = `DIS-${year}-${String(nextSeq).padStart(6, '0')}`;
        const digest = buildDisbursementDigest({
          requestId,
          amountPiasters,
          disbursedAt: timestamp,
          actorId: user.uid
        });
        disbursementHash = sha256Hex(digest);

        payloadUpdate.disbursementSerial = disbursementSerial;
        payloadUpdate.disbursementHash = disbursementHash;
        payloadUpdate.paidBy = user.uid;
        payloadUpdate.paidAt = timestamp;
        payloadUpdate.financeApproval = {
          userId: user.uid,
          userName: actorName,
          timestamp,
          signature: actorSignature
        };

        const financialAuditRef = orgRef.collection('financial_audit_logs').doc();
        firestoreTransaction.create(financialAuditRef, {
          organizationId,
          action: 'AID_DISBURSEMENT_SEAL',
          requestId,
          disbursementSerial,
          disbursementHash,
          amountPiasters,
          digest,
          actorId: user.uid,
          actorName,
          actorRole: user.role,
          idempotencyKey: idempotencyKey || null,
          appendOnly: true,
          createdAt: FieldValue.serverTimestamp()
        });
      }

      if (toCanonical === AID_STATUSES.Rejected) {
        payloadUpdate.rejectedBy = user.uid;
        payloadUpdate.rejectedAt = timestamp;
      }

      firestoreTransaction.update(requestRef, payloadUpdate);

      const activityRef = orgRef.collection('activityLogs').doc(`audit_${Date.now()}`);
      firestoreTransaction.create(activityRef, {
        userId: user.uid,
        userName: actorName,
        role: user.role,
        action: `WORKFLOW_STATE_${storedStatus}`,
        details: `طلب ${requestId}: ${currentStatus} → ${storedStatus}`,
        timestamp,
        organizationId
      });

      if (idempotencyRef) {
        firestoreTransaction.create(idempotencyRef, {
          requestId,
          targetStatus: toCanonical,
          resultStatus: storedStatus,
          organizationId,
          actorId: user.uid,
          approvalIdempotencyKey: approvalKey,
          disbursementSerial,
          disbursementHash,
          createdAt: FieldValue.serverTimestamp()
        });
      }

      return {
        idempotent: false,
        requestId,
        status: storedStatus,
        fromStatus: currentStatus,
        disbursementSerial,
        disbursementHash,
        approvalIdempotencyKey: approvalKey
      };
    });

    return res.status(result.idempotent ? 200 : 200).json(result);
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    console.error('Workflow transition rejected:', error);
    return res.status(status).json({ error: getErrorMessage(error, 'Workflow transition failed.') });
  }
});

requestsRouter.get(
  '/:id/workflow',
  requireApiAuth,
  validateParams(aidRequestIdParamSchema),
  validateQuery(workflowAuditQuerySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    if (!canAccessWorkflowAudit(user)) {
      return res.status(403).json({
        error: 'Workflow audit is restricted to board members and financial oversight roles.'
      });
    }

    const { id: requestId } = (req as ValidatedRequest<unknown, { id: string }>).validatedParams!;
    const queryParams = (req as ValidatedRequest<unknown, unknown, WorkflowAuditQuery>).validatedQuery!;
    const { organizationId, limit, startAfter, historyLimit, historyOffset } = queryParams;

    requireOrganizationAccess(req, organizationId);

    const orgRef = getAdminDb().collection('organizations').doc(organizationId);
    const requestSnap = await orgRef.collection('aidRequests').doc(requestId).get();
    if (!requestSnap.exists) {
      return res.status(404).json({ error: 'Aid request not found.' });
    }

    const requestData = requestSnap.data() as Record<string, unknown>;
    const workflowHistoryAll = Array.isArray(requestData.workflowHistory)
      ? requestData.workflowHistory.map((entry: Record<string, unknown>) => ({
          id: String(entry.id || ''),
          requestId: String(entry.requestId || requestId),
          fromStatus: String(entry.fromStatus || ''),
          toStatus: String(entry.toStatus || ''),
          actorId: String(entry.actorId || ''),
          actorName: String(entry.actorName || ''),
          actorRole: String(entry.actorRole || ''),
          timestamp: String(entry.timestamp || ''),
          comments: typeof entry.comments === 'string' ? entry.comments : '',
          amount: Number.isSafeInteger(entry.amount) ? Number(entry.amount) : 0
        }))
      : [];

    workflowHistoryAll.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    const workflowHistoryPage = sliceArrayPage(workflowHistoryAll, historyLimit, historyOffset);

    const auditCollection = orgRef.collection('financial_audit_logs');
    const auditQuery = auditCollection
      .where('requestId', '==', requestId)
      .orderBy('createdAt', 'desc');

    const financialAuditPage = await paginateOrderedQuery(
      auditQuery,
      auditCollection,
      {
        limit,
        startAfter,
        mapDocument: docSnap => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            action: String(data.action || ''),
            requestId: String(data.requestId || requestId),
            disbursementSerial: data.disbursementSerial ? String(data.disbursementSerial) : null,
            disbursementHash: data.disbursementHash ? String(data.disbursementHash) : null,
            amountPiasters: Number.isSafeInteger(data.amountPiasters) ? Number(data.amountPiasters) : null,
            digest: typeof data.digest === 'string' ? data.digest : null,
            actorId: data.actorId ? String(data.actorId) : null,
            actorName: data.actorName ? String(data.actorName) : null,
            actorRole: data.actorRole ? String(data.actorRole) : null,
            idempotencyKey: data.idempotencyKey ? String(data.idempotencyKey) : null,
            appendOnly: data.appendOnly === true,
            createdAt: serializeFirestoreTimestamp(data.createdAt)
          };
        }
      }
    );

    financialAuditPage.items.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    return res.status(200).json({
      requestId,
      organizationId,
      currentStatus: String(requestData.status || ''),
      requestedAmountPiasters: readRequestAmountPiasters(requestData),
      createdAt: String(requestData.createdAt || ''),
      seals: {
        disbursementSerial: requestData.disbursementSerial
          ? String(requestData.disbursementSerial)
          : null,
        disbursementHash: requestData.disbursementHash
          ? String(requestData.disbursementHash)
          : null,
        approvalIdempotencyKey: requestData.approvalIdempotencyKey
          ? String(requestData.approvalIdempotencyKey)
          : null
      },
      workflowHistory: workflowHistoryPage.items,
      workflowHistoryPage: workflowHistoryPage.page,
      financialAuditLogs: financialAuditPage.items,
      financialAuditLogsPage: financialAuditPage.page
    });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    console.error('Workflow audit fetch failed:', error);
    return res.status(status).json({ error: getErrorMessage(error, 'Failed to load workflow audit record.') });
  }
});

