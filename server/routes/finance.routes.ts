import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import {
  BUDGET_CATEGORIES,
  auditLogsQuerySchema,
  beneficiariesListQuerySchema,
  budgetIdParamSchema,
  createBudgetBodySchema,
  createJournalTransactionBodySchema,
  createStaffPaymentBodySchema,
  deleteBudgetByRequestQuerySchema,
  journalTransactionsQuerySchema,
  payrollIdParamSchema,
  requestIdParamSchema,
  resolveAmountPiastersInput,
  syncRequestBudgetBodySchema,
  STAFF_PAYMENT_STATUSES,
  updateBudgetBodySchema,
  transactionIdParamSchema,
  type AuditLogsQuery,
  type BeneficiariesListQuery,
  type CreateBudgetBody,
  type CreateJournalTransactionBody,
  type CreateStaffPaymentBody,
  type JournalTransactionsQuery,
  type SyncRequestBudgetBody,
  type UpdateBudgetBody
} from '../../shared/api-types';
import { getErrorMessage } from '../config/env';
import { requireApiAuth, type AuthenticatedRequest } from '../middleware/auth';
import { requirePermission, requireAnyPermission } from '../middleware/permissions';
import { validateBody, validateParams, validateQuery, type ValidatedRequest } from '../middleware/validateRequest';
import { getAdminDb } from '../services/firebaseAdmin';
import { serializeFirestoreTimestamp } from '../utils/firestore';
import { paginateOrderedQuery } from '../utils/pagination';

export const financeRouter = Router();

financeRouter.get(
  '/audit-logs',
  requireApiAuth,
  requireAnyPermission('manage_finance', 'access_board_reports'),
  validateQuery(auditLogsQuerySchema),
  async (req, res) => {
    try {
      const user = (req as AuthenticatedRequest).user!;
      const { organizationId, limit, startAfter, requestId, action } = (
        req as ValidatedRequest<unknown, unknown, AuditLogsQuery>
      ).validatedQuery!;

      if (organizationId !== user.organizationId && !user.isSuperAdmin) {
        return res.status(403).json({ error: 'Organization access denied.' });
      }

      const orgRef = getAdminDb().collection('organizations').doc(organizationId);
      const auditCollection = orgRef.collection('financial_audit_logs');
      let auditQuery = auditCollection.orderBy('createdAt', 'desc');

      if (requestId) {
        auditQuery = auditCollection.where('requestId', '==', requestId).orderBy('createdAt', 'desc');
      } else if (action) {
        auditQuery = auditCollection.where('action', '==', action).orderBy('createdAt', 'desc');
      }

      const page = await paginateOrderedQuery(auditQuery, auditCollection, {
        limit,
        startAfter,
        mapDocument: docSnap => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            action: String(data.action || ''),
            requestId: data.requestId ? String(data.requestId) : null,
            transactionId: data.transactionId ? String(data.transactionId) : null,
            staffId: data.staffId ? String(data.staffId) : null,
            amountPiasters: Number.isSafeInteger(data.amountPiasters) ? Number(data.amountPiasters) : null,
            actorId: data.actorId ? String(data.actorId) : null,
            actorName: data.actorName ? String(data.actorName) : null,
            actorRole: data.actorRole ? String(data.actorRole) : null,
            createdAt: serializeFirestoreTimestamp(data.createdAt)
          };
        }
      });

      return res.status(200).json(page);
    } catch (error: unknown) {
      const status = Number((error as { status?: number })?.status) || 500;
      return res.status(status).json({ error: getErrorMessage(error, 'Failed to load financial audit logs.') });
    }
  }
);

financeRouter.get(
  '/journal-transactions',
  requireApiAuth,
  requirePermission('manage_finance'),
  validateQuery(journalTransactionsQuerySchema),
  async (req, res) => {
    try {
      const user = (req as AuthenticatedRequest).user!;
      const { organizationId, limit, startAfter, referenceId, workflowState } = (
        req as ValidatedRequest<unknown, unknown, JournalTransactionsQuery>
      ).validatedQuery!;

      if (organizationId !== user.organizationId && !user.isSuperAdmin) {
        return res.status(403).json({ error: 'Organization access denied.' });
      }

      const orgRef = getAdminDb().collection('organizations').doc(organizationId);
      const journalCollection = orgRef.collection('journal_transactions');
      let journalQuery = journalCollection.orderBy('createdAt', 'desc');

      if (referenceId) {
        journalQuery = journalCollection
          .where('referenceId', '==', referenceId)
          .orderBy('createdAt', 'desc');
      } else if (workflowState) {
        journalQuery = journalCollection
          .where('workflowState', '==', workflowState)
          .orderBy('createdAt', 'desc');
      }

      const page = await paginateOrderedQuery(journalQuery, journalCollection, {
        limit,
        startAfter,
        mapDocument: docSnap => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            referenceId: data.referenceId ? String(data.referenceId) : null,
            description: String(data.description || ''),
            debitTotalPiasters: Number(data.debitTotalPiasters || 0),
            creditTotalPiasters: Number(data.creditTotalPiasters || 0),
            workflowState: String(data.workflowState || ''),
            createdAt: serializeFirestoreTimestamp(data.createdAt),
            postedAt: data.postedAt ? serializeFirestoreTimestamp(data.postedAt) : null
          };
        }
      });

      return res.status(200).json(page);
    } catch (error: unknown) {
      const status = Number((error as { status?: number })?.status) || 500;
      return res.status(status).json({ error: getErrorMessage(error, 'Failed to load journal transactions.') });
    }
  }
);

const BUDGET_CATEGORY_SET = new Set<string>(BUDGET_CATEGORIES);
const IMMUTABLE_BUDGET_LINK_FIELDS = new Set([
  'linkedStaffId',
  'linkedStaffPaymentId',
  'requestId',
  'organizationId',
  'id',
  'createdAt',
  'createdBy'
]);

function resolveAmountPiasters(body: CreateBudgetBody | UpdateBudgetBody): number {
  try {
    return resolveAmountPiastersInput(body);
  } catch {
    throw Object.assign(new Error('A valid amountPiasters or amount value is required.'), { status: 400 });
  }
}

function sanitizeBudgetText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw Object.assign(new Error('Required budget text field is missing.'), { status: 400 });
  }
  return value.trim().slice(0, maxLength);
}

function assertManualBudgetEntry(data: Record<string, unknown> | undefined, action: string) {
  if (!data) return;
  if (data.linkedStaffPaymentId || data.linkedStaffId) {
    throw Object.assign(new Error(`Payroll-linked budget entries cannot be ${action} via this endpoint.`), { status: 409 });
  }
}

function getRequestBudgetYear(requestData: Record<string, unknown>): number {
  const explicitYear = Number(requestData.year);
  if (Number.isFinite(explicitYear) && explicitYear > 1900) return explicitYear;
  const dateCandidates = [
    requestData.paymentDate,
    requestData.approvedAt,
    (requestData.financeApproval as { timestamp?: unknown } | undefined)?.timestamp,
    requestData.decisionDate,
    requestData.createdAt
  ];
  for (const candidate of dateCandidates) {
    if (!candidate) continue;
    const parsed = new Date(String(candidate));
    if (!Number.isNaN(parsed.getTime())) return parsed.getFullYear();
  }
  return new Date().getFullYear();
}

// Budget routes — static paths MUST be registered before `/budgets/:budgetId`.

financeRouter.post(
  '/budgets',
  requireApiAuth,
  requireAnyPermission('manage_budget', 'manage_finance'),
  validateBody(createBudgetBodySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const body = (req as ValidatedRequest<CreateBudgetBody>).validatedBody!;
    const orgId = user.organizationId;
    const orgRef = getAdminDb().collection('organizations').doc(orgId);
    const budgetRef = orgRef.collection('budgets').doc();
    const auditRef = orgRef.collection('financial_audit_logs').doc();
    const idempotencyRef = orgRef.collection('financial_idempotency').doc(body.idempotencyKey);

    const category = body.category;
    if ((body as Record<string, unknown>).requestId || (body as Record<string, unknown>).linkedStaffId) {
      return res.status(400).json({ error: 'Linked budget entries must use dedicated finance endpoints.' });
    }

    const year = body.year;
    const amountPiasters = resolveAmountPiasters(body);
    const type = body.type;
    const description = body.description;
    const date = body.date;

    const budgetData: Record<string, unknown> = {
      id: budgetRef.id,
      organizationId: orgId,
      year,
      category,
      type,
      description,
      amountPiasters,
      amount: amountPiasters / 100,
      date,
      isReserved: body.isReserved === true,
      isIndependent: body.isIndependent === true,
      uploadedBy: user.uid,
      uploadedByName: body.uploadedByName || user.uid,
      createdBy: user.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedBy: user.uid,
      updatedAt: FieldValue.serverTimestamp()
    };

    if (category === 'Expense' || category === 'Payment') {
      budgetData.programAxis = body.programAxis || '';
    }

    let costCenterId: string | undefined;
    const costCenterInput = body.costCenter;
    const costCenterRef = costCenterInput
      ? orgRef.collection('cost_centers').doc(
          typeof costCenterInput.id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(costCenterInput.id)
            ? costCenterInput.id
            : orgRef.collection('cost_centers').doc().id
        )
      : null;

    if (costCenterRef && costCenterInput) {
      const totalBudgetLimitPiasters = Number(costCenterInput.totalBudgetLimitPiasters);
      const allocatedPiasters = Number.isSafeInteger(costCenterInput.allocatedPiasters)
        ? Number(costCenterInput.allocatedPiasters)
        : totalBudgetLimitPiasters;
      if (!Number.isSafeInteger(totalBudgetLimitPiasters) || totalBudgetLimitPiasters <= 0) {
        return res.status(400).json({ error: 'costCenter.totalBudgetLimitPiasters must be a positive safe integer.' });
      }
      if (!Number.isSafeInteger(allocatedPiasters) || allocatedPiasters <= 0) {
        return res.status(400).json({ error: 'costCenter.allocatedPiasters must be a positive safe integer.' });
      }
      costCenterId = costCenterRef.id;
    }

    const budgetResult = await getAdminDb().runTransaction(async firestoreTransaction => {
      const existingIdempotency = await firestoreTransaction.get(idempotencyRef);
      if (existingIdempotency.exists) {
        return {
          id: String(existingIdempotency.get('budgetId')),
          costCenterId: (existingIdempotency.get('costCenterId') as string | null) || null,
          idempotent: true
        };
      }

      if (costCenterRef && costCenterInput) {
        const existingCostCenter = await firestoreTransaction.get(costCenterRef);
        if (existingCostCenter.exists) {
          throw Object.assign(new Error('The cost center identifier already exists.'), { status: 409 });
        }
        const totalBudgetLimitPiasters = Number(costCenterInput.totalBudgetLimitPiasters);
        const allocatedPiasters = Number.isSafeInteger(costCenterInput.allocatedPiasters)
          ? Number(costCenterInput.allocatedPiasters)
          : totalBudgetLimitPiasters;
        firestoreTransaction.create(costCenterRef, {
          id: costCenterRef.id,
          organizationId: orgId,
          nameAr: sanitizeBudgetText(costCenterInput.nameAr, 200),
          nameEn: typeof costCenterInput.nameEn === 'string' ? costCenterInput.nameEn.trim().slice(0, 200) : '',
          descriptionAr:
            typeof costCenterInput.descriptionAr === 'string'
              ? costCenterInput.descriptionAr.trim().slice(0, 500)
              : '',
          totalBudgetLimitPiasters,
          allocatedPiasters,
          consumedPiasters: 0,
          isActive: true,
          createdBy: user.uid,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
      }

      firestoreTransaction.create(budgetRef, budgetData);
      firestoreTransaction.create(auditRef, {
        organizationId: orgId,
        action: 'CREATE_BUDGET_ENTRY',
        budgetId: budgetRef.id,
        costCenterId: costCenterId || null,
        actorId: user.uid,
        newPayload: budgetData,
        ip: req.ip,
        userAgent: req.get('user-agent') || '',
        createdAt: FieldValue.serverTimestamp()
      });
      firestoreTransaction.create(idempotencyRef, {
        budgetId: budgetRef.id,
        costCenterId: costCenterId || null,
        createdBy: user.uid,
        createdAt: FieldValue.serverTimestamp()
      });

      return { id: budgetRef.id, costCenterId: costCenterId || null, idempotent: false };
    });

    return res.status(budgetResult.idempotent ? 200 : 201).json(budgetResult);
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Budget entry creation failed.') });
  }
});

financeRouter.post(
  '/budgets/sync-request',
  requireApiAuth,
  requireAnyPermission('manage_budget', 'manage_finance', 'approve_finance'),
  validateBody(syncRequestBudgetBodySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { requestId, requestData, beneficiaryName, organizationId } = (
      req as ValidatedRequest<SyncRequestBudgetBody>
    ).validatedBody!;
    const orgId = organizationId || user.organizationId;
    if (orgId !== user.organizationId && !user.isSuperAdmin) {
      return res.status(403).json({ error: 'Cross-organization access is forbidden.' });
    }

    const orgRef = getAdminDb().collection('organizations').doc(orgId);
    const budgetsCollection = orgRef.collection('budgets');
    const existingSnapshot = await budgetsCollection.where('requestId', '==', requestId).get();
    const status = String((requestData as Record<string, unknown>).status || '');
    const isPaid = status === 'Paid' || status === 'paid' || status === 'Disbursement';
    const auditRef = orgRef.collection('financial_audit_logs').doc();

    if (isPaid) {
      const aidItems = Array.isArray((requestData as Record<string, unknown>).aidItems)
        ? (requestData as Record<string, unknown>).aidItems as Array<Record<string, unknown>>
        : [];
      const totalAmountPiasters = aidItems.reduce((sum, item) => {
        const approved = item.approvedAmountPiasters ?? item.approvedAmount;
        const value = Number(approved);
        if (Number.isSafeInteger(value) && value > 0) return sum + value;
        const legacy = Number(item.approvedValue ?? item.value ?? 0);
        return sum + Math.round(legacy * 100);
      }, 0);
      const firstAxis = String(aidItems[0]?.programAxis || 'عام');
      const budgetPayload = {
        year: getRequestBudgetYear(requestData as Record<string, unknown>),
        category: 'Payment',
        type: 'صرف مساعدات اجتماعية',
        programAxis: firstAxis,
        description: `صرف تلقائي للطلب (${requestId}) - المستفيد: ${String(beneficiaryName || 'غير معروف').slice(0, 200)}`,
        amountPiasters: totalAmountPiasters,
        amount: totalAmountPiasters / 100,
        date: new Date().toISOString().split('T')[0],
        uploadedBy: user.uid,
        uploadedByName: String((requestData as Record<string, unknown>).updatedByName || user.uid).slice(0, 200),
        requestId,
        organizationId: orgId,
        updatedBy: user.uid,
        updatedAt: FieldValue.serverTimestamp()
      };

      const result = await getAdminDb().runTransaction(async firestoreTransaction => {
        if (existingSnapshot.empty) {
          const budgetRef = budgetsCollection.doc();
          firestoreTransaction.create(budgetRef, {
            id: budgetRef.id,
            ...budgetPayload,
            createdBy: user.uid,
            createdAt: FieldValue.serverTimestamp()
          });
          firestoreTransaction.create(auditRef, {
            organizationId: orgId,
            action: 'SYNC_REQUEST_BUDGET_CREATE',
            requestId,
            budgetId: budgetRef.id,
            actorId: user.uid,
            createdAt: FieldValue.serverTimestamp()
          });
          return { action: 'created' as const, budgetId: budgetRef.id };
        }

        const primaryRef = existingSnapshot.docs[0].ref;
        const primarySnapshot = await firestoreTransaction.get(primaryRef);
        if (!primarySnapshot.exists) {
          const budgetRef = budgetsCollection.doc();
          firestoreTransaction.create(budgetRef, {
            id: budgetRef.id,
            ...budgetPayload,
            createdBy: user.uid,
            createdAt: FieldValue.serverTimestamp()
          });
          firestoreTransaction.create(auditRef, {
            organizationId: orgId,
            action: 'SYNC_REQUEST_BUDGET_CREATE',
            requestId,
            budgetId: budgetRef.id,
            actorId: user.uid,
            createdAt: FieldValue.serverTimestamp()
          });
          return { action: 'created' as const, budgetId: budgetRef.id };
        }

        firestoreTransaction.update(primaryRef, budgetPayload);
        existingSnapshot.docs.slice(1).forEach(docSnap => firestoreTransaction.delete(docSnap.ref));
        firestoreTransaction.create(auditRef, {
          organizationId: orgId,
          action: 'SYNC_REQUEST_BUDGET_UPDATE',
          requestId,
          budgetId: primaryRef.id,
          actorId: user.uid,
          createdAt: FieldValue.serverTimestamp()
        });
        return { action: 'updated' as const, budgetId: primaryRef.id };
      });

      return res.status(result.action === 'created' ? 201 : 200).json(result);
    }

    if (existingSnapshot.empty) {
      return res.status(200).json({ action: 'unchanged' });
    }

    await getAdminDb().runTransaction(async firestoreTransaction => {
      existingSnapshot.docs.forEach(docSnap => firestoreTransaction.delete(docSnap.ref));
      firestoreTransaction.create(auditRef, {
        organizationId: orgId,
        action: 'SYNC_REQUEST_BUDGET_DELETE',
        requestId,
        removed: existingSnapshot.size,
        actorId: user.uid,
        createdAt: FieldValue.serverTimestamp()
      });
    });

    return res.status(200).json({ action: 'deleted', removed: existingSnapshot.size });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Request budget sync failed.') });
  }
});

financeRouter.delete(
  '/budgets/by-request/:requestId',
  requireApiAuth,
  requireAnyPermission('manage_budget', 'manage_finance', 'approve_finance'),
  validateParams(requestIdParamSchema),
  validateQuery(deleteBudgetByRequestQuerySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { requestId } = (req as ValidatedRequest<unknown, { requestId: string }, { organizationId?: string }>).validatedParams!;
    const query = (req as ValidatedRequest<unknown, { requestId: string }, { organizationId?: string }>).validatedQuery!;
    const orgId = query.organizationId || user.organizationId;
    if (orgId !== user.organizationId && !user.isSuperAdmin) {
      return res.status(403).json({ error: 'Cross-organization access is forbidden.' });
    }

    const orgRef = getAdminDb().collection('organizations').doc(orgId);
    const snapshot = await orgRef.collection('budgets').where('requestId', '==', requestId).get();
    if (snapshot.empty) return res.status(200).json({ removed: 0 });

    const auditRef = orgRef.collection('financial_audit_logs').doc();
    await getAdminDb().runTransaction(async firestoreTransaction => {
      snapshot.docs.forEach(docSnap => firestoreTransaction.delete(docSnap.ref));
      firestoreTransaction.create(auditRef, {
        organizationId: orgId,
        action: 'DELETE_REQUEST_BUDGET_ENTRIES',
        requestId,
        removed: snapshot.size,
        actorId: user.uid,
        createdAt: FieldValue.serverTimestamp()
      });
    });

    return res.status(200).json({ removed: snapshot.size });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Request budget deletion failed.') });
  }
});

financeRouter.patch(
  '/budgets/:budgetId',
  requireApiAuth,
  requireAnyPermission('manage_budget', 'manage_finance'),
  validateParams(budgetIdParamSchema),
  validateBody(updateBudgetBodySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { budgetId } = (req as ValidatedRequest<UpdateBudgetBody, { budgetId: string }>).validatedParams!;
    const body = (req as ValidatedRequest<UpdateBudgetBody, { budgetId: string }>).validatedBody!;

    for (const forbiddenField of IMMUTABLE_BUDGET_LINK_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(body, forbiddenField)) {
        return res.status(400).json({ error: `Field "${forbiddenField}" cannot be modified.` });
      }
    }

    const orgId = user.organizationId;
    const orgRef = getAdminDb().collection('organizations').doc(orgId);
    const budgetRef = orgRef.collection('budgets').doc(budgetId);
    const auditRef = orgRef.collection('financial_audit_logs').doc();

    await getAdminDb().runTransaction(async firestoreTransaction => {
      const budgetSnapshot = await firestoreTransaction.get(budgetRef);
      if (!budgetSnapshot.exists) {
        throw Object.assign(new Error('Budget entry not found.'), { status: 404 });
      }
      const existing = (budgetSnapshot.data() || {}) as Record<string, unknown>;
      assertManualBudgetEntry(existing, 'updated');

      const category = body.category ? String(body.category) : String(existing.category || '');
      if (!BUDGET_CATEGORY_SET.has(category)) {
        throw Object.assign(new Error('Unsupported budget category.'), { status: 400 });
      }

      const amountPiasters = body.amountPiasters !== undefined || body.amount !== undefined || body.amountEgp !== undefined
        ? resolveAmountPiasters(body)
        : Number(existing.amountPiasters);

      if (!Number.isSafeInteger(amountPiasters) || amountPiasters <= 0) {
        throw Object.assign(new Error('amountPiasters must be a positive safe integer.'), { status: 400 });
      }

      const updatedData: Record<string, unknown> = {
        category,
        type: body.type !== undefined ? sanitizeBudgetText(body.type, 120) : String(existing.type || ''),
        description:
          body.description !== undefined
            ? sanitizeBudgetText(body.description, 500)
            : String(existing.description || ''),
        amountPiasters,
        amount: amountPiasters / 100,
        date:
          typeof body.date === 'string' && body.date.trim()
            ? body.date.trim().slice(0, 10)
            : String(existing.date || new Date().toISOString().split('T')[0]),
        isReserved: body.isReserved !== undefined ? body.isReserved === true : existing.isReserved === true,
        isIndependent:
          body.isIndependent !== undefined ? body.isIndependent === true : existing.isIndependent === true,
        organizationId: orgId,
        updatedBy: user.uid,
        updatedAt: FieldValue.serverTimestamp()
      };

      if (category === 'Expense' || category === 'Payment') {
        updatedData.programAxis =
          body.programAxis !== undefined
            ? (typeof body.programAxis === 'string' ? body.programAxis.trim().slice(0, 120) : '')
            : String(existing.programAxis || '');
      } else {
        updatedData.programAxis = FieldValue.delete();
      }

      firestoreTransaction.update(budgetRef, updatedData);
      firestoreTransaction.create(auditRef, {
        organizationId: orgId,
        action: 'UPDATE_BUDGET_ENTRY',
        budgetId,
        actorId: user.uid,
        previousPayload: existing,
        newPayload: { ...existing, ...updatedData },
        ip: req.ip,
        userAgent: req.get('user-agent') || '',
        createdAt: FieldValue.serverTimestamp()
      });
    });

    return res.status(200).json({ id: budgetId });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Budget entry update failed.') });
  }
});

financeRouter.delete(
  '/budgets/:budgetId',
  requireApiAuth,
  requireAnyPermission('manage_budget', 'manage_finance'),
  validateParams(budgetIdParamSchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { budgetId } = (req as ValidatedRequest<unknown, { budgetId: string }>).validatedParams!;

    const orgId = user.organizationId;
    const orgRef = getAdminDb().collection('organizations').doc(orgId);
    const budgetRef = orgRef.collection('budgets').doc(budgetId);
    const auditRef = orgRef.collection('financial_audit_logs').doc();

    await getAdminDb().runTransaction(async firestoreTransaction => {
      const budgetSnapshot = await firestoreTransaction.get(budgetRef);
      if (!budgetSnapshot.exists) {
        throw Object.assign(new Error('Budget entry not found.'), { status: 404 });
      }
      const existing = (budgetSnapshot.data() || {}) as Record<string, unknown>;
      assertManualBudgetEntry(existing, 'deleted');
      if (existing.requestId) {
        throw Object.assign(new Error('Request-linked budget entries must be removed via sync endpoints.'), { status: 409 });
      }

      firestoreTransaction.delete(budgetRef);
      firestoreTransaction.create(auditRef, {
        organizationId: orgId,
        action: 'DELETE_BUDGET_ENTRY',
        budgetId,
        actorId: user.uid,
        previousPayload: existing,
        ip: req.ip,
        userAgent: req.get('user-agent') || '',
        createdAt: FieldValue.serverTimestamp()
      });
    });

    return res.status(200).json({ success: true, id: budgetId });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Budget entry deletion failed.') });
  }
});

financeRouter.post(
  '/staff-payments',
  requireApiAuth,
  requireAnyPermission('manage_payroll', 'manage_budget'),
  validateBody(createStaffPaymentBodySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const {
      staffId,
      staffName,
      amountPiasters,
      month,
      year,
      type,
      notes,
      paymentDate,
      createdByName,
      idempotencyKey
    } = (req as ValidatedRequest<CreateStaffPaymentBody>).validatedBody!;

    const orgId = user.organizationId;
    const orgRef = getAdminDb().collection('organizations').doc(orgId);
    const staffRef = orgRef.collection('staffMembers').doc(staffId);
    const paymentRef = orgRef.collection('staffPayments').doc();
    const budgetRef = orgRef.collection('budgets').doc();
    const auditRef = orgRef.collection('financial_audit_logs').doc();
    const idempotencyRef = orgRef.collection('financial_idempotency').doc(idempotencyKey);
    const resolvedPaymentDate = paymentDate || new Date().toISOString().split('T')[0];
    const trimmedNotes = notes;
    const typeLabel = type === 'Salary' ? 'راتب' : 'مستحقات';

    const result = await getAdminDb().runTransaction(async firestoreTransaction => {
      const existingIdempotency = await firestoreTransaction.get(idempotencyRef);
      if (existingIdempotency.exists) {
        return {
          paymentId: String(existingIdempotency.get('paymentId')),
          budgetId: String(existingIdempotency.get('budgetId')),
          idempotent: true
        };
      }

      const staffSnapshot = await firestoreTransaction.get(staffRef);
      if (!staffSnapshot.exists) {
        throw Object.assign(new Error('Staff member not found.'), { status: 404 });
      }

      const paymentId = paymentRef.id;
      const budgetId = budgetRef.id;
      const paymentData = {
        id: paymentId,
        organizationId: orgId,
        staffId,
        staffName: staffName.trim().slice(0, 200),
        amountPiasters,
        month,
        year,
        type,
        notes: trimmedNotes,
        paymentDate: resolvedPaymentDate,
        status: STAFF_PAYMENT_STATUSES[0],
        createdBy: user.uid,
        createdByName: createdByName || user.uid,
        createdAt: FieldValue.serverTimestamp()
      };
      const budgetData = {
        id: budgetId,
        organizationId: orgId,
        year,
        category: 'Expense',
        type: 'أجور ورواتب',
        programAxis: '',
        description: `صرف ${typeLabel} لشهر ${month}/${year} للموظف: ${staffName.trim()}${trimmedNotes ? ` - ${trimmedNotes}` : ''}`,
        amountPiasters,
        date: resolvedPaymentDate,
        uploadedBy: user.uid,
        uploadedByName: String((req.body || {}).createdByName || user.uid).slice(0, 200),
        linkedStaffId: staffId,
        linkedStaffPaymentId: paymentId,
        createdAt: FieldValue.serverTimestamp()
      };

      firestoreTransaction.create(paymentRef, paymentData);
      firestoreTransaction.create(budgetRef, budgetData);
      firestoreTransaction.create(auditRef, {
        organizationId: orgId,
        action: 'CREATE_STAFF_PAYMENT',
        paymentId,
        budgetId,
        staffId,
        actorId: user.uid,
        createdAt: FieldValue.serverTimestamp()
      });
      firestoreTransaction.create(idempotencyRef, {
        paymentId,
        budgetId,
        createdBy: user.uid,
        createdAt: FieldValue.serverTimestamp()
      });

      return { paymentId, budgetId, idempotent: false };
    });

    return res.status(result.idempotent ? 200 : 201).json(result);
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Staff payment creation failed.') });
  }
});

financeRouter.post(
  '/payroll/:payrollId/approve',
  requireApiAuth,
  requirePermission('manage_payroll'),
  validateParams(payrollIdParamSchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { payrollId } = (req as ValidatedRequest<unknown, { payrollId: string }>).validatedParams!;
    const orgRef = getAdminDb().collection('organizations').doc(user.organizationId);
    const payrollRef = orgRef.collection('staffPayments').doc(payrollId);
    const auditRef = orgRef.collection('financial_audit_logs').doc();
    await getAdminDb().runTransaction(async firestoreTransaction => {
      const payrollSnapshot = await firestoreTransaction.get(payrollRef);
      if (!payrollSnapshot.exists) throw Object.assign(new Error('Payroll record not found.'), { status: 404 });
      if (payrollSnapshot.get('status') !== 'draft') {
        throw Object.assign(new Error('Only draft payroll records can be approved.'), { status: 409 });
      }
      firestoreTransaction.update(payrollRef, {
        status: 'approved',
        approvedBy: user.uid,
        approvedAt: FieldValue.serverTimestamp()
      });
      firestoreTransaction.create(auditRef, {
        organizationId: user.organizationId,
        action: 'APPROVE_PAYROLL',
        payrollId,
        actorId: user.uid,
        createdAt: FieldValue.serverTimestamp()
      });
    });
    return res.status(200).json({ success: true });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Payroll approval failed.') });
  }
});

financeRouter.post(
  '/transactions',
  requireApiAuth,
  requirePermission('manage_finance'),
  validateBody(createJournalTransactionBodySchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const {
      idempotencyKey,
      referenceId,
      referenceCollection,
      transactionType,
      descriptionAr,
      currency,
      entries,
      costCenterId,
      budgetImpactPiasters
    } = (req as ValidatedRequest<CreateJournalTransactionBody>).validatedBody!;

    let debitTotalPiasters = 0;
    let creditTotalPiasters = 0;
    const normalizedEntries = entries.map(entry => {
      if (entry.type === 'debit') debitTotalPiasters += entry.amountPiasters;
      else creditTotalPiasters += entry.amountPiasters;
      return {
        accountId: entry.accountId,
        accountNameAr: entry.accountNameAr || '',
        type: entry.type,
        amountPiasters: entry.amountPiasters,
        costCenterId: entry.costCenterId || null
      };
    });
    if (debitTotalPiasters !== creditTotalPiasters) {
      return res.status(400).json({ error: 'The journal transaction is not balanced.' });
    }

    const orgRef = getAdminDb().collection('organizations').doc(user.organizationId);
    const idempotencyRef = orgRef.collection('financial_idempotency').doc(idempotencyKey);
    const transactionRef = orgRef.collection('journal_transactions').doc();
    const auditRef = orgRef.collection('financial_audit_logs').doc();
    const budgetRef = budgetImpactPiasters > 0
      ? orgRef.collection('cost_centers').doc(String(costCenterId))
      : null;
    const sourceRef = referenceCollection === 'staffPayments'
      ? orgRef.collection('staffPayments').doc(referenceId)
      : null;

    const result = await getAdminDb().runTransaction(async firestoreTransaction => {
      const existingIdempotency = await firestoreTransaction.get(idempotencyRef);
      if (existingIdempotency.exists) {
        return { id: String(existingIdempotency.get('transactionId')), idempotent: true };
      }

      const budgetSnapshot = budgetRef ? await firestoreTransaction.get(budgetRef) : null;
      const sourceSnapshot = sourceRef ? await firestoreTransaction.get(sourceRef) : null;
      if (budgetRef && (!budgetSnapshot || !budgetSnapshot.exists)) {
        throw Object.assign(new Error('The selected cost center does not exist.'), { status: 409 });
      }
      if (budgetSnapshot) {
        const allocatedPiasters = budgetSnapshot.get('allocatedPiasters');
        const consumedPiasters = budgetSnapshot.get('consumedPiasters');
        if (!Number.isSafeInteger(allocatedPiasters) || !Number.isSafeInteger(consumedPiasters)) {
          throw Object.assign(new Error('The cost center monetary fields are not valid integer piaster values.'), { status: 409 });
        }
        if (Number(consumedPiasters) + budgetImpactPiasters > Number(allocatedPiasters)) {
          throw Object.assign(new Error('Insufficient remaining budget.'), { status: 409 });
        }
      }
      if (sourceRef && (!sourceSnapshot || !sourceSnapshot.exists || sourceSnapshot.get('status') !== 'approved')) {
        throw Object.assign(new Error('The payroll record must exist and be approved before disbursement.'), { status: 409 });
      }

      const journalData = {
        id: transactionRef.id,
        organizationId: user.organizationId,
        idempotencyKey,
        referenceId,
        referenceCollection,
        transactionType,
        descriptionAr: descriptionAr.trim().slice(0, 500),
        currency: String(currency).toUpperCase().slice(0, 3),
        entries: normalizedEntries,
        debitTotalPiasters,
        creditTotalPiasters,
        workflowState: 'posted',
        createdBy: user.uid,
        createdAt: FieldValue.serverTimestamp()
      };

      if (budgetRef && budgetSnapshot) {
        firestoreTransaction.update(budgetRef, {
          consumedPiasters: Number(budgetSnapshot.get('consumedPiasters')) + budgetImpactPiasters,
          updatedBy: user.uid,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
      if (sourceRef) {
        firestoreTransaction.update(sourceRef, {
          status: 'paid',
          journalTransactionId: transactionRef.id,
          paidAt: FieldValue.serverTimestamp(),
          updatedBy: user.uid
        });
      }
      firestoreTransaction.create(transactionRef, journalData);
      firestoreTransaction.create(auditRef, {
        organizationId: user.organizationId,
        transactionId: transactionRef.id,
        action: 'POST_TRANSACTION',
        actorId: user.uid,
        newPayload: journalData,
        ip: req.ip,
        userAgent: req.get('user-agent') || '',
        createdAt: FieldValue.serverTimestamp()
      });
      firestoreTransaction.create(idempotencyRef, {
        transactionId: transactionRef.id,
        createdBy: user.uid,
        createdAt: FieldValue.serverTimestamp()
      });
      return { id: transactionRef.id, idempotent: false };
    });

    return res.status(result.idempotent ? 200 : 201).json(result);
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    console.error('Financial transaction failed:', error);
    return res.status(status).json({ error: getErrorMessage(error, 'Financial transaction failed.') });
  }
});

financeRouter.post(
  '/transactions/:transactionId/reconcile',
  requireApiAuth,
  requirePermission('manage_finance'),
  validateParams(transactionIdParamSchema),
  async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).user!;
    const { transactionId } = (req as ValidatedRequest<unknown, { transactionId: string }>).validatedParams!;
    const orgRef = getAdminDb().collection('organizations').doc(user.organizationId);
    const journalRef = orgRef.collection('journal_transactions').doc(transactionId);
    const auditRef = orgRef.collection('financial_audit_logs').doc();
    await getAdminDb().runTransaction(async firestoreTransaction => {
      const journalSnapshot = await firestoreTransaction.get(journalRef);
      if (!journalSnapshot.exists) throw Object.assign(new Error('Financial transaction not found.'), { status: 404 });
      const state = journalSnapshot.get('workflowState');
      if (state === 'reconciled') return;
      if (state !== 'posted') throw Object.assign(new Error('Only posted transactions can be reconciled.'), { status: 409 });
      firestoreTransaction.update(journalRef, {
        workflowState: 'reconciled',
        reconciledBy: user.uid,
        reconciledAt: FieldValue.serverTimestamp()
      });
      firestoreTransaction.create(auditRef, {
        organizationId: user.organizationId,
        transactionId,
        action: 'RECONCILE',
        actorId: user.uid,
        previousState: state,
        newState: 'reconciled',
        ip: req.ip,
        userAgent: req.get('user-agent') || '',
        createdAt: FieldValue.serverTimestamp()
      });
    });
    return res.status(200).json({ success: true });
  } catch (error: unknown) {
    const status = Number((error as { status?: number })?.status) || 500;
    return res.status(status).json({ error: getErrorMessage(error, 'Account reconciliation failed.') });
  }
});
