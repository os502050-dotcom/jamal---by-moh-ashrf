/**
 * Arabic display labels for permission identifiers used in emails and UI.
 */
export const PERMISSION_LABELS_AR: Record<string, string> = {
  manage_users: 'إدارة المستخدمين',
  view_beneficiaries: 'عرض المستفيدين',
  edit_beneficiaries: 'إضافة وتعديل المستفيدين',
  delete_beneficiaries: 'حذف المستفيدين',
  create_aid_requests: 'تقديم طلبات المساعدة',
  delete_aid_requests: 'حذف طلبات المساعدة',
  approve_inspection: 'اعتماد مرحلة البحث الاجتماعي',
  approve_finance: 'اعتماد مرحلة الصرف المالي',
  manage_budget: 'إدارة الميزانية والمصروفات',
  manage_finance: 'إدارة الشؤون المالية',
  manage_payroll: 'إدارة الرواتب',
  view_reports: 'عرض التقارير المالية',
  manage_documents: 'إدارة الملفات والوثائق',
  manage_meetings: 'إدارة الاجتماعات',
  send_messages: 'إرسال المراسلات الرسمية',
  view_secret_cases: 'عرض الحالات السرية',
  access_board_reports: 'الاطلاع على تقارير مجلس الإدارة',
  'users:view': 'عرض المستخدمين',
  'users:create': 'إنشاء المستخدمين',
  'users:edit': 'تعديل المستخدمين',
  'users:delete': 'حذف المستخدمين',
  'users:approve': 'اعتماد المستخدمين',
  'users:export': 'تصدير المستخدمين',
  'admin:view': 'عرض لوحة الإدارة',
  'admin:create': 'إنشاء سجلات إدارية',
  'admin:edit': 'تعديل السجلات الإدارية',
  'admin:delete': 'حذف السجلات الإدارية',
  'admin:approve': 'اعتماد السجلات الإدارية',
  'beneficiaries:view': 'عرض المستفيدين',
  'beneficiaries:edit': 'تعديل المستفيدين',
  'requests:view': 'عرض الطلبات',
  'requests:create': 'إنشاء الطلبات',
  'requests:edit': 'تعديل الطلبات',
  'requests:approve': 'اعتماد الطلبات',
  'budget:view': 'عرض الميزانية',
  'reports:view': 'عرض التقارير',
  'reports:export': 'تصدير التقارير'
};

export function formatPermissionLabelAr(permission: string): string {
  const key = String(permission || '').trim();
  if (!key) return '';
  return PERMISSION_LABELS_AR[key] || key;
}

export function formatPermissionLabelsAr(permissions?: unknown[]): string[] {
  if (!Array.isArray(permissions)) return [];
  return permissions
    .filter(Boolean)
    .map(value => formatPermissionLabelAr(String(value)))
    .filter(Boolean);
}
