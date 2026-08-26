import { PRIMARY_ORGANIZATION_ID } from '../../config/constants';
import { BRANDING } from '../../config/branding';
import { getAdminAuth, getAdminDb } from '../firebaseAdmin';

const CONTACT_EMAIL_CACHE_TTL_MS = 60_000;

type CachedContactEmail = {
  email: string;
  expiresAt: number;
};

const contactEmailCache = new Map<string, CachedContactEmail>();

const PLACEHOLDER_CONTACT_EMAILS = new Set([
  'contact@example.com',
  '[أدخل العنوان هنا]',
  '[أدخل رقم الهاتف]'
]);

function normalizeContactEmail(value: unknown): string {
  const email = String(value || '').trim();
  if (!email || !email.includes('@')) return '';
  if (PLACEHOLDER_CONTACT_EMAILS.has(email)) return '';
  return email;
}

export function resolveEnvFromEmail(): string {
  return (
    process.env.APP_EMAIL_FROM?.trim() ||
    process.env.SMTP_FROM_EMAIL?.trim() ||
    process.env.SMTP_USER?.trim() ||
    ''
  );
}

export async function loadOrganizationContactEmail(organizationId?: string): Promise<string> {
  const orgId = String(organizationId || '').trim();
  if (!orgId) return '';

  const cached = contactEmailCache.get(orgId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.email;
  }

  try {
    const snapshot = await getAdminDb().doc(`organizations/${orgId}/settings/contactInfo`).get();
    const email = normalizeContactEmail(snapshot.data()?.email);
    contactEmailCache.set(orgId, {
      email,
      expiresAt: Date.now() + CONTACT_EMAIL_CACHE_TTL_MS
    });
    return email;
  } catch (error) {
    console.warn(`Failed to load contact email for organization ${orgId}:`, error);
    return '';
  }
}

export async function resolveOfficialSenderEmail(organizationId?: string): Promise<string> {
  const contactEmail = await loadOrganizationContactEmail(organizationId);
  if (contactEmail) return contactEmail;
  return resolveEnvFromEmail();
}

export async function resolveOrganizationIdForEmail(email: string): Promise<string> {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) return PRIMARY_ORGANIZATION_ID;

  try {
    const authUser = await getAdminAuth().getUserByEmail(normalizedEmail);
    const claimOrgId = String(authUser.customClaims?.organizationId || '').trim();
    if (claimOrgId) return claimOrgId;
  } catch {
    // User may not exist; continue with Firestore lookup.
  }

  try {
    const snapshot = await getAdminDb()
      .collection('users')
      .where('email', '==', normalizedEmail)
      .limit(1)
      .get();
    if (!snapshot.empty) {
      const orgId = String(snapshot.docs[0].get('organizationId') || '').trim();
      if (orgId) return orgId;
    }
  } catch (error) {
    console.warn('Failed to resolve organization for email sender:', error);
  }

  return PRIMARY_ORGANIZATION_ID;
}

export type MailSenderResolution = {
  from: string;
  replyTo?: string;
  fromEmail: string;
};

function formatMailFrom(fromName: string, fromEmail: string): string {
  return `"${fromName}" <${fromEmail}>`;
}

/**
 * Resolves the official outbound sender for an organization.
 * ContactManager email takes priority; env vars are fallback only.
 * When the official email differs from SMTP_USER, reply-to carries the official address.
 */
export async function resolveMailSender(options?: {
  organizationId?: string;
  fromName?: string;
  fromEmail?: string;
}): Promise<MailSenderResolution> {
  const fromName = options?.fromName?.trim() || process.env.SMTP_FROM_NAME || BRANDING.organizationNameAr;
  const officialEmail =
    normalizeContactEmail(options?.fromEmail) ||
    (await resolveOfficialSenderEmail(options?.organizationId));

  const smtpUser = process.env.SMTP_USER?.trim() || '';
  if (!officialEmail) {
    const fallbackEmail = smtpUser || resolveEnvFromEmail();
    return {
      from: formatMailFrom(fromName, fallbackEmail),
      fromEmail: fallbackEmail
    };
  }

  const smtpUserLower = smtpUser.toLowerCase();
  if (smtpUser && officialEmail.toLowerCase() !== smtpUserLower) {
    return {
      from: formatMailFrom(fromName, smtpUser),
      replyTo: officialEmail,
      fromEmail: officialEmail
    };
  }

  return {
    from: formatMailFrom(fromName, officialEmail),
    fromEmail: officialEmail
  };
}

export async function getOfficialSupportEmail(organizationId?: string): Promise<string> {
  return resolveOfficialSenderEmail(organizationId);
}
