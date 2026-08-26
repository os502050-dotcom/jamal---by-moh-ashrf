import { User, PERMISSIONS, UserRole } from '../../types';
import { isSystemAdminRole } from '../../constants/roles';
import { canUseAiAdminAssistant } from '../../../shared/ai-admin/accessPolicy';
import { mergeEffectivePermissions } from '../../../shared/rbac';
import { hasPermission } from '../rbac/uiPermissions';

const UI_PERMISSION_CHECKS = [
  'admin:view',
  'view_reports',
  'export_reports',
  'manage_finance',
  'access_board_reports',
  'manage_users',
  PERMISSIONS.VIEW_REPORTS,
  PERMISSIONS.REPORTS_VIEW,
  PERMISSIONS.MANAGE_FINANCE,
  PERMISSIONS.MANAGE_USERS
] as const;

/** مجلس الإدارة + الهيكل الإداري — بدون الباحث الميداني أو مدخل البيانات */
const ADMIN_AI_LEADERSHIP_ROLES = new Set<UserRole>([
  UserRole.Admin,
  UserRole.ExecutiveDirector,
  UserRole.AdministrativeDirector,
  UserRole.FinancialDirector,
  UserRole.BoardMember
]);

function isAdminAiLeadershipRole(role: UserRole | string | undefined): boolean {
  return Boolean(role && ADMIN_AI_LEADERSHIP_ROLES.has(role as UserRole));
}

/** Whether the signed-in user may open the administrative AI assistant tab. */
export function canUserAccessAdminAssistant(user: User | null | undefined): boolean {
  if (!user?.role) return false;

  if (user.role === UserRole.FieldResearcher || user.role === UserRole.DataEntry) {
    return false;
  }

  if (user.isSuperAdmin || isSystemAdminRole(user.role)) return true;

  if (isAdminAiLeadershipRole(user.role)) return true;

  if (UI_PERMISSION_CHECKS.some(permission => hasPermission(user, permission))) {
    return true;
  }

  const merged = mergeEffectivePermissions(user.role, user.permissions || []);
  return canUseAiAdminAssistant(merged, false);
}

/** Dashboard quick-launch «اسألني» — board + administrative leadership only */
export function canUserAccessDashboardAskMeButton(user: User | null | undefined): boolean {
  return canUserAccessAdminAssistant(user);
}
