import fs from 'fs';
import nodemailer from 'nodemailer';
import type { Attachment } from 'nodemailer/lib/mailer';
import { BRANDING } from '../../config/branding';
import { emailHtmlUsesInlineLogo } from './emailHtml';
import { resolveEnvFromEmail } from './officialSender';

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_PORT?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  );
}

export function createSmtpTransporter() {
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

export function getAppMailFrom(overrides?: { fromName?: string; fromEmail?: string }) {
  const fromName = overrides?.fromName?.trim() || process.env.SMTP_FROM_NAME || BRANDING.organizationNameAr;
  const fromEmail = overrides?.fromEmail?.trim() || resolveEnvFromEmail();
  return `"${fromName}" <${fromEmail}>`;
}

export function getLogoAttachment(): Attachment[] {
  if (!fs.existsSync(BRANDING.emailLogoPath)) return [];

  return [
    {
      filename: 'logo.png',
      path: BRANDING.emailLogoPath,
      cid: BRANDING.emailLogoCid,
      contentDisposition: 'inline',
      contentType: 'image/png'
    }
  ];
}

type BrandedMailOptions = nodemailer.SendMailOptions;

/** Sends mail with inline logo attachment only when HTML references the cid (multipart/related). */
export async function sendBrandedMail(
  transporter: nodemailer.Transporter,
  options: BrandedMailOptions
) {
  const html = typeof options.html === 'string' ? options.html : '';
  const extraAttachments = options.attachments || [];
  const inlineLogo = emailHtmlUsesInlineLogo(html) ? getLogoAttachment() : [];

  return transporter.sendMail({
    ...options,
    html,
    attachments: [...inlineLogo, ...extraAttachments]
  });
}
