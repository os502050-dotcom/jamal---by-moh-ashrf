import * as React from 'react';
import { useState, useMemo } from 'react';
import {
  Users,
  Clock,
  CheckCircle,
  DollarSign,
  BarChart3,
  Building2,
  RefreshCw,
  ShieldAlert,
  Info,
  Activity,
  ArrowLeft,
  ArrowRight,
  Bot,
  Sparkles,
  CalendarDays,
  UserCircle2,
  FileStack,
  UserPlus
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User,
  UserRole,
  Beneficiary,
  AidRequest,
  BudgetEntry,
  SystemConfig,
  PERMISSIONS
} from '../../types';
import { formatEgpFromPiasters } from '../../lib/finance/money';
import { formatNumber } from '../../lib/locale';
import { ExecutiveDashboardPanel } from './ExecutiveDashboardPanel';
import { ApprovedPendingModal } from './ApprovedPendingModal';
import { computeDashboardKpis } from '../../lib/dashboard/kpiMetrics';
import { useBeneficiariesData } from '../../modules/store/useBeneficiariesData';
import { useAidRequestsData } from '../../modules/store/useAidRequestsData';
import { hasPermission, hasFinePermission } from '../../lib/rbac/uiPermissions';
import { canUserAccessDashboardAskMeButton } from '../../lib/ai/adminAssistantAccess';
import { BRANDING, resolveOrganizationDisplayName } from '../../config/branding';
import { cn, formatDate, formatTime } from '../../lib/utils';

export function AppDashboard({ 
  theme = 'emerald',
  isDarkMode = true,
  beneficiaries, 
  requests, 
  onNavigate, 
  user, 
  logs, 
  budgetEntries,
  systemConfig,
  onToggleSystemLock,
  isClosingSystem,
  onUpdate,
  isUpdateAvailable,
  onFilterChange,
  organizationName,
  selectedYear,
  organizationId
}: { 
  theme?: string,
  isDarkMode?: boolean,
  beneficiaries: Beneficiary[], 
  requests: AidRequest[], 
  onNavigate: (tab: string) => void, 
  user: User, 
  logs: any[], 
  budgetEntries: BudgetEntry[],
  systemConfig: SystemConfig | null,
  onToggleSystemLock: () => void,
  isClosingSystem: boolean,
  onUpdate: () => void,
  isUpdateAvailable: boolean,
  onFilterChange: (filter: any) => void,
  organizationName?: string,
  selectedYear?: number,
  organizationId?: string | null
}) {
  useBeneficiariesData(organizationId);
  useAidRequestsData(organizationId);
  const [showLogs, setShowLogs] = useState(false);
  const [showApprovedPendingModal, setShowApprovedPendingModal] = useState(false);
  const stats = useMemo(
    () =>
      computeDashboardKpis(beneficiaries, requests, budgetEntries, user, {
        selectedYear,
        organizationId
      }),
    [beneficiaries, requests, budgetEntries, user, selectedYear, organizationId]
  );
  const restrictedExecutiveRoles = [UserRole.DataEntry, UserRole.FieldResearcher];
  const canSeeExecutiveDashboard =
    !restrictedExecutiveRoles.includes(user.role) &&
    (
      user.role === UserRole.Admin ||
      user.role === UserRole.ExecutiveDirector ||
      user.role === UserRole.AdministrativeDirector ||
      user.role === UserRole.FinancialDirector ||
      hasFinePermission(user, PERMISSIONS.ADMIN_VIEW) ||
      hasFinePermission(user, PERMISSIONS.BUDGET_VIEW) ||
      hasPermission(user, PERMISSIONS.MANAGE_USERS)
    );
  const canSeeBudget = hasPermission(user, PERMISSIONS.VIEW_REPORTS);
  const canAskAdminAssistant = canUserAccessDashboardAskMeButton(user);
  const badgeOrgName = resolveOrganizationDisplayName(organizationId, organizationName);
  const displayUserName = user?.name?.trim() || 'مستخدم';
  const chartData = useMemo(() => {
    const categories: { [key: string]: number } = {};
    requests.forEach(r => {
      const b = beneficiaries.find(ben => ben.id === r.beneficiaryId);
      if (b?.isSecret) {
        categories['حالات خاصة'] = (categories['حالات خاصة'] || 0) + 1;
        return;
      }
      if (r.aidItems && r.aidItems.length > 0) {
        r.aidItems.forEach(item => {
          if (item.type) {
            categories[item.type] = (categories[item.type] || 0) + 1;
          }
        });
      } else if (r.aidCategory) {
        categories[r.aidCategory] = (categories[r.aidCategory] || 0) + 1;
      }
    });
    return Object.entries(categories).map(([name, value]) => ({ name, value }));
  }, [requests]);
  const dashboardStyles = {
    emerald: {
      welcome: isDarkMode 
        ? "bg-gradient-to-r from-emerald-800 to-teal-950/90 shadow-2xl border border-emerald-500/20 backdrop-blur-md shadow-emerald-950/20" 
        : "bg-gradient-to-r from-emerald-500 to-teal-600 shadow-md border border-emerald-400/10 text-white",
      welcomeText: isDarkMode ? "text-emerald-300" : "text-emerald-50",
      card: isDarkMode 
        ? "bg-slate-900/40 border border-slate-800/80 shadow-[0_15px_30px_rgba(0,0,0,0.5)] rounded-[2.5rem]" 
        : "bg-white border border-slate-200 shadow-[0_8px_30px_rgb(0,0,0,0.02)] rounded-[2.5rem]",
      statsIcon: isDarkMode ? "bg-emerald-500/10 text-emerald-400" : "bg-[#ecfdf5] text-emerald-600",
      accent: "emerald"
    },
    professional: {
      welcome: isDarkMode 
        ? "bg-gradient-to-r from-emerald-800 to-teal-950/90 shadow-2xl border border-emerald-500/20 backdrop-blur-md shadow-emerald-950/20" 
        : "bg-gradient-to-r from-emerald-500 to-teal-600 shadow-md border border-emerald-400/10 text-white",
      welcomeText: isDarkMode ? "text-emerald-300" : "text-emerald-50",
      card: isDarkMode 
        ? "bg-slate-900/40 border border-slate-800/80 shadow-[0_15px_30px_rgba(0,0,0,0.5)] rounded-[2.5rem]" 
        : "bg-white border border-slate-200 shadow-[0_8px_30px_rgb(0,0,0,0.02)] rounded-[2.5rem]",
      statsIcon: isDarkMode ? "bg-emerald-500/10 text-emerald-400" : "bg-[#ecfdf5] text-emerald-600",
      accent: "emerald"
    },
    warm: {
      welcome: isDarkMode 
        ? "bg-gradient-to-r from-emerald-800 to-teal-950/90 shadow-2xl border border-emerald-500/20 backdrop-blur-md shadow-emerald-950/20" 
        : "bg-gradient-to-r from-emerald-500 to-teal-600 shadow-md border border-emerald-400/10 text-white",
      welcomeText: isDarkMode ? "text-emerald-300" : "text-emerald-50",
      card: isDarkMode 
        ? "bg-slate-900/40 border border-slate-800/80 shadow-[0_15px_30px_rgba(0,0,0,0.5)] rounded-[2.5rem]" 
        : "bg-white border border-slate-200 shadow-[0_8px_30px_rgb(0,0,0,0.02)] rounded-[2.5rem]",
      statsIcon: isDarkMode ? "bg-emerald-500/10 text-emerald-400" : "bg-[#ecfdf5] text-emerald-600",
      accent: "emerald"
    }
  };
  const currentStyle = dashboardStyles[theme as keyof typeof dashboardStyles] || dashboardStyles.emerald;
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8"
    >
      <DashboardWelcomeHero
        theme={theme}
        isDarkMode={isDarkMode}
        displayUserName={displayUserName}
        badgeOrgName={badgeOrgName}
        pendingCount={stats.pendingAuditedCount}
        user={user}
        systemConfig={systemConfig}
        isClosingSystem={isClosingSystem}
        onToggleSystemLock={onToggleSystemLock}
        onNavigate={onNavigate}
        canAskAdminAssistant={canAskAdminAssistant}
        isUpdateAvailable={isUpdateAvailable}
        onUpdate={onUpdate}
        currentStyle={currentStyle}
      />
      {/* Quick Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          theme={theme}
          icon={<Users className="text-blue-600" />} 
          label="إجمالي المستفيدين" 
          value={formatNumber(stats.paidBeneficiariesCount)} 
          color="bg-blue-50"
          delay={0.1}
          detail="من صُرف لهم مالياً فعلياً"
          onClick={() => onNavigate('beneficiaries')}
        />
        <StatCard 
          theme={theme}
          icon={<Clock className="text-amber-600" />} 
          label="طلبات معلقة" 
          value={stats.pendingAuditedCount.toString()} 
          color="bg-amber-50"
          delay={0.2}
          detail="قيد الإجراء · محجوز · فحص · مالية · معتمد"
          onClick={() => {
            onFilterChange('OpenPipeline');
            onNavigate('requests');
          }}
        />
        <StatCard 
          theme={theme}
          icon={<CheckCircle className="text-emerald-600" />} 
          label="معتمدة ولم تُصرف" 
          value={`${formatEgpFromPiasters(stats.approvedReservedTotal)} ج.م`} 
          color="bg-emerald-50"
          delay={0.3}
          onClick={() => setShowApprovedPendingModal(true)}
          detail={`${stats.pendingAuditedCount} طلب · إجمالي المبالغ المستحقة`}
        />
        {user.role !== 'DataEntry' && (
          <StatCard 
            theme={theme}
            icon={<DollarSign className="text-indigo-600" />} 
            label="إجمالي المصروفات" 
            value={`${formatEgpFromPiasters(stats.totalDisbursed)} ج.م`} 
            color="bg-indigo-50"
            delay={0.4}
            onClick={() => onNavigate('reports')}
            detail="مساعدات + مصروفات + أجور ومدفوعات إدارية"
          />
        )}
      </div>
      {showApprovedPendingModal && (
        <ApprovedPendingModal
          requests={stats.auditedNotDisbursedRequests}
          beneficiaries={beneficiaries}
          onClose={() => setShowApprovedPendingModal(false)}
        />
      )}
      {canSeeExecutiveDashboard && (
        <ExecutiveDashboardPanel
          user={user}
          organizationName={badgeOrgName}
          organizationId={organizationId}
          budgetEntries={budgetEntries}
          requests={requests}
          beneficiaries={beneficiaries}
          selectedYear={selectedYear}
          onNavigate={onNavigate}
        />
      )}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-8">
        <div className={cn("space-y-8", showLogs ? "xl:col-span-3" : "xl:col-span-4")}>
          {/* Budget Tracker Section */}
          {canSeeBudget && (
            <div className={cn(currentStyle.card, "p-8 h-full flex flex-col")}>
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h3 className="text-2xl font-black text-slate-900 mb-1">الميزانية السنوية</h3>
                  <p className="text-slate-500 font-bold">متابعة الإنفاق الفعلي مقابل الميزانية المقدرة</p>
                </div>
                <div className={cn("p-4 rounded-3xl", currentStyle.statsIcon)}>
                  <BarChart3 className={cn("w-8 h-8", theme === 'professional' ? "text-blue-500" : theme === 'warm' ? "text-amber-600" : "text-emerald-600")} />
                </div>
              </div>
              
              <div className="space-y-8 flex-1">
                <div className="flex justify-between items-end">
                  <div>
                    <span className="text-2xl md:text-3xl font-black text-slate-900 leading-none">{formatEgpFromPiasters(stats.totalDisbursed)}</span>
                    <span className="text-slate-400 font-bold text-base mr-2">ج.م مصروف</span>
                  </div>
                  <div className="text-right">
                    <span className={cn("text-xl font-black leading-none block", theme === 'professional' ? "text-blue-500" : theme === 'warm' ? "text-amber-600" : "text-emerald-600")}>{Math.round(stats.budgetProgress || 0)}%</span>
                    <p className="text-slate-400 font-bold text-sm">من {formatEgpFromPiasters(stats.totalBudget)} ج.م</p>
                  </div>
                </div>
                <div className="relative h-6 bg-slate-100 rounded-full overflow-hidden shadow-inner">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(stats.budgetProgress || 0, 100)}%` }}
                    transition={{ duration: 1.5, ease: "circOut" }}
                    className={cn(
                      "absolute inset-y-0 left-0 rounded-full transition-colors",
                      stats.budgetProgress > 90 ? "bg-red-500" : 
                      stats.budgetProgress > 70 ? (theme === 'warm' ? "bg-amber-600" : "bg-amber-500") : 
                      (theme === 'professional' ? "bg-blue-600" : theme === 'warm' ? "bg-amber-500" : "bg-emerald-500")
                    )}
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent"></div>
                  </motion.div>
                </div>
              </div>
              <div className="mt-10 pt-8 border-t border-slate-50 flex flex-wrap gap-6 justify-between items-center">
                <div className="flex gap-6">
                  <div className="flex items-center gap-3">
                    <div className="w-4 h-4 rounded-full bg-emerald-500 shadow-sm shadow-emerald-200"></div>
                    <span className="text-sm text-slate-500 font-bold">مبالغ مصروفة</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-4 h-4 rounded-full bg-slate-200 shadow-sm"></div>
                    <span className="text-sm text-slate-500 font-bold">متبقي في الميزانية</span>
                  </div>
                </div>
                <button 
                  onClick={() => onNavigate('reports')}
                  className="flex items-center gap-2 text-emerald-600 font-black hover:text-emerald-700 transition-colors"
                >
                  عرض التقارير التفصيلية
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          {!canSeeBudget && (
            <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-100 flex items-center justify-center min-h-[300px] text-center">
              <div>
                <Info className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                <p className="text-lg font-bold text-slate-500 max-w-sm mx-auto leading-relaxed">
                  أهلاً بك في نظام إدارة المساعدات. يمكنك البدء بإضافة مستفيدين جدد أو متابعة حالة الطلبات المقدمة.
                </p>
              </div>
            </div>
          )}
        </div>
        {/* Recent Activity Sidebar */}
        <AnimatePresence>
          {showLogs && (
            <motion.div 
              initial={{ opacity: 0, x: 50, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 50, scale: 0.95 }}
              className="bg-white rounded-[2.5rem] shadow-xl border border-slate-100 overflow-hidden flex flex-col h-full min-h-[600px]"
            >
              <div className="p-8 border-b border-slate-50 bg-slate-50/50">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xl font-black text-slate-900">آخر النشاطات</h3>
                  <button onClick={() => setShowLogs(false)} className="text-slate-400 hover:text-slate-600">
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest leading-none">متابعة فورية للعمليات</p>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {logs.length > 0 ? (
                  <div className="space-y-4">
                    {logs.map((log, i) => (
                      <motion.div 
                        key={log.id} 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05 }}
                        className="flex gap-4 group"
                      >
                        <div className="mt-1">
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 group-hover:scale-150 transition-transform mt-2"></div>
                          <div className="w-px h-full bg-slate-100 mx-auto mt-2"></div>
                        </div>
                        <div className="flex-1 min-w-0 pb-4 border-b border-slate-50">
                          <p className="text-sm font-bold text-slate-900 mb-1">{log.action}</p>
                          <p className="text-xs text-slate-500 leading-relaxed mb-2">{log.details}</p>
                          <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300">
                            <Clock className="w-3 h-3" />
                            <span>{formatTime(log.timestamp)}</span>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center p-10 h-full text-center">
                    <Activity className="w-10 h-10 text-slate-100 mb-4" />
                    <p className="text-sm font-bold text-slate-400">لا يوجد نشاطات حالية</p>
                  </div>
                )}
              </div>
              
              <div className="p-4 bg-slate-50 border-t border-slate-100">
                <button 
                  onClick={() => onNavigate('audit-logs')}
                  className="w-full py-3 text-xs font-black text-slate-500 hover:text-slate-900 transition-colors"
                >
                  مشاهدة السجل الكامل
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

interface DashboardWelcomeHeroProps {
  theme: string;
  isDarkMode: boolean;
  displayUserName: string;
  badgeOrgName: string;
  pendingCount: number;
  user: User;
  systemConfig: SystemConfig | null;
  isClosingSystem: boolean;
  onToggleSystemLock: () => void;
  onNavigate: (tab: string) => void;
  canAskAdminAssistant: boolean;
  isUpdateAvailable: boolean;
  onUpdate: () => void;
  currentStyle: {
    welcome: string;
    welcomeText: string;
  };
}

function DashboardWelcomeHero({
  theme,
  isDarkMode,
  displayUserName,
  badgeOrgName,
  pendingCount,
  user,
  systemConfig,
  isClosingSystem,
  onToggleSystemLock,
  onNavigate,
  canAskAdminAssistant,
  isUpdateAvailable,
  onUpdate,
  currentStyle
}: DashboardWelcomeHeroProps) {
  const accentGold = BRANDING.colors.gold;
  const primaryCtaClass =
    theme === 'emerald'
      ? 'bg-white text-emerald-700 hover:bg-emerald-50 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.35)]'
      : theme === 'professional'
        ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg'
        : 'bg-amber-50 text-amber-900 hover:bg-amber-100 shadow-lg';
  const secondaryCtaClass =
    theme === 'emerald'
      ? 'bg-white/12 text-white hover:bg-white/20 border border-white/25 backdrop-blur-md'
      : theme === 'professional'
        ? 'bg-white/10 text-white hover:bg-white/20 border border-white/20 backdrop-blur-md'
        : 'bg-amber-600/80 text-white hover:bg-amber-600 border border-amber-400/30 backdrop-blur-md';

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[2.5rem] text-white shadow-2xl',
        'border border-white/10',
        isDarkMode
          ? 'bg-gradient-to-br from-[#063d20] via-emerald-900 to-teal-950'
          : 'bg-gradient-to-br from-[#0F6A35] via-emerald-600 to-teal-700'
      )}
    >
      {/* Layered decorative background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, white 1px, transparent 0)`,
          backgroundSize: '28px 28px'
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          background:
            'linear-gradient(135deg, transparent 40%, rgba(255,255,255,0.08) 50%, transparent 60%)'
        }}
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 rounded-full bg-emerald-300/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-teal-400/15 blur-3xl" aria-hidden="true" />
      <div
        className="pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-l from-transparent via-white/40 to-transparent"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-6 left-6 h-16 w-16 rounded-2xl border border-white/10 opacity-30"
        style={{ borderColor: `${accentGold}44` }}
        aria-hidden="true"
      />

      {/* Subtle org watermark */}
      <img
        src={BRANDING.logos.white}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute bottom-4 left-4 h-24 w-24 opacity-[0.06] sm:h-32 sm:w-32 object-contain select-none"
      />

      <div className="relative z-10 flex flex-col gap-6 p-6 sm:p-8 lg:p-10">
        {/* Identity + stat row */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          {/* Greeting & context */}
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-black tracking-widest uppercase"
                style={{ backgroundColor: `${accentGold}22`, color: accentGold, border: `1px solid ${accentGold}44` }}
              >
                <Sparkles className="h-3 w-3" />
                أهلاً بك
              </span>
              <span className="text-xs font-bold text-white/50 hidden sm:inline">
                {BRANDING.taglineAr}
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-black leading-[1.15] tracking-tight">
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">{displayUserName}</span>
              </h1>
              <div className="inline-flex max-w-full items-center gap-2.5 rounded-2xl bg-white/10 border border-white/15 px-4 py-2 backdrop-blur-sm">
                <Building2 className="h-4 w-4 shrink-0 text-emerald-200" />
                <span className="min-w-0 break-words text-sm font-bold text-white/90 [overflow-wrap:anywhere]">
                  {badgeOrgName}
                </span>
              </div>
            </div>

            {/* Meta chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white/85 backdrop-blur-sm border border-white/10">
                <UserCircle2 className="h-3.5 w-3.5 text-emerald-200" />
                {user.role}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white/85 backdrop-blur-sm border border-white/10">
                <CalendarDays className="h-3.5 w-3.5 text-emerald-200" />
                {formatDate(new Date().toISOString())}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (isUpdateAvailable || window.confirm('هل ترغب في البحث عن تحديثات ومزامنة التطبيق مع آخر التعديلات؟')) {
                    onUpdate();
                  }
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition-all active:scale-95 border backdrop-blur-sm',
                  isUpdateAvailable
                    ? 'bg-amber-400/90 text-amber-950 border-amber-300 animate-pulse'
                    : 'bg-white/10 text-white/90 border-white/15 hover:bg-white/20'
                )}
                title="تحديث النسخة المثبتة لتشمل آخر الإضافات"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', isUpdateAvailable && 'animate-spin')} />
                {isUpdateAvailable ? 'تثبيت التحديث' : 'تحديث النظام'}
              </button>
            </div>
          </div>

          {/* Pending stat glass card */}
          <div
            className={cn(
              'shrink-0 w-full sm:w-auto rounded-3xl p-5 sm:p-6 backdrop-blur-xl border',
              'bg-white/10 border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]',
              'flex sm:flex-col items-center sm:items-start gap-4 sm:min-w-[200px]'
            )}
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-300/30">
              <Clock className="h-6 w-6 text-amber-200" />
            </div>
            <div className="min-w-0 flex-1 sm:flex-none text-right">
              <p className="text-[11px] font-black uppercase tracking-wider text-white/60 mb-1">
                طلبات معلقة
              </p>
              <p className="text-4xl sm:text-5xl font-black tabular-nums leading-none text-white">
                {formatNumber(pendingCount)}
              </p>
              <p className={cn('mt-2 text-xs font-bold leading-relaxed max-w-[220px]', currentStyle.welcomeText)}>
                في مسار المعالجة بانتظار الصرف أو الإجراء
              </p>
            </div>
          </div>
        </div>

        {/* Action dock */}
        <div className="rounded-2xl sm:rounded-3xl bg-black/15 border border-white/10 backdrop-blur-xl p-3 sm:p-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 px-1 hidden sm:block">
              إجراءات سريعة
            </p>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 justify-start xl:justify-end w-full xl:w-auto">
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-black transition-all active:scale-95',
                  primaryCtaClass
                )}
              >
                <FileStack className="h-4 w-4 shrink-0" />
                إدارة الطلبات
              </button>
              <button
                type="button"
                onClick={() => onNavigate('beneficiaries')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-black transition-all active:scale-95',
                  secondaryCtaClass
                )}
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                إضافة مستفيد
              </button>
              {canAskAdminAssistant ? (
                <button
                  type="button"
                  onClick={() => onNavigate('admin-assistant')}
                  className={cn(
                    'group inline-flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-black transition-all active:scale-[0.98]',
                    theme === 'emerald' &&
                      'bg-gradient-to-l from-white to-emerald-50 text-emerald-800 shadow-lg ring-1 ring-white/60 hover:shadow-xl',
                    theme === 'professional' &&
                      'bg-indigo-500/90 text-white ring-1 ring-indigo-300/40 hover:bg-indigo-500',
                    theme === 'warm' &&
                      'bg-slate-900/80 text-amber-50 ring-1 ring-amber-400/40 hover:bg-slate-900'
                  )}
                  title="المساعد الإداري — تقارير وإجراءات وحوكمة"
                >
                  <span
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105',
                      theme === 'emerald' && 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-inner',
                      theme === 'professional' && 'bg-white/15 text-white',
                      theme === 'warm' && 'bg-gradient-to-br from-amber-500 to-amber-600 text-white'
                    )}
                  >
                    <Bot className="h-4 w-4" />
                  </span>
                  <span className="flex flex-col items-start gap-0 leading-tight text-right">
                    <span>اسألني</span>
                    <span
                      className={cn(
                        'text-[10px] font-bold',
                        theme === 'emerald' && 'text-emerald-600/70',
                        theme === 'professional' && 'text-indigo-100/80',
                        theme === 'warm' && 'text-amber-300/80'
                      )}
                    >
                      المساعد الإداري
                    </span>
                  </span>
                  <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100 group-hover:rotate-12 transition-all" />
                </button>
              ) : null}
              {user.role === 'Admin' && systemConfig ? (
                <button
                  type="button"
                  onClick={onToggleSystemLock}
                  disabled={isClosingSystem}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-black transition-all active:scale-95 disabled:opacity-50 ms-auto xl:ms-0',
                    systemConfig.isLocked
                      ? 'bg-slate-900 border-2 border-emerald-400 text-emerald-300'
                      : 'bg-red-500/15 hover:bg-red-500/25 text-red-100 border border-red-300/25 backdrop-blur-sm'
                  )}
                  title="إغلاق التطبيق في نسخة سطح المكتب أو تسجيل الخروج في الويب"
                >
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">إغلاق النظام</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color, delay = 0, onClick, theme = 'emerald', detail }: { icon: React.ReactNode, label: string, value: string, color: string, delay?: number, onClick?: () => void, theme?: string, detail?: string }) {
  // Determine if we're in dark mode dynamically or let Tailwind styles handle it
  // We'll write utility styles using Tailwind dark: prefixes for flawless integration
  const cardBaseStyle = "backdrop-blur-md p-5 sm:p-6 rounded-3xl border transition-all duration-300 relative overflow-hidden group min-w-0 " +
    "bg-white/80 border-slate-200 shadow-[0_8px_30px_rgba(0,0,0,0.015)] " +
    "dark:bg-slate-900/40 dark:border-slate-800/60 dark:shadow-[0_12px_40px_rgba(0,0,0,0.25)] " +
    "hover:shadow-xl hover:scale-[1.02] hover:-translate-y-0.5";
  const glowColors = {
    blue: "from-blue-500/10 to-transparent",
    amber: "from-amber-500/10 to-transparent",
    emerald: "from-emerald-500/10 to-transparent",
    indigo: "from-indigo-500/10 to-transparent"
  };
  // Detect color category to pick matching sparkline shape
  const isPending = label.includes('معلقة');
  const isApproved = label.includes('معتمدة');
  const isExpense = label.includes('المصروفات');
  // Decorative sparkline data (svg paths) for the category
  const sparklinePaths = isPending
    ? "M 0 30 Q 15 5, 30 25 T 60 10 T 90 28 T 120 18 T 150 5" // Wave
    : isApproved
    ? "M 0 35 L 20 28 L 40 30 L 60 18 L 80 22 L 100 8 L 120 14 L 150 2" // Upwards steps
    : isExpense
    ? "M 0 32 C 20 25, 40 38, 60 20 C 80 10, 100 28, 120 12 L 150 8" // Exp
    : "M 0 15 Q 25 35, 50 12 T 100 25 T 150 18"; // Default wave
  const sparklineStrokeColor = isPending ? "#f59e0b" : isApproved ? "#10b981" : isExpense ? "#6366f1" : "#3b82f6";
  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95, y: 15 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ delay, duration: 0.35, ease: "easeOut" }}
      onClick={onClick}
      className={cn(
        cardBaseStyle,
        onClick && "cursor-pointer active:scale-95 hover:border-emerald-500/40 dark:hover:border-emerald-500/30"
      )}
    >
      {/* Dynamic Hover Glow in Corner */}
      <div className={cn(
        "absolute -right-6 -top-6 w-24 h-24 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-all duration-500 bg-gradient-to-br",
        isPending ? glowColors.amber : isApproved ? glowColors.emerald : isExpense ? glowColors.indigo : glowColors.blue
      )} />
      <div className="flex justify-between items-start mb-4 relative z-10">
        <div className={cn(
          "w-11 h-11 rounded-2xl flex items-center justify-center transition-all duration-300 group-hover:scale-110 shadow-sm", 
          color,
          "bg-slate-100 dark:bg-slate-800/80"
        )}>
          {React.cloneElement(icon as React.ReactElement<any>, { className: "w-5 h-5" })}
        </div>
        {/* Mini Sparkline Chart */}
        <div className="w-24 h-8 opacity-40 group-hover:opacity-100 transition-opacity duration-300 overflow-visible mt-1">
          <svg className="w-full h-full overflow-visible" viewBox="0 0 150 40" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Animated sparkline path */}
            <motion.path
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: delay + 0.3, duration: 1.2, ease: "easeInOut" }}
              d={sparklinePaths}
              stroke={sparklineStrokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
      <div className="relative z-10">
        <p className="text-slate-400 dark:text-slate-500 text-[10.5px] font-black mb-1.5 uppercase tracking-wider">{label}</p>
        <p className={cn(
          "text-lg sm:text-xl md:text-2xl font-black text-slate-900 dark:text-white leading-snug tracking-tight break-words tabular-nums",
          theme === 'warm' ? "font-serif" : "font-sans"
        )}>{value}</p>
        {detail && (
          <p className="text-[9.5px] text-slate-400 dark:text-slate-500 mt-2.5 font-bold flex items-center gap-1">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span>{detail}</span>
          </p>
        )}
      </div>
    </motion.div>
  );
}
