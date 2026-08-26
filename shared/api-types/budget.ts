import { z } from 'zod';
import {
  firestoreIdSchema,
  idempotencyKeySchema,
  isoDateSchema,
  monetaryInputSchema,
  nonNegativePiastersSchema,
  positivePiastersSchema,
  resolveAmountPiastersInput
} from './primitives';

export const BUDGET_CATEGORIES = ['Collection', 'Expense', 'Payment'] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export const budgetCategorySchema = z.enum(BUDGET_CATEGORIES);

export const costCenterInputSchema = z.object({
  id: firestoreIdSchema.optional(),
  nameAr: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().max(200).optional(),
  descriptionAr: z.string().trim().max(500).optional(),
  totalBudgetLimitPiasters: positivePiastersSchema,
  allocatedPiasters: positivePiastersSchema.optional()
});

export type CostCenterInput = z.infer<typeof costCenterInputSchema>;

const budgetEntryFieldsSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  category: budgetCategorySchema,
  type: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(500),
  date: isoDateSchema,
  programAxis: z.string().trim().max(120).optional(),
  isReserved: z.boolean().optional(),
  isIndependent: z.boolean().optional(),
  uploadedByName: z.string().trim().min(1).max(200).optional(),
  idempotencyKey: idempotencyKeySchema
});

export const createBudgetBodySchema = monetaryInputSchema
  .and(budgetEntryFieldsSchema)
  .and(
    z.object({
      costCenter: costCenterInputSchema.optional()
    })
  )
  .superRefine((value, ctx) => {
    if (value.category === 'Expense' || value.category === 'Payment') {
      return;
    }
    if (value.programAxis && value.programAxis.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'programAxis is only allowed for Expense or Payment categories.',
        path: ['programAxis']
      });
    }
  });

export type CreateBudgetBody = z.infer<typeof createBudgetBodySchema>;
export type BudgetEntryPayload = Omit<CreateBudgetBody, 'costCenter'>;

export const updateBudgetBodySchema = z
  .object({
    category: budgetCategorySchema.optional(),
    type: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().min(1).max(500).optional(),
    date: isoDateSchema.optional(),
    programAxis: z.string().trim().max(120).optional(),
    isReserved: z.boolean().optional(),
    isIndependent: z.boolean().optional(),
    amountPiasters: positivePiastersSchema.optional(),
    amount: z.number().positive().optional(),
    amountEgp: z.number().positive().optional()
  })
  .superRefine((value, ctx) => {
    if (Object.keys(value).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one field must be provided for update.'
      });
    }
  });

export type UpdateBudgetBody = z.infer<typeof updateBudgetBodySchema>;

export const syncRequestBudgetBodySchema = z.object({
  requestId: firestoreIdSchema,
  requestData: z.record(z.string(), z.unknown()),
  beneficiaryName: z.string().trim().min(1).max(200),
  organizationId: firestoreIdSchema.optional()
});

export type SyncRequestBudgetBody = z.infer<typeof syncRequestBudgetBodySchema>;

export const budgetIdParamSchema = z.object({
  budgetId: firestoreIdSchema.refine(
    value => value !== 'sync-request' && value !== 'by-request',
    'Invalid budget identifier.'
  )
});

export const requestIdParamSchema = z.object({
  requestId: firestoreIdSchema
});

export const deleteBudgetByRequestQuerySchema = z.object({
  organizationId: firestoreIdSchema.optional()
});

export type DeleteBudgetByRequestQuery = z.infer<typeof deleteBudgetByRequestQuerySchema>;
