import type { AiAdminChatTurn } from './types';
import { parseAidCasesDateRangeFromMessage } from './aidCaseDateRange';

export const AID_AXES = [
  'الدخل الثابت',
  'المشاريع الصغيرة',
  'الغارمين',
  'الغارمات',
  'العلاج',
  'الحالات الصحية',
  'دعم الزواج',
  'تهيئة المسكن'
] as const;

const SORT_OR_TABLE_STOP_WORDS =
  /^(و|ويتكون|يتكون|الجدول|جدول|ابجد|أبجد|alphabet|sort|مصنف|بحسب|من|the|table|columns?)$/i;

function looksLikeColumnList(value: string): boolean {
  if (!/[،,]/.test(value)) return false;
  const parts = value.split(/،|,/).map(part => part.trim()).filter(Boolean);
  if (parts.length < 2) return false;
  const columnHints =
    /^(م|الاسم|الأسم|الاسم|المنطقة|المبلغ|ملاحظات|حالة|تاريخ|name|region|amount|notes?|status|date)$/i;
  return parts.filter(part => columnHints.test(part) || part.length <= 2).length >= 2;
}

/** Extract مقدّم الحالة (الوسيط / referredBy) — not sort instructions or column lists. */
export function extractReferredByFilter(text: string): string | null {
  if (/بحسب\s*(?:مقدم|مقدّم)\s*(?:الحالة|الحالات)/i.test(text)) {
    return null;
  }

  for (const match of text.matchAll(/["«]([^"»]+)["»]/g)) {
    const candidate = match[1]?.trim();
    if (!candidate || looksLikeColumnList(candidate)) continue;
    if (/^(?:م|الاسم|الأسم|المنطقة|المبلغ|ملاحظات)/i.test(candidate)) continue;
    return candidate;
  }

  const submitterMatch = text.match(
    /(?:^|[\s،.])(?:من\s+)?مقد(?:م|ّم)\s*(?:الحالة|الحالات)\s+([^\s،,.]+)/i
  );
  const candidate = submitterMatch?.[1]?.trim();
  if (!candidate || SORT_OR_TABLE_STOP_WORDS.test(candidate) || looksLikeColumnList(candidate)) {
    return null;
  }
  return candidate;
}

/** Extract الموظف المسجل / الباحث (registeredBy) when explicitly named. */
export function extractRegisteredByFilter(text: string): string | null {
  const staffMatch = text.match(
    /(?:^|[\s،.])(?:من\s+)?(?:الموظف\s+المسجل|المسجل|الباحث(?:\s+الميداني)?|registered\s*by)\s+([^\s،,.]+(?:\s+[^\s،,.]+)?)/i
  );
  const candidate = staffMatch?.[1]?.trim();
  if (!candidate || SORT_OR_TABLE_STOP_WORDS.test(candidate)) return null;
  return candidate;
}

export function extractAidAxis(text: string): string | null {
  for (const axis of AID_AXES) {
    if (text.includes(axis)) return axis;
  }
  const axisMatch = text.match(/محور\s+([^\s،,.]+(?:\s+[^\s،,.]+)?)/i);
  return axisMatch?.[1]?.trim() || null;
}

export interface AidCaseMemoryFilters {
  aidAxis: string | null;
  referredBy: string | null;
  registeredBy: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string | null;
}

export function extractAidCaseMemoryFilters(text: string): AidCaseMemoryFilters {
  const dateRange = parseAidCasesDateRangeFromMessage(text);
  const statusMatch = text.match(/(?:حالة|status)\s*[:\-]?\s*([^\s،,.]+)/i);
  return {
    aidAxis: extractAidAxis(text),
    referredBy: extractReferredByFilter(text),
    registeredBy: extractRegisteredByFilter(text),
    startDate: dateRange?.startDate ?? null,
    endDate: dateRange?.endDate ?? null,
    status: statusMatch?.[1]?.trim() || null
  };
}

export function hasAidCaseMemoryFilters(filters: AidCaseMemoryFilters): boolean {
  return Boolean(
    filters.aidAxis ||
      filters.referredBy ||
      filters.registeredBy ||
      filters.startDate ||
      filters.endDate ||
      filters.status
  );
}

export function buildAidCaseQueryContext(message: string, turns: readonly AiAdminChatTurn[]): string {
  const recentUser = turns
    .filter(turn => turn.role === 'user')
    .slice(-3)
    .map(turn => turn.content)
    .join('\n');
  return `${recentUser}\n${message}`;
}

export function isAidCaseTopic(text: string): boolean {
  return /حالات|aid\s*case|محور|الدخل\s*الثابت|كشف\s*حالات|تقرير\s*حالات|استخرج\s*كشف/i.test(
    text
  );
}

/** Non-report exploration: raw fetch only — model filters after display, not the router. */
export function shouldUseAidCaseExplorationMode(
  reportRequested: boolean,
  combined: string,
  message: string
): boolean {
  if (reportRequested) return false;
  if (!isAidCaseTopic(combined)) return false;
  if (/استكشاف|عرض\s*حالات|أحدث\s*الحالات|latest\s*aid|latest\s*cases|حالات\s*أخيرة|بدون\s*(?:فلتر|معايير)/i.test(combined)) {
    return true;
  }
  return /^(?:ما\s*هي|اعرض|أظهر|show|list|استخرج|كشف)\s*(?:حالات|الحالات|aid\s*cases?)/i.test(
    message.trim()
  );
}

export function isAidCaseReportMessage(message: string): boolean {
  return /تقرير|report|كشف|استخرج/i.test(message) && isAidCaseTopic(message);
}
