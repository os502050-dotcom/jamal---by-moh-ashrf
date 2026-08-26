export enum UserRole {
  Admin = "Admin",
  ExecutiveDirector = "ExecutiveDirector",
  AdministrativeDirector = "AdministrativeDirector",
  FinancialDirector = "FinancialDirector",
  DataEntry = "DataEntry",
  FieldResearcher = "FieldResearcher",
  BoardMember = "BoardMember",
  SecretaryGeneral = "SecretaryGeneral"
}

/** System Admin roles that bypass all RBAC tab/permission checks in the UI. */
export function isSystemAdminRole(role: string | undefined | null): boolean {
  if (!role) return false;
  const normalized = role.trim().toLowerCase();
  return (
    normalized === UserRole.Admin.toLowerCase() ||
    normalized === 'admin' ||
    normalized === 'super_admin' ||
    normalized === 'system_admin'
  );
}

export const ROLE_LABELS_AR: Record<UserRole, string> = {
  [UserRole.Admin]: "مدير النظام",
  [UserRole.ExecutiveDirector]: "المدير التنفيذي",
  [UserRole.AdministrativeDirector]: "المدير الإداري",
  [UserRole.FinancialDirector]: "المدير المالي",
  [UserRole.DataEntry]: "مدخل البيانات",
  [UserRole.FieldResearcher]: "المشرف الميداني",
  [UserRole.BoardMember]: "عضو مجلس الإدارة",
  [UserRole.SecretaryGeneral]: "الأمين العام"
};

export const ROLE_DESCRIPTIONS_AR: Record<UserRole, string> = {
  [UserRole.Admin]: "إدارة إعدادات المنصة وصلاحيات المستخدمين فقط — بدون اعتماد أو صرف مالي.",
  [UserRole.ExecutiveDirector]: "اعتماد وصرف وفق السقوف المالية — دون إنشاء المعاملات التي يعتمدها.",
  [UserRole.AdministrativeDirector]: "المراجعة الداخلية التقنية والقانونية لطلبات المساعدة.",
  [UserRole.FinancialDirector]: "القيود والدفتر المزدوج والمراجعة والتسوية — دون إنشاء طلبات مساعدة.",
  [UserRole.DataEntry]: "إدخال الحالات وإنشاء مسودات طلبات المساعدة فقط.",
  [UserRole.FieldResearcher]: "مهام اليوم، البحث والتسجيل للمستفيدين، ورفع إثبات التسليم.",
  [UserRole.BoardMember]: "قراءة التقارير المالية المجمعة والميزانية العمومية ومؤشرات الأداء للرقابة.",
  [UserRole.SecretaryGeneral]: "إدارة سجلات مجلس الإدارة وقراءة التقارير المالية للرقابة بصفة الأمين العام."
};
