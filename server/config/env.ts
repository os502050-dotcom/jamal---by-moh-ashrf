import fs from 'fs';
import path from 'path';
import { applicationDefault, cert } from 'firebase-admin/app';

export const REQUIRED_FIREBASE_ADMIN_ENV_VARS = [
  'FIREBASE_PROJECT_ID',
  'FIREBASE_DATABASE_ID'
] as const;

export type FirebaseAdminStartupConfig = {
  projectId: string;
  databaseId: string;
  credential: ReturnType<typeof cert> | ReturnType<typeof applicationDefault>;
};

export type FirebaseAdminUnavailableReason =
  | 'missing_env'
  | 'placeholder_path'
  | 'missing_file'
  | 'invalid_file'
  | 'missing_cloud_credentials';

export type FirebaseAdminInitResult =
  | { status: 'ready'; config: FirebaseAdminStartupConfig }
  | {
      status: 'unavailable';
      reason: FirebaseAdminUnavailableReason;
      message: string;
      messageAr: string;
      setupStepsAr: string[];
      configuredPath?: string;
    };

export const FIREBASE_ADMIN_SETUP_STEPS_AR = [
  'افتح Firebase Console: https://console.firebase.google.com/',
  'اختر المشروع gen-lang-client-0227374523',
  '⚙️ Project settings → تبويب Service accounts → Firebase Admin SDK',
  'اضغط Generate new private key ثم Generate key لتنزيل ملف JSON',
  'أنشئ مجلداً محلياً: D:\\Jamal- Al-Khair\\.secrets\\',
  'انسخ الملف وسمّه: firebase-service-account.json',
  'في .env.production اضبط: FIREBASE_SERVICE_ACCOUNT_PATH=D:\\Jamal- Al-Khair\\.secrets\\firebase-service-account.json',
  'أعد التشغيل: npm run build && npm start'
] as const;

export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function readRequiredServerEnv(name: (typeof REQUIRED_FIREBASE_ADMIN_ENV_VARS)[number]): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`خطأ إقلاع الخادم: المتغير ${name} غير موجود في ملف الـ .env`);
  }
  return value;
}

export function isPlaceholderServiceAccountPath(value: string): boolean {
  const normalized = value.replace(/\\/g, '/').trim().toLowerCase();
  if (!normalized) return true;

  return (
    normalized.includes('your_firebase_service_account') ||
    normalized.includes('/path/to/') ||
    normalized.includes('path/to/your') ||
    normalized.includes('placeholder') ||
    normalized.endsWith('.json.example')
  );
}

function isManagedCloudCredentialEnvironment(): boolean {
  if (process.env.FIREBASE_USE_APPLICATION_DEFAULT === 'true') return true;
  if (process.env.K_SERVICE || process.env.GAE_ENV || process.env.CLOUD_RUN_JOB) return true;
  const googleApplicationCredentials = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  return Boolean(googleApplicationCredentials && fs.existsSync(path.resolve(googleApplicationCredentials)));
}

function readServiceAccountCredential(
  serviceAccountPath: string
): ReturnType<typeof cert> | { error: FirebaseAdminUnavailableReason; message: string; messageAr: string } {
  const resolvedPath = path.resolve(serviceAccountPath);

  if (!fs.existsSync(resolvedPath)) {
    return {
      error: 'missing_file',
      message: `Firebase service account file not found at ${resolvedPath}`,
      messageAr: `ملف الحساب الخدمي غير موجود في المسار المحدد (${resolvedPath})`
    };
  }

  try {
    const serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, 'utf8')) as Record<string, unknown>;
    return cert(serviceAccount);
  } catch (error) {
    return {
      error: 'invalid_file',
      message: `Unable to read Firebase service account file: ${getErrorMessage(error, 'Invalid file')}`,
      messageAr: `تعذر قراءة ملف الحساب الخدمي — ${getErrorMessage(error, 'ملف غير صالح')}`
    };
  }
}

function resolveFirebaseAdminCredential():
  | ReturnType<typeof cert>
  | ReturnType<typeof applicationDefault>
  | {
      error: FirebaseAdminUnavailableReason;
      message: string;
      messageAr: string;
      configuredPath?: string;
    } {
  // Serverless hosts (Vercel, Netlify, Cloudflare) have no writable place to put
  // a key file and no metadata server to fall back on, so the credential has to
  // arrive as an environment variable. Checked before the path so a platform
  // deployment wins over a stale local FIREBASE_SERVICE_ACCOUNT_PATH.
  const inlineServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (inlineServiceAccount) {
    try {
      // Accept both raw JSON and base64, since dashboards mangle multi-line values.
      const decoded = inlineServiceAccount.startsWith('{')
        ? inlineServiceAccount
        : Buffer.from(inlineServiceAccount, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded) as Record<string, unknown>;
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
        return {
          error: 'invalid_file',
          message: 'FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email or private_key.',
          messageAr: 'المتغير FIREBASE_SERVICE_ACCOUNT_JSON ينقصه project_id أو client_email أو private_key.'
        };
      }
      return cert(parsed as Parameters<typeof cert>[0]);
    } catch {
      return {
        error: 'invalid_file',
        message: 'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON (or valid base64-encoded JSON).',
        messageAr: 'المتغير FIREBASE_SERVICE_ACCOUNT_JSON ليس JSON صالحًا (ولا base64 لـ JSON صالح).'
      };
    }
  }

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();

  if (serviceAccountPath) {
    if (isPlaceholderServiceAccountPath(serviceAccountPath)) {
      return {
        error: 'placeholder_path',
        message: 'FIREBASE_SERVICE_ACCOUNT_PATH is still set to a placeholder value.',
        messageAr: 'المتغير FIREBASE_SERVICE_ACCOUNT_PATH ما زال يحمل قيمة نموذجية — يجب استبداله بمسار ملف JSON الحقيقي.',
        configuredPath: serviceAccountPath
      };
    }

    const credentialResult = readServiceAccountCredential(serviceAccountPath);
    if ('error' in credentialResult) {
      return { ...credentialResult, configuredPath: path.resolve(serviceAccountPath) };
    }
    return credentialResult;
  }

  if (isManagedCloudCredentialEnvironment()) {
    return applicationDefault();
  }

  return {
    error: 'missing_env',
    message:
      'FIREBASE_SERVICE_ACCOUNT_PATH is not configured and no cloud credential environment was detected.',
    messageAr:
      'لم يتم ضبط FIREBASE_SERVICE_ACCOUNT_PATH ولا بيئة اعتماد السحابة (GOOGLE_APPLICATION_CREDENTIALS أو FIREBASE_USE_APPLICATION_DEFAULT=true).'
  };
}

/** يحاول تهيئة Firebase Admin دون إيقاف الخادم — للوضع الثابت (static-only). */
export function resolveFirebaseAdminConfig(): FirebaseAdminInitResult {
  for (const envVar of REQUIRED_FIREBASE_ADMIN_ENV_VARS) {
    if (!process.env[envVar]?.trim()) {
      return {
        status: 'unavailable',
        reason: 'missing_env',
        message: `Missing required server env var: ${envVar}`,
        messageAr: `المتغير ${envVar} غير موجود في ملف الـ .env`,
        setupStepsAr: [...FIREBASE_ADMIN_SETUP_STEPS_AR]
      };
    }
  }

  const credentialResult = resolveFirebaseAdminCredential();
  if ('error' in credentialResult) {
    return {
      status: 'unavailable',
      reason: credentialResult.error,
      message: credentialResult.message,
      messageAr: credentialResult.messageAr,
      setupStepsAr: [...FIREBASE_ADMIN_SETUP_STEPS_AR],
      configuredPath: credentialResult.configuredPath
    };
  }

  return {
    status: 'ready',
    config: {
      projectId: readRequiredServerEnv('FIREBASE_PROJECT_ID'),
      databaseId: readRequiredServerEnv('FIREBASE_DATABASE_ID'),
      credential: credentialResult
    }
  };
}

/** يرفض الإقلاع فوراً — للسكربتات التي تتطلب Admin SDK حتماً. */
export function assertFirebaseAdminConfig(): FirebaseAdminStartupConfig {
  const result = resolveFirebaseAdminConfig();
  if (result.status === 'unavailable') {
    throw new Error(`خطأ إقلاع الخادم: ${result.messageAr}`);
  }
  return result.config;
}
