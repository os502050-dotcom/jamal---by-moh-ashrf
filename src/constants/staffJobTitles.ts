/** مسميات وظيفية معتمدة للموظفين — تُخزَّن القيمة العربية canonical في StaffMember.position */
export const STAFF_JOB_TITLE_OPTIONS = [
  { id: 'executive_director', label: 'المدير التنفيذي' },
  { id: 'admin_director', label: 'المدير الإداري' },
  { id: 'finance_director', label: 'المدير المالي' },
  { id: 'system_admin', label: 'مدير النظام' },
  { id: 'data_entry', label: 'مدخل بيانات' },
  { id: 'field_researcher', label: 'باحث اجتماعي' },
  { id: 'field_supervisor', label: 'مشرف ميداني' },
  { id: 'accountant', label: 'محاسب' },
  { id: 'executive_secretary', label: 'سكرتير تنفيذي' },
  { id: 'treasurer', label: 'أمين صندوق' }
] as const;

export type StaffJobTitleId = (typeof STAFF_JOB_TITLE_OPTIONS)[number]['id'];

const LABEL_SET = new Set(STAFF_JOB_TITLE_OPTIONS.map(option => option.label));

const LEGACY_ALIASES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /تنفيذ|executive[\s_-]*director/i, label: 'المدير التنفيذي' },
  {
    pattern: /^(?!.*مال).*إدار|administrative[\s_-]*director|مدير\s*إدار/i,
    label: 'المدير الإداري'
  },
  { pattern: /مال|financial[\s_-]*director|\bcfo\b/i, label: 'المدير المالي' },
  { pattern: /نظام|system[\s_-]*admin|\badmin\b/i, label: 'مدير النظام' },
  { pattern: /مدخل|data[\s_-]*entry|إدخال.*بيان/i, label: 'مدخل بيانات' },
  { pattern: /باحث|social[\s_-]*research/i, label: 'باحث اجتماعي' },
  { pattern: /ميدان|field[\s_-]*research|مشرف.*ميد/i, label: 'مشرف ميداني' },
  { pattern: /محاسب|accountant/i, label: 'محاسب' },
  { pattern: /سكرتير|secretary/i, label: 'سكرتير تنفيذي' },
  { pattern: /صندوق|treasurer/i, label: 'أمين صندوق' }
];

/** يُطابق المسمى مع أقرب خيار معتمد (للبيانات القديمة). */
export function normalizeStaffJobTitle(position: string): string | null {
  const trimmed = (position || '').trim();
  if (!trimmed) return null;
  if (LABEL_SET.has(trimmed as (typeof STAFF_JOB_TITLE_OPTIONS)[number]['label'])) {
    return trimmed;
  }
  for (const alias of LEGACY_ALIASES) {
    if (alias.pattern.test(trimmed)) return alias.label;
  }
  return null;
}

export function isCanonicalStaffJobTitle(position: string): boolean {
  return LABEL_SET.has((position || '').trim() as (typeof STAFF_JOB_TITLE_OPTIONS)[number]['label']);
}

export function resolveStaffJobTitleValue(position: string): string {
  return normalizeStaffJobTitle(position) ?? '';
}
