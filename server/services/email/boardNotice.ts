import { BRANDING } from '../../config/branding';
import { escapeHtml } from './htmlUtils';

export function buildBoardNoticeEmailContent(payload: { subject: string; title: string; body: string; programName?: string; actionUrl?: string }) {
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


