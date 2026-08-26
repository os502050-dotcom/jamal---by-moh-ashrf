import type { AiAdminChatTurn } from './types';

export const FINANCIAL_APPROVAL_CEILING_EGP = 120_000;

const REPORT_SIGNALS = [/تقرير/i, /report/i, /كشف/i, /قائمة\s*(ب|ال)?/i, /اعطني/i, /أعطني/i, /اعطيني/i, /generate/i];

const NARROW_FILTERS = [
  /محور/i,
  /مقدم/i,
  /registered/i,
  /مايو|يونيو|يوليو|أغسط|سبتمبر|أكتوبر|نوفمبر|ديسمبر|يناير|فبراير|مارس|أبريل/i,
  /\d{4}/,
  /منطقة/i,
  /الدقي|دقي|محافظ/i,
  /ميزان/i,
  /budget/i,
  /تبرع/i,
  /متبرع/i
];

const COLUMN_SIGNALS = [/الأعمدة/i, /columns/i, /يشمل/i, /تضمين/i];

const COLUMN_LABELS: Record<string, string> = {
  name: 'الاسم',
  beneficiaryName: 'اسم المستفيد',
  status: 'الحالة',
  requestStatus: 'حالة الطلب',
  amount: 'المبلغ (ج.م)',
  requestedEgp: 'المبلغ المطلوب',
  approvedEgp: 'المبلغ المعتمد',
  amountEgp: 'المبلغ (ج.م)',
  date: 'التاريخ',
  requestDate: 'تاريخ الطلب',
  paymentDate: 'تاريخ الصرف',
  region: 'المنطقة',
  aidAxis: 'المحور',
  referredBy: 'مقدّم الحالة (الوسيط)',
  registeredBy: 'الموظف المسجل',
  rejectionReason: 'سبب الرفض',
  committeeNotes: 'ملاحظات اللجنة',
  caseDescription: 'ملاحظات',
  rowIndex: 'م',
  category: 'التصنيف',
  type: 'النوع',
  description: 'الوصف',
  programAxis: 'محور البرنامج',
  donorName: 'اسم المتبرع',
  totalDonationsEgp: 'إجمالي التبرعات'
};

export function isReportRequest(message: string): boolean {
  const text = message.trim();
  return REPORT_SIGNALS.some(pattern => pattern.test(text));
}

/** Broad list/report without enough filters — ask for columns first. */
export function isBroadReportRequest(message: string): boolean {
  if (!isReportRequest(message)) return false;
  if (/حالات|aid\s*case|محور|كشف\s*حالات|تقرير\s*حالات|استخرج\s*كشف/i.test(message)) return false;
  if (NARROW_FILTERS.some(pattern => pattern.test(message))) return false;
  return true;
}

/** True when the current message already names report columns (single-shot prompts). */
export function messageSpecifiesReportColumns(message: string): boolean {
  const text = message.trim();
  if (COLUMN_SIGNALS.some(pattern => pattern.test(text))) return true;
  if (/يتكون\s+الجدول\s+من/i.test(text)) return true;
  if (/["«][^"»]*[،,][^"»]*["»]/.test(text) && /(?:جدول|أعمدة|اسم|الاسم|منطقة|مبلغ|ملاحظات|محور|حالة|تاريخ)/i.test(text)) {
    return true;
  }
  if (/^(?:الأعمدة|columns)\s*[:\-]/i.test(text)) return true;
  if (/،|,/.test(text) && /(?:اسم|الاسم|name|حالة|status|مبلغ|amount|تاريخ|date|منطقة|region|محور)/i.test(text)) {
    const parts = text.split(/،|,/).map(part => part.trim()).filter(Boolean);
    if (parts.length >= 2) return true;
  }
  return false;
}

export function shouldAskForReportColumns(message: string, turns: readonly AiAdminChatTurn[]): boolean {
  if (!isBroadReportRequest(message)) return false;
  return !hasColumnCustomization(turns) && !messageSpecifiesReportColumns(message);
}

export function hasColumnCustomization(turns: readonly AiAdminChatTurn[]): boolean {
  return turns.some(turn => {
    if (turn.role !== 'user') return false;
    const text = turn.content.trim();
    if (COLUMN_SIGNALS.some(pattern => pattern.test(text))) return true;
    if (/يتكون\s+الجدول\s+من/i.test(text)) return true;
    if (/["«][^"»]*[،,][^"»]*["»]/.test(text) && /(?:جدول|أعمدة|اسم|الاسم|منطقة|مبلغ|ملاحظات)/i.test(text)) {
      return true;
    }
    if (/^(اسم|الاسم|name|حالة|status|مبلغ|amount|تاريخ|date|منطقة|region)/i.test(text)) {
      return /،|,/.test(text);
    }
    return false;
  });
}

export function columnCustomizationPromptAr(): string {
  return [
    'قبل إعداد التقرير، حدّد الأعمدة المطلوبة.',
    '',
    '**أي الأعمدة تود تضمينها؟**',
    'مثال: `الاسم، الحالة، المبلغ، التاريخ، المنطقة`',
    '',
    'أو اكتب: **الأعمدة:** الاسم، المحور، الحالة، المبلغ، تاريخ الطلب، مقدّم الحالة'
  ].join('\n');
}

function extractColumnListSource(text: string): string | null {
  const tableMatch = text.match(
    /(?:يتكون\s+الجدول\s+من|الأعمدة\s*[:\-]?|columns\s*[:\-]?)\s*["«]?([^"»]+)["»]?/i
  );
  if (tableMatch?.[1]?.trim()) return tableMatch[1].trim();

  for (const match of text.matchAll(/["«]([^"»]+)["»]/g)) {
    const candidate = match[1]?.trim();
    if (candidate && /[،,]/.test(candidate)) return candidate;
  }

  return null;
}

function looksLikeColumnList(value: string): boolean {
  if (!/[،,]/.test(value)) return false;
  const parts = value.split(/،|,/).map(part => part.trim()).filter(Boolean);
  return parts.length >= 2;
}

function normalizeColumnKey(token: string): string | null {
  const cleaned = token.trim().toLowerCase();
  const map: Record<string, string> = {
    م: 'rowIndex',
    اسم: 'name',
    الاسم: 'name',
    الأسم: 'name',
    name: 'name',
    'اسم المستفيد': 'beneficiaryName',
    حالة: 'status',
    الحالة: 'status',
    status: 'status',
    مبلغ: 'amountEgp',
    المبلغ: 'amountEgp',
    amount: 'amountEgp',
    تاريخ: 'date',
    التاريخ: 'date',
    date: 'date',
    منطقة: 'region',
    المنطقة: 'region',
    region: 'region',
    محور: 'aidAxis',
    المحور: 'aidAxis',
    axis: 'aidAxis',
    'مقدم الحالة': 'referredBy',
    'مقدّم الحالة': 'referredBy',
    'مقدم الحالة (الوسيط)': 'referredBy',
    الوسيط: 'referredBy',
    'الموظف المسجل': 'registeredBy',
    المسجل: 'registeredBy',
    الباحث: 'registeredBy',
    'الباحث الميداني': 'registeredBy',
    registeredby: 'registeredBy',
    ملاحظات: 'caseDescription',
    'سبب الرفض': 'rejectionReason',
    rejectionreason: 'rejectionReason',
    'ملاحظات اللجنة': 'committeeNotes',
    ملاحظه: 'caseDescription',
    notes: 'caseDescription',
    تصنيف: 'category',
    category: 'category',
    نوع: 'type',
    type: 'type',
    وصف: 'description',
    description: 'description'
  };
  return map[cleaned] || map[token.trim()] || null;
}

export function parseRequestedColumns(turns: readonly AiAdminChatTurn[]): string[] | null {
  const userMessages = turns.filter(turn => turn.role === 'user').map(turn => turn.content);
  for (let i = userMessages.length - 1; i >= 0; i -= 1) {
    const text = userMessages[i];
    const columnSource = extractColumnListSource(text);
    const explicit = text.match(/(?:الأعمدة|columns)\s*[:\-]?\s*(.+)$/i);
    const source = columnSource || explicit?.[1] || text;
    if (!columnSource && !explicit && !/،|,/.test(source)) continue;
    const parts = source.split(/،|,/).map(part => part.trim()).filter(Boolean);
    const keys = parts.map(normalizeColumnKey).filter((key): key is string => Boolean(key));
    if (keys.length >= 2) return [...new Set(keys)];
  }
  return null;
}

export function columnLabelAr(key: string): string {
  return COLUMN_LABELS[key] || key;
}

export function exceedsFinancialCeiling(amountEgp: number): boolean {
  return Number.isFinite(amountEgp) && amountEgp > FINANCIAL_APPROVAL_CEILING_EGP;
}
