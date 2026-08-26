import { ROLE_DESCRIPTIONS_AR, UserRole, isSystemAdminRole } from '../../constants/roles';
import { PERMISSIONS } from '../../types';
import { ROLE_UI_MATRIX } from '../../lib/governance/roleMatrix';
import { mergeEffectivePermissions } from '../../../shared/rbac';

export interface DynamicJobRole {
  id: string;
  titleAr: string;
  descriptionAr: string;
  permissions: string[];
  allowedTabs: string[];
  linkedSections: ('staff_salaries' | 'internal_messages' | 'org_structure' | 'user_permissions')[];
  tasksAr: string[];
  createdAt: string;
}

const LINKED_SECTIONS: Record<string, DynamicJobRole['linkedSections']> = {
  Admin: ['user_permissions', 'org_structure'],
  ExecutiveDirector: ['internal_messages', 'org_structure'],
  AdministrativeDirector: ['staff_salaries', 'internal_messages', 'org_structure'],
  FinancialDirector: ['internal_messages'],
  DataEntry: ['internal_messages'],
  FieldResearcher: ['internal_messages'],
  BoardMember: []
};

const DEFAULT_ROLES: DynamicJobRole[] = (Object.keys(ROLE_UI_MATRIX) as UserRole[]).map(roleId => ({
  id: roleId,
  titleAr: ROLE_UI_MATRIX[roleId].labelAr,
  descriptionAr: ROLE_DESCRIPTIONS_AR[roleId] || '',
  permissions: [...ROLE_UI_MATRIX[roleId].permissions],
  allowedTabs: [...ROLE_UI_MATRIX[roleId].allowedTabs],
  linkedSections: LINKED_SECTIONS[roleId] || [],
  tasksAr: [],
  createdAt: '2026-06-28T00:00:00Z'
}));

const LOCAL_STORAGE_KEY = 'wama_governance_roles_v2';

/** Every sidebar route — Admin always receives full access via isTabAllowed override. */
const ALL_SIDEBAR_TABS = [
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
  'admin-structure',
  'admin-board',
  'admin-board-members',
  'admin-board-meetings-decisions',
  'correspondence',
  'policy-rules',
  'policy-programs',
  'policy-contact',
  'audit-logs',
  'notifications',
  'settings',
  'super-admin',
  'reports'
] as const;

export class RoleManager {
  private static normalizeAllowedTabs(allowedTabs: string[] = []): string[] {
    const normalized = allowedTabs.filter(
      tab => tab !== 'executive-dashboard' && tab !== 'field-research-mobile'
    );
    if (normalized.includes('admin-apparatus') && !normalized.includes('admin-resources')) {
      normalized.push('admin-resources');
    }
    return normalized;
  }

  private static getStoredRoles(): DynamicJobRole[] {
    const normalizedDefaultRoles = DEFAULT_ROLES.map(role => ({
      ...role,
      allowedTabs: this.normalizeAllowedTabs(role.allowedTabs)
    }));
    if (typeof window === 'undefined') return normalizedDefaultRoles;
    const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!stored) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalizedDefaultRoles));
      return normalizedDefaultRoles;
    }
    try {
      const parsed = JSON.parse(stored) as DynamicJobRole[];
      return parsed.map(role => {
        const normalizedRole = {
          ...role,
          allowedTabs: this.normalizeAllowedTabs(role.allowedTabs)
        };
        if (role.id === UserRole.Admin || isSystemAdminRole(role.id)) {
          return {
            ...normalizedRole,
            allowedTabs: [...ALL_SIDEBAR_TABS],
            linkedSections: ['user_permissions', 'org_structure', 'staff_salaries', 'internal_messages'] as DynamicJobRole['linkedSections']
          };
        }
        return normalizedRole;
      });
    } catch {
      return normalizedDefaultRoles;
    }
  }

  public static getRoles(): DynamicJobRole[] {
    return this.getStoredRoles();
  }

  public static getRoleById(roleId: string): DynamicJobRole | undefined {
    return this.getStoredRoles().find(role => role.id === roleId);
  }

  public static saveRoles(roles: DynamicJobRole[]) {
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(roles));
      window.dispatchEvent(new Event('wama_roles_updated'));
    }
  }

  public static addRole(role: Omit<DynamicJobRole, 'createdAt'>): boolean {
    const roles = this.getStoredRoles();
    if (roles.some(r => r.id === role.id)) return false;
    roles.push({ ...role, createdAt: new Date().toISOString() });
    this.saveRoles(roles);
    return true;
  }

  public static updateRole(updatedRole: DynamicJobRole): boolean {
    const roles = this.getStoredRoles();
    const index = roles.findIndex(r => r.id === updatedRole.id);
    if (index === -1) return false;
    roles[index] = updatedRole;
    this.saveRoles(roles);
    return true;
  }

  public static deleteRole(roleId: string): boolean {
    if (roleId === 'Admin') return false;
    const roles = this.getStoredRoles();
    const filtered = roles.filter(role => role.id !== roleId);
    if (filtered.length === roles.length) return false;
    this.saveRoles(filtered);
    return true;
  }

  public static getRoleLabel(roleId: string): string {
    const role = this.getRoleById(roleId);
    if (role) return role.titleAr;
    const matrix = ROLE_UI_MATRIX[roleId as UserRole];
    return matrix?.labelAr || roleId;
  }

  public static hasPermission(
    userRole: string,
    permission: string,
    customUserPermissions?: string[]
  ): boolean {
    if (isSystemAdminRole(userRole)) return true;
    return mergeEffectivePermissions(userRole, customUserPermissions || []).includes(permission);
  }

  public static isTabAllowed(userRole: string, tabId: string, isSuperAdminUser = false): boolean {
    if (tabId === 'correspondence') return true;
    if (isSuperAdminUser || userRole === UserRole.Admin || isSystemAdminRole(userRole)) {
      return true;
    }
    const roleConfig = this.getRoleById(userRole);
    if (!roleConfig) return false;
    const legacyTabId =
      tabId === 'admin-resources' || tabId === 'admin'
        ? 'admin-apparatus'
        : tabId;
    return (
      roleConfig.allowedTabs.includes(tabId) ||
      roleConfig.allowedTabs.includes(legacyTabId)
    );
  }

  public static isSectionLinked(
    userRole: string,
    section: 'staff_salaries' | 'internal_messages' | 'org_structure' | 'user_permissions'
  ): boolean {
    if (isSystemAdminRole(userRole)) return true;
    const roleConfig = this.getRoleById(userRole);
    return roleConfig?.linkedSections.includes(section) === true;
  }

  /** إعادة تحميل مصفوفة الحوكمة من التعريفات الافتراضية */
  public static resetToGovernanceDefaults() {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    this.getStoredRoles();
  }
}

export { PERMISSIONS };
