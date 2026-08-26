import type { EmailTemplatesConfig } from '../../../shared/api-types/emailTemplates';
import { getAdminDb } from '../firebaseAdmin';
import { normalizeEmailHtmlForSend } from './emailHtml';
import { buildDefaultPasswordResetEmailContent } from './passwordReset';
import { buildDefaultWelcomeEmailContent } from './welcome';
import { resolveOfficialSenderEmail } from './officialSender';
import { BRANDING } from '../../config/branding';

const EMAIL_TEMPLATES_DOC_PATH = ['systemConfig', 'emailTemplates'] as const;

export async function loadStoredEmailTemplates(): Promise<Partial<EmailTemplatesConfig> | null> {
  const snapshot = await getAdminDb().doc(EMAIL_TEMPLATES_DOC_PATH.join('/')).get();
  if (!snapshot.exists) return null;
  return snapshot.data() as Partial<EmailTemplatesConfig>;
}

export async function getDefaultEmailTemplatesConfig(organizationId?: string): Promise<EmailTemplatesConfig> {
  const sampleWelcome = buildDefaultWelcomeEmailContent({
    personName: '{{personName}}',
    jobTitle: '{{jobTitle}}',
    role: '{{role}}',
    accountType: '{{accountType}}',
    permissions: ['{{permissions}}'],
    entitlementAmount: 0,
    passwordResetLink: '{{passwordResetLink}}',
    linkedExistingUser: false,
    existingUserActivation: false,
    programName: '{{programName}}'
  });

  const officialSenderEmail = await resolveOfficialSenderEmail(organizationId);
  const samplePasswordReset = buildDefaultPasswordResetEmailContent({
    resetLink: '{{resetLink}}',
    programName: '{{programName}}',
    supportEmail: officialSenderEmail
  });

  return {
    fromName: process.env.SMTP_FROM_NAME || BRANDING.organizationNameAr,
    fromEmail: officialSenderEmail,
    welcome: {
      subject: sampleWelcome.subject.replace('{{programName}}', '{{programName}}'),
      bodyHtml: sampleWelcome.html,
      bodyText: sampleWelcome.text
    },
    passwordReset: {
      subject: samplePasswordReset.subject,
      bodyHtml: samplePasswordReset.html,
      bodyText: samplePasswordReset.text
    }
  };
}

export async function getEmailTemplatesForApi(organizationId?: string): Promise<EmailTemplatesConfig> {
  const defaults = await getDefaultEmailTemplatesConfig(organizationId);
  const stored = await loadStoredEmailTemplates();
  if (!stored) return defaults;

  return {
    fromName: stored.fromName || defaults.fromName,
    fromEmail: defaults.fromEmail || stored.fromEmail || defaults.fromEmail,
    welcome: {
      subject: stored.welcome?.subject || defaults.welcome.subject,
      bodyHtml: normalizeEmailHtmlForSend(stored.welcome?.bodyHtml || defaults.welcome.bodyHtml),
      bodyText: stored.welcome?.bodyText || defaults.welcome.bodyText
    },
    passwordReset: {
      subject: stored.passwordReset?.subject || defaults.passwordReset.subject,
      bodyHtml: normalizeEmailHtmlForSend(stored.passwordReset?.bodyHtml || defaults.passwordReset.bodyHtml),
      bodyText: stored.passwordReset?.bodyText || defaults.passwordReset.bodyText
    }
  };
}

export async function resolveEmailTemplatesConfig(): Promise<Partial<EmailTemplatesConfig>> {
  return (await loadStoredEmailTemplates()) || {};
}

export async function saveEmailTemplatesPatch(
  patch: Partial<EmailTemplatesConfig>,
  updatedBy: string,
  organizationId?: string
): Promise<EmailTemplatesConfig> {
  const current = await getEmailTemplatesForApi(organizationId);
  const next: EmailTemplatesConfig = {
    fromName: patch.fromName ?? current.fromName,
    fromEmail: patch.fromEmail ?? current.fromEmail,
    welcome: {
      subject: patch.welcome?.subject ?? current.welcome.subject,
      bodyHtml: normalizeEmailHtmlForSend(patch.welcome?.bodyHtml ?? current.welcome.bodyHtml),
      bodyText: patch.welcome?.bodyText ?? current.welcome.bodyText
    },
    passwordReset: {
      subject: patch.passwordReset?.subject ?? current.passwordReset.subject,
      bodyHtml: normalizeEmailHtmlForSend(patch.passwordReset?.bodyHtml ?? current.passwordReset.bodyHtml),
      bodyText: patch.passwordReset?.bodyText ?? current.passwordReset.bodyText
    }
  };

  await getAdminDb().doc(EMAIL_TEMPLATES_DOC_PATH.join('/')).set(
    {
      ...next,
      updatedBy,
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );

  return next;
}
