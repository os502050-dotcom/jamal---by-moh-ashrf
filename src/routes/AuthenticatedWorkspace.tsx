import * as React from 'react';
import type {
  AidRequest,
  AidStatus,
  Beneficiary,
  BudgetEntry,
  BudgetEstimate,
  DocAsset,
  InternalMessage,
  Notification,
  StaffMember,
  StaffPayment,
  SystemConfig,
  User,
} from '../types';
import { DashboardShell } from '../components/layout/DashboardShell';
import { AccessDeniedPanel } from '../components/layout/AccessDeniedPanel';
import { getDashboardThemes, type DashboardDesignVariant } from '../components/layout/dashboardThemes';
import { AppRoutes } from './AppRoutes';

type PrintOptionsModalComponent = React.ComponentType<any>;

export interface AuthenticatedWorkspaceProps {
  user: User;
  activeTab: string;
  isTabAuthorized: boolean;
  setActiveTab: (tab: string, adminSubTab?: string) => void;
  isNavItemActive: (itemId: string) => boolean;
  isDarkMode: boolean;
  setIsDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  dashboardDesignVariant: DashboardDesignVariant;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  isSidebarCollapsed: boolean;
  sidebarSearch: string;
  setSidebarSearch: (search: string) => void;
  expandedSections: { [key: string]: boolean };
  setExpandedSections: React.Dispatch<React.SetStateAction<{ [key: string]: boolean }>>;
  onRequestsNavClick: () => void;
  internalMessages: InternalMessage[];
  onLogout: () => void;
  isOnline: boolean;
  isWeak: boolean;
  pendingCount: number;
  syncProgress: number;
  isSyncing: boolean;
  forceSync: () => void;
  lastSyncTime: string | null;
  notifications: Notification[];
  navPointer: number;
  navHistory: string[];
  handleGoBack: () => void;
  handleGoForward: () => void;
  showOrphanRequestsModal: boolean;
  setShowOrphanRequestsModal: (show: boolean) => void;
  requestsTabFilter: AidStatus | 'All' | 'NonApproved' | 'OpenPipeline';
  selectedYear: number;
  setSelectedYear: (year: number) => void;
  availableYears: number[];
  handleCreateOperationalYear: () => void | Promise<void>;
  activeOrgId: string | null;
  activeOrgName: string;
  isSuperAdmin: boolean;
  PrintOptionsModal: PrintOptionsModalComponent;
  beneficiaries: Beneficiary[];
  filteredAidRequests: AidRequest[];
  aidRequests: AidRequest[];
  budgetEntries: BudgetEntry[];
  budgetEstimates: BudgetEstimate[];
  users: User[];
  staffMembers: StaffMember[];
  staffPayments: StaffPayment[];
  logs: unknown[];
  documents: DocAsset[];
  systemConfig: SystemConfig | null;
  isClosingSystem: boolean;
  needRefresh: boolean;
  deferredPrompt: unknown;
  handleSystemExit: () => void;
  handleManualUpdate: () => void;
  handleInstallClick: () => void;
  yearScopedBeneficiaries: Beneficiary[];
  yearScopedAidRequests: AidRequest[];
  yearScopedAllAidRequests: AidRequest[];
  yearScopedAdhaBeneficiaries: Beneficiary[];
  yearScopedRamadanBeneficiaries: Beneficiary[];
  yearScopedWinterBeneficiaries: Beneficiary[];
  yearScopedEducationBeneficiaries: Beneficiary[];
  yearScopedAdhaBudgetEntries: BudgetEntry[];
  yearScopedRamadanBudgetEntries: BudgetEntry[];
  yearScopedWinterBudgetEntries: BudgetEntry[];
  yearScopedEducationBudgetEntries: BudgetEntry[];
  yearScopedBudgetEntries: BudgetEntry[];
  yearScopedBudgetEstimates: BudgetEstimate[];
  dashboardView: React.ReactNode;
  settingsView: React.ReactNode;
  policyView: React.ReactNode | undefined;
}

export function AuthenticatedWorkspace(props: AuthenticatedWorkspaceProps) {
  const {
    user,
    activeTab,
    isTabAuthorized,
    setActiveTab,
    isNavItemActive,
    isDarkMode,
    setIsDarkMode,
    dashboardDesignVariant,
    dashboardView,
    settingsView,
    policyView,
    onLogout,
    onRequestsNavClick,
    ...shellAndRouteProps
  } = props;

  const currentDashboardTheme = getDashboardThemes(isDarkMode)[dashboardDesignVariant];

  return (
    <DashboardShell
      user={user}
      activeTab={activeTab}
      isDarkMode={isDarkMode}
      setIsDarkMode={setIsDarkMode}
      dashboardDesignVariant={dashboardDesignVariant}
      isNavItemActive={isNavItemActive}
      setActiveTab={setActiveTab}
      onRequestsNavClick={onRequestsNavClick}
      onLogout={onLogout}
      currentDashboardTheme={currentDashboardTheme}
      isSidebarOpen={shellAndRouteProps.isSidebarOpen}
      setIsSidebarOpen={shellAndRouteProps.setIsSidebarOpen}
      isSidebarCollapsed={shellAndRouteProps.isSidebarCollapsed}
      sidebarSearch={shellAndRouteProps.sidebarSearch}
      setSidebarSearch={shellAndRouteProps.setSidebarSearch}
      expandedSections={shellAndRouteProps.expandedSections}
      setExpandedSections={shellAndRouteProps.setExpandedSections}
      internalMessages={shellAndRouteProps.internalMessages}
      isOnline={shellAndRouteProps.isOnline}
      isWeak={shellAndRouteProps.isWeak}
      pendingCount={shellAndRouteProps.pendingCount}
      syncProgress={shellAndRouteProps.syncProgress}
      isSyncing={shellAndRouteProps.isSyncing}
      forceSync={shellAndRouteProps.forceSync}
      lastSyncTime={shellAndRouteProps.lastSyncTime}
      notifications={shellAndRouteProps.notifications}
      navPointer={shellAndRouteProps.navPointer}
      navHistory={shellAndRouteProps.navHistory}
      handleGoBack={shellAndRouteProps.handleGoBack}
      handleGoForward={shellAndRouteProps.handleGoForward}
    >
      {!isTabAuthorized ? (
        <AccessDeniedPanel activeTab={activeTab} onGoHome={() => setActiveTab('dashboard')} />
      ) : (
        <AppRoutes
          activeTab={activeTab}
          user={user}
          dashboardDesignVariant={dashboardDesignVariant}
          setActiveTab={setActiveTab}
          setShowOrphanRequestsModal={shellAndRouteProps.setShowOrphanRequestsModal}
          showOrphanRequestsModal={shellAndRouteProps.showOrphanRequestsModal}
          requestsTabFilter={shellAndRouteProps.requestsTabFilter}
          selectedYear={shellAndRouteProps.selectedYear}
          setSelectedYear={shellAndRouteProps.setSelectedYear}
          availableYears={shellAndRouteProps.availableYears}
          handleCreateOperationalYear={shellAndRouteProps.handleCreateOperationalYear}
          activeOrgId={shellAndRouteProps.activeOrgId}
          activeOrgName={shellAndRouteProps.activeOrgName}
          isSuperAdmin={shellAndRouteProps.isSuperAdmin}
          PrintOptionsModal={shellAndRouteProps.PrintOptionsModal}
          beneficiaries={shellAndRouteProps.beneficiaries}
          aidRequests={shellAndRouteProps.aidRequests}
          budgetEntries={shellAndRouteProps.budgetEntries}
          budgetEstimates={shellAndRouteProps.budgetEstimates}
          users={shellAndRouteProps.users}
          staffMembers={shellAndRouteProps.staffMembers}
          staffPayments={shellAndRouteProps.staffPayments}
          internalMessages={shellAndRouteProps.internalMessages}
          logs={shellAndRouteProps.logs}
          notifications={shellAndRouteProps.notifications}
          yearScopedBeneficiaries={shellAndRouteProps.yearScopedBeneficiaries}
          yearScopedAidRequests={shellAndRouteProps.yearScopedAidRequests}
          yearScopedAllAidRequests={shellAndRouteProps.yearScopedAllAidRequests}
          yearScopedAdhaBeneficiaries={shellAndRouteProps.yearScopedAdhaBeneficiaries}
          yearScopedRamadanBeneficiaries={shellAndRouteProps.yearScopedRamadanBeneficiaries}
          yearScopedWinterBeneficiaries={shellAndRouteProps.yearScopedWinterBeneficiaries}
          yearScopedEducationBeneficiaries={shellAndRouteProps.yearScopedEducationBeneficiaries}
          yearScopedAdhaBudgetEntries={shellAndRouteProps.yearScopedAdhaBudgetEntries}
          yearScopedRamadanBudgetEntries={shellAndRouteProps.yearScopedRamadanBudgetEntries}
          yearScopedWinterBudgetEntries={shellAndRouteProps.yearScopedWinterBudgetEntries}
          yearScopedEducationBudgetEntries={shellAndRouteProps.yearScopedEducationBudgetEntries}
          yearScopedBudgetEntries={shellAndRouteProps.yearScopedBudgetEntries}
          yearScopedBudgetEstimates={shellAndRouteProps.yearScopedBudgetEstimates}
          embeddedViews={{
            dashboard: dashboardView,
            settings: settingsView,
            policy: policyView,
          }}
        />
      )}
    </DashboardShell>
  );
}
