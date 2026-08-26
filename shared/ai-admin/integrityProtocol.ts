import type { AiAdminToolName } from './types';

/** Canonical integrity responses — do not paraphrase in code paths. */
export const INTEGRITY_MESSAGES = {
  noData: 'لا توجد بيانات متاحة حالياً وفقاً للمعايير المطلوبة.',
  emptyDatabase:
    'قاعدة البيانات لا تحتوي على سجلات تطابق معايير البحث الحالية.',
  criteriaRequired:
    'يرجى تحديد المعايير بدقة (مثلاً: التاريخ، المنطقة، اسم المندوب).',
  expandingSearch: 'أنا أبحث الآن، جارٍ جلب سجلات أوسع...',
  notDocumented:
    'هذا الإجراء غير موثق في دليل التشغيل الحالي، يرجى مراجعة إدارة النظام.',
  toolFailed:
    'تعذر تنفيذ استعلام قاعدة البيانات. يرجى المحاولة لاحقاً أو مراجعة إدارة النظام.',
  toolRoundExceeded:
    'أنا أبحث الآن، جارٍ جلب سجلات أوسع...',
  geminiUnavailable:
    'GEMINI_API_KEY is not configured. Simple questions work locally; complex queries need Gemini.'
} as const;

export type IntegrityMessageKey = keyof typeof INTEGRITY_MESSAGES;

export function integrityMarkdown(key: IntegrityMessageKey, detail?: string): string {
  const body = INTEGRITY_MESSAGES[key];
  if (!detail?.trim()) return body;
  return `${body}\n\n${detail.trim()}`;
}

function countItems(record: Record<string, unknown>): number | null {
  if (Array.isArray(record.items)) return record.items.length;
  if (typeof record.totalMatched === 'number') return record.totalMatched;
  if (typeof record.transactionCount === 'number') return record.transactionCount;
  return null;
}

function budgetHasRows(record: Record<string, unknown>): boolean {
  const budgetEntries = record.budgetEntries as Record<string, unknown> | undefined;
  const items = budgetEntries?.items;
  if (Array.isArray(items) && items.length > 0) return true;
  const lineCount = budgetEntries?.lineCount;
  if (typeof lineCount === 'number' && lineCount > 0) return true;

  const aidDisbursements = record.aidDisbursements as Record<string, unknown> | undefined;
  const aidItems = aidDisbursements?.items;
  if (Array.isArray(aidItems) && aidItems.length > 0) return true;

  const journal = record.journal as Record<string, unknown> | undefined;
  const inflow = journal?.inflowCount;
  const outflow = journal?.outflowCount;
  if ((typeof inflow === 'number' && inflow > 0) || (typeof outflow === 'number' && outflow > 0)) {
    return true;
  }

  return false;
}

/** True when a tool returned zero extractable rows for reporting. */
export function isToolOutputEmpty(_toolName: AiAdminToolName, output: unknown): boolean {
  if (!output || typeof output !== 'object') return true;
  const record = output as Record<string, unknown>;

  if (_toolName === 'fetch_budget_month_report') {
    return !budgetHasRows(record);
  }

  if (_toolName === 'aggregate_donation_inflows') {
    const total = record.totalIncomingEgp;
    const count = record.transactionCount;
    return (typeof count === 'number' ? count : 0) === 0 && (typeof total === 'number' ? total : 0) === 0;
  }

  const count = countItems(record);
  if (count !== null) return count === 0;

  return true;
}

export function formatAppliedFilters(output: unknown): string | undefined {
  if (!output || typeof output !== 'object') return undefined;
  const record = output as Record<string, unknown>;
  const filters = record.filters as Record<string, unknown> | undefined;
  const memoryFilters = record.memoryFilters as Record<string, unknown> | undefined;

  const parts: string[] = [];
  const appendFilters = (source: Record<string, unknown> | undefined) => {
    if (!source || typeof source !== 'object') return;
    for (const [key, value] of Object.entries(source)) {
      if (typeof value === 'string' && value.trim()) {
        parts.push(`${key}: ${value.trim()}`);
      }
    }
  };
  appendFilters(filters);
  appendFilters(memoryFilters);
  return parts.length ? parts.join(' | ') : undefined;
}

export function emptyDataResponseMarkdown(params: {
  reportRequested: boolean;
  toolOutput?: unknown;
  toolName?: AiAdminToolName;
}): string {
  if (params.toolName === 'fetch_latest_aid_cases_raw' || params.toolName === 'fetch_aid_cases') {
    return INTEGRITY_MESSAGES.expandingSearch;
  }

  const filters = params.toolOutput ? formatAppliedFilters(params.toolOutput) : undefined;
  const base = params.reportRequested
    ? INTEGRITY_MESSAGES.expandingSearch
    : INTEGRITY_MESSAGES.expandingSearch;
  if (!filters) return base;
  return `${base}\n\n**ملاحظة:** ${filters}`;
}
