import { z } from 'zod';
import { emailSchema } from './primitives';

export const emailTemplateSectionSchema = z.object({
  subject: z.string().trim().min(1).max(300),
  bodyHtml: z.string().trim().min(1).max(50000),
  bodyText: z.string().trim().max(20000).optional()
});

export type EmailTemplateSection = z.infer<typeof emailTemplateSectionSchema>;

export const emailTemplatesConfigSchema = z.object({
  fromName: z.string().trim().min(1).max(200),
  fromEmail: emailSchema,
  welcome: emailTemplateSectionSchema,
  passwordReset: emailTemplateSectionSchema
});

export type EmailTemplatesConfig = z.infer<typeof emailTemplatesConfigSchema>;

export const emailTemplatesPatchSchema = emailTemplatesConfigSchema.partial();

export type EmailTemplatesPatch = z.infer<typeof emailTemplatesPatchSchema>;

export const sendWelcomeEmailBodySchema = z.object({
  email: emailSchema,
  personName: z.string().trim().min(1).max(200),
  jobTitle: z.string().trim().max(200).optional(),
  role: z.string().trim().max(80).optional(),
  accountType: z.string().trim().max(200).optional(),
  permissions: z.array(z.string().trim().max(120)).optional(),
  entitlementAmount: z.coerce.number().min(0).optional(),
  passwordResetLink: z.string().trim().max(2048).optional(),
  linkedExistingUser: z.boolean().optional(),
  existingUserActivation: z.boolean().optional(),
  programName: z.string().trim().min(1).max(200).optional(),
  fromName: z.string().trim().min(1).max(200).optional(),
  fromEmail: emailSchema.optional(),
  subject: z.string().trim().min(1).max(300).optional(),
  bodyHtml: z.string().trim().min(1).max(50000).optional(),
  bodyText: z.string().trim().max(20000).optional()
});

export type SendWelcomeEmailBody = z.infer<typeof sendWelcomeEmailBodySchema>;
