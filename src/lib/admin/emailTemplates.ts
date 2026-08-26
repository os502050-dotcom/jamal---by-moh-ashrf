import type { EmailTemplatesConfig, EmailTemplatesPatch, SendWelcomeEmailBody } from '../../../shared/api-types/emailTemplates';
import { formatPermissionLabelsAr } from '../../../shared/rbac/permissionLabelsAr';
import { EMAIL_LOGO_CID, EMAIL_LOGO_PREVIEW_PATH } from '../../../shared/email/branding';
import { fetchBackendJson } from '../../lib/api/backendApi';

export function resolveEmailPreviewLogoUrl() {
  if (typeof window !== 'undefined' && window.location.origin) {
    return `${window.location.origin}${EMAIL_LOGO_PREVIEW_PATH}`;
  }
  return EMAIL_LOGO_PREVIEW_PATH;
}

export function prepareEmailPreviewHtml(html: string) {
  const logoUrl = resolveEmailPreviewLogoUrl();
  return html
    .replace(/\{\{\s*logoUrl\s*\}\}/g, logoUrl)
    .replace(new RegExp(`src=["']cid:${EMAIL_LOGO_CID}["']`, 'g'), `src="${logoUrl}"`)
    .replace(/<img\b[^>]*\bsrc=["'][^"']*(?:logo-main|logo-icon|icon-256|\/branding\/)[^"']*["'][^>]*>/gi, match =>
      match.replace(/\bsrc=["'][^"']*["']/i, `src="${logoUrl}"`)
    );
}

async function authorizedJsonRequest<T>(path: string, init?: RequestInit): Promise<T> {
  return fetchBackendJson<T>(path, init || {});
}

export async function fetchEmailTemplates(): Promise<EmailTemplatesConfig> {
  return authorizedJsonRequest<EmailTemplatesConfig>('/api/admin/email-templates');
}

export async function saveEmailTemplates(patch: EmailTemplatesPatch): Promise<EmailTemplatesConfig> {
  return authorizedJsonRequest<EmailTemplatesConfig>('/api/admin/email-templates', {
    method: 'PATCH',
    body: JSON.stringify(patch)
  });
}

export type SendWelcomeEmailResult = {
  sent: boolean;
  preview?: boolean;
  message?: string;
};

export async function sendWelcomeEmail(payload: SendWelcomeEmailBody): Promise<SendWelcomeEmailResult> {
  return authorizedJsonRequest<SendWelcomeEmailResult>('/api/admin/send-welcome-email', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function substituteTemplateVariables(
  template: string,
  variables: Record<string, string | number | boolean | undefined | null>
): string {
  if (!template) return '';
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const value = variables[key];
    if (value === undefined || value === null) return '';
    return String(value);
  });
}

export function buildWelcomePreviewVariables(input?: {
  personName?: string;
  email?: string;
  role?: string;
  permissions?: string[];
  programName?: string;
  existingUserActivation?: boolean;
}) {
  const permissionLabels = formatPermissionLabelsAr(input?.permissions);
  return {
    personName: input?.personName || 'أحمد محمد',
    email: input?.email || 'user@example.com',
    jobTitle: input?.role || 'موظف إداري',
    role: input?.role || 'DataEntry',
    accountType: 'حساب إداري',
    programName: input?.programName || 'جمعية جمال الخير',
    actionLine: input?.existingUserActivation
      ? 'تم تفعيل/تأكيد حسابكم داخل البرنامج.'
      : 'تم إنشاء حساب لكم داخل البرنامج.',
    permissions: permissionLabels.length ? permissionLabels.join('، ') : 'لا توجد صلاحيات إضافية مخصصة حالياً',
    entitlementAmount: '',
    passwordResetLink: 'https://example.com/reset-password?sample=1',
    linkedExistingUser: false,
    existingUserActivation: input?.existingUserActivation ?? false,
    logoUrl: resolveEmailPreviewLogoUrl()
  };
}

export function buildPasswordResetPreviewVariables(programName?: string) {
  return {
    programName: programName || 'جمعية جمال الخير',
    resetLink: 'https://example.com/reset-password?sample=1',
    supportEmail: 'support@example.com',
    logoUrl: resolveEmailPreviewLogoUrl()
  };
}
