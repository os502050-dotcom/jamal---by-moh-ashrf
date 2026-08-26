import { z } from 'zod';

export const firestoreIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, 'Invalid identifier format.');

export const emailSchema = z.string().trim().toLowerCase().email('Invalid email format.');

export const idempotencyKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{16,128}$/, 'Idempotency key must be 16–128 alphanumeric characters.');

export const positivePiastersSchema = z
  .number()
  .int('Amount must be an integer in piasters.')
  .positive('Amount must be greater than zero.')
  .max(Number.MAX_SAFE_INTEGER);

export const nonNegativePiastersSchema = z
  .number()
  .int('Amount must be an integer in piasters.')
  .min(0)
  .max(Number.MAX_SAFE_INTEGER);

export const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.');

export function resolveAmountPiastersInput(input: {
  amountPiasters?: number;
  amount?: number;
  amountEgp?: number;
}): number {
  if (input.amountPiasters !== undefined) {
    return positivePiastersSchema.parse(input.amountPiasters);
  }
  const egp = input.amount ?? input.amountEgp;
  if (egp === undefined || !Number.isFinite(egp) || egp <= 0) {
    throw new Error('A valid amountPiasters or amount value is required.');
  }
  const piasters = Math.round(egp * 100);
  return positivePiastersSchema.parse(piasters);
}

export const monetaryInputSchema = z
  .object({
    amountPiasters: positivePiastersSchema.optional(),
    amount: z.number().positive().optional(),
    amountEgp: z.number().positive().optional()
  })
  .superRefine((value, ctx) => {
    if (
      value.amountPiasters === undefined &&
      value.amount === undefined &&
      value.amountEgp === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide amountPiasters, amount, or amountEgp.'
      });
    }
  });
