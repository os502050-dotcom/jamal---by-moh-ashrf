import type { EmailTemplatesConfig } from '../../../shared/api-types/emailTemplates';
import { BRANDING, getEmailLogoSrcForSend } from '../../config/branding';
import { normalizeEmailHtmlForSend } from './emailHtml';
import { escapeHtml } from './htmlUtils';
import { substituteTemplateVariables } from './templateVars';

type PasswordResetEmailPayload = { resetLink: string; programName?: string; supportEmail?: string };

function buildPasswordResetTemplateVariables(payload: PasswordResetEmailPayload) {
  const programName = String(payload.programName || BRANDING.organizationNameAr);
  const resetLink = String(payload.resetLink || '');
  const supportEmail = String(payload.supportEmail || '').trim();

  return {
    programName,
    resetLink,
    supportEmail,
    logoUrl: getEmailLogoSrcForSend()
  };
}

export function buildDefaultPasswordResetEmailContent(payload: PasswordResetEmailPayload) {
  const programName = String(payload.programName || BRANDING.organizationNameAr);
  const resetLink = String(payload.resetLink || '');
  const supportEmail = String(payload.supportEmail || '').trim();

  const html = `
    <div dir="rtl" style="margin:0;padding:0;background:${BRANDING.colors.lightBackground};font-family:Arial,Tahoma,sans-serif;color:${BRANDING.colors.textDark};">
      <div style="display:none;max-height:0;overflow:hidden;color:#f6f1e7;">طلب إعادة تعيين كلمة المرور - ${escapeHtml(programName)}</div>
      <div style="max-width:680px;margin:0 auto;padding:24px 12px;">
        <div style="background:${BRANDING.colors.primaryGreen};border-radius:26px 26px 0 0;padding:28px 22px;text-align:center;">
          <img src="{{logoUrl}}" alt="${BRANDING.organizationNameAr}" width="86" height="86" style="width:86px;height:86px;object-fit:contain;display:block;margin:0 auto 12px;border-radius:22px;background:#ffffff;padding:6px;" />
          <h1 style="margin:0;color:#fff8e1;font-size:25px;line-height:1.4;font-weight:900;">${escapeHtml(BRANDING.organizationNameAr)}</h1>
          <p style="margin:8px 0 0;color:#d9eadf;font-size:13px;font-weight:700;">${escapeHtml(BRANDING.subtitleAr)}</p>
        </div>
        <div style="background:#ffffff;border:1px solid #eadfca;border-top:0;border-radius:0 0 26px 26px;overflow:hidden;">
          <div style="padding:30px 26px 10px;">
            <p style="margin:0 0 8px;color:${BRANDING.colors.gold};font-size:13px;font-weight:900;">إجراء أمني</p>
            <h2 style="margin:0 0 12px;color:#12372a;font-size:23px;line-height:1.5;font-weight:900;">إعادة تعيين كلمة المرور</h2>
            <p style="margin:0;color:#365a48;font-size:15px;line-height:1.9;font-weight:700;">
              تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابكم في <strong>${escapeHtml(programName)}</strong>.
              يمكنكم استخدام الزر التالي لإكمال الإجراء بأمان.
            </p>
          </div>
          <div style="padding:18px 26px;text-align:center;">
            <a href="${escapeHtml(resetLink)}" style="display:inline-block;background:${BRANDING.colors.primaryGreen};color:#ffffff;text-decoration:none;border-radius:16px;padding:14px 28px;font-size:15px;font-weight:900;">
              إعادة تعيين كلمة المرور
            </a>
            <p style="margin:14px auto 0;color:#64748b;font-size:11px;line-height:1.7;max-width:540px;">
              إذا لم يعمل الزر، يمكن نسخ الرابط الاحتياطي التالي وفتحه في المتصفح:
            </p>
            <p style="margin:6px auto 0;color:#64748b;font-size:10px;direction:ltr;text-align:center;word-break:break-all;max-width:540px;">
              ${escapeHtml(resetLink)}
            </p>
          </div>
          <div style="padding:0 26px 22px;">
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:18px;padding:16px;">
              <p style="margin:0;color:#991b1b;font-size:14px;line-height:1.8;font-weight:900;">تنبيه مهم</p>
              <p style="margin:4px 0 0;color:#7f1d1d;font-size:13px;line-height:1.8;font-weight:700;">
                إذا لم تطلب إعادة تعيين كلمة المرور، تجاهل هذه الرسالة ولا تشارك الرابط مع أي شخص.
              </p>
            </div>
          </div>
          <div style="padding:22px 26px;text-align:center;border-top:1px solid #f1ead8;background:#fffaf0;">
            <p style="margin:0;color:#64748b;font-size:12px;line-height:1.8;">هذه رسالة آلية آمنة صادرة من ${escapeHtml(programName)}.</p>
            <p style="margin:6px 0 0;color:${BRANDING.colors.gold};font-size:12px;font-weight:900;">${BRANDING.taglineAr}</p>
            <p style="margin:6px 0 0;color:#8a6a16;font-size:12px;font-weight:800;">للدعم: ${escapeHtml(supportEmail)}</p>
          </div>
        </div>
      </div>
    </div>
  `;

  const text = [
    `إعادة تعيين كلمة المرور - ${programName}`,
    `المؤسسة/البرنامج: ${programName}`,
    'تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابكم.',
    'استخدم الرابط التالي لإكمال الإجراء:',
    resetLink,
    'إذا لم تطلب هذا الإجراء، تجاهل هذه الرسالة ولا تشارك الرابط مع أي شخص.'
  ].join('\n');

  return {
    subject: `إعادة تعيين كلمة المرور - ${programName}`,
    html,
    text
  };
}

export function buildPasswordResetEmailContent(
  payload: PasswordResetEmailPayload,
  templates?: Partial<Pick<EmailTemplatesConfig, 'passwordReset'>> | null
) {
  const defaults = buildDefaultPasswordResetEmailContent(payload);
  const variables = buildPasswordResetTemplateVariables(payload);

  if (!templates?.passwordReset?.bodyHtml?.trim()) {
    return {
      subject: defaults.subject,
      html: normalizeEmailHtmlForSend(substituteTemplateVariables(defaults.html, variables)),
      text: defaults.text
    };
  }
  const subjectTemplate = templates.passwordReset.subject?.trim() || defaults.subject;

  return {
    subject: substituteTemplateVariables(subjectTemplate, variables) || defaults.subject,
    html: normalizeEmailHtmlForSend(substituteTemplateVariables(templates.passwordReset.bodyHtml, variables)),
    text: templates.passwordReset.bodyText?.trim()
      ? substituteTemplateVariables(templates.passwordReset.bodyText, variables)
      : defaults.text
  };
}
