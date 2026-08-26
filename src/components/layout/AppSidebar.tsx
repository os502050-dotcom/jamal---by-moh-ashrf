import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Bell,
  Calculator,
  Calendar,
  CalendarCheck,
  ChevronDown,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  MessageSquare,
  Moon,
  Network,
  Search,
  SearchX,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Target,
  Users,
  Users2,
  Wallet,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { BRANDING } from '../../config/branding';
import { User, UserRole, PERMISSIONS, InternalMessage } from '../../types';
import { RoleManager } from '../../services/governance/RoleManager';
import { isTabAllowedByMatrix } from '../../lib/governance/roleMatrix';
import { isSystemAdminRole } from '../../constants/roles';
import { hasPermission, hasFinePermission } from '../../lib/rbac/uiPermissions';
import { NavItem } from './NavItem';
import type { DashboardDesignVariant, DashboardThemeTokens } from './dashboardThemes';

export interface AppSidebarProps {
  user: User | null;
  isDarkMode: boolean;
  dashboardDesignVariant: DashboardDesignVariant;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  isSidebarCollapsed: boolean;
  sidebarSearch: string;
  setSidebarSearch: (search: string) => void;
  expandedSections: { [key: string]: boolean };
  setExpandedSections: React.Dispatch<React.SetStateAction<{ [key: string]: boolean }>>;
  isNavItemActive: (itemId: string) => boolean;
  setActiveTab: (tab: string, adminSubTab?: string) => void;
  onRequestsNavClick: () => void;
  internalMessages: InternalMessage[];
  onLogout: () => void;
  currentDashboardTheme: DashboardThemeTokens;
  activeTab?: string;
}

export function AppSidebar({
  user,
  isDarkMode,
  dashboardDesignVariant,
  isSidebarOpen,
  setIsSidebarOpen,
  isSidebarCollapsed,
  sidebarSearch,
  setSidebarSearch,
  expandedSections,
  setExpandedSections,
  isNavItemActive,
  setActiveTab,
  onRequestsNavClick,
  internalMessages,
  onLogout,
  currentDashboardTheme,
}: AppSidebarProps) {
  const isSuperAdmin =
    user?.isSuperAdmin === true ||
    isSystemAdminRole(user?.role);

  const handleNavItemClick = (itemId: string) => {
    setActiveTab(itemId);
    if (itemId === 'requests') onRequestsNavClick();
    setIsSidebarOpen(false);
  };

  type SidebarNavChild = {
    id: string;
    label: string;
    icon: React.ReactNode;
  };

  type SidebarNavItem = {
    id: string;
    label: string;
    icon: React.ReactNode;
    section: string;
    show: boolean;
    pinInMainNav?: boolean;
    children?: SidebarNavChild[];
  };

  const isBoardNavActive =
    isNavItemActive('admin-board-members') || isNavItemActive('admin-board-meetings-decisions');

  const renderNestedNavItem = (item: SidebarNavItem) => {
    const hasChildren = Boolean(item.children?.length);
    const isMenuExpanded = expandedSections[item.id] === true || (item.id === 'admin-board' && isBoardNavActive);

    if (!hasChildren) {
      return (
        <NavItem
          key={item.id}
          theme={dashboardDesignVariant}
          isDarkMode={isDarkMode}
          active={isNavItemActive(item.id)}
          onClick={() => handleNavItemClick(item.id)}
          icon={item.icon}
          label={item.label}
        />
      );
    }

    return (
      <div key={item.id} className="space-y-0.5">
        <button
          type="button"
          onClick={() => {
            setExpandedSections((prev) => ({
              ...prev,
              administration: true,
              [item.id]: !isMenuExpanded,
            }));
          }}
          className={cn(
            'w-full flex items-center justify-between rounded-lg px-3 py-1.5 transition-all font-bold text-[12.5px] group',
            isNavItemActive(item.id)
              ? isDarkMode
                ? 'bg-slate-800/60 text-white'
                : 'bg-emerald-50 text-emerald-800'
              : isDarkMode
                ? 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
                : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
          )}
        >
          <span className="flex items-center gap-2.5">
            <span className="w-4 h-4 [&>svg]:w-4 [&>svg]:h-4 flex items-center justify-center opacity-80 group-hover:opacity-100">
              {item.icon}
            </span>
            <span className="truncate">{item.label}</span>
          </span>
          <ChevronDown
            className={cn('w-3.5 h-3.5 shrink-0 transition-transform duration-300', !isMenuExpanded && '-rotate-90')}
          />
        </button>
        <AnimatePresence initial={false}>
          {isMenuExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeInOut' }}
              className="overflow-hidden space-y-0.5 pr-2 border-r border-dashed border-slate-100/10 mr-1"
            >
              {item.children?.map((child) => (
                <NavItem
                  key={child.id}
                  theme={dashboardDesignVariant}
                  isDarkMode={isDarkMode}
                  active={isNavItemActive(child.id)}
                  onClick={() => handleNavItemClick(child.id)}
                  icon={child.icon}
                  label={child.label}
                  isSubItem
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <aside
      className={cn(
        'fixed inset-y-0 right-0 z-50 flex flex-col transition-all duration-300 ease-in-out border-l shrink-0 w-80 shadow-2.5xl',
        currentDashboardTheme.sidebar,
        isSidebarOpen ? 'translate-x-0' : 'translate-x-full'
      )}
    >
      <div className="h-full flex flex-col overflow-hidden">
        {/* Sidebar Header */}
        <div className={cn(currentDashboardTheme.sidebarHeader, 'flex items-center justify-between')}>
          <div className="flex items-center gap-2.5">
            <div className="w-14 h-14 flex items-center justify-center overflow-visible shrink-0">
              <img
                src={BRANDING.logos.icon}
                alt={`شعار ${BRANDING.organizationNameAr}`}
                className="w-full h-full object-contain transition-all duration-500 hover:scale-105 filter drop-shadow-[0_0_18px_rgba(255,255,255,0.24)]"
              />
            </div>
            <div className="flex flex-col leading-none transition-all duration-300">
              <span
                className={cn(
                  'font-black text-[13px] leading-tight transition-colors duration-200',
                  isDarkMode ? 'text-white' : 'text-slate-900'
                )}
              >
                {BRANDING.organizationNameAr}
              </span>
              <span
                className={cn(
                  'text-[8px] font-bold tracking-wider mt-0.5 transition-colors duration-200',
                  isDarkMode ? 'text-emerald-400' : 'text-emerald-600'
                )}
              >
                {BRANDING.subtitleAr}
              </span>
            </div>
          </div>
          {/* Sidebar Action Buttons */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Close sidebar button */}
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 hover:bg-slate-500/10 rounded-lg transition-colors cursor-pointer"
              title="إغلاق القائمة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        {/* Quick Search Section */}
        <div className="px-3 py-1.5 border-b border-dashed border-slate-100/10">
          <div className="relative">
            <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="البحث السريع في القائمة..."
              className={cn(
                'w-full pr-8 pl-8 py-1.5 text-[11px] rounded-lg transition-all focus:outline-none focus:ring-2',
                isDarkMode
                  ? 'bg-slate-800/50 border border-slate-700/80 focus:bg-[#1a2236] focus:ring-emerald-500/20 text-slate-100 placeholder-slate-500'
                  : 'bg-slate-50 border border-slate-200/80 focus:bg-white focus:ring-emerald-500/20 text-slate-800 placeholder-slate-400'
              )}
            />
            {sidebarSearch && (
              <button
                onClick={() => setSidebarSearch('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[9px] w-3.5 h-3.5 rounded-full flex items-center justify-center bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 transition-colors"
              >
                ✕
              </button>
            )}
          </div>
        </div>
        <nav className={cn('flex-1 overflow-y-auto space-y-2 p-2.5 px-3', currentDashboardTheme.sidebarNav)}>
          {(() => {
            const navItemsList: SidebarNavItem[] = [
              { id: 'dashboard', label: 'الرئيسية', icon: <Home className="w-5 h-5" />, section: 'core', show: false },
              {
                id: 'field-tasks',
                label: 'مهام اليوم',
                icon: <CalendarCheck className="w-5 h-5" />,
                section: 'core',
                show: RoleManager.isTabAllowed(user?.role || '', 'field-tasks') || Boolean(user?.isSuperAdmin),
              },
              {
                id: 'operating-year',
                label: 'سنة التشغيل',
                icon: <Calendar className="w-5 h-5 text-emerald-600" />,
                section: 'core',
                show:
                  Boolean(user?.isSuperAdmin) ||
                  isSystemAdminRole(user?.role) ||
                  (user?.role !== 'DataEntry' &&
                    (hasFinePermission(user, PERMISSIONS.BUDGET_VIEW) ||
                      hasPermission(user, PERMISSIONS.MANAGE_BUDGET) ||
                      hasPermission(user, PERMISSIONS.MANAGE_USERS))),
              },
              {
                id: 'beneficiaries',
                label: 'إدارة المستفيدين',
                icon: <Users className="w-5 h-5" />,
                section: 'core',
                show:
                  hasFinePermission(user, PERMISSIONS.BENEFICIARIES_VIEW) ||
                  hasPermission(user, PERMISSIONS.VIEW_BENEFICIARIES),
              },
              {
                id: 'secret-cases',
                label: 'حالات خاصة',
                icon: <ShieldAlert className="w-5 h-5 text-amber-400" />,
                section: 'core',
                show: hasPermission(user, PERMISSIONS.VIEW_SECRET_CASES),
              },
              {
                id: 'requests',
                label: 'طلبات المساعدة',
                icon: <FileText className="w-5 h-5" />,
                section: 'core',
                show:
                  hasFinePermission(user, PERMISSIONS.REQUESTS_VIEW) ||
                  hasPermission(user, PERMISSIONS.CREATE_AID_REQUESTS),
              },
              {
                id: 'correspondence',
                label: 'المراسلات',
                icon: (
                  <div className="relative flex items-center justify-center">
                    <MessageSquare className="w-5 h-5" />
                    {internalMessages.filter((m) => m.recipientId === user?.uid && !m.read).length > 0 && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    )}
                  </div>
                ),
                section: 'core',
                show: Boolean(user),
              },

              {
                id: 'eid-adha',
                label: 'موسم عيد الأضحى',
                icon: <Target className="w-5 h-5" />,
                section: 'seasons',
                show: hasFinePermission(user, PERMISSIONS.SEASONS_VIEW) || hasPermission(user, PERMISSIONS.VIEW_REPORTS),
              },
              {
                id: 'ramadan-eid',
                label: 'شهر رمضان وعيد الفطر',
                icon: <Moon className="w-5 h-5" />,
                section: 'seasons',
                show: hasFinePermission(user, PERMISSIONS.SEASONS_VIEW) || hasPermission(user, PERMISSIONS.VIEW_REPORTS),
              },
              {
                id: 'winter-season',
                label: 'موسم فصل الشتاء',
                icon: <Snowflake className="w-5 h-5" />,
                section: 'seasons',
                show: hasFinePermission(user, PERMISSIONS.SEASONS_VIEW) || hasPermission(user, PERMISSIONS.VIEW_REPORTS),
              },
              {
                id: 'education-solidarity',
                label: 'مشروع التكافل التعليمي',
                icon: <GraduationCap className="w-5 h-5" />,
                section: 'seasons',
                show: hasFinePermission(user, PERMISSIONS.SEASONS_VIEW) || hasPermission(user, PERMISSIONS.VIEW_REPORTS),
              },
              {
                id: 'seasons-budget',
                label: 'ميزانية المواسم المستقلة',
                icon: <Calculator className="w-5 h-5" />,
                section: 'seasons',
                show:
                  user?.role !== 'DataEntry' &&
                  (hasFinePermission(user, PERMISSIONS.SEASONS_VIEW) || hasPermission(user, PERMISSIONS.VIEW_REPORTS)),
              },

              {
                id: 'budget',
                label: 'الميزانية العامة',
                icon: <Wallet className="w-5 h-5" />,
                section: 'budget',
                show:
                  user?.role !== 'DataEntry' &&
                  (hasFinePermission(user, PERMISSIONS.BUDGET_VIEW) ||
                    hasPermission(user, PERMISSIONS.MANAGE_BUDGET) ||
                    hasPermission(user, PERMISSIONS.VIEW_REPORTS)),
              },
              {
                id: 'admin-board',
                label: 'مجلس الإدارة',
                icon: <Shield className="w-5 h-5" />,
                section: 'administration',
                show:
                  hasFinePermission(user, PERMISSIONS.BOARD_VIEW) ||
                  hasFinePermission(user, PERMISSIONS.MEETINGS_VIEW) ||
                  isSystemAdminRole(user?.role),
                children: [
                  {
                    id: 'admin-board-members',
                    label: 'تشكيل مجلس الإدارة',
                    icon: <Users2 className="w-4 h-4" />,
                  },
                  {
                    id: 'admin-board-meetings-decisions',
                    label: 'محاضر اجتماعات وقرارات مجلس الإدارة',
                    icon: <FileText className="w-4 h-4" />,
                  },
                ],
              },
              {
                id: 'admin-structure',
                label: 'الهيكل الإداري',
                icon: <Network className="w-5 h-5" />,
                section: 'administration',
                show:
                  hasFinePermission(user, PERMISSIONS.ADMIN_STRUCTURE_VIEW) ||
                  hasPermission(user, PERMISSIONS.MANAGE_USERS) ||
                  isSystemAdminRole(user?.role),
              },
              { id: 'policy-rules', label: 'قواعد الاستحقاق', icon: <ListChecks className="w-5 h-5" />, section: 'policies', show: true },
              { id: 'policy-programs', label: 'البرامج والمحاور', icon: <BarChart3 className="w-5 h-5" />, section: 'policies', show: true },
              { id: 'policy-contact', label: 'المقر والتواصل', icon: <MapPin className="w-5 h-5" />, section: 'policies', show: true },

              {
                id: 'audit-logs',
                label: 'سجل نشاطات البرنامج',
                icon: <ListChecks className="w-5 h-5" />,
                section: 'system',
                show:
                  hasFinePermission(user, PERMISSIONS.AUDIT_LOGS_VIEW) ||
                  user?.role === 'Admin' ||
                  user?.role === 'ExecutiveDirector',
              },
              {
                id: 'notifications',
                label: 'مركز التنبيهات',
                icon: <Bell className="w-5 h-5" />,
                section: 'system',
                show: hasFinePermission(user, PERMISSIONS.NOTIFICATIONS_VIEW),
              },
              { id: 'settings', label: 'إعدادات المنصة', icon: <Settings className="w-5 h-5" />, section: 'system', show: true },
              {
                id: 'super-admin',
                label: 'إدارة برامج مؤسسة جمال الخير (1-2-3)',
                icon: <ShieldCheck className="w-5 h-5 text-blue-500" />,
                section: 'system',
                show: isSuperAdmin || isSystemAdminRole(user?.role),
              },
            ];
            const filteredNavItems = navItemsList.filter((item) => {
              if (!item.show) return false;
              if (!isTabAllowedByMatrix(user, item.id)) return false;
              const query = sidebarSearch.trim().toLowerCase();
              if (!query) return true;
              const childMatch = item.children?.some((child) => child.label.toLowerCase().includes(query));
              return item.label.toLowerCase().includes(query) || Boolean(childMatch);
            });
            if (isSidebarCollapsed) {
              const sections = [
                { id: 'core', title: 'العمليات الأساسية' },
                { id: 'seasons', title: 'المواسم والمشاريع المستقلة' },
                { id: 'budget', title: 'الميزانية العامة' },
                { id: 'administration', title: 'الإدارة' },
                { id: 'policies', title: 'السياسات والأنظمة الداخليّة' },
                { id: 'system', title: 'النظام وسجلات التشغيل' },
              ];
              return (
                <div className="space-y-4">
                  {sections.map((sec) => {
                    const items = filteredNavItems.filter((i) => i.section === sec.id);
                    if (items.length === 0) return null;
                    return (
                      <div
                        key={sec.id}
                        className={cn(
                          'space-y-1.5 pt-3 first:pt-0 border-t border-slate-200/10 first:border-t-0 flex flex-col items-center'
                        )}
                      >
                        {items.map((item) =>
                          item.children?.length ? (
                            <div key={item.id} className="relative">
                              <NavItem
                                theme={dashboardDesignVariant}
                                isDarkMode={isDarkMode}
                                active={isNavItemActive(item.id)}
                                onClick={() => handleNavItemClick('admin-board-members')}
                                icon={item.icon}
                                label={item.label}
                                isCollapsed={true}
                              />
                            </div>
                          ) : (
                            <NavItem
                              key={item.id}
                              theme={dashboardDesignVariant}
                              isDarkMode={isDarkMode}
                              active={isNavItemActive(item.id)}
                              onClick={() => handleNavItemClick(item.id)}
                              icon={item.icon}
                              label={item.label}
                              isCollapsed={true}
                            />
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            }
            if (sidebarSearch.trim()) {
              if (filteredNavItems.length === 0) {
                return (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                    <SearchX className="w-10 h-10 text-slate-400 mb-2 opacity-50" />
                    <p
                      className={cn(
                        'text-xs font-bold',
                        dashboardDesignVariant === 'emerald' ? 'text-slate-500' : 'text-slate-400'
                      )}
                    >
                      لا توجد نتائج مطابقة
                    </p>
                  </div>
                );
              }
              return (
                <div className="space-y-1">
                  {filteredNavItems.map((item) => {
                    const query = sidebarSearch.trim().toLowerCase();
                    const displayItem =
                      query && item.children?.length
                        ? {
                            ...item,
                            children: item.children.filter(
                              (child) =>
                                child.label.toLowerCase().includes(query) ||
                                item.label.toLowerCase().includes(query)
                            ),
                          }
                        : item;
                    return displayItem.children?.length ? (
                      <React.Fragment key={item.id}>{renderNestedNavItem(displayItem)}</React.Fragment>
                    ) : (
                      <NavItem
                        key={item.id}
                        theme={dashboardDesignVariant}
                        isDarkMode={isDarkMode}
                        active={isNavItemActive(item.id)}
                        onClick={() => handleNavItemClick(item.id)}
                        icon={item.icon}
                        label={item.label}
                      />
                    );
                  })}
                </div>
              );
            }
            // Group metadata
            const pinnedNavItems = filteredNavItems.filter((item) => item.pinInMainNav === true);
            const accordionNavItems = filteredNavItems.filter((item) => item.pinInMainNav !== true);
            const sections: Array<{
              id: string;
              title: string;
              icon: React.ReactNode;
              directTab?: string;
            }> = [
              { id: 'core', title: 'العمليات الأساسية', icon: <LayoutDashboard className="w-4 h-4" /> },
              { id: 'seasons', title: 'المواسم والمشاريع المستقلة', icon: <Calendar className="w-4 h-4" /> },
              { id: 'budget', title: 'الميزانية العامة', icon: <Wallet className="w-4 h-4" />, directTab: 'budget' },
              { id: 'administration', title: 'الإدارة', icon: <Network className="w-4 h-4" /> },
              { id: 'policies', title: 'السياسات والأنظمة الداخليّة', icon: <Shield className="w-4 h-4" /> },
              { id: 'system', title: 'النظام وسجلات التشغيل', icon: <Activity className="w-4 h-4" /> },
            ];
            return (
              <div className="space-y-2">
                {pinnedNavItems.length > 0 && (
                  <div className="space-y-0.5 pb-1 border-b border-dashed border-slate-100/10">
                    {pinnedNavItems.map((item) => (
                      <NavItem
                        key={item.id}
                        theme={dashboardDesignVariant}
                        isDarkMode={isDarkMode}
                        active={isNavItemActive(item.id)}
                        onClick={() => handleNavItemClick(item.id)}
                        icon={item.icon}
                        label={item.label}
                      />
                    ))}
                  </div>
                )}
                {sections.map((sec) => {
                  const items = accordionNavItems.filter((i) => i.section === sec.id);
                  if (items.length === 0) return null;
                  const isDirectSection = Boolean(sec.directTab) && items.length <= 1;
                  const isOpen =
                    (!isDirectSection && expandedSections[sec.id] === true) ||
                    (sec.id === 'administration' && isBoardNavActive);
                  return (
                    <div key={sec.id} className="space-y-0.5 transition-all duration-300">
                      {/* Section Header Accordion */}
                      <button
                        type="button"
                        onClick={() => {
                          if (isDirectSection && sec.directTab) {
                            setActiveTab(sec.directTab);
                            setIsSidebarOpen(false);
                            return;
                          }
                          setExpandedSections((prev) => ({ [sec.id]: !isOpen }));
                        }}
                        className={cn(
                          'w-full flex items-center justify-between px-2 py-1.5 rounded-lg transition-all font-black text-[11px] group',
                          isDarkMode
                            ? 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        )}
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'transition-colors',
                              isDarkMode
                                ? 'text-slate-400 group-hover:text-emerald-400'
                                : 'text-slate-500 group-hover:text-emerald-600'
                            )}
                          >
                            {sec.icon}
                          </span>
                          <span>{sec.title}</span>
                        </span>
                        <div className="flex items-center gap-1">
                          {!isDirectSection && (
                            <ChevronDown
                              className={cn('w-3 h-3 transition-transform duration-300', !isOpen && 'transform -rotate-90')}
                            />
                          )}
                        </div>
                      </button>
                      {/* Accordion Body */}
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.25, ease: 'easeInOut' }}
                            className="overflow-hidden space-y-0.5 pr-1 border-r border-dashed border-slate-100/10"
                          >
                            {items.map((item) =>
                              item.children?.length ? (
                                <React.Fragment key={item.id}>{renderNestedNavItem(item)}</React.Fragment>
                              ) : (
                                <NavItem
                                  key={item.id}
                                  theme={dashboardDesignVariant}
                                  isDarkMode={isDarkMode}
                                  active={isNavItemActive(item.id)}
                                  onClick={() => handleNavItemClick(item.id)}
                                  icon={item.icon}
                                  label={item.label}
                                />
                              )
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </nav>
        <div
          className={cn(
            'p-3 border-t transition-colors duration-200',
            isDarkMode ? 'border-slate-800/80' : 'border-slate-100',
            isSidebarCollapsed && 'lg:p-2 lg:flex lg:flex-col lg:items-center'
          )}
        >
          {isSidebarCollapsed ? (
            <div className="hidden lg:flex flex-col items-center gap-3.5 w-full py-1">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center font-black text-xs shadow-md bg-gradient-to-br from-emerald-500 to-teal-600 text-slate-950 shadow-emerald-500/20 relative cursor-pointer"
                title={`${user?.name} - ${user?.role}`}
              >
                {user?.name ? user.name[0] : 'U'}
                <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full border border-slate-900 bg-emerald-500" />
              </div>
              <button
                onClick={onLogout}
                className="w-9 h-9 flex items-center justify-center rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                title="تسجيل خروج آمن"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="w-full">
              <div
                className={cn(
                  'p-3 rounded-xl mb-2.5 border transition-all duration-300 relative overflow-hidden group hover:scale-[1.01] shadow-lg',
                  isDarkMode
                    ? 'bg-slate-800/40 border-slate-800/80 shadow-black/10 hover:bg-slate-800/80 hover:border-slate-700'
                    : 'bg-slate-50 border-slate-200/50 shadow-slate-200/20 hover:bg-slate-100/60 hover:border-slate-200'
                )}
              >
                {/* Visual Accent Glow on Profile Card */}
                <div className="absolute -right-10 -bottom-10 w-24 h-24 rounded-full blur-2xl opacity-10 pointer-events-none transition-all duration-500 group-hover:scale-150 bg-emerald-500" />
                <div className="flex items-center gap-2.5 relative z-10">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center font-black text-xs shadow-md transition-transform duration-300 group-hover:rotate-6 bg-gradient-to-br from-emerald-500 to-teal-600 text-slate-950 shadow-emerald-500/20">
                    {user?.name ? user.name[0] : 'U'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className={cn(
                        'text-xs font-black truncate transition-colors duration-200',
                        isDarkMode ? 'text-white' : 'text-slate-900'
                      )}
                    >
                      {user?.name}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="w-1.5 h-1.5 rounded-full animate-pulse bg-emerald-500" />
                      <p
                        className={cn(
                          'text-[9px] font-bold tracking-tight truncate transition-colors duration-200',
                          isDarkMode ? 'text-slate-400' : 'text-slate-500'
                        )}
                      >
                        {(() => {
                          switch (user?.role) {
                            case UserRole.Admin:
                              return 'مدير النظام';
                            case UserRole.ExecutiveDirector:
                              return 'المدير التنفيذي';
                            case UserRole.AdministrativeDirector:
                              return 'المدير الإداري';
                            case UserRole.FinancialDirector:
                              return 'المدير المالي';
                            case UserRole.DataEntry:
                              return 'مدخل البيانات';
                            case UserRole.FieldResearcher:
                              return 'باحث ميداني';
                            default:
                              return 'مستشار النظام';
                          }
                        })()}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <button
                onClick={onLogout}
                className={cn(
                  'w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg transition-all font-bold text-[11px] ring-offset-background duration-200 hover:scale-[1.01] active:scale-95',
                  isDarkMode
                    ? 'text-red-400 bg-red-500/10 hover:bg-red-500/20'
                    : 'text-red-650 bg-red-50 hover:bg-red-100 text-red-600'
                )}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>تسجيل خروج آمن</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
