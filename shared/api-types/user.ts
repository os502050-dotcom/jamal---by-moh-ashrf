import { z } from 'zod';
import { governanceRoleSchema, permissionsListSchema } from './permissions';
import { emailSchema, firestoreIdSchema } from './primitives';

export const ACCOUNT_STATUSES = ['Pending', 'Approved', 'Rejected'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const accountStatusSchema = z.enum(ACCOUNT_STATUSES);

export type ApiUser = {
  uid: string;
  role: string;
  organizationId: string;
  permissions: string[];
  isSuperAdmin: boolean;
};

export const createUserBodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  username: z.string().trim().max(80).optional(),
  email: emailSchema,
  role: governanceRoleSchema.default('DataEntry'),
  permissions: permissionsListSchema,
  organizationId: firestoreIdSchema,
  branchId: z.string().trim().min(1).max(80).default('main_branch'),
  imageurl: z.string().trim().max(2048).optional()
});

export type CreateUserBody = z.infer<typeof createUserBodySchema>;

export const updateUserAuthorizationBodySchema = z.object({
  role: governanceRoleSchema,
  permissions: permissionsListSchema,
  organizationId: firestoreIdSchema.optional(),
  status: accountStatusSchema.default('Approved'),
  name: z.string().trim().min(1).max(200).optional(),
  username: z.string().trim().max(80).optional(),
  email: emailSchema.optional()
});

export type UpdateUserAuthorizationBody = z.infer<typeof updateUserAuthorizationBodySchema>;

export const userUidParamSchema = z.object({
  uid: firestoreIdSchema
});

export const authorizationRequestIdParamSchema = z.object({
  requestId: firestoreIdSchema
});
