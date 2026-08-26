import type { EmailTemplatesConfig } from '../../../shared/api-types/emailTemplates';
import { formatPermissionLabelsAr } from '../../../shared/rbac/permissionLabelsAr';
import { BRANDING, getEmailLogoSrcForSend } from '../../config/branding';
import { normalizeEmailHtmlForSend } from './emailHtml';
import { escapeHtml } from './htmlUtils';
import { substituteTemplateVariables } from './templateVars';

type WelcomeEmailPayload = {
  personName?: string;
  jobTitle?: string;
  role?: string;
  accountType?: string;
  permissions?: unknown[];
  entitlementAmount?: number | string;
  passwordResetLink?: string;
  linkedExistingUser?: boolean;
  existingUserActivation?: boolean;
  programName?: string;
};

function buildWelcomeTemplateVariables(payload: WelcomeEmailPayload) {
  const programName = String(payload.programName || BRANDING.organizationNameAr);
  const personName = String(payload.personName || '');
  const jobTitle = String(payload.jobTitle || payload.role || 'فرد إداري');
  const accountType = String(payload.accountType || 'حساب إداري');
  const linkedExistingUser = payload.linkedExistingUser === true;
  const existingUserActivation = payload.existingUserActivation === true;
  const permissionLabels = formatPermissionLabelsAr(payload.permissions);
  const entitlementAmount = Number(payload.entitlementAmount || 0);
  const passwordResetLink = String(payload.passwordResetLink || '');
  const actionLine = linkedExistingUser
    ? 'تم ربط حسابكم الحالي بسجل إداري داخل البرنامج.'
    : existingUserActivation
    ? `تم تفعيل/تأكيد حسابكم داخل ${programName}.`
    : 'تم إنشاء حساب لكم داخل البرنامج.';

  return {
    programName,
    personName,
    jobTitle,
    role: String(payload.role || jobTitle),
    accountType,
    actionLine,
    permissions: permissionLabels.length ? permissionLabels.join('، ') : 'لا توجد صلاحيات إضافية مخصصة حالياً',
    entitlementAmount: entitlementAmount > 0 ? `${entitlementAmount.toLocaleString('ar-EG')} ج.م` : '',
    passwordResetLink,
    linkedExistingUser,
    existingUserActivation,
    logoUrl: getEmailLogoSrcForSend()
  };
}

export function buildDefaultWelcomeEmailContent(payload: WelcomeEmailPayload) {
  const programName = String(payload.programName || BRANDING.organizationNameAr);
  const personName = String(payload.personName || '');
  const jobTitle = String(payload.jobTitle || payload.role || 'فرد إداري');
  const accountType = String(payload.accountType || 'حساب إداري');
  const linkedExistingUser = payload.linkedExistingUser === true;
  const existingUserActivation = payload.existingUserActivation === true;
  const permissionLabels = formatPermissionLabelsAr(payload.permissions);
  const entitlementAmount = Number(payload.entitlementAmount || 0);
  const passwordResetLink = String(payload.passwordResetLink || '');
  const actionLine = linkedExistingUser
    ? 'تم ربط حسابكم الحالي بسجل إداري داخل البرنامج.'
    : existingUserActivation
    ? `تم تفعيل/تأكيد حسابكم داخل ${programName}.`
    : 'تم إنشاء حساب لكم داخل البرنامج.';

  const detailRow = (label: string, value: string) => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #efe7d2;color:#64748b;font-size:13px;font-weight:700;width:38%;">${escapeHtml(label)}</td>
      <td style="padding:10px 0;border-bottom:1px solid #efe7d2;color:#12372a;font-size:14px;font-weight:800;">${escapeHtml(value || '---')}</td>
    </tr>
  `;

  const permissionsHtml = permissionLabels.length
    ? permissionLabels.map((permission: string) => `
        <span style="display:inline-block;background:#f7efd8;border:1px solid #e7cf89;color:#6f520c;border-radius:999px;padding:7px 11px;margin:4px;font-size:12px;font-weight:800;">
          ${escapeHtml(permission)}
        </span>
      `).join('')
    : `<span style="display:inline-block;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b;border-radius:999px;padding:7px 11px;margin:4px;font-size:12px;font-weight:800;">لا توجد صلاحيات إضافية مخصصة حالياً</span>`;

  const passwordHtml = passwordResetLink
    ? `
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:18px;padding:18px;margin-top:18px;">
        <h3 style="margin:0 0 8px;color:#14532d;font-size:17px;">تعيين كلمة المرور</h3>
        <p style="margin:0 0 14px;color:#365a48;font-size:14px;">يمكنكم استخدام الرابط التالي لتعيين كلمة المرور الخاصة بالحساب.</p>
        <a href="${escapeHtml(passwordResetLink)}" style="display:inline-block;background:#0F6A35;color:#ffffff;text-decoration:none;border-radius:14px;padding:12px 22px;font-size:14px;font-weight:800;">تعيين كلمة المرور</a>
        <p style="margin:12px 0 0;color:#64748b;font-size:11px;direction:ltr;text-align:left;word-break:break-all;">${escapeHtml(passwordResetLink)}</p>
      </div>
    `
    : '';

  const entitlementHtml = entitlementAmount > 0
    ? `
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:18px;padding:16px;margin-top:18px;">
        <p style="margin:0;color:#7c5a0b;font-size:12px;font-weight:800;">قسم الاستحقاق المالي</p>
        <p style="margin:6px 0 0;color:#12372a;font-size:20px;font-weight:900;">${escapeHtml(entitlementAmount.toLocaleString('ar-EG'))} ج.م</p>
      </div>
    `
    : '';

  const html = `
    <div dir="rtl" style="margin:0;padding:0;background:${BRANDING.colors.lightBackground};font-family:Arial,Tahoma,sans-serif;color:${BRANDING.colors.textDark};">
      <div style="display:none;max-height:0;overflow:hidden;color:#f6f1e7;">${escapeHtml(actionLine)} - ${escapeHtml(programName)}</div>
      <div style="max-width:720px;margin:0 auto;padding:24px 12px;">
        <div style="background:${BRANDING.colors.primaryGreen};border-radius:24px 24px 0 0;padding:26px 22px;text-align:center;">
          <img src="{{logoUrl}}" alt="${BRANDING.organizationNameAr}" width="82" height="82" style="width:82px;height:82px;object-fit:contain;display:block;margin:0 auto 14px;border-radius:22px;background:#ffffff;padding:6px;border:4px solid rgba(255,255,255,0.35);" />
          <h1 style="margin:0;color:#fff8e1;font-size:24px;line-height:1.4;font-weight:900;">${escapeHtml(programName)}</h1>
          <p style="margin:8px 0 0;color:#d9eadf;font-size:13px;font-weight:700;">${BRANDING.subtitleAr}</p>
        </div>

        <div style="background:#ffffff;border:1px solid #eadfca;border-top:0;border-radius:0 0 24px 24px;overflow:hidden;">
          <div style="padding:26px 24px 8px;">
            <div style="background:#fbf7ed;border:1px solid #efe7d2;border-radius:20px;padding:22px;">
              <p style="margin:0 0 8px;color:#8a6a16;font-size:13px;font-weight:900;">رسالة ترحيب رسمية</p>
              <h2 style="margin:0 0 12px;color:#12372a;font-size:22px;line-height:1.5;font-weight:900;">مرحباً ${escapeHtml(personName)}</h2>
              <p style="margin:0;color:#365a48;font-size:15px;line-height:1.9;font-weight:700;">
                ${escapeHtml(actionLine)} يسعدنا انضمامكم إلى منظومة العمل الإداري في <strong>${escapeHtml(programName)}</strong>.
              </p>
            </div>
          </div>

          <div style="padding:12px 24px 0;">
            <h3 style="margin:0 0 12px;color:#12372a;font-size:17px;font-weight:900;">بيانات الحساب</h3>
            <div style="background:#fffaf0;border:1px solid #efe7d2;border-radius:18px;padding:4px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
                ${detailRow('الاسم', personName)}
                ${detailRow('الوظيفة / الدور', jobTitle)}
                ${detailRow('نوع الحساب', accountType)}
                ${detailRow('المؤسسة / البرنامج', programName)}
              </table>
            </div>
          </div>

          <div style="padding:20px 24px 0;">
            <h3 style="margin:0 0 12px;color:#12372a;font-size:17px;font-weight:900;">الصلاحيات الممنوحة</h3>
            <div style="background:#ffffff;border:1px solid #efe7d2;border-radius:18px;padding:14px;">
              ${permissionsHtml}
            </div>
          </div>

          <div style="padding:0 24px;">
            ${entitlementHtml}
            ${passwordHtml}
          </div>

          <div style="padding:20px 24px 0;">
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:18px;padding:16px;">
              <p style="margin:0;color:#991b1b;font-size:14px;line-height:1.8;font-weight:900;">تنبيه أمني</p>
              <p style="margin:4px 0 0;color:#7f1d1d;font-size:13px;line-height:1.8;font-weight:700;">لا تشارك بيانات الدخول أو رابط تعيين كلمة المرور مع أي شخص.</p>
            </div>
          </div>

          <div style="padding:24px;text-align:center;">
            <p style="margin:0;color:#64748b;font-size:12px;line-height:1.8;">هذه رسالة آلية صادرة من نظام إدارة ${escapeHtml(programName)}.</p>
            <p style="margin:6px 0 0;color:${BRANDING.colors.gold};font-size:12px;font-weight:800;">${BRANDING.taglineAr}</p>
            <p style="margin:6px 0 0;color:#8a6a16;font-size:12px;font-weight:800;">مع خالص التقدير، إدارة ${escapeHtml(programName)}</p>
          </div>
        </div>
      </div>
    </div>
  `;

  const text = [
    `مرحباً ${personName}`,
    `رسالة ترحيب رسمية من ${programName}.`,
    actionLine,
    `الاسم: ${personName}`,
    `الوظيفة/الدور: ${jobTitle}`,
    `نوع الحساب: ${accountType}`,
    `المؤسسة/البرنامج: ${programName}`,
    entitlementAmount > 0 ? `قيمة الراتب/المكافأة: ${entitlementAmount.toLocaleString('ar-EG')} ج.م` : '',
    permissionLabels.length ? `الصلاحيات: ${permissionLabels.join('، ')}` : 'لا توجد صلاحيات إضافية مخصصة حالياً.',
    passwordResetLink ? `رابط تعيين كلمة المرور: ${passwordResetLink}` : '',
    'تنبيه أمني: لا تشارك بيانات الدخول أو رابط تعيين كلمة المرور مع أي شخص.',
    `هذه رسالة آلية صادرة من نظام إدارة ${programName}.`,
    `مع خالص التقدير، إدارة ${programName}`
  ].filter(Boolean).join('\n');

  return {
    subject: existingUserActivation
      ? `تأكيد حسابكم الإداري - ${programName}`
      : linkedExistingUser
      ? `تم ربط حسابك الإداري - ${programName}`
      : `مرحباً بك في ${programName}`,
    html,
    text
  };
}

export function buildWelcomeEmailContent(
  payload: WelcomeEmailPayload,
  templates?: Partial<Pick<EmailTemplatesConfig, 'welcome'>> | null
) {
  const defaults = buildDefaultWelcomeEmailContent(payload);
  const variables = buildWelcomeTemplateVariables(payload);

  if (!templates?.welcome?.bodyHtml?.trim()) {
    return {
      subject: defaults.subject,
      html: normalizeEmailHtmlForSend(substituteTemplateVariables(defaults.html, variables)),
      text: defaults.text
    };
  }
  const subjectTemplate = templates.welcome.subject?.trim() || defaults.subject;

  return {
    subject: substituteTemplateVariables(subjectTemplate, variables) || defaults.subject,
    html: normalizeEmailHtmlForSend(substituteTemplateVariables(templates.welcome.bodyHtml, variables)),
    text: templates.welcome.bodyText?.trim()
      ? substituteTemplateVariables(templates.welcome.bodyText, variables)
      : defaults.text
  };
}


