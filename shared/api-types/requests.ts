import { z } from 'zod';
import { firestoreIdSchema, idempotencyKeySchema } from './primitives';

export const requestTransitionBodySchema = z.object({
  targetStatus: z.string().trim().min(1).max(80),
  idempotencyKey: idempotencyKeySchema.optional(),
  comments: z.string().trim().max(2000).optional(),
  organizationId: firestoreIdSchema.optional()
});

export type RequestTransitionBody = z.infer<typeof requestTransitionBodySchema>;

export const aidRequestIdParamSchema = z.object({
  id: firestoreIdSchema
});

export const orphanRequestDeleteQuerySchema = z.object({
  organizationId: firestoreIdSchema
});

export type OrphanRequestDeleteQuery = z.infer<typeof orphanRequestDeleteQuerySchema>;
