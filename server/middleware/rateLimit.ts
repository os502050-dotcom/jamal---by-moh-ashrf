import type { NextFunction, Request, Response } from 'express';
import {
  AI_RATE_LIMIT_MAX_REQUESTS,
  AI_ADMIN_RATE_LIMIT_MAX_REQUESTS,
  OCR_RATE_LIMIT_MAX_REQUESTS,
  PASSWORD_RESET_BASE_URL,
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS
} from '../config/constants';
import type { AuthenticatedRequest } from './auth';

const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests = RATE_LIMIT_MAX_REQUESTS,
  windowMs = RATE_LIMIT_WINDOW_MS
): boolean {
  const now = Date.now();
  const current = rateLimitBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) {
    return false;
  }
  current.count += 1;
  return true;
}

export function rateLimitMiddleware(options: {
  keyPrefix: string;
  maxRequests: number;
  windowMs?: number;
  message?: string;
}) {
  const windowMs = options.windowMs ?? RATE_LIMIT_WINDOW_MS;
  const message = options.message ?? 'Rate limit exceeded. Please retry shortly.';
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as AuthenticatedRequest).user;
    const subject = user?.uid || req.ip || 'anonymous';
    const key = `${options.keyPrefix}:${subject}:${req.ip}`;
    if (!checkRateLimit(key, options.maxRequests, windowMs)) {
      return res.status(429).json({ error: message, code: 'RATE_LIMIT_EXCEEDED' });
    }
    next();
  };
}

export const ocrRateLimit = rateLimitMiddleware({
  keyPrefix: 'ocr',
  maxRequests: OCR_RATE_LIMIT_MAX_REQUESTS,
  message: 'OCR rate limit exceeded. Please wait before scanning another ID card.'
});

export const aiAnalyzeRateLimit = rateLimitMiddleware({
  keyPrefix: 'ai-analyze',
  maxRequests: AI_RATE_LIMIT_MAX_REQUESTS,
  message: 'AI analysis rate limit exceeded. Please wait before submitting another case.'
});

export const aiAdminQueryRateLimit = rateLimitMiddleware({
  keyPrefix: 'ai-admin-query',
  maxRequests: AI_ADMIN_RATE_LIMIT_MAX_REQUESTS,
  message: 'AI assistant rate limit exceeded. Please wait before asking another question.'
});

export { PASSWORD_RESET_BASE_URL };
