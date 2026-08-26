import { UserRole, isSystemAdminRole } from '../../constants/roles';
import { AidRequest, AidStatus, PERMISSIONS, User } from '../../types';
import { WorkflowEngine, normalizeWorkflowStatus } from '../../services/workflow/WorkflowEngine';
import { sumAidItemsPiasters } from '../finance/money';
import { mergeEffectivePermissions } from '../../../shared/rbac';

function mergedRolePermissions(role: UserRole, uiExtras: string[] = []): string[] {
  return mergeEffectivePermissions(role, uiExtras);
}

/** مصفوفة واجهة المستخدم — مصدر واحد لقواعد RBAC التشغيلية */
export const ROLE_UI_MATRIX: Record<
  UserRole,
  {
    labelAr: string;
    allowedTabs: string[];
    permissions: string[];
    readOnly: boolean;
    canCreateAidRequest: boolean;
    canDeleteAidRequest: boolean;
    canApproveFinancial: boolean;
    canDisburse: boolean;
    canUploadDeliveryProof: boolean;
  }
> = {
  [UserRole.FieldResearcher]: {
    labelAr: 'المشرف الميداني',
    allowedTabs: ['field-tasks', 'beneficiaries'],
    permissions: mergedRolePermissions(UserRole.FieldResearcher, [
      PERMISSIONS.BENEFICIARIES_CREATE,
      PERMISSIONS.REQUESTS_VIEW
    ]),
    readOnly: false,
    canCreateAidRequest: true,
    canDeleteAidRequest: false,
    canApproveFinancial: false,
    canDisburse: false,
    canUploadDeliveryProof: true
  },
  [UserRole.DataEntry]: {
    labelAr: 'مدخل البيانات',
    allowedTabs: ['dashboard', 'beneficiaries', 'requests'],
    permissions: mergedRolePermissions(UserRole.DataEntry, [
      PERMISSIONS.BENEFICIARIES_CREATE,
      PERMISSIONS.BENEFICIARIES_EDIT
    ]),
    readOnly: false,
    canCreateAidRequest: true,
    canDeleteAidRequest: false,
    canApproveFinancial: false,
    canDisburse: false,
    canUploadDeliveryProof: false
  },
  [UserRole.FinancialDirector]: {
    labelAr: 'المدير المالي',
    allowedTabs: ['dashboard', 'budget', 'operating-year', 'reports', 'requests', 'audit-logs', 'admin-assistant'],
    permissions: mergedRolePermissions(UserRole.FinancialDirector, [
      PERMISSIONS.BUDGET_EDIT,
      PERMISSIONS.REPORTS_VIEW
    ]),
    readOnly: false,
    canCreateAidRequest: false,
    canDeleteAidRequest: false,
    canApproveFinancial: true,
    canDisburse: true,
    canUploadDeliveryProof: false
  },
  [UserRole.ExecutiveDirector]: {
    labelAr: 'المدير التنفيذي',
    allowedTabs: ['dashboard', 'beneficiaries', 'requests', 'reports', 'operating-year', 'admin-assistant'],
    permissions: mergedRolePermissions(UserRole.ExecutiveDirector, [
      PERMISSIONS.REPORTS_VIEW,
      PERMISSIONS.REQUESTS_APPROVE
    ]),
    readOnly: false,
    canCreateAidRequest: false,
    canDeleteAidRequest: false,
    canApproveFinancial: true,
    canDisburse: true,
    canUploadDeliveryProof: false
  },
  [UserRole.BoardMember]: {
    labelAr: 'عضو مجلس الإدارة',
    allowedTabs: ['dashboard', 'reports', 'budget', 'operating-year', 'admin-assistant'],
    permissions: mergedRolePermissions(UserRole.BoardMember, []),
    readOnly: true,
    canCreateAidRequest: false,
    canDeleteAidRequest: false,
    canApproveFinancial: false,
    canDisburse: false,
    canUploadDeliveryProof: false
  },
  [UserRole.SecretaryGeneral]: {
    labelAr: 'الأمين العام',
    allowedTabs: ['dashboard', 'reports', 'budget', 'operating-year', 'admin-assistant'],
    permissions: mergedRolePermissions(UserRole.SecretaryGeneral, []),
    readOnly: true,
    canCreateAidRequest: false,
    canDeleteAidRequest: false,
    canApproveFinancial: false,
    canDisburse: false,
    canUploadDeliveryProof: false
  },
  [UserRole.AdministrativeDirector]: {
    labelAr: 'المدير الإداري',
    allowedTabs: [
      'dashboard',
      'beneficiaries',
      'requests',
      'admin-apparatus',
      'reports',
      'admin-assistant'
    ],
    permissions: mergedRolePermissions(UserRole.AdministrativeDirector, [
      PERMISSIONS.REQUESTS_VIEW,
      PERMISSIONS.REQUESTS_APPROVE
    ]),
    readOnly: false,
    canCreateAidRequest: false,
    canDeleteAidRequest: false,
    canApproveFinancial: false,
    canDisburse: false,
    canUploadDeliveryProof: false
  },
  [UserRole.Admin]: {
    labelAr: 'مدير النظام',
    allowedTabs: [
      'dashboard',
      'field-tasks',
      'beneficiaries',
      'secret-cases',
      'requests',
      'eid-adha',
      'ramadan-eid',
      'winter-season',
      'education-solidarity',
      'seasons-budget',
      'budget',
      'operating-year',
      'admin',
      'admin-apparatus',
      'admin-resources',
      'policy-rules',
      'policy-programs',
      'policy-contact',
      'audit-logs',
      'notifications',
      'settings',
      'super-admin',
      'reports',
      'admin-assistant'
    ],
    permissions: mergedRolePermissions(UserRole.Admin, [
      PERMISSIONS.USERS_CREATE,
      PERMISSIONS.USERS_EDIT,
      PERMISSIONS.USERS_DELETE,
      PERMISSIONS.USERS_APPROVE
    ]),
    readOnly: false,
    canCreateAidRequest: false,
    canDeleteAidRequest: false,
    canApproveFinancial: false,
    canDisburse: false,
    canUploadDeliveryProof: false
  }
};

export function getRoleMatrix(role: UserRole | string) {
  return ROLE_UI_MATRIX[role as UserRole];
}

export function isReadOnlyGovernanceRole(user: User | null | undefined): boolean {
  if (!user) return true;
  if (user.isSuperAdmin || isSystemAdminRole(user.role)) return false;
  return getRoleMatrix(user.role)?.readOnly === true;
}

export function canCreateAidRequest(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || isSystemAdminRole(user.role)) return true;
  const matrix = getRoleMatrix(user.role);
  if (!matrix?.canCreateAidRequest) return false;
  return matrix.permissions.includes(PERMISSIONS.CREATE_AID_REQUESTS);
}

export function canDeleteAidRequest(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || isSystemAdminRole(user.role)) return true;
  return getRoleMatrix(user.role)?.canDeleteAidRequest === true;
}

export function canUploadDeliveryProof(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || isSystemAdminRole(user.role)) return true;
  return getRoleMatrix(user.role)?.canUploadDeliveryProof === true;
}

export function isTabAllowedByMatrix(user: User | null | undefined, tabId: string): boolean {
  if (!user) return false;
  if (tabId === 'correspondence') return true;
  if (user.isSuperAdmin || isSystemAdminRole(user.role)) return true;
  const matrix = getRoleMatrix(user.role);
  if (!matrix) return false;
  const legacyTabId =
    tabId === 'admin-resources' || tabId === 'admin' ? 'admin-apparatus' : tabId;
  return matrix.allowedTabs.includes(tabId) || matrix.allowedTabs.includes(legacyTabId);
}

export function hasGovernancePermission(
  user: User | null | undefined,
  permission: string
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin || isSystemAdminRole(user.role)) return true;
  return mergeEffectivePermissions(user.role, user.permissions || []).includes(permission);
}

export const WORKFLOW_ACTION_LABELS: Partial<Record<AidStatus, string>> = {
  [AidStatus.Draft]: 'مسودة',
  [AidStatus.UnderReview]: 'إرسال للمراجعة',
  [AidStatus.Finance]: 'تحويل للمالية',
  [AidStatus.Approved]: 'اعتماد',
  [AidStatus.Disbursement]: 'أمر صرف',
  [AidStatus.Paid]: 'أمر صرف',
  [AidStatus.Rejected]: 'رفض',
  [AidStatus.Closed]: 'إغلاق'
};

export function getAvailableWorkflowActions(
  user: User,
  request: AidRequest
): { status: AidStatus; label: string }[] {
  const amount =
    request.requestedAmount ||
    sumAidItemsPiasters(request.aidItems || [], 'requested');
  const from = normalizeWorkflowStatus(request.status);
  const candidates: AidStatus[] = [
    AidStatus.UnderReview,
    AidStatus.Finance,
    AidStatus.Approved,
    AidStatus.Disbursement,
    AidStatus.Rejected,
    AidStatus.Draft,
    AidStatus.Closed
  ];

  return candidates
    .filter(to => {
      const check = WorkflowEngine.canTransition(
        user,
        from,
        normalizeWorkflowStatus(to),
        amount
      );
      return check.allowed;
    })
    .map(status => ({
      status,
      label: WORKFLOW_ACTION_LABELS[status] || String(status)
    }));
}
