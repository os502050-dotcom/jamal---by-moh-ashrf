/** User roles assignable in admin UI — aligned with الهيكل الإداري + مجلس الإدارة. */
export const USER_GOVERNANCE_ROLE_OPTIONS = [
  { value: 'Admin', labelAr: 'مدير النظام', placement: 'staff' as const },
  { value: 'ExecutiveDirector', labelAr: 'المدير التنفيذي', placement: 'staff' as const },
  { value: 'AdministrativeDirector', labelAr: 'المدير الإداري', placement: 'staff' as const },
  { value: 'FinancialDirector', labelAr: 'المدير المالي', placement: 'staff' as const },
  { value: 'DataEntry', labelAr: 'مدخل بيانات', placement: 'staff' as const },
  { value: 'FieldResearcher', labelAr: 'باحث اجتماعي', placement: 'staff' as const },
  { value: 'BoardChairman', labelAr: 'رئيس مجلس الإدارة', placement: 'board' as const },
  { value: 'ViceChairman', labelAr: 'نائب رئيس مجلس الإدارة', placement: 'board' as const },
  { value: 'SecretaryGeneral', labelAr: 'الأمين العام', placement: 'board' as const },
  { value: 'BoardMember', labelAr: 'عضو مجلس إدارة', placement: 'board' as const }
] as const;

export type GovernanceAssignableRole = (typeof USER_GOVERNANCE_ROLE_OPTIONS)[number]['value'];

const ROLE_LABEL_MAP = Object.fromEntries(
  USER_GOVERNANCE_ROLE_OPTIONS.map(option => [option.value, option.labelAr])
) as Record<GovernanceAssignableRole, string>;

/** Legacy role strings stored on older user records. */
const LEGACY_ROLE_ALIASES: Record<string, GovernanceAssignableRole> = {
  FinanceManager: 'FinancialDirector',
  InspectionManager: 'FieldResearcher'
};

export function normalizeGovernanceRole(role: string | undefined | null): string {
  const trimmed = String(role || '').trim();
  if (!trimmed) return '';
  return LEGACY_ROLE_ALIASES[trimmed] ?? trimmed;
}

export function getGovernanceRoleLabel(role: string): string {
  const normalized = normalizeGovernanceRole(role);
  return ROLE_LABEL_MAP[normalized as GovernanceAssignableRole] ?? (normalized || role);
}

const STAFF_POSITION_BY_ROLE: Partial<Record<string, string>> = {
  ExecutiveDirector: 'المدير التنفيذي',
  AdministrativeDirector: 'المدير الإداري',
  FinancialDirector: 'المدير المالي',
  DataEntry: 'مدخل بيانات',
  FieldResearcher: 'باحث اجتماعي',
  Admin: 'مدير النظام',
  FinanceManager: 'المدير المالي',
  InspectionManager: 'باحث اجتماعي'
};

const BOARD_BY_ROLE: Partial<Record<string, { position: string; order: number }>> = {
  BoardChairman: { position: 'رئيس مجلس الإدارة', order: 1 },
  ViceChairman: { position: 'نائب رئيس مجلس الإدارة', order: 2 },
  SecretaryGeneral: { position: 'الأمين العام', order: 3 },
  BoardMember: { position: 'عضو مجلس إدارة', order: 10 }
};

export function mapUserRoleToStaffPosition(role: string): string | null {
  const normalized = normalizeGovernanceRole(role);
  return STAFF_POSITION_BY_ROLE[normalized] ?? null;
}

export function mapUserRoleToBoardPosition(
  role: string
): { position: string; order: number } | null {
  const normalized = normalizeGovernanceRole(role);
  return BOARD_BY_ROLE[normalized] ?? null;
}

export function isGovernanceTestAccount(user: {
  email?: string;
  name?: string;
}): boolean {
  const email = String(user.email || '').toLowerCase();
  const name = String(user.name || '').toLowerCase();
  return (
    email.includes('testsprite') ||
    email.endsWith('@jamal-alkhair.local') ||
    name.includes('testsprite')
  );
}

export function normalizeGovernanceEmail(value: string | undefined | null): string {
  return String(value || '').trim().toLowerCase();
}
