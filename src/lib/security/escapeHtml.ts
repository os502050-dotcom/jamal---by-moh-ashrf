/**
 * Escapes a value for safe interpolation into an HTML string. Required
 * everywhere print output is built via template literals + document.write
 * (BatchPrintModal, PrintOptionsModal, BeneficiariesList/RequestsList print
 * handlers) — those popups share the app's origin and session, so an
 * unescaped beneficiary/request field (name, notes, address) containing
 * `<img src=x onerror=...>` would execute with full access to the app.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
