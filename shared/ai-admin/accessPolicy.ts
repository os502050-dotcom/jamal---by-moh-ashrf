/** Permissions that may use the administrative AI assistant. */
export const AI_ADMIN_QUERY_PERMISSIONS = [
  'admin:view',
  'view_reports',
  'export_reports',
  'manage_finance',
  'access_board_reports',
  'manage_users',
  'reports:view'
] as const;

export function canUseAiAdminAssistant(permissions: readonly string[], isSuperAdmin: boolean): boolean {
  if (isSuperAdmin) return true;
  return AI_ADMIN_QUERY_PERMISSIONS.some(permission => permissions.includes(permission));
}
