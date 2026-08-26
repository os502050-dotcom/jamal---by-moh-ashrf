import { z } from 'zod';
import {
  firestoreIdSchema,
  idempotencyKeySchema,
  nonNegativePiastersSchema,
  positivePiastersSchema
} from './primitives';

export const JOURNAL_REFERENCE_COLLECTIONS = [
  'aidRequests',
  'staffPayments',
  'campaigns',
  'donations',
  'expenses'
] as const;

export const JOURNAL_TRANSACTION_TYPES = [
  'AID_PAYOUT',
  'DONATION_INFLOW',
  'PAYROLL_DISBURSEMENT',
  'ADMIN_EXPENSE',
  'BUDGET_TRANSFER'
] as const;

export const ledgerEntrySchema = z.object({
  accountId: z.string().trim().min(1).max(80),
  accountNameAr: z.string().trim().max(200).optional(),
  type: z.enum(['debit', 'credit']),
  amountPiasters: positivePiastersSchema,
  costCenterId: z.string().trim().max(128).optional()
});

export type LedgerEntryInput = z.infer<typeof ledgerEntrySchema>;

export const createJournalTransactionBodySchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    referenceId: z.string().trim().min(1).max(128),
    referenceCollection: z.enum(JOURNAL_REFERENCE_COLLECTIONS),
    transactionType: z.enum(JOURNAL_TRANSACTION_TYPES),
    descriptionAr: z.string().trim().min(1).max(500),
    currency: z.string().trim().length(3).default('EGP'),
    entries: z.array(ledgerEntrySchema).min(2).max(50),
    costCenterId: z.string().trim().max(128).optional(),
    budgetImpactPiasters: nonNegativePiastersSchema.default(0)
  })
  .superRefine((value, ctx) => {
    if (value.budgetImpactPiasters > 0 && !value.costCenterId?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'costCenterId is required when budgetImpactPiasters is greater than zero.',
        path: ['costCenterId']
      });
    }
  });

export type CreateJournalTransactionBody = z.infer<typeof createJournalTransactionBodySchema>;

export type JournalReferenceCollection = (typeof JOURNAL_REFERENCE_COLLECTIONS)[number];
export type JournalTransactionType = (typeof JOURNAL_TRANSACTION_TYPES)[number];

export const payrollIdParamSchema = z.object({
  payrollId: firestoreIdSchema
});

export const transactionIdParamSchema = z.object({
  transactionId: firestoreIdSchema
});

export const staffIdParamSchema = z.object({
  staffId: firestoreIdSchema
});
