import type { NextFunction, Request, Response } from 'express';
import { getFirebaseAdminInitResult, isFirebaseAdminReady } from '../services/firebaseAdmin';

export function requireFirebaseAdmin(req: Request, res: Response, next: NextFunction): void {
  if (isFirebaseAdminReady()) {
    next();
    return;
  }

  const initResult = getFirebaseAdminInitResult();
  if (initResult.status !== 'unavailable') {
    next();
    return;
  }

  res.status(503).json({
    error: initResult.message,
    code: 'FIREBASE_ADMIN_UNAVAILABLE',
    messageAr: initResult.messageAr,
    reason: initResult.reason,
    configuredPath: initResult.configuredPath,
    setupStepsAr: initResult.setupStepsAr,
    path: req.originalUrl,
    method: req.method
  });
}
