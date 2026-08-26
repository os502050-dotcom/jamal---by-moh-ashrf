export { activeOrgNameModule } from '../lib/tenant/activeOrgName';
export { collection, doc } from '../lib/tenant/firestoreScope';
export { hasPermission, hasFinePermission } from '../lib/rbac/uiPermissions';
export { requireOrganizationId } from '../lib/security/organizationScope';

import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

function lazyNamedExport<T extends ComponentType<unknown>>(
  factory: () => Promise<Record<string, T>>,
  exportName: string,
): LazyExoticComponent<T> {
  return lazy(() => factory().then(mod => ({ default: mod[exportName] as T })));
}

// Lazy re-exports keep code-splitting aligned with MainApp/AppRoutes dynamic imports.
export const AppDashboard = lazyNamedExport(
  () => import('../components/dashboard/AppDashboard'),
  'AppDashboard',
);
export const SettingsPanel = lazyNamedExport(
  () => import('../components/settings/SettingsPanel'),
  'SettingsPanel',
);
export const PolicyContent = lazyNamedExport(
  () => import('../components/policy/PolicyContent'),
  'PolicyContent',
);

export { StaffPaymentsPanel } from '../components/finance/StaffPaymentsPanel';
export { StatusBadge } from '../components/shared/StatusBadge';
export { BatchPrintModal } from '../components/modals/BatchPrintModal';
export { PrintOptionsModal } from '../components/modals/PrintOptionsModal';
export { QRScannerModal } from '../components/modals/QRScannerModal';
export { RegistrationModal } from '../components/modals/RegistrationModal';
export type { PrintField } from '../components/modals/PrintOptionsModal';
export { DocumentsManager } from '../modules/documents/DocumentsManager';
export { ConfirmModal } from '../components/shared/ConfirmModal';
export { UsersManagement } from '../modules/admin/executive-operations/components/UsersManagement';
export { UserApprovalPanel } from '../modules/admin/executive-operations/components/UserApprovalPanel';

export const AuditLogsTable = lazyNamedExport(
  () => import('../modules/admin/executive-operations/components/AuditLogsTable'),
  'AuditLogsTable',
);

export { InternalMessagesWindow } from '../modules/admin/executive-operations/messages/InternalMessagesWindow';
export {
  BoardMeetingsPanel,
  BoardFormation,
  BoardManagementHub
} from '../modules/admin/board-governance/board';
