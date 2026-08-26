/**
 * Admin module — unified `/admin?tab=` routing (board → BoardAdminShell | structure → AdminShell).
 */

export type AdminTab = 'board' | 'structure';

export type StructurePanel = 'payroll' | 'jobdesc' | 'staff' | 'users';

/** Legacy board hub sections (BoardManagementHub). */
export type BoardSection = 'home' | 'members' | 'meetings' | 'decisions' | 'documents';

/** Sidebar / URL sections for مجلس الإدارة. */
export type BoardNavSection = 'members' | 'meetings-decisions';

const VALID_TABS: AdminTab[] = ['board', 'structure'];
const VALID_PANELS: StructurePanel[] = ['payroll', 'jobdesc', 'staff', 'users'];
const VALID_BOARD_NAV_SECTIONS: BoardNavSection[] = ['members', 'meetings-decisions'];

export const BOARD_NAV_SECTION_LABELS: Record<BoardNavSection, string> = {
  members: 'تشكيل مجلس الإدارة',
  'meetings-decisions': 'محاضر اجتماعات وقرارات مجلس الإدارة',
};

/** Legacy hash routes → canonical admin tab. */
export const LEGACY_ADMIN_ROUTE_REDIRECTS: Record<string, AdminTab> = {
  admin: 'structure',
  'admin-apparatus': 'structure',
  'admin-resources': 'structure',
  'admin-structure': 'structure',
  'admin-board': 'board'
};

export function parseAdminTab(raw: string | null | undefined): AdminTab {
  const normalized = raw?.trim();
  if (normalized === 'board-governance' || normalized === 'board') return 'board';
  if (normalized === 'executive-operations' || normalized === 'structure') return 'structure';
  if (normalized && VALID_TABS.includes(normalized as AdminTab)) {
    return normalized as AdminTab;
  }
  return 'structure';
}

export function parseStructurePanel(raw: string | null | undefined): StructurePanel {
  // The users panel was merged into staff. Existing links and bookmarks still
  // carry ?panel=users, and without this they would land on a panel that no
  // longer renders anything.
  if (raw === 'users') return 'staff';
  if (raw && VALID_PANELS.includes(raw as StructurePanel)) {
    return raw as StructurePanel;
  }
  return 'payroll';
}

export function parseBoardNavSection(raw: string | null | undefined): BoardNavSection {
  const normalized = raw?.trim();
  if (normalized && VALID_BOARD_NAV_SECTIONS.includes(normalized as BoardNavSection)) {
    return normalized as BoardNavSection;
  }
  return 'members';
}

export function buildAdminRoute(
  tab: AdminTab = 'structure',
  options?: { panel?: StructurePanel; boardSection?: BoardNavSection }
): string {
  const params = new URLSearchParams({ tab });
  if (tab === 'structure' && options?.panel && options.panel !== 'payroll') {
    params.set('panel', options.panel);
  }
  if (tab === 'board' && options?.boardSection) {
    params.set('section', options.boardSection);
  }
  return `/admin?${params.toString()}`;
}

export function resolveAdminNavigationPath(tabId: string, _adminSubTab?: string): string | null {
  const legacy = LEGACY_ADMIN_ROUTE_REDIRECTS[tabId];
  if (legacy) return buildAdminRoute(legacy);
  if (tabId === 'admin-board-members') {
    return buildAdminRoute('board', { boardSection: 'members' });
  }
  if (tabId === 'admin-board-meetings-decisions') {
    return buildAdminRoute('board', { boardSection: 'meetings-decisions' });
  }
  if (tabId === 'admin-board') return buildAdminRoute('board', { boardSection: 'members' });
  if (tabId === 'admin-structure') return buildAdminRoute('structure');
  return null;
}

export function resolveAdminPermissionTab(tabId: string): string {
  if (
    tabId === 'admin' ||
    tabId === 'admin-board' ||
    tabId === 'admin-structure' ||
    tabId === 'admin-resources' ||
    tabId === 'admin-apparatus'
  ) {
    return 'admin-apparatus';
  }
  return tabId;
}

export function isAdminSidebarItem(tabId: string): boolean {
  return (
    tabId === 'admin-board' ||
    tabId === 'admin-board-members' ||
    tabId === 'admin-board-meetings-decisions' ||
    tabId === 'admin-structure' ||
    LEGACY_ADMIN_ROUTE_REDIRECTS[tabId] !== undefined
  );
}
