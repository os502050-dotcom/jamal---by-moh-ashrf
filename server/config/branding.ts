import path from 'path';
import { EMAIL_LOGO_CID } from '../../shared/email/branding';

export const BRANDING = {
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
  logos: {
    main: '/branding/logo-main.png'
  },
  emailLogoCid: EMAIL_LOGO_CID,
  /** Smaller PNG for CID inline embedding — large logo-main.png breaks Gmail inlining. */
  emailLogoPath: path.join(process.cwd(), 'public', 'branding', 'icons', 'icon-256.png'),
  logoPath: path.join(process.cwd(), 'public', 'branding', 'icons', 'icon-256.png')
} as const;

export function getEmailLogoSrcForSend() {
  return `cid:${BRANDING.emailLogoCid}`;
}

export function resolvePublicLogoUrl(baseUrl: string) {
  const normalizedBase = baseUrl.trim().replace(/\/$/, '');
  return `${normalizedBase}${BRANDING.logos.main}`;
}
