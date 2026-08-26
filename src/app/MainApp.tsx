import * as React from 'react';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { toast } from 'sonner';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  auth,
  db,
  signOut,
  setDoc,
  logActivity
} from '../firebase';
import {
  User,
  Beneficiary,
  AidRequest,
  AidStatus,
  BudgetEntry,
  BudgetEstimate
} from '../types';
import { recoveryEngine } from '../services/recovery/RecoveryEngine';
import { useOrganization } from '../components/dashboard/OrganizationContext';
import { useSync } from '../context/SyncContext';
import { useEnterpriseStore } from '../modules/store/useEnterpriseStore';
import { normalizeBrandText, getBrandedOrganizationName } from '../config/branding';
import { scopeTenantCollections, collectOrganizationYears } from '../lib/dashboard/tenantScope';
import { doc } from '../lib/tenant/firestoreScope';
import { setActiveOrgNameModule } from '../lib/tenant/activeOrgName';
import { syncActiveOrgId } from '../lib/tenant/orgContext';
import { AuthenticatedWorkspace } from '../routes/AuthenticatedWorkspace';
import { useAppNavigation } from '../routes/useAppNavigation';
import { RouteLoadingFallback } from '../components/shared/RouteLoadingFallback';
import { PrintOptionsModal } from '../components/modals/PrintOptionsModal';
import { isUserApprovedForAccess } from '../lib/auth/userAccess';
import { useAuthFlow, AuthGateScreen, AuthLoadingScreens } from './auth';

const AppDashboard = React.lazy(() =>
  import('../components/dashboard/AppDashboard').then(m => ({ default: m.AppDashboard }))
);
const SettingsPanel = React.lazy(() =>
  import('../components/settings/SettingsPanel').then(m => ({ default: m.SettingsPanel }))
);
const PolicyContent = React.lazy(() =>
  import('../components/policy/PolicyContent').then(m => ({ default: m.PolicyContent }))
);

export function MainApp({ user, setUser }: { user: User | null, setUser: any }) {
  const { isOnline, isWeak, pendingCount, isSyncing, lastSyncTime, syncProgress, forceSync, queueOperation } = useSync();
  const {
    activeTab,
    isNavItemActive,
    isTabAuthorized,
    setActiveTab,
    location,
    navigate,
  } = useAppNavigation(user);
  const authFlow = useAuthFlow({ user, setUser, location, navigate });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isClosingSystem, setIsClosingSystem] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [requestsTabFilter, setRequestsTabFilter] = useState<AidStatus | 'All' | 'NonApproved' | 'OpenPipeline'>('All');
  const [showOrphanRequestsModal, setShowOrphanRequestsModal] = useState(false);
  const [dashboardDesignVariant, setDashboardDesignVariant] = useState<'emerald' | 'professional' | 'warm'>('emerald');
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('theme-mode');
    return saved !== 'light'; // default to true (dark mode)
  });
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme-mode', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme-mode', 'light');
    }
  }, [isDarkMode]);
  // Record active route session & restore context after unexpected browser reload or crash
  useEffect(() => {
    if (user && location.pathname && location.pathname !== '/' && location.pathname !== '/login') {
      recoveryEngine.saveSessionState(location.pathname);
    }
  }, [location.pathname, user]);
  useEffect(() => {
    if (user) {
      const recovered = recoveryEngine.getSessionState();
      if (recovered && recovered.currentRoute && recovered.currentRoute !== '/' && recovered.currentRoute !== '/login') {
        if (location.pathname === '/' || location.pathname === '') {
          navigate(recovered.currentRoute, { replace: true });
        }
      }
    }
  }, [user]);
  const [expandedSections, setExpandedSections] = useState<{ [key: string]: boolean }>({
    core: false,
    seasons: false,
    administration: false,
    policies: false,
    system: false
  });
  const [sidebarSearch, setSidebarSearch] = useState('');
  const { activeOrgId, currentOrganization, switchOrganization, isSuperAdmin, organizationsList, orgReady } = useOrganization();
  const activeOrgNameRaw = (
    currentOrganization?.branding?.organizationNameAr ||
    currentOrganization?.organizationName ||
    getBrandedOrganizationName(activeOrgId)
  );
  const activeOrgName = normalizeBrandText(activeOrgNameRaw);
  setActiveOrgNameModule(activeOrgName);
  const calendarYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(() => {
    const storedYear = localStorage.getItem('wama_runtime_selected_year');
    return Number(storedYear) || calendarYear;
  });
  useEffect(() => {
    const orgKey = `wama_selected_year_${activeOrgId || 'default'}`;
    const storedYear = localStorage.getItem(orgKey);
    setSelectedYear(Number(storedYear) || calendarYear);
  }, [activeOrgId, calendarYear]);
  useEffect(() => {
    localStorage.setItem('wama_runtime_selected_year', String(selectedYear));
    localStorage.setItem(`wama_selected_year_${activeOrgId || 'default'}`, String(selectedYear));
  }, [activeOrgId, selectedYear]);
  // Synchronously enforce isolation scoping parameters during the React render block itself
  if (activeOrgId) {
    syncActiveOrgId(activeOrgId);
  }
  useEffect(() => {
    if (currentOrganization?.branding?.primaryColor) {
      setDashboardDesignVariant(currentOrganization.branding.primaryColor as any);
    }
  }, [currentOrganization]);
  // Handle PWA installation prompt
  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);
  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };
  const swRegistration = useRegisterSW({
    onRegistered(r) {
      // Check for updates every 30 minutes
      if (r) {
        setInterval(() => {
          r.update();
        }, 30 * 60 * 1000);
      }
    },
    onRegisterError(error) {
      console.error('SW registration error', error);
    },
  });
  const needRefresh = swRegistration.needRefresh?.[0] ?? false;
  const setNeedRefresh = swRegistration.needRefresh?.[1] ?? (() => undefined);
  const updateServiceWorker = swRegistration.updateServiceWorker ?? (async () => undefined);
  useEffect(() => {
    if (needRefresh) {
      toast.info('تحديث جديد متاح للنظام', {
        description: 'اضغط على زر التحديث لتطبيق آخر التحسينات والإصلاحات.',
        action: {
          label: 'تحديث الآن',
          onClick: () => updateServiceWorker(true),
        },
        duration: 15000,
      });
    }
  }, [needRefresh, updateServiceWorker]);
  const handleManualUpdate = async () => {
    if (needRefresh) {
      await updateServiceWorker(true);
    } else {
      // Try to register and update immediately
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration) {
          toast.promise(registration.update(), {
            loading: 'جاري البحث عن تحديثات...',
            success: 'تم فحص النظام. سيتم إعادة تشغيل النسخة الحالية للتأكد من المزامنة.',
            error: 'حدث خطأ أثناء البحث عن التحديثات'
          });
          
          // Small delay before reload
          setTimeout(() => {
            window.location.reload();
          }, 2500);
        } else {
          window.location.reload();
        }
      } else {
        window.location.reload();
      }
    }
  };
  // Subscribing to Zustand Store for Enterprise States using Selective Selectors
  const beneficiaries = useEnterpriseStore(state => state.beneficiaries);
  const aidRequests = useEnterpriseStore(state => state.aidRequests);
  const users = useEnterpriseStore(state => state.users);
  const notifications = useEnterpriseStore(state => state.notifications);
  const internalMessages = useEnterpriseStore(state => state.internalMessages);
  const documents = useEnterpriseStore(state => state.documents);
  const budgetEntries = useEnterpriseStore(state => state.budgetEntries);
  const budgetEstimates = useEnterpriseStore(state => state.budgetEstimates);
  const staffMembers = useEnterpriseStore(state => state.staffMembers);
  const staffPayments = useEnterpriseStore(state => state.staffPayments);
  const adhaBeneficiaries = useEnterpriseStore(state => state.adhaBeneficiaries);
  const adhaBudgetEntries = useEnterpriseStore(state => state.adhaBudgetEntries);
  const ramadanBeneficiaries = useEnterpriseStore(state => state.ramadanBeneficiaries);
  const ramadanBudgetEntries = useEnterpriseStore(state => state.ramadanBudgetEntries);
  const winterBeneficiaries = useEnterpriseStore(state => state.winterBeneficiaries);
  const winterBudgetEntries = useEnterpriseStore(state => state.winterBudgetEntries);
  const educationBeneficiaries = useEnterpriseStore(state => state.educationBeneficiaries);
  const educationBudgetEntries = useEnterpriseStore(state => state.educationBudgetEntries);
  const logs = useEnterpriseStore(state => state.logs);
  const meetings = useEnterpriseStore(state => state.meetings);
  const systemConfig = useEnterpriseStore(state => state.systemConfig);
  const initListeners = useEnterpriseStore(state => state.initListeners);
  const [selectedBudgetYear, setSelectedBudgetYear] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [requestFilter, setRequestFilter] = useState<AidStatus | 'All'>('All');
  // Custom navigation history for the Back / Forward buttons
  const [navHistory, setNavHistory] = useState<string[]>([]);
  const [navPointer, setNavPointer] = useState<number>(-1);
  useEffect(() => {
    // Only track history when user is logged in
    if (!user) {
      setNavHistory([]);
      setNavPointer(-1);
      return;
    }
    const currentPath = location.pathname;
    
    // First route initialization
    if (navHistory.length === 0) {
      setNavHistory([currentPath]);
      setNavPointer(0);
      return;
    }
    // Ignore if same path
    if (navHistory[navPointer] === currentPath) {
      return;
    }
    // Checking back navigation match
    if (navPointer > 0 && navHistory[navPointer - 1] === currentPath) {
      setNavPointer(navPointer - 1);
      return;
    }
    // Checking forward navigation match
    if (navPointer < navHistory.length - 1 && navHistory[navPointer + 1] === currentPath) {
      setNavPointer(navPointer + 1);
      return;
    }
    // Otherwise, completely new manual tab/navigation
    const updatedHistory = navHistory.slice(0, navPointer + 1);
    setNavHistory([...updatedHistory, currentPath]);
    setNavPointer(updatedHistory.length);
  }, [location.pathname, user]);
  const handleGoBack = useCallback(() => {
    if (navPointer > 0) {
      navigate(navHistory[navPointer - 1]);
    }
  }, [navPointer, navHistory, navigate]);
  const handleGoForward = useCallback(() => {
    if (navPointer < navHistory.length - 1) {
      navigate(navHistory[navPointer + 1]);
    }
  }, [navPointer, navHistory, navigate]);
  // Login transition auto-routing to dashboard
  const prevUserUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (user && orgReady && isUserApprovedForAccess(user) && !authFlow.isPendingApproval && (!systemConfig?.isLocked || user.role === 'Admin')) {
      if (prevUserUidRef.current !== user.uid) {
        navigate('/dashboard', { replace: true });
        prevUserUidRef.current = user.uid;
      }
    } else if (!user) {
      prevUserUidRef.current = null;
    }
  }, [user, orgReady, authFlow.isPendingApproval, systemConfig?.isLocked, navigate]);
  const filteredAidRequests = useMemo(() => {
    if (!user) return [];
    if (user.role === 'DataEntry') {
      return aidRequests.filter(req => req.status !== AidStatus.Paid);
    }
    return aidRequests;
  }, [aidRequests, user]);
  const tenantScoped = useMemo(
    () =>
      scopeTenantCollections(
        {
          beneficiaries,
          aidRequests,
          filteredAidRequests,
          budgetEntries,
          budgetEstimates,
          adhaBeneficiaries: adhaBeneficiaries as unknown as Beneficiary[],
          ramadanBeneficiaries: ramadanBeneficiaries as unknown as Beneficiary[],
          winterBeneficiaries: winterBeneficiaries as unknown as Beneficiary[],
          educationBeneficiaries: educationBeneficiaries as unknown as Beneficiary[],
          adhaBudgetEntries: adhaBudgetEntries as unknown as BudgetEntry[],
          ramadanBudgetEntries: ramadanBudgetEntries as unknown as BudgetEntry[],
          winterBudgetEntries: winterBudgetEntries as unknown as BudgetEntry[],
          educationBudgetEntries: educationBudgetEntries as unknown as BudgetEntry[]
        },
        activeOrgId,
        selectedYear,
        calendarYear
      ),
    [
      beneficiaries,
      aidRequests,
      filteredAidRequests,
      budgetEntries,
      budgetEstimates,
      adhaBeneficiaries,
      ramadanBeneficiaries,
      winterBeneficiaries,
      educationBeneficiaries,
      adhaBudgetEntries,
      ramadanBudgetEntries,
      winterBudgetEntries,
      educationBudgetEntries,
      activeOrgId,
      selectedYear,
      calendarYear
    ]
  );
  const {
    beneficiaries: yearScopedBeneficiaries,
    filteredAidRequests: yearScopedAidRequests,
    aidRequests: yearScopedAllAidRequests,
    budgetEntries: yearScopedBudgetEntries,
    budgetEstimates: yearScopedBudgetEstimates,
    adhaBeneficiaries: yearScopedAdhaBeneficiaries,
    ramadanBeneficiaries: yearScopedRamadanBeneficiaries,
    winterBeneficiaries: yearScopedWinterBeneficiaries,
    educationBeneficiaries: yearScopedEducationBeneficiaries,
    adhaBudgetEntries: yearScopedAdhaBudgetEntries,
    ramadanBudgetEntries: yearScopedRamadanBudgetEntries,
    winterBudgetEntries: yearScopedWinterBudgetEntries,
    educationBudgetEntries: yearScopedEducationBudgetEntries
  } = tenantScoped;
  const availableYears = useMemo(() => {
    const seed = [2025, 2026, 2027, 2028, calendarYear - 1, calendarYear, calendarYear + 1, calendarYear + 2, selectedYear];
    return collectOrganizationYears(
      [
        beneficiaries,
        aidRequests,
        budgetEntries,
        budgetEstimates,
        adhaBeneficiaries,
        ramadanBeneficiaries,
        winterBeneficiaries,
        educationBeneficiaries,
        adhaBudgetEntries,
        ramadanBudgetEntries,
        winterBudgetEntries,
        educationBudgetEntries
      ],
      activeOrgId,
      calendarYear,
      seed
    );
  }, [
    adhaBeneficiaries,
    adhaBudgetEntries,
    aidRequests,
    beneficiaries,
    budgetEntries,
    budgetEstimates,
    calendarYear,
    educationBeneficiaries,
    educationBudgetEntries,
    ramadanBeneficiaries,
    ramadanBudgetEntries,
    selectedYear,
    winterBeneficiaries,
    winterBudgetEntries,
    activeOrgId
  ]);
  const handleCreateOperationalYear = useCallback(async () => {
    const nextYear = Math.max(...availableYears, selectedYear) + 1;
    setSelectedYear(nextYear);
    toast.success(`تم بدء سنة تشغيل ${nextYear} بدون حذف أو نسخ بيانات السنوات السابقة`);
    if (user) {
      try {
        await logActivity(user.uid, 'إنشاء سنة تشغيل', `تم اختيار سنة تشغيل جديدة ${nextYear} داخل ${activeOrgName}`);
      } catch (error) {
        console.warn('Failed to log operational year creation:', error);
      }
    }
  }, [activeOrgName, availableYears, selectedYear, user]);
  // Unified firestore listening pipeline synced through Zustand
  useEffect(() => {
    if (!user || !activeOrgId || !isUserApprovedForAccess(user)) return;
    const unsub = initListeners(user, activeOrgId);
    return () => unsub();
  }, [user?.uid, user?.role, user?.status, activeOrgId, initListeners]);
  const handleSystemExit = async () => {
    try {
      const tauriWindow = await import('@tauri-apps/api/window');
      await tauriWindow.getCurrentWindow().close();
    } catch (error) {
      await signOut(auth);
      toast.info('بيئة الويب لا تسمح بإغلاق التطبيق بالكامل؛ تم تسجيل خروج المستخدم الحالي بأمان.');
    }
  };
  const toggleSystemLock = async () => {
    if (user?.role !== 'Admin') return;
    if (!systemConfig) return;
    try {
      setIsClosingSystem(true);
      const newStatus = !systemConfig.isLocked;
      await setDoc(doc(db, 'systemConfig', 'main'), {
        ...systemConfig,
        isLocked: newStatus,
        updatedBy: user.uid,
        updatedAt: new Date().toISOString()
      });
      
      await logActivity(user.uid, newStatus ? 'إغلاق النظام' : 'فتح النظام', newStatus ? 'تم إغلاق النظام عن جميع المستخدمين' : 'تم إعادة فتح النظام للجميع');
      toast.success(newStatus ? 'تم إغلاق النظام بالكامل بنجاح' : 'تم فتح النظام لجميع المستخدمين');
    } catch (error) {
      console.error("Error toggling system lock:", error);
      toast.error('حدث خطأ أثناء تغيير حالة النظام');
    } finally {
      setIsClosingSystem(false);
    }
  };
  const authLoadingScreen = (
    <AuthLoadingScreens
      loading={authFlow.loading}
      user={user}
      orgReady={orgReady}
      activeOrgId={activeOrgId}
      onLogout={authFlow.handleLogout}
      onRetry={authFlow.retryProfileRepair}
      sessionDegraded={authFlow.sessionDegraded}
      profileRepairFailed={authFlow.profileRepairFailed}
      profileRepairAttempting={authFlow.profileRepairAttempting}
    />
  );
  if (authFlow.loading) return authLoadingScreen;
  if (user && !orgReady && !activeOrgId) return authLoadingScreen;
  const canAccessDashboard = Boolean(
    user?.uid &&
    user?.role &&
    orgReady &&
    activeOrgId &&
    isUserApprovedForAccess(user) &&
    !authFlow.isPendingApproval &&
    !(systemConfig?.isLocked && user?.role !== 'Admin')
  );
  if (!canAccessDashboard) {
    return <AuthGateScreen user={user} auth={authFlow} />;
  }

  return (
    <AuthenticatedWorkspace
      user={user!}
      activeTab={activeTab}
      isTabAuthorized={isTabAuthorized}
      setActiveTab={setActiveTab}
      isNavItemActive={isNavItemActive}
      isDarkMode={isDarkMode}
      setIsDarkMode={setIsDarkMode}
      dashboardDesignVariant={dashboardDesignVariant}
      isSidebarOpen={isSidebarOpen}
      setIsSidebarOpen={setIsSidebarOpen}
      isSidebarCollapsed={isSidebarCollapsed}
      sidebarSearch={sidebarSearch}
      setSidebarSearch={setSidebarSearch}
      expandedSections={expandedSections}
      setExpandedSections={setExpandedSections}
      onRequestsNavClick={() => setRequestsTabFilter('All')}
      internalMessages={internalMessages}
      onLogout={authFlow.handleLogout}
      isOnline={isOnline}
      isWeak={isWeak}
      pendingCount={pendingCount}
      syncProgress={syncProgress}
      isSyncing={isSyncing}
      forceSync={forceSync}
      lastSyncTime={lastSyncTime}
      notifications={notifications}
      navPointer={navPointer}
      navHistory={navHistory}
      handleGoBack={handleGoBack}
      handleGoForward={handleGoForward}
      showOrphanRequestsModal={showOrphanRequestsModal}
      setShowOrphanRequestsModal={setShowOrphanRequestsModal}
      requestsTabFilter={requestsTabFilter}
      selectedYear={selectedYear}
      setSelectedYear={setSelectedYear}
      availableYears={availableYears}
      handleCreateOperationalYear={handleCreateOperationalYear}
      activeOrgId={activeOrgId}
      activeOrgName={activeOrgName}
      isSuperAdmin={isSuperAdmin}
      PrintOptionsModal={PrintOptionsModal}
      beneficiaries={beneficiaries}
      filteredAidRequests={filteredAidRequests}
      aidRequests={aidRequests}
      budgetEntries={budgetEntries}
      budgetEstimates={budgetEstimates}
      users={users}
      staffMembers={staffMembers}
      staffPayments={staffPayments}
      logs={logs}
      documents={documents}
      systemConfig={systemConfig}
      isClosingSystem={isClosingSystem}
      needRefresh={needRefresh}
      deferredPrompt={deferredPrompt}
      handleSystemExit={handleSystemExit}
      handleManualUpdate={handleManualUpdate}
      handleInstallClick={handleInstallClick}
      yearScopedBeneficiaries={yearScopedBeneficiaries}
      yearScopedAidRequests={yearScopedAidRequests}
      yearScopedAllAidRequests={yearScopedAllAidRequests}
      yearScopedAdhaBeneficiaries={yearScopedAdhaBeneficiaries}
      yearScopedRamadanBeneficiaries={yearScopedRamadanBeneficiaries}
      yearScopedWinterBeneficiaries={yearScopedWinterBeneficiaries}
      yearScopedEducationBeneficiaries={yearScopedEducationBeneficiaries}
      yearScopedAdhaBudgetEntries={yearScopedAdhaBudgetEntries}
      yearScopedRamadanBudgetEntries={yearScopedRamadanBudgetEntries}
      yearScopedWinterBudgetEntries={yearScopedWinterBudgetEntries}
      yearScopedEducationBudgetEntries={yearScopedEducationBudgetEntries}
      yearScopedBudgetEntries={yearScopedBudgetEntries}
      yearScopedBudgetEstimates={yearScopedBudgetEstimates}
      dashboardView={(
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل لوحة التحكم..." />}>
          <AppDashboard
            theme={dashboardDesignVariant}
            isDarkMode={isDarkMode}
            beneficiaries={beneficiaries}
            requests={filteredAidRequests}
            onNavigate={setActiveTab}
            user={user!}
            logs={logs}
            budgetEntries={budgetEntries}
            organizationId={activeOrgId}
            systemConfig={systemConfig}
            onToggleSystemLock={handleSystemExit}
            isClosingSystem={isClosingSystem}
            onUpdate={handleManualUpdate}
            isUpdateAvailable={needRefresh}
            onFilterChange={setRequestsTabFilter}
            organizationName={activeOrgName}
            selectedYear={selectedYear}
          />
        </React.Suspense>
      )}
      settingsView={(
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل الإعدادات..." />}>
          <SettingsPanel
            user={user}
            users={users}
            deferredPrompt={deferredPrompt}
            onInstall={handleInstallClick}
            beneficiaries={beneficiaries}
          />
        </React.Suspense>
      )}
      policyView={activeTab.startsWith('policy-') ? (
        <React.Suspense fallback={<RouteLoadingFallback message="جاري تحميل السياسات..." />}>
          <PolicyContent
            type={activeTab}
            beneficiaries={yearScopedBeneficiaries}
            requests={yearScopedAidRequests}
            user={user!}
            documents={documents}
            theme={dashboardDesignVariant}
          />
        </React.Suspense>
      ) : undefined}
    />
  );
}
