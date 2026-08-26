/** Shared email logo constants (client preview + server send). */
export const EMAIL_LOGO_CID = 'jamal-alkhair-logo';

/** Optimized logo for inline email embedding (~88KB vs ~1.2MB main logo). */
export const EMAIL_LOGO_PREVIEW_PATH = '/branding/icons/icon-256.png';

export function getEmailLogoCidSrc() {
  return `cid:${EMAIL_LOGO_CID}`;
}
