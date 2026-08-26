import { z } from 'zod';
import { emailSchema } from './primitives';

export const passwordResetBodySchema = z.object({
  email: emailSchema,
  programName: z.string().trim().min(1).max(200).optional()
});

export type PasswordResetBody = z.infer<typeof passwordResetBodySchema>;
