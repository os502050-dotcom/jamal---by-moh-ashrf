import '../config/loadEnv';
import type { App } from 'firebase-admin/app';
import { getApps as getAdminApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import type { Auth } from 'firebase-admin/auth';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { resolveFirebaseAdminConfig, type FirebaseAdminInitResult } from '../config/env';

export class FirebaseAdminUnavailableError extends Error {
  readonly initResult: FirebaseAdminInitResult;

  constructor(initResult: FirebaseAdminInitResult) {
    super(initResult.status === 'unavailable' ? initResult.message : 'Firebase Admin SDK is unavailable.');
    this.name = 'FirebaseAdminUnavailableError';
    this.initResult = initResult;
  }
}

const initResult = resolveFirebaseAdminConfig();

let adminApp: App | undefined;
let adminAuthInstance: Auth | undefined;
let adminDbInstance: Firestore | undefined;

if (initResult.status === 'ready') {
  adminApp = getAdminApps()[0] || initializeAdminApp({
    credential: initResult.config.credential,
    projectId: initResult.config.projectId
  });
  adminAuthInstance = getFirebaseAdminAuth(adminApp);
  adminDbInstance = getAdminFirestore(adminApp, initResult.config.databaseId);
} else {
  console.warn('[Firebase Admin] غير متاح — وضع static-only: الواجهة تعمل، مسارات /api/* ترجع 503.');
  console.warn(`[Firebase Admin] ${initResult.messageAr}`);
  if (initResult.configuredPath) {
    console.warn(`[Firebase Admin] المسار المُحدَّد: ${initResult.configuredPath}`);
  }
  console.warn('[Firebase Admin] خطوات الإعداد:');
  initResult.setupStepsAr.forEach((step, index) => {
    console.warn(`  ${index + 1}. ${step}`);
  });
}

export function getFirebaseAdminInitResult(): FirebaseAdminInitResult {
  return initResult;
}

export function isFirebaseAdminReady(): boolean {
  return initResult.status === 'ready';
}

export function getAdminApp(): App {
  if (!adminApp) {
    throw new FirebaseAdminUnavailableError(initResult);
  }
  return adminApp;
}

export function getAdminAuth(): Auth {
  if (!adminAuthInstance) {
    throw new FirebaseAdminUnavailableError(initResult);
  }
  return adminAuthInstance;
}

export function getAdminDb(): Firestore {
  if (!adminDbInstance) {
    throw new FirebaseAdminUnavailableError(initResult);
  }
  return adminDbInstance;
}

export { adminApp, adminAuthInstance as adminAuth, adminDbInstance as adminDb };
