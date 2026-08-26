import { Router } from 'express';
import { passwordResetBodySchema, type PasswordResetBody } from '../../shared/api-types';
import { BRANDING } from '../config/branding';
import { PASSWORD_RESET_BASE_URL } from '../config/constants';
import { getErrorMessage } from '../config/env';
import { checkRateLimit } from '../middleware/rateLimit';
import { validateBody, type ValidatedRequest } from '../middleware/validateRequest';
import {
  buildPasswordResetEmailContent,
  createSmtpTransporter,
  getEmailTemplatesForApi,
  isSmtpConfigured,
  resolveEmailTemplatesConfig,
  resolveMailSender,
  resolveOrganizationIdForEmail,
  sendBrandedMail
} from '../services/email';
import { getAdminAuth } from '../services/firebaseAdmin';

export const authRouter = Router();

const PASSWORD_RESET_SUCCESS_AR =
  'إذا كان البريد مسجلاً في النظام، ستصلك رسالة لإعادة تعيين كلمة المرور خلال دقائق.';

authRouter.post('/password-reset', validateBody(passwordResetBodySchema), async (req, res) => {
  try {
    const { email, programName = BRANDING.organizationNameAr } = (req as ValidatedRequest<PasswordResetBody>).validatedBody!;

    const rateLimitKey = `password-reset:${email}:${req.ip}`;
    if (!checkRateLimit(rateLimitKey)) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
    }

    if (!isSmtpConfigured() || !PASSWORD_RESET_BASE_URL) {
      console.warn('Password reset requested but SMTP or PASSWORD_RESET_BASE_URL is not configured.');
      return res.status(200).json({ sent: true, messageAr: PASSWORD_RESET_SUCCESS_AR });
    }

    try {
      const organizationId = await resolveOrganizationIdForEmail(email);
      const resetLink = await getAdminAuth().generatePasswordResetLink(email, {
        url: PASSWORD_RESET_BASE_URL.replace(/\/?$/, '/'),
        handleCodeInApp: false
      });
      const storedTemplates = await resolveEmailTemplatesConfig();
      const templates = await getEmailTemplatesForApi(organizationId);
      const sender = await resolveMailSender({
        organizationId,
        fromName: storedTemplates.fromName || templates.fromName
      });
      const content = buildPasswordResetEmailContent(
        {
          resetLink,
          programName: programName || BRANDING.organizationNameAr,
          supportEmail: sender.fromEmail
        },
        storedTemplates
      );

      await sendBrandedMail(createSmtpTransporter(), {
        from: sender.from,
        ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
        to: email,
        subject: content.subject,
        text: content.text,
        html: content.html
      });
    } catch (error: unknown) {
      const code = String((error as { code?: string })?.code || '');
      if (code !== 'auth/user-not-found') {
        console.error('Password reset email send failed:', getErrorMessage(error, 'Unknown error'));
      }
    }

    return res.status(200).json({ sent: true, messageAr: PASSWORD_RESET_SUCCESS_AR });
  } catch (error: unknown) {
    console.error('Password reset handler failed:', getErrorMessage(error, 'Unknown error'));
    return res.status(200).json({ sent: true, messageAr: PASSWORD_RESET_SUCCESS_AR });
  }
});
