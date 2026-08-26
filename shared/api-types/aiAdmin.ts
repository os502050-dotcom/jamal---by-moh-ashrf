import { z } from 'zod';
import { firestoreIdSchema } from './primitives';

const optionalOrganizationIdSchema = z.preprocess(value => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = firestoreIdSchema.safeParse(trimmed);
  return parsed.success ? parsed.data : undefined;
}, z.string().optional());

export const aiAdminChatTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(8_000)
});

export const aiAdminQueryBodySchema = z
  .object({
    message: z.string().trim().min(2).max(4_000).optional(),
    messages: z.array(aiAdminChatTurnSchema).min(1).max(22).optional(),
    organizationId: optionalOrganizationIdSchema,
    /** @deprecated Prefer `messages` — kept for backward compatibility. */
    history: z.array(aiAdminChatTurnSchema).max(12).optional()
  })
  .superRefine((body, ctx) => {
    const hasMessages = Boolean(body.messages?.length);
    const hasMessage = Boolean(body.message?.trim());
    if (!hasMessages && !hasMessage) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Either messages or message is required.',
        path: ['message']
      });
    }
  });

export type AiAdminQueryBody = z.infer<typeof aiAdminQueryBodySchema>;
