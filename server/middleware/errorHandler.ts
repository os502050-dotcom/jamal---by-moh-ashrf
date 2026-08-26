import type { NextFunction, Request, Response } from 'express';
import { getErrorMessage } from '../config/env';

export class ApiError extends Error {
  status: number;
  code: string;
  messageAr: string;
  details?: unknown;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    messageAr: string;
    details?: unknown;
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.messageAr = options.messageAr;
    this.details = options.details;
  }
}

type ErrorLike = Error & { status?: number; code?: string; messageAr?: string; details?: unknown; type?: string };

const ARABIC_BY_CODE: Record<string, string> = {
  NOT_FOUND: 'المسار المطلوب غير موجود على الخادم.',
  UNAUTHORIZED: 'يجب تسجيل الدخول باستخدام رمز Firebase صالح.',
  FORBIDDEN: 'ليس لديك صلاحية تنفيذ هذا الإجراء.',
  BAD_REQUEST: 'البيانات المرسلة غير صالحة أو ناقصة.',
  VALIDATION_ERROR: 'فشل التحقق من صحة البيانات المرسلة.',
  RATE_LIMITED: 'تم تجاوز حد الطلبات المسموح. يرجى المحاولة بعد قليل.',
  INTERNAL_ERROR: 'حدث خطأ داخلي غير متوقع. يرجى المحاولة لاحقاً أو التواصل مع الدعم.',
  SERVICE_UNAVAILABLE: 'الخدمة غير متاحة حالياً. يرجى المحاولة لاحقاً.'
};

function resolveStatus(error: ErrorLike): number {
  if (typeof error.status === 'number' && error.status >= 400 && error.status <= 599) {
    return error.status;
  }
  if (error instanceof SyntaxError && error.type === 'entity.parse.failed') {
    return 400;
  }
  return 500;
}

function resolveCode(error: ErrorLike, status: number): string {
  if (typeof error.code === 'string' && error.code.trim()) return error.code;
  if (status === 404) return 'NOT_FOUND';
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 400) return 'BAD_REQUEST';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 503) return 'SERVICE_UNAVAILABLE';
  return 'INTERNAL_ERROR';
}

function resolveMessageAr(error: ErrorLike, code: string, status: number): string {
  if (typeof error.messageAr === 'string' && error.messageAr.trim()) {
    return error.messageAr;
  }
  if (ARABIC_BY_CODE[code]) return ARABIC_BY_CODE[code];
  if (status === 403) return ARABIC_BY_CODE.FORBIDDEN;
  if (status === 401) return ARABIC_BY_CODE.UNAUTHORIZED;
  if (status === 404) return ARABIC_BY_CODE.NOT_FOUND;
  if (status >= 500) return ARABIC_BY_CODE.INTERNAL_ERROR;
  return 'تعذر إتمام الطلب. يرجى مراجعة البيانات والمحاولة مرة أخرى.';
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function apiNotFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
    messageAr: ARABIC_BY_CODE.NOT_FOUND,
    path: req.originalUrl,
    method: req.method
  });
}

export function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  const err = (error instanceof Error ? error : new Error(getErrorMessage(error, 'Unknown error'))) as ErrorLike;
  const status = resolveStatus(err);
  const code = resolveCode(err, status);
  const message = getErrorMessage(err, 'Unexpected server error.');
  const messageAr = resolveMessageAr(err, code, status);

  if (status >= 500) {
    console.error(`[API ${status}] ${req.method} ${req.originalUrl}`, err);
  } else {
    console.warn(`[API ${status}] ${req.method} ${req.originalUrl}: ${message}`);
  }

  const payload: Record<string, unknown> = {
    error: message,
    code,
    messageAr
  };

  if (process.env.NODE_ENV !== 'production' && err.details !== undefined) {
    payload.details = err.details;
  }

  res.status(status).json(payload);
}

export function registerProcessErrorHandlers(): void {
  process.on('unhandledRejection', (reason: unknown) => {
    console.error('[unhandledRejection]', reason);
  });

  process.on('uncaughtException', (error: Error) => {
    console.error('[uncaughtException]', error);
  });
}
