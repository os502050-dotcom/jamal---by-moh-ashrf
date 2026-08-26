import { BRANDING, getEmailLogoSrcForSend } from '../../config/branding';
import { EMAIL_LOGO_CID } from '../../../shared/email/branding';

const PRIMARY_GREEN = BRANDING.colors.primaryGreen.replace('#', '').toLowerCase();

/** Matches logo img tags: placeholders, cid, branding paths, data URIs, preview URLs. */
const LOGO_IMG_PATTERN = new RegExp(
  `<img\\b[^>]*\\bsrc=["'](?:\\{\\{\\s*logoUrl\\s*\\}\\}|cid:${EMAIL_LOGO_CID.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|data:image/[^"']+|[^"']*(?:logo-main|logo-icon|logo-white|logo-login|logo-print|icon-256|/branding/)[^"']*)["'][^>]*>`,
  'gi'
);

const HEADER_DIV_PATTERN = new RegExp(
  `<div\\b[^>]*\\bbackground(?:-color)?\\s*:[^;"']*#?${PRIMARY_GREEN}[^>]*>`,
  'i'
);

function buildStandardLogoTag(logoSrc: string) {
  return `<img src="${logoSrc}" alt="${BRANDING.organizationNameAr}" width="82" height="82" style="width:82px;height:82px;object-fit:contain;display:block;margin:0 auto 14px;border-radius:22px;background:#ffffff;padding:6px;border:4px solid rgba(255,255,255,0.35);" />`;
}

/**
 * Ensures exactly one logo `<img>` inside the green header block with the send-time cid src.
 * Strips duplicate/orphan logo imgs (e.g. footer copies from stored templates).
 */
export function normalizeEmailLogoPlacement(html: string, logoSrc = getEmailLogoSrcForSend()): string {
  if (!html?.trim()) return html;

  const headerMatch = html.match(HEADER_DIV_PATTERN);
  if (!headerMatch) return html;

  const logoMatches = [...html.matchAll(LOGO_IMG_PATTERN)];
  const logoTag = logoMatches[0]?.[0]
    ? logoMatches[0][0].replace(/\bsrc=["'][^"']*["']/i, `src="${logoSrc}"`)
    : buildStandardLogoTag(logoSrc);

  let normalized = html.replace(LOGO_IMG_PATTERN, '');
  const headerOpenTag = headerMatch[0];
  const headerStart = normalized.indexOf(headerOpenTag);
  if (headerStart === -1) return html;

  const insertAt = headerStart + headerOpenTag.length;
  return `${normalized.slice(0, insertAt)}${logoTag}${normalized.slice(insertAt)}`;
}

export function normalizeEmailHtmlForSend(html: string, logoSrc = getEmailLogoSrcForSend()): string {
  return normalizeEmailLogoPlacement(html, logoSrc);
}

/** True when HTML references the inline logo cid (needs multipart/related attachment). */
export function emailHtmlUsesInlineLogo(html: string) {
  return html.includes(`cid:${EMAIL_LOGO_CID}`);
}
