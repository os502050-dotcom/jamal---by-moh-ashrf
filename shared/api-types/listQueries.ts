import { z } from 'zod';
import { firestoreIdSchema } from './primitives';
import { paginationFieldsSchema } from './pagination';

export const workflowAuditQuerySchema = paginationFieldsSchema
  .extend({
    organizationId: firestoreIdSchema,
    historyLimit: z.coerce.number().int().min(1).max(100).default(50),
    historyOffset: z.coerce.number().int().min(0).default(0)
  })
  .transform(({ limit, startAfter, cursor, organizationId, historyLimit, historyOffset }) => ({
    limit,
    startAfter: startAfter ?? cursor,
    organizationId,
    historyLimit,
    historyOffset
  }));

export const auditLogsQuerySchema = paginationFieldsSchema
  .extend({
    organizationId: firestoreIdSchema,
    requestId: firestoreIdSchema.optional(),
    action: z.string().trim().max(80).optional()
  })
  .transform(({ limit, startAfter, cursor, organizationId, requestId, action }) => ({
    limit,
    startAfter: startAfter ?? cursor,
    organizationId,
    requestId,
    action
  }));

export const journalTransactionsQuerySchema = paginationFieldsSchema
  .extend({
    organizationId: firestoreIdSchema,
    referenceId: z.string().trim().max(128).optional(),
    workflowState: z.enum(['draft', 'posted', 'reconciled', 'voided']).optional()
  })
  .transform(({ limit, startAfter, cursor, organizationId, referenceId, workflowState }) => ({
    limit,
    startAfter: startAfter ?? cursor,
    organizationId,
    referenceId,
    workflowState
  }));

export const beneficiariesListQuerySchema = paginationFieldsSchema
  .extend({
    organizationId: firestoreIdSchema
  })
  .transform(({ limit, startAfter, cursor, organizationId }) => ({
    limit,
    startAfter: startAfter ?? cursor,
    organizationId
  }));

export type WorkflowAuditQuery = z.infer<typeof workflowAuditQuerySchema>;
export type AuditLogsQuery = z.infer<typeof auditLogsQuerySchema>;
export type JournalTransactionsQuery = z.infer<typeof journalTransactionsQuerySchema>;
export type BeneficiariesListQuery = z.infer<typeof beneficiariesListQuerySchema>;
