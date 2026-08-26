import fs from 'fs';
import path from 'path';

let cachedAppGuide: string | null = null;

const FALLBACK_GUIDE = `
# دليل التشغيل — مؤسسة جمال الخير
- سقف الاعتماد المباشر: 120,000 ج.م (المدير التنفيذي للمبالغ الأعلى).
- تسجيل المستفيدين من: إدارة المستفيدين.
- طلبات المساعدة: طلبات المساعدة ← ربط بمستفيد ومحور.
- المساعد الإداري: القائمة ← الإدارة ← المساعد الإداري.
`.trim();

/** Load app_guide.md once per process (prepended to system instruction). */
export function loadAppGuideMarkdown(): string {
  if (cachedAppGuide) return cachedAppGuide;

  const candidates = [
    path.join(process.cwd(), 'shared', 'ai-admin', 'app_guide.md'),
    path.join(process.cwd(), '..', 'shared', 'ai-admin', 'app_guide.md')
  ];

  for (const guidePath of candidates) {
    try {
      if (fs.existsSync(guidePath)) {
        cachedAppGuide = fs.readFileSync(guidePath, 'utf8').trim();
        return cachedAppGuide;
      }
    } catch {
      // try next candidate
    }
  }

  cachedAppGuide = FALLBACK_GUIDE;
  return cachedAppGuide;
}

/** Test-only: reset module cache. */
export function resetAppGuideCacheForTests(): void {
  cachedAppGuide = null;
}
