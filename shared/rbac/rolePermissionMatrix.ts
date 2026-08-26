import type { GovernanceRole } from './governanceRoles';

/**
 * Canonical role → permission matrix.
 * Keep firestore.rules / storage.rules role branches in sync with this file.
 */
export const ROLE_PERMISSIONS: Record<GovernanceRole, readonly string[]> = {
  Admin: [
    'manage_users',
    'users:view',
    'users:create',
    'users:edit',
    'admin:view',
    'manage_finance',
    'manage_payroll',
    'manage_budget',
    'send_messages',
    'view_beneficiaries',
    'view_reports'
  ],
  ExecutiveDirector: [
    'approve_inspection',
    'approve_finance',
    'view_reports',
    'requests:approve',
    'view_beneficiaries',
    'send_messages'
  ],
  AdministrativeDirector: [
    'approve_inspection',
    'view_beneficiaries',
    'manage_documents',
    'requests:approve',
    'send_messages'
  ],
  FinancialDirector: [
    'approve_finance',
    'manage_budget',
    'manage_finance',
    'manage_payroll',
    'budget:view',
    'view_reports',
    'requests:view',
    'view_beneficiaries'
  ],
  BoardMember: [
    'view_reports',
    'reports:view',
    'reports:export',
    'budget:view',
    'access_board_reports',
    'send_messages'
  ],
  SecretaryGeneral: [
    'view_reports',
    'reports:view',
    'reports:export',
    'budget:view',
    'access_board_reports',
    'send_messages'
  ],
  FieldResearcher: [
    'view_beneficiaries',
    'edit_beneficiaries',
    'create_aid_requests',
    'beneficiaries:view',
    'beneficiaries:edit'
  ],
  DataEntry: [
    'view_beneficiaries',
    'edit_beneficiaries',
    'create_aid_requests',
    'requests:view',
    'requests:create',
    'requests:edit'
  ]
};
