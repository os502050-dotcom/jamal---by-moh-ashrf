import * as React from 'react';
import { useLocation } from 'react-router-dom';
import {
  User,
  UserRole,
  Beneficiary,
  AidRequest,
  AidStatus,
  BudgetEntry,
  BudgetEstimate,
  DocAsset,
  Notification,
  PERMISSIONS,
  StaffMember,
  StaffPayment,
  InternalMessage,
} from '../types';
import { hasPermission, hasFinePermission } from '../lib/rbac/uiPermissions';
import { isSystemAdminRole } from '../constants/roles';
import type { DashboardDesignVariant } from '../components/layout/dashboardThemes';
import { OrphanRequestsModal } from '../components/assistance/OrphanRequestsModal';
import { parseAdminTab, parseBoardNavSection } from '../config/adminModule';
import { useCurrentProgram } from '../modules/admin/hooks/useCurrentProgram';
import { RouteLoadingFallback } from '../components/shared/RouteLoadingFallback';
import { ConfirmModal } from '../components/shared/ConfirmModal';
import { canUserAccessAdminAssistant } from '../lib/ai/adminAssistantAccess';
import { useBeneficiariesData } from '../modules/store/useBeneficiariesData';
import { useAidRequestsData } from '../modules/store/useAidRequestsData';

const AdminAssistantChat = React.lazy(() =>
  import('../modules/ai/components/ChatInterface').then(m => ({ default: m.ChatInterface }))
);
const FieldTasksPanel = React.lazy(() =>
  import('../components/dashboard/FieldTasksPanel').then(m => ({ default: m.FieldTasksPanel }))
);
const OperatingYearPanel = React.lazy(() =>
  import('../components/operating-year/OperatingYearPanel').then(m => ({ default: m.OperatingYearPanel }))
);
const SeasonalProject = React.lazy(() =>
  import('../modules/seasons/components/SeasonalProject').then(m => ({ default: m.SeasonalProject }))
);
const AdminShell = React.lazy(() =>
  import('../modules/admin/AdminShell').then(m => ({ default: m.AdminShell }))
);
const BoardAdminShell = React.lazy(() =>
  import('../modules/admin/BoardAdminShell').then(m => ({ default: m.BoardAdminShell }))
);
const BoardGovernanceShell = React.lazy(() =>
  import('../modules/admin/board-governance/BoardGovernanceShell').then(m => ({ default: m.BoardGovernanceShell }))
);
const BoardMeetingsDecisionsShell = React.lazy(() =>
  import('../modules/admin/board-governance/BoardMeetingsDecisionsShell').then(m => ({ default: m.BoardMeetingsDecisionsShell }))
);
const CorrespondenceShell = React.lazy(() =>
  import('../modules/admin/correspondence/CorrespondenceShell').then(m => ({ default: m.CorrespondenceShell }))
);
const BudgetManager = React.lazy(() =>
  import('../modules/budgets/components/BudgetComponents').then(m => ({ default: m.BudgetManager }))
);
const AuditLogsTable = React.lazy(() =>
  import('../modules/admin/executive-operations/components/AuditLogsTable').then(m => ({ default: m.AuditLogsTable }))
);
const NotificationCenter = React.lazy(() =>
  import('../components/notifications/NotificationCenter').then(m => ({ default: m.NotificationCenter }))
);
const SuperAdminDashboard = React.lazy(() =>
  import('../components/dashboard/SuperAdminDashboard').then(m => ({ default: m.SuperAdminDashboard }))
);
const SeasonsBudget = React.lazy(() =>
  import('../components/SeasonsBudget').then((m) => ({ default: m.SeasonsBudget }))
);
const Reports = React.lazy(() => import('../components/analytics/ReportsPage'));
const BeneficiariesList = React.lazy(() => import('../components/beneficiaries/BeneficiariesList'));
const RequestsList = React.lazy(() => import('../components/assistance/RequestsList'));

type PrintOptionsModalComponent = React.ComponentType<any>;

export interface AppRoutesProps {
  activeTab: string;
  user: User;
  dashboardDesignVariant: DashboardDesignVariant;
  embeddedViews?: {
    dashboard?: React.ReactNode;
    settings?: React.ReactNode;
    policy?: React.ReactNode;
  };
  setActiveTab: (tab: string, adminSubTab?: string) => void;
  setShowOrphanRequestsModal: (show: boolean) => void;
  showOrphanRequestsModal: boolean;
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
  aidRequests: AidRequest[];
  budgetEntries: BudgetEntry[];
  budgetEstimates: BudgetEstimate[];
  users: User[];
  staffMembers: StaffMember[];
  staffPayments: StaffPayment[];
  internalMessages: InternalMessage[];
  logs: unknown[];
  notifications: Notification[];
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
}

export function AppRoutes({
  activeTab,
  user,
  dashboardDesignVariant,
  embeddedViews,
  setActiveTab,
  setShowOrphanRequestsModal,
  showOrphanRequestsModal,
  requestsTabFilter,
  selectedYear,
  setSelectedYear,
  availableYears,
  handleCreateOperationalYear,
  activeOrgId,
  activeOrgName,
  isSuperAdmin,
  PrintOptionsModal,
  beneficiaries,
  aidRequests,
  budgetEntries,
  budgetEstimates,
  users,
  staffMembers,
  staffPayments,
  internalMessages,
  logs,
  notifications,
  yearScopedBeneficiaries,
  yearScopedAidRequests,
  yearScopedAllAidRequests,
  yearScopedAdhaBeneficiaries,
  yearScopedRamadanBeneficiaries,
  yearScopedWinterBeneficiaries,
  yearScopedEducationBeneficiaries,
  yearScopedAdhaBudgetEntries,
  yearScopedRamadanBudgetEntries,
  yearScopedWinterBudgetEntries,
  yearScopedEducationBudgetEntries,
  yearScopedBudgetEntries,
  yearScopedBudgetEstimates,
}: AppRoutesProps) {
  const location = useLocation();
  // RequestsList's Kanban/workflow-triage views intentionally need the
  // COMPLETE aidRequests/beneficiaries sets to show trustworthy per-status
  // counts — unlike BeneficiariesList's card grid, a partial/paginated feed
  // here would silently under-count columns, which is worse than the
  // current full-load approach for a screen people use for triage.
  //
  // Scoping this to only the 'requests' tab (as originally written) turned
  // out to be unsafe: FieldTasksPanel, BudgetManager, and SeasonsBudget also
  // receive the full beneficiaries/aidRequests props from this same
  // component but were never given their own scoped listener, so visiting
  // those tabs silently rendered empty data once the always-on listener
  // from before this refactor was removed. Rather than keep hunting down
  // every current and future consumer one at a time, keep both listeners
  // live for as long as AppRoutes itself is mounted (i.e. for the whole
  // authenticated, org-scoped session) — AppRoutes is the single place
  // nearly every tab's data ultimately flows through, so this is the one
  // safe place to guarantee correctness. The per-screen hooks added
  // elsewhere (BeneficiariesList, AppDashboard, ReportsPage, etc.) are
  // harmless no-ops on top of this thanks to ref-counting.
  useBeneficiariesData(activeOrgId);
  useAidRequestsData(activeOrgId);
  const orphanRequests = React.useMemo(
    () => yearScopedAidRequests.filter((r) => !yearScopedBeneficiaries.some((b) => b.id === r.beneficiaryId)),
    [yearScopedAidRequests, yearScopedBeneficiaries]
  );
  const visibleRequests = React.useMemo(
    () =>
      yearScopedAidRequests.filter((r) => {
        const ben = yearScopedBeneficiaries.find((b) => b.id === r.beneficiaryId);
        if (!ben) return false;
        if (ben.isSecret) return hasPermission(user, PERMISSIONS.VIEW_SECRET_CASES);
        return true;
      }),
    [yearScopedAidRequests, yearScopedBeneficiaries, user]
  );
  const adminSubTab =
    activeTab === 'admin' ? parseAdminTab(new URLSearchParams(location.search).get('tab')) : null;
  const boardSection =
    activeTab === 'admin' && adminSubTab === 'board'
      ? parseBoardNavSection(new URLSearchParams(location.search).get('section'))
      : null;
  const programContext = useCurrentProgram(user);

  return (
    <>
      {activeTab === 'dashboard' && embeddedViews?.dashboard}
      {activeTab === 'field-tasks' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل مهام الميدان..." />}>
          <FieldTasksPanel
            user={user}
            requests={yearScopedAidRequests}
            beneficiaries={yearScopedBeneficiaries}
            theme={dashboardDesignVariant}
            onOpenBeneficiarySearch={() => setActiveTab('beneficiaries')}
          />
        </React.Suspense>
      )}
      {activeTab === 'beneficiaries' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل سجل المستفيدين..." />}>
          <BeneficiariesList
            theme={dashboardDesignVariant}
            beneficiaries={yearScopedBeneficiaries.filter((b) => !b.isSecret)}
            user={user}
            requests={yearScopedAllAidRequests}
            adhaBeneficiaries={yearScopedAdhaBeneficiaries}
            ramadanBeneficiaries={yearScopedRamadanBeneficiaries}
            winterBeneficiaries={yearScopedWinterBeneficiaries}
            educationBeneficiaries={yearScopedEducationBeneficiaries}
          />
        </React.Suspense>
      )}
      {activeTab === 'secret-cases' && hasPermission(user, PERMISSIONS.VIEW_SECRET_CASES) && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل الحالات الخاصة..." />}>
          <BeneficiariesList
            theme={dashboardDesignVariant}
            beneficiaries={yearScopedBeneficiaries.filter((b) => b.isSecret)}
            user={user}
            requests={yearScopedAllAidRequests}
            isSecretMode={true}
            adhaBeneficiaries={yearScopedAdhaBeneficiaries}
            ramadanBeneficiaries={yearScopedRamadanBeneficiaries}
            winterBeneficiaries={yearScopedWinterBeneficiaries}
            educationBeneficiaries={yearScopedEducationBeneficiaries}
          />
        </React.Suspense>
      )}
      {activeTab === 'operating-year' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل السنة التشغيلية..." />}>
          <OperatingYearPanel
            user={user}
            organizationId={activeOrgId}
            organizationName={activeOrgName}
            selectedYear={selectedYear}
            setSelectedYear={setSelectedYear}
            availableYears={availableYears}
            onCreateYear={handleCreateOperationalYear}
            beneficiaries={beneficiaries}
            aidRequests={aidRequests}
            budgetEntries={budgetEntries}
            budgetEstimates={budgetEstimates}
          />
        </React.Suspense>
      )}
      {activeTab === 'requests' &&
        (() => {
          const canDeleteOrphans =
            user &&
            (isSystemAdminRole(user.role) ||
              user.isSuperAdmin ||
              user.role === UserRole.Admin ||
              hasFinePermission(user, PERMISSIONS.REQUESTS_DELETE));
          return (
            <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل سجل طلبات المساعدة..." />}>
              {orphanRequests.length > 0 && (
                <div className="mb-4 rounded-3xl border border-amber-200 bg-amber-50 p-5 text-amber-900 shadow-sm">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-black">طلبات غير مرتبطة بمستفيد</h3>
                      <p className="mt-1 text-xs font-bold leading-6">
                        يوجد {orphanRequests.length} طلب غير مرتبط بمستفيد داخل البرنامج النشط. اعرض القائمة قبل
                        الحذف أو التصحيح.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowOrphanRequestsModal(true)}
                      className="shrink-0 rounded-2xl bg-amber-800 px-5 py-3 text-xs font-black text-white shadow-sm hover:bg-amber-900"
                    >
                      عرض السجلات اليتيمة ({orphanRequests.length})
                    </button>
                  </div>
                </div>
              )}
              <RequestsList
                theme={dashboardDesignVariant}
                requests={visibleRequests}
                beneficiaries={yearScopedBeneficiaries}
                user={user}
                initialFilter={requestsTabFilter}
                key={`${requestsTabFilter}-${selectedYear}`}
              />
              {showOrphanRequestsModal && orphanRequests.length > 0 && (
                <OrphanRequestsModal
                  orphanRequests={orphanRequests}
                  organizationId={activeOrgId}
                  userId={user.uid}
                  canDelete={Boolean(canDeleteOrphans)}
                  onClose={() => setShowOrphanRequestsModal(false)}
                />
              )}
            </React.Suspense>
          );
        })()}
      {activeTab === 'eid-adha' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل موسم عيد الأضحى..." />}>
          <SeasonalProject
            theme={dashboardDesignVariant}
            user={user}
            beneficiaries={yearScopedAdhaBeneficiaries}
            budgetEntries={yearScopedAdhaBudgetEntries}
            title="موسم عيد الأضحى المبارك"
            subtitle="النظام المستقل لإدارة وتوزيع موسم عيد الأضحى"
            collectionName="adhaBeneficiaries"
            budgetCollectionName="adhaBudget"
            activityPrefix="أضحى"
            mainBeneficiaries={yearScopedBeneficiaries}
            organizationName={activeOrgName}
            selectedYear={selectedYear}
            ConfirmModal={ConfirmModal}
            PrintOptionsModal={PrintOptionsModal}
          />
        </React.Suspense>
      )}
      {activeTab === 'ramadan-eid' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل موسم رمضان..." />}>
          <SeasonalProject
            theme={dashboardDesignVariant}
            user={user}
            beneficiaries={yearScopedRamadanBeneficiaries}
            budgetEntries={yearScopedRamadanBudgetEntries}
            title="شهر رمضان المبارك وعيد الفطر"
            subtitle="النظام المستقل لإدارة وتوزيع معونات رمضان وعيد الفطر"
            collectionName="ramadanBeneficiaries"
            budgetCollectionName="ramadanBudget"
            activityPrefix="رمضان"
            mainBeneficiaries={yearScopedBeneficiaries}
            organizationName={activeOrgName}
            selectedYear={selectedYear}
            ConfirmModal={ConfirmModal}
            PrintOptionsModal={PrintOptionsModal}
          />
        </React.Suspense>
      )}
      {activeTab === 'winter-season' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل موسم الشتاء..." />}>
          <SeasonalProject
            theme={dashboardDesignVariant}
            user={user}
            beneficiaries={yearScopedWinterBeneficiaries}
            budgetEntries={yearScopedWinterBudgetEntries}
            title="موسم فصل الشتاء"
            subtitle="النظام المستقل لإدارة وتوزيع معونات الشتاء"
            collectionName="winterBeneficiaries"
            budgetCollectionName="winterBudget"
            activityPrefix="شتاء"
            mainBeneficiaries={yearScopedBeneficiaries}
            organizationName={activeOrgName}
            selectedYear={selectedYear}
            ConfirmModal={ConfirmModal}
            PrintOptionsModal={PrintOptionsModal}
          />
        </React.Suspense>
      )}
      {activeTab === 'education-solidarity' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل مشروع التكافل التعليمي..." />}>
          <SeasonalProject
            theme={dashboardDesignVariant}
            user={user}
            beneficiaries={yearScopedEducationBeneficiaries}
            budgetEntries={yearScopedEducationBudgetEntries}
            title="مشروع التكافل التعليمي"
            subtitle="النظام المستقل لإدارة وتعبئة وتوزيع دعم ومساعدات التعليم"
            collectionName="educationBeneficiaries"
            budgetCollectionName="educationBudget"
            activityPrefix="تعليم"
            mainBeneficiaries={yearScopedBeneficiaries}
            organizationName={activeOrgName}
            selectedYear={selectedYear}
            ConfirmModal={ConfirmModal}
            PrintOptionsModal={PrintOptionsModal}
          />
        </React.Suspense>
      )}
      {activeTab === 'seasons-budget' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل ميزانية المواسم..." />}>
          <SeasonsBudget
            theme={dashboardDesignVariant}
            user={user}
            adhaBudgetEntries={yearScopedAdhaBudgetEntries}
            ramadanBudgetEntries={yearScopedRamadanBudgetEntries}
            winterBudgetEntries={yearScopedWinterBudgetEntries}
            educationBudgetEntries={yearScopedEducationBudgetEntries}
            generalBudgetEntries={yearScopedBudgetEntries}
            adhaBeneficiaries={yearScopedAdhaBeneficiaries}
            ramadanBeneficiaries={yearScopedRamadanBeneficiaries}
            winterBeneficiaries={yearScopedWinterBeneficiaries}
            educationBeneficiaries={yearScopedEducationBeneficiaries}
            generalBeneficiaries={yearScopedBeneficiaries}
            requests={yearScopedAllAidRequests}
            selectedYear={selectedYear}
          />
        </React.Suspense>
      )}
      {activeTab === 'correspondence' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل المراسلات..." />}>
          <CorrespondenceShell
            theme={dashboardDesignVariant}
            user={user}
            users={users}
            internalMessages={internalMessages}
          />
        </React.Suspense>
      )}
      {activeTab === 'admin' && adminSubTab === 'structure' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل الهيكل الإداري..." />}>
          <AdminShell
            user={user}
            users={users}
            staffMembers={staffMembers}
            staffPayments={staffPayments}
            budgetEntries={budgetEntries}
          />
        </React.Suspense>
      )}
      {activeTab === 'admin' && adminSubTab === 'board' && boardSection && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل إدارة المجلس..." />}>
          <BoardAdminShell section={boardSection}>
            {boardSection === 'members' && (
              <BoardGovernanceShell user={user} programContext={programContext} />
            )}
            {boardSection === 'meetings-decisions' && (
              <BoardMeetingsDecisionsShell
                user={user}
                users={users}
                programContext={programContext}
                theme={dashboardDesignVariant}
              />
            )}
          </BoardAdminShell>
        </React.Suspense>
      )}
      {activeTab === 'budget' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل الميزانية..." />}>
          <BudgetManager
            theme={dashboardDesignVariant}
            organizationName={activeOrgName}
            entries={yearScopedBudgetEntries}
            budgetEstimates={yearScopedBudgetEstimates}
            user={user}
            requests={yearScopedAllAidRequests}
            beneficiaries={yearScopedBeneficiaries}
            adhaBudgetEntries={yearScopedAdhaBudgetEntries}
            ramadanBudgetEntries={yearScopedRamadanBudgetEntries}
            winterBudgetEntries={yearScopedWinterBudgetEntries}
            educationBudgetEntries={yearScopedEducationBudgetEntries}
            PrintOptionsModal={PrintOptionsModal}
            selectedYear={selectedYear}
          />
        </React.Suspense>
      )}
      {activeTab === 'audit-logs' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل سجل التدقيق..." />}>
          <AuditLogsTable theme={dashboardDesignVariant} logs={logs} users={users} />
        </React.Suspense>
      )}
      {activeTab === 'notifications' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل الإشعارات..." />}>
          <NotificationCenter notifications={notifications} user={user} onNavigate={setActiveTab} />
        </React.Suspense>
      )}
      {activeTab === 'super-admin' && (isSuperAdmin || isSystemAdminRole(user.role)) && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل لوحة المشرف العام..." />}>
          <SuperAdminDashboard />
        </React.Suspense>
      )}
      {activeTab === 'admin-assistant' && canUserAccessAdminAssistant(user) && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل المساعد الإداري..." />}>
          <AdminAssistantChat organizationId={activeOrgId ?? undefined} />
        </React.Suspense>
      )}
      {activeTab === 'reports' && (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل محرك التقارير الذكي..." />}>
          <Reports
            theme={dashboardDesignVariant}
            beneficiaries={yearScopedBeneficiaries}
            requests={yearScopedAllAidRequests}
            user={user}
            budgetEntries={yearScopedBudgetEntries}
            organizationName={activeOrgName}
            selectedYear={selectedYear}
          />
        </React.Suspense>
      )}
      {activeTab === 'settings' && embeddedViews?.settings}
      {activeTab.startsWith('policy-') && embeddedViews?.policy}
    </>
  );
}
