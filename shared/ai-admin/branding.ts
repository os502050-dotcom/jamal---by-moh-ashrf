/** Shared branding constants for admin AI reports (client + server). */
export const AI_ADMIN_BRANDING = {
  organizationNameAr: 'مؤسسة جمال الخير',
  organizationFullNameAr:
    'مؤسسة جمال الخير للتنمية المستدامة والتكافل الاجتماعي',
  logos: {
    /** Primary logo for HTML report headers */
    report: '/branding/logo-print.png',
    main: '/branding/logo-main.png',
    icon: '/branding/logo-icon.png'
  },
  colors: {
    primaryGreen: '#0F6A35',
    tableHeader: '#2c3e50'
  }
} as const;

export function resolveAdminReportLogoUrl(override?: string): string {
  return override || AI_ADMIN_BRANDING.logos.report;
}
