export const MAX_JSON_PAYLOAD = '10mb';
export const MAX_OCR_BASE64_CHARS = 9_500_000;
export const MAX_AI_TEXT_CHARS = 20_000;
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_REQUESTS = 12;
export const OCR_RATE_LIMIT_MAX_REQUESTS = 3;
export const AI_RATE_LIMIT_MAX_REQUESTS = 5;
export const AI_ADMIN_MODEL = process.env.GEMINI_ADMIN_MODEL || 'gemini-2.5-flash';
export const AI_ADMIN_MAX_TOOL_ROUNDS = 3;
export const AI_ADMIN_RATE_LIMIT_MAX_REQUESTS = 8;
export const PASSWORD_RESET_BASE_URL = process.env.PASSWORD_RESET_BASE_URL?.trim() || '';
export const SMTP_NOT_CONFIGURED_AR = 'إعدادات البريد الإلكتروني غير مفعلة بعد.';
/** Canonical Firestore org id for the primary Jamal Al-Khair program (ContactManager default scope). */
export const PRIMARY_ORGANIZATION_ID = 'jamal-khair-main';
export const OCR_MODEL = process.env.GEMINI_OCR_MODEL || 'gemini-2.5-flash';
