const REQUIRED_VITE_VARS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_DATABASE_ID',
] as const;

export type ClientEnvValidation = {
  ok: boolean;
  missing: string[];
  message: string | null;
};

/** Validate Vite client env before Firebase initializes (avoids blank production screen). */
export function validateClientEnv(): ClientEnvValidation {
  const missing = REQUIRED_VITE_VARS.filter((name) => {
    const value = import.meta.env[name];
    return typeof value !== 'string' || !value.trim();
  });

  if (missing.length === 0) {
    return { ok: true, missing: [], message: null };
  }

  const listed = missing.join('، ');
  return {
    ok: false,
    missing: [...missing],
    message:
      `إعدادات Firebase غير مكتملة في نسخة الإنتاج.\n` +
      `المتغيرات الناقصة: ${listed}.\n\n` +
      `السبب الشائع: تم نشر dist/ بدون تشغيل npm run build مع ملف .env.production.\n` +
      `الحل: أنشئ .env.production من .env.example، ثم نفّذ:\n` +
      `NODE_ENV=production && npm run build && firebase deploy --only hosting`,
  };
}
