import { z } from 'zod';
import { firestoreIdSchema, idempotencyKeySchema, isoDateSchema, positivePiastersSchema } from './primitives';

export const STAFF_PAYMENT_STATUSES = ['draft', 'approved', 'paid', 'voided'] as const;
export type StaffPaymentStatus = (typeof STAFF_PAYMENT_STATUSES)[number];

export const STAFF_PAYMENT_TYPES = ['Salary', 'Bonus', 'Reward', 'Other'] as const;
export type StaffPaymentType = (typeof STAFF_PAYMENT_TYPES)[number];

export const staffPaymentStatusSchema = z.enum(STAFF_PAYMENT_STATUSES);
export const staffPaymentTypeSchema = z.enum(STAFF_PAYMENT_TYPES);

export const createStaffPaymentBodySchema = z.object({
  staffId: firestoreIdSchema,
  staffName: z.string().trim().min(1).max(200),
  amountPiasters: positivePiastersSchema,
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  type: staffPaymentTypeSchema.default('Salary'),
  notes: z.string().trim().max(500).default(''),
  paymentDate: isoDateSchema.optional(),
  createdByName: z.string().trim().min(1).max(200).optional(),
  idempotencyKey: idempotencyKeySchema
});

export type CreateStaffPaymentBody = z.infer<typeof createStaffPaymentBodySchema>;

export type StaffPaymentRecord = {
  id: string;
  staffId: string;
  staffName: string;
  amountPiasters: number;
  month: number;
  year: number;
  paymentDate: string;
  type: StaffPaymentType;
  notes: string;
  status: StaffPaymentStatus;
  createdBy: string;
  createdByName: string;
  organizationId: string;
  createdAt?: unknown;
};
