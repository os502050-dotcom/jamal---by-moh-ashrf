import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';
import helmet from 'helmet';
import { requireApiAuth } from './server/middleware/auth';
import { apiRouter } from './server/routes';

const BRANDING = {
  organizationNameAr: 'مؤسسة جمال الخير',
  organizationFullNameAr: 'مؤسسة جمال الخير للتنمية المستدامة والتكافل الاجتماعي',
  subtitleAr: 'للتنمية المستدامة والتكافل الاجتماعي',
  taglineAr: 'عطاءٌ يمتد... وأثرٌ يستدام',
  colors: {
    primaryGreen: '#0F6A35',
    secondaryGreen: '#2E8B57',
    gold: '#C9A227',
    lightBackground: '#F8F8F8',
    textDark: '#1A1A1A'
  },
  emailLogoCid: 'jamal-alkhair-logo',
  logoPath: path.join(process.cwd(), 'public', 'branding', 'logo-main.png')
};

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const defaultCspDirectives = helmet.contentSecurityPolicy.getDefaultDirectives();
const MAX_JSON_PAYLOAD = '10mb';
const MAX_OCR_BASE64_CHARS = 9_500_000;
const MAX_AI_TEXT_CHARS = 20_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 12;
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
const SMTP_NOT_CONFIGURED_AR = 'إعدادات البريد الإلكتروني غير مفعلة بعد.';
const RESET_PASSWORD_LIMIT_CODE = 'RESET_PASSWORD_EXCEED_LIMIT';
const RESET_PASSWORD_LIMIT_MESSAGE_AR = 'تم إرسال عدة روابط إعادة تعيين كلمة المرور لهذا البريد خلال فترة قصيرة. يرجى الانتظار قليلًا ثم المحاولة مرة أخرى.';
const RESET_PASSWORD_COOLDOWN_MS = 10 * 60 * 1000;
const passwordResetCooldowns = new Map<string, number>();
const OCR_MODEL = process.env.GEMINI_OCR_MODEL || 'gemini-2.5-flash';
const PASSWORD_RESET_BASE_URL = process.env.PASSWORD_RESET_BASE_URL?.trim() || '';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: isProduction
      ? {
          ...defaultCspDirectives,
          // Production contains no inline scripts, event handlers, or style attributes.
          'style-src': ["'self'", 'https:'],
          'style-src-attr': ["'none'"],
        }
      : {
          ...defaultCspDirectives,
          // Vite injects the React Refresh preamble as an inline module in development.
          'script-src': ["'self'", "'unsafe-inline'"],
          // Permit the local Vite HMR websocket while keeping production unchanged.
          'connect-src': ["'self'", 'ws:', 'wss:'],
          'upgrade-insecure-requests': null,
        },
  },
}));
app.use(express.json({ limit: MAX_JSON_PAYLOAD }));
app.use(express.urlencoded({ limit: MAX_JSON_PAYLOAD, extended: true }));

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function parseJsonRecord(text: string): Record<string, unknown> {
  const parsed = JSON.parse(text) as unknown;
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const current = rateLimitBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  current.count += 1;
  return true;
}

function getPasswordResetCooldownMs(email: string): number {
  const normalizedEmail = email.toLowerCase().trim();
  const resetAllowedAt = passwordResetCooldowns.get(normalizedEmail) || 0;
  const remainingMs = resetAllowedAt - Date.now();
  if (remainingMs <= 0) {
    passwordResetCooldowns.delete(normalizedEmail);
    return 0;
  }
  return remainingMs;
}

function startPasswordResetCooldown(email: string): void {
  passwordResetCooldowns.set(email.toLowerCase().trim(), Date.now() + RESET_PASSWORD_COOLDOWN_MS);
}

function createPasswordResetLink(email: string): string {
  const token = crypto.randomBytes(24).toString('hex');
  if (!PASSWORD_RESET_BASE_URL) {
    throw new Error('PASSWORD_RESET_BASE_URL is not configured.');
  }
  return `${PASSWORD_RESET_BASE_URL.replace(/\/?$/, '')}?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;
}

function escapeHtml(value: unknown): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_PORT?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim() &&
    (process.env.APP_EMAIL_FROM?.trim() || process.env.SMTP_FROM_EMAIL?.trim())
  );
}

function createSmtpTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

function getAppMailFrom() {
  const fromName = process.env.SMTP_FROM_NAME || BRANDING.organizationNameAr;
  const fromEmail = process.env.APP_EMAIL_FROM || process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || '';
  return `"${fromName}" <${fromEmail}>`;
}

function getLogoAttachment() {
  return fs.existsSync(BRANDING.logoPath)
    ? [{ filename: 'logo-main.png', path: BRANDING.logoPath, cid: BRANDING.emailLogoCid }]
    : [];
}

function buildPasswordResetEmailContent(payload: { resetLink: string; programName?: string }) {
  const programName = String(payload.programName || BRANDING.organizationNameAr);
  const resetLink = String(payload.resetLink || '');
  const supportEmail = process.env.APP_EMAIL_FROM || process.env.SMTP_FROM_EMAIL || 'wamaidallahpaq.systm@gmail.com';

  const html = `
    <div dir="rtl" style="margin:0;padding:0;background:${BRANDING.colors.lightBackground};font-family:Arial,Tahoma,sans-serif;color:${BRANDING.colors.textDark};">
      <div style="display:none;max-height:0;overflow:hidden;color:#f6f1e7;">طلب إعادة تعيين كلمة المرور - ${escapeHtml(programName)}</div>
      <div style="max-width:680px;margin:0 auto;padding:24px 12px;">
        <div style="background:${BRANDING.colors.primaryGreen};border-radius:26px 26px 0 0;padding:28px 22px;text-align:center;">
          <img src="cid:${BRANDING.emailLogoCid}" alt="${BRANDING.organizationNameAr}" width="86" height="86" style="width:86px;height:86px;object-fit:contain;display:block;margin:0 auto 12px;border-radius:22px;background:#ffffff;padding:6px;" />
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

function buildWelcomeEmailContent(payload: { personName?: string; jobTitle?: string; role?: string; accountType?: string; permissions?: unknown[]; entitlementAmount?: number | string; passwordResetLink?: string; linkedExistingUser?: boolean; existingUserActivation?: boolean; programName?: string }) {
  const programName = String(payload.programName || BRANDING.organizationNameAr);
  const personName = String(payload.personName || '');
  const jobTitle = String(payload.jobTitle || payload.role || 'فرد إداري');
  const accountType = String(payload.accountType || 'حساب إداري');
  const linkedExistingUser = payload.linkedExistingUser === true;
  const existingUserActivation = payload.existingUserActivation === true;
  const permissions = Array.isArray(payload.permissions) ? payload.permissions.filter(Boolean).map(String) : [];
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

  const permissionsHtml = permissions.length
    ? permissions.map((permission: string) => `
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
          <img src="cid:${BRANDING.emailLogoCid}" alt="${BRANDING.organizationNameAr}" width="82" height="82" style="width:82px;height:82px;object-fit:contain;display:block;margin:0 auto 14px;border-radius:22px;background:#ffffff;padding:6px;border:4px solid rgba(255,255,255,0.35);" />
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
    permissions.length ? `الصلاحيات: ${permissions.join(', ')}` : 'لا توجد صلاحيات إضافية مخصصة حالياً.',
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

function buildBoardNoticeEmailContent(payload: { subject: string; title: string; body: string; programName?: string; actionUrl?: string }) {
  const programName = String(payload.programName || BRANDING.organizationNameAr);
  const actionUrl = String(payload.actionUrl || '');
  const html = `
    <div dir="rtl" style="margin:0;padding:0;background:${BRANDING.colors.lightBackground};font-family:Arial,Tahoma,sans-serif;color:${BRANDING.colors.textDark};">
      <div style="max-width:680px;margin:0 auto;padding:24px 12px;">
        <div style="background:${BRANDING.colors.primaryGreen};border-radius:26px 26px 0 0;padding:26px 22px;text-align:center;">
          <img src="cid:${BRANDING.emailLogoCid}" alt="${BRANDING.organizationNameAr}" width="78" height="78" style="width:78px;height:78px;object-fit:contain;display:block;margin:0 auto 12px;border-radius:20px;background:#ffffff;padding:6px;" />
          <h1 style="margin:0;color:#fff8e1;font-size:23px;line-height:1.4;font-weight:900;">${escapeHtml(programName)}</h1>
        </div>
        <div style="background:#ffffff;border:1px solid #eadfca;border-top:0;border-radius:0 0 26px 26px;padding:28px;">
          <p style="margin:0 0 8px;color:#8a6a16;font-size:13px;font-weight:900;">إشعار مجلس الإدارة</p>
          <h2 style="margin:0 0 14px;color:#12372a;font-size:22px;line-height:1.5;font-weight:900;">${escapeHtml(payload.title)}</h2>
          <div style="color:#365a48;font-size:15px;line-height:1.9;font-weight:700;white-space:pre-wrap;">${escapeHtml(payload.body)}</div>
          ${actionUrl ? `<div style="padding-top:20px;text-align:center;"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#0F6A35;color:#ffffff;text-decoration:none;border-radius:16px;padding:13px 24px;font-size:14px;font-weight:900;">فتح الإجراء داخل النظام</a></div>` : ''}
          <div style="margin-top:24px;padding-top:18px;border-top:1px solid #f1ead8;color:#64748b;font-size:12px;line-height:1.8;text-align:center;">هذه رسالة آلية صادرة من نظام ${escapeHtml(programName)}.<br/><strong style="color:${BRANDING.colors.gold};">${BRANDING.taglineAr}</strong></div>
        </div>
      </div>
    </div>
  `;
  const text = [`${payload.subject} - ${programName}`, payload.title, payload.body, actionUrl].filter(Boolean).join('\n');
  return { subject: `${payload.subject} - ${programName}`, html, text };
}

function deriveEgyptianNationalIdData(nationalId: string) {
  if (!/^[0-9]{14}$/.test(nationalId)) return {};
  const century = nationalId[0] === '3' ? 2000 : 1900;
  const year = century + Number(nationalId.slice(1, 3));
  const month = Number(nationalId.slice(3, 5));
  const day = Number(nationalId.slice(5, 7));
  const genderCode = Number(nationalId[12]);
  const birthDate = month >= 1 && month <= 12 && day >= 1 && day <= 31
    ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : '';
  const age = birthDate ? Math.max(0, new Date().getFullYear() - year) : 0;
  return {
    birthDate,
    age,
    gender: genderCode % 2 === 0 ? 'أنثى' : 'ذكر'
  };
}

app.post('/api/admin/users', requireApiAuth, async (req, res) => {
  return res.status(410).json({
    error: 'Legacy user provisioning is disabled. Use the secured administrative API.'
  });
});

app.post('/api/admin/send-welcome-email', requireApiAuth, async (req, res) => {
  try {
    const {
      email,
      personName,
      jobTitle,
      role,
      accountType,
      permissions = [],
      entitlementAmount = 0,
      passwordResetLink = '',
      linkedExistingUser = false,
      existingUserActivation = false,
      programName = BRANDING.organizationNameAr
    } = req.body || {};

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Email is required.' });
    }
    if (!personName || typeof personName !== 'string') {
      return res.status(400).json({ error: 'Person name is required.' });
    }
    if (!isSmtpConfigured()) {
      return res.status(200).json({ sent: false, preview: true, message: SMTP_NOT_CONFIGURED_AR });
    }

    const content = buildWelcomeEmailContent({
      personName,
      jobTitle,
      role,
      accountType,
      permissions,
      entitlementAmount,
      passwordResetLink,
      linkedExistingUser,
      existingUserActivation,
      programName
    });

    await createSmtpTransporter().sendMail({
      from: getAppMailFrom(),
      to: String(email).toLowerCase().trim(),
      subject: content.subject,
      text: content.text,
      html: content.html,
      attachments: getLogoAttachment()
    });

    res.status(200).json({ sent: true });
  } catch (error: unknown) {
    console.error('Welcome email send failed:', error);
    res.status(500).json({ error: 'Failed to send welcome email.' });
  }
});

app.post('/api/admin/check-national-id', requireApiAuth, async (req, res) => {
  try {
    const nationalId = String(req.body?.nationalId || '').replace(/\D/g, '');
    if (!/^[0-9]{14}$/.test(nationalId)) {
      return res.status(400).json({ error: 'Invalid national ID.' });
    }
    return res.status(200).json({ exists: false, message: 'Firebase removed; national ID lookup is disabled.' });
  } catch (error: unknown) {
    console.error('Cross-program national ID check failed:', error);
    res.status(500).json({ error: 'Failed to check national ID.' });
  }
});

app.post('/api/admin/send-board-notice-email', requireApiAuth, async (req, res) => {
  try {
    const { to, subject, title, body, programName = BRANDING.organizationNameAr, actionUrl = '' } = req.body || {};
    if (!to || typeof to !== 'string') return res.status(400).json({ error: 'Recipient email is required.' });
    if (!subject || !title || !body) return res.status(400).json({ error: 'Subject, title and body are required.' });
    if (!isSmtpConfigured()) {
      return res.status(200).json({ sent: false, preview: true, message: SMTP_NOT_CONFIGURED_AR });
    }
    const content = buildBoardNoticeEmailContent({ subject, title, body, programName, actionUrl });
    await createSmtpTransporter().sendMail({
      from: getAppMailFrom(),
      to: String(to).toLowerCase().trim(),
      subject: content.subject,
      text: content.text,
      html: content.html,
      attachments: getLogoAttachment()
    });
    res.status(200).json({ sent: true });
  } catch (error: unknown) {
    console.error('Board notice email send failed:', error);
    res.status(500).json({ error: 'Failed to send board notice email.' });
  }
});

app.post('/api/auth/password-reset', async (req, res) => {
  try {
    const { email, programName = BRANDING.organizationNameAr } = req.body || {};
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Email is required.' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Invalid email format.' });
    }

    const rateLimitKey = `password-reset:${normalizedEmail}:${req.ip}`;
    if (!checkRateLimit(rateLimitKey)) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
    }

    if (!isSmtpConfigured()) {
      return res.status(503).json({ sent: false, message: SMTP_NOT_CONFIGURED_AR });
    }
    if (!PASSWORD_RESET_BASE_URL) {
      return res.status(503).json({ error: 'Password reset flow is disabled because PASSWORD_RESET_BASE_URL is not configured.' });
    }

    const resetLink = createPasswordResetLink(normalizedEmail);
    const content = buildPasswordResetEmailContent({ resetLink, programName: String(programName || BRANDING.organizationNameAr) });
    await createSmtpTransporter().sendMail({
      from: getAppMailFrom(),
      to: normalizedEmail,
      subject: content.subject,
      text: content.text,
      html: content.html,
      attachments: getLogoAttachment()
    });
    res.status(200).json({ sent: true });
  } catch (error: unknown) {
    console.error('Password reset email send failed:', getErrorMessage(error, 'Unknown error'));
    res.status(500).json({ error: 'Failed to send password reset email.' });
  }
});

app.post('/api/ocr', requireApiAuth, async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body;
    const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

    if (!process.env.GEMINI_API_KEY?.trim()) {
      return res.status(503).json({ error: 'خدمة OCR غير مفعلة حالياً. يلزم ضبط GEMINI_API_KEY على الخادم.' });
    }

    if (typeof imageBase64 !== 'string' || !imageBase64) {
      return res.status(400).json({ error: 'Image base64 is required' });
    }

    const resolvedMimeType = String(mimeType || imageBase64.match(/^data:(.*?);base64,/)?.[1] || 'image/jpeg');
    if (!allowedMimeTypes.has(resolvedMimeType)) {
      return res.status(415).json({ error: 'Unsupported image type. Use JPEG, PNG, or WebP.' });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(cleanBase64) || cleanBase64.length < 100) {
      return res.status(400).json({ error: 'Invalid OCR image payload.' });
    }
    if (cleanBase64.length > MAX_OCR_BASE64_CHARS) {
      return res.status(413).json({ error: 'OCR image payload is too large.' });
    }

    const response = await ai.models.generateContent({
      model: OCR_MODEL,
      contents: [
        {
          inlineData: {
            mimeType: resolvedMimeType,
            data: cleanBase64
          }
        },
        "ملف الصورة المرفق هو لبطاقة الرقم القومي (بطاقة الهوية الشخصية). قم بقراءة واستخراج البيانات المكتوبة عليها بدقة بالغة باللغة العربية. استنتج تاريخ الميلاد والسن والنوع من الرقم القومي إذا لم يكن واضحاً مباشرة بالصورة. أرجع النتيجة بصيغة JSON متوافقة تماماً مع هذا الهيكل وبدون أي شروحات خارجية أو كود ماركداون:\n{\n  \"fullName\": \"الاسم بالكامل كما هو مكتوب في البطاقة\",\n  \"nationalId\": \"الرقم القومي المكون من 14 رقم بالكامل بدون مسافات، فقط أرقام إنجليزية\",\n  \"birthDate\": \"تاريخ الميلاد بصيغة YYYY-MM-DD\",\n  \"age\": الرقم التقريبي للسن حالياً، عدد صحيح,\n  \"gender\": \"ذكر\" أو \"أنثى\",\n  \"address\": \"العنوان المكتوب في البطاقة بالتفصيل إن وجد\"\n}"
      ],
      config: {
        responseMimeType: 'application/json'
      }
    });

    let resultText = response.text || '{}';
    if (resultText.includes('```json')) {
      resultText = resultText.substring(resultText.indexOf('```json') + 7);
      resultText = resultText.substring(0, resultText.lastIndexOf('```'));
    } else if (resultText.includes('```')) {
      resultText = resultText.substring(resultText.indexOf('```') + 3);
      resultText = resultText.substring(0, resultText.lastIndexOf('```'));
    }

    let data: Record<string, unknown>;
    try {
      data = parseJsonRecord(resultText.trim());
    } catch (parseError) {
      console.error('OCR JSON parse error:', parseError, { resultText });
      return res.status(502).json({ error: 'تعذر قراءة استجابة OCR من الخادم. يرجى المحاولة بصورة أوضح.' });
    }

    const nationalId = String(data?.nationalId || '').replace(/\D/g, '');
    const fullName = String(data?.fullName || '').trim();
    if (!fullName || !/^[0-9]{14}$/.test(nationalId)) {
      return res.status(422).json({ error: 'تعذر استخراج اسم ورقم قومي صالحين من الصورة. يرجى استخدام صورة أوضح أو الإدخال اليدوي.' });
    }

    const derived = deriveEgyptianNationalIdData(nationalId);
    res.json({
      fullName,
      nationalId,
      birthDate: String(data.birthDate || derived.birthDate || ''),
      age: Number(data.age) || derived.age || 0,
      gender: data.gender === 'أنثى' ? 'أنثى' : derived.gender || 'ذكر',
      address: String(data.address || '').trim()
    });
  } catch (error: unknown) {
    console.error('OCR API error in server:', error);
    const message = getErrorMessage(error, '');
    if (/API key|GEMINI_API_KEY|permission|quota|model|not found|not supported/i.test(message)) {
      return res.status(502).json({ error: 'تعذر تشغيل خدمة OCR على الخادم. تحقق من GEMINI_API_KEY واسم نموذج Gemini.' });
    }
    res.status(500).json({ error: 'تعذر استخراج بيانات البطاقة. يرجى المحاولة بصورة أوضح أو الإدخال اليدوي.' });
  }
});

app.post('/api/ai-analyze', requireApiAuth, async (req, res) => {
  try {
    const caseData = req.body;
    if (!caseData || typeof caseData.fullName !== 'string' || typeof caseData.nationalId !== 'string') {
      return res.status(400).json({ error: 'FullName and NationalID are required for analysis.' });
    }
    if (!/^[0-9]{14}$/.test(caseData.nationalId)) {
      return res.status(400).json({ error: 'NationalID must be exactly 14 digits.' });
    }
    const totalTextSize = JSON.stringify(caseData).length;
    if (totalTextSize > MAX_AI_TEXT_CHARS) {
      return res.status(413).json({ error: 'AI analysis payload is too large.' });
    }

    const prompt = `
أنت خبير ومستشار حوكمة وضابط جودة ذكي يعمل لصالح منصة "${BRANDING.organizationNameAr}" لإدارة أعمال التنمية المستدامة والتكافل الاجتماعي بجمهورية مصر العربية.
مهمتك هي إجراء تحليل تدقيق استراتيجي وتقييم اجتماعي متكامل (Social Case Intelligence Audit) للحالة المذكورة تالياً:

اسم المستفيد: ${caseData.fullName}
الرقم القومي: ${caseData.nationalId}
المنطقة/القرية: ${caseData.village || 'غير محددة'} ${caseData.province || ''}
عدد أفراد الأسرة: ${caseData.familyMembers || 1}
تقرير المشاهدة الميدانية ووصف الحالة: ${caseData.caseDescription || ''}
المنسق الميداني: ${caseData.registeredBy || 'باحث المنصة'}

بناءً على المعطيات السابقة، قم بتقييم هذه الحالة وإعطاء استنتاجات واقعية ودقيقة.
التحقق من صحة الرقم القومي المصري (طوله 14 رقماً، يبدأ بـ 2 أو 3، ويتوافق مع تاريخ الميلاد المذكور):
- حدد مستوى الفقر الملائم لهذه المعاملة.
- وفر تقييماً كاملاً لنسبة درجة الاحتياج (من 0 إلى 100).
- اقترح قيمة المساعدة المالية الملائمة ج.م شهرياً أو عاجلة بناءً على حجم الأسرة والظروف.
- اختر محور التنمية الفعال الأنسب لهذه المعاملة.
- قيم خطر الازدواجية والتلاعب في البيانات أو تضارب التقارير.
- قدم ملخصاً تنفيذياً بليغاً للحالة الميدانية واذكر توصيات تدبيرية كقائمة نقاط لمدير المؤسسة.

قم بإرجاع النتيجة بصيغة JSON نظيفة وصحيحة تماماً ومطابقة للهيكل التالي وبدون أي كود ماركداون أو مقدمات أو شروحات إضافية:
{
  "povertyCategory": "فقر حرج للغاية" أو "عالية الاحتياج" أو "متوسطة الاحتياج" أو "مستقر مؤقتاً",
  "needScore": 92,
  "recommendedAidValue": 3500,
  "suggestedAidAxis": "الغذاء والكساء" أو "الصحة والعلاج" أو "ترميم السكن" أو "المساعدات الدورية للايتام" أو "التمكين الاقتصادي" أو "التعليم والتعليم المهني",
  "duplicateRisk": "منخفض" أو "متوسط" أو "مرتفع جداً (اشتباه تكرار)",
  "fraudRiskLevel": "آمن تماماً" أو "تحذير (تضارب بالمستندات)" أو "خطر مرتفع جداً",
  "caseSummary": "اكتب هنا ملخصاً بليغاً باللغة العربية بأسلوب مهني...",
  "documentMismatchAlert": "اكتب أي تنبيه أو تنويه بخصوص الرقم القومي أو البيانات المتضاربة إن وجدت، وإلا اتركه فارغاً",
  "recommendations": [
    "التوصية الأولى مثلاً: سداد ديون معيشية عاجلة بقيمة...",
    "التوصية الثانية مثلاً: ربط الأسرة بكفالة غذائية دورية",
    "التوصية الثالثة..."
  ]
}
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json'
      }
    });

    const resultText = response.text || '{}';
    const data = parseJsonRecord(resultText);
    res.json(data);
  } catch (error: unknown) {
    console.error('AI Analysis API error:', error);
    res.status(500).json({ error: getErrorMessage(error, 'Failed to analyze social case using AI') });
  }
});

// server/routes/ carries a full API surface — admin, auth, requests, finance
// and ai — but it was never mounted, so every route in it answered 404. That
// is why approving a user or saving authorisation changes did nothing: the
// client called PATCH /api/admin/users/:uid/authorization, which exists in
// adminRouter and nowhere else.
//
// Mounted after the inline handlers above so those keep their current
// behaviour and this only fills in what was previously unreachable.
app.use('/api', apiRouter);

/**
 * Serves the built SPA alongside the API. A serverless host does this itself
 * from the CDN, so it is only wired up for a long-running process.
 */
function serveStaticSpa() {
  const distPath = path.join(process.cwd(), 'dist');
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  serveStaticSpa();

  app.listen(PORT, '0.0.0.0', () => {
    console.info(`Server running on http://0.0.0.0:${PORT}`);
  });
}

// On a serverless platform the module is imported to obtain a handler, and
// binding a port there either throws or leaks. VERCEL is set by Vercel itself;
// SERVERLESS=1 covers any other host. Everything else — local dev via tsx, and
// the PM2/Hostinger deployment that runs dist/server.cjs — keeps listening
// exactly as before.
const isServerless = Boolean(process.env.VERCEL || process.env.SERVERLESS);
if (!isServerless) {
  startServer();
}

export { app };
export default app;
