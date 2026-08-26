import * as React from 'react';
import { useLocation } from 'react-router-dom';
import { 
  Menu, 
  Sun, 
  Moon, 
  LogOut, 
  RefreshCw 
} from 'lucide-react';
import { cn } from '../../lib/utils'; // Or equivalent custom utility
import { SYSTEM_CONFIG } from '../../config/systemConfig';
import { UserRole, ROLE_LABELS_AR } from '../../constants/roles';
import { User, Notification } from '../../types';
import { NavigationControls } from './NavigationControls';
import { NotificationBell } from '../notifications/NotificationBell';
import { parseAdminTab, parseBoardNavSection, BOARD_NAV_SECTION_LABELS } from '../../config/adminModule';

interface GlobalHeaderProps {
  user: User | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isDarkMode: boolean;
  setIsDarkMode: (dark: boolean) => void;
  isOnline: boolean;
  isWeak: boolean;
  pendingCount: number;
  syncProgress: number;
  isSyncing: boolean;
  forceSync: () => void;
  lastSyncTime: string | null;
  notifications: Notification[];
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  isSidebarCollapsed: boolean;
  navPointer: number;
  navHistory: string[];
  handleGoBack: () => void;
  handleGoForward: () => void;
  currentDashboardTheme: { header: string };
  onLogout: () => void;
}

export function GlobalHeader({
  user,
  activeTab,
  setActiveTab,
  isDarkMode,
  setIsDarkMode,
  isOnline,
  isWeak,
  pendingCount,
  syncProgress,
  isSyncing,
  forceSync,
  lastSyncTime,
  notifications,
  setIsSidebarOpen,
  navPointer,
  navHistory,
  handleGoBack,
  handleGoForward,
  currentDashboardTheme,
  onLogout
}: GlobalHeaderProps) {
  const location = useLocation();
  const adminSubTab = activeTab === 'admin' ? parseAdminTab(new URLSearchParams(location.search).get('tab')) : null;
  const boardSection = activeTab === 'admin' && adminSubTab === 'board'
    ? parseBoardNavSection(new URLSearchParams(location.search).get('section'))
    : null;

  const getTabTitle = (tab: string): string => {
    if (tab === 'admin' && adminSubTab) {
      if (adminSubTab === 'board') {
        if (boardSection === 'members') return `الإدارة — ${BOARD_NAV_SECTION_LABELS.members}`;
        if (boardSection === 'meetings-decisions') return `الإدارة — ${BOARD_NAV_SECTION_LABELS['meetings-decisions']}`;
        return 'الإدارة — مجلس الإدارة';
      }
      if (adminSubTab === 'structure') return 'الإدارة — الهيكل الإداري';
    }
    switch (tab) {
      case 'dashboard': return 'الرئيسية';
      case 'beneficiaries': return 'إدارة المستفيدين';
      case 'requests': return 'طلبات المساعدة';
      case 'eid-adha': return 'موسم عيد الأضحى';
      case 'ramadan-eid': return 'شهر رمضان وعيد الفطر';
      case 'winter-season': return 'موسم فصل الشتاء';
      case 'education-solidarity': return 'مشروع التكافل التعليمي';
      case 'budget': return 'الميزانية العامة';
      case 'operating-year': return 'سنة التشغيل';
      case 'admin': return 'الإدارة';
      case 'admin-structure': return 'الإدارة - الهيكل الإداري';
      case 'admin-board': return 'الإدارة - مجلس الإدارة';
      case 'correspondence': return 'المراسلات';
      case 'audit-logs': return 'سجل النشاطات (Audit Log)';
      case 'admin-assistant': return 'المساعد الإداري الذكي';
      case 'reports': return 'التقارير والإحصائيات';
      case 'settings': return 'إعدادات النظام';
      case 'super-admin': return 'إدارة برامج مؤسسة جمال الخير (1-2-3)';
      default: return 'تفاصيل المنصة';
    }
  };

  const getRoleLabel = (role: string): string => {
    return ROLE_LABELS_AR[role as UserRole] || role;
  };
  
  return (
    <header className={cn(
      "app-shell-header h-20 shrink-0 flex items-center justify-between px-6 lg:px-10 z-40 transition-all border-b border-slate-200/10",
      currentDashboardTheme.header
    )}>
      {/* Right side: Sidebar controllers and navigation history */}
      <div className="flex items-center gap-4">
        <button 
          onClick={() => setIsSidebarOpen(true)} 
          className={cn(
            "p-2 rounded-lg transition-all group", 
            isDarkMode 
              ? "text-slate-400 hover:bg-slate-800" 
              : "text-slate-600 hover:bg-slate-150 text-slate-800 bg-slate-50 border border-slate-200"
          )}
          title="فتح القائمة الجانبية"
        >
          <Menu className="w-6 h-6 group-hover:scale-110 transition-transform" />
        </button>

        <NavigationControls 
          canGoBack={navPointer > 0}
          canGoForward={navPointer < navHistory.length - 1}
          onGoBack={handleGoBack}
          onGoForward={handleGoForward}
          onGoHome={() => setActiveTab('dashboard')}
          isDarkMode={isDarkMode}
        />

        <h2 className={cn("min-w-[10rem] text-center text-lg font-black hidden sm:block font-serif tracking-wide", isDarkMode ? "text-white" : "text-slate-900")}>
          {getTabTitle(activeTab)}
        </h2>
      </div>

      {/* Center side: Standardized system branding */}
      <div className="flex items-center justify-center flex-1 px-4 gap-3">
        <div className="w-10 h-10 flex items-center justify-center flex-shrink-0">
          <img 
            src={SYSTEM_CONFIG.logoUrl} 
            alt={SYSTEM_CONFIG.appName} 
            className="w-full h-full object-contain filter drop-shadow-[0_0_12px_rgba(255,255,255,0.15)] transition-transform hover:scale-110 duration-500" 
          />
        </div>
        <div className="flex flex-col text-right">
          <span className={cn(
            "text-lg font-black bg-clip-text text-transparent drop-shadow-sm tracking-tight whitespace-nowrap transition-all duration-200 hidden md:block leading-none", 
            isDarkMode 
              ? "bg-gradient-to-r from-emerald-400 to-teal-300" 
              : "bg-gradient-to-r from-emerald-600 to-teal-700"
          )}>
            {SYSTEM_CONFIG.appName}
          </span>
          <span className="text-[8px] text-slate-400 font-bold hidden lg:block select-none mt-1">
            {SYSTEM_CONFIG.slogan}
          </span>
        </div>
      </div>

      {/* Left side: Themes, sync engine, Profile display and Logout */}
      <div className="flex items-center gap-3">

        {/* Mode Toggle Button */}
        <button 
          onClick={() => setIsDarkMode(!isDarkMode)} 
          className={cn(
            "p-2 py-2 rounded-full transition-all duration-300 border flex items-center justify-center hover:scale-105 active:scale-95 shadow-md shrink-0",
            isDarkMode 
              ? "bg-slate-800/80 border-slate-700/80 text-amber-400 hover:text-amber-300 hover:bg-slate-700" 
              : "bg-white border-slate-150 text-emerald-600 hover:text-emerald-700 hover:bg-slate-50 shadow-slate-200/50"
          )}
          title={isDarkMode ? "التبديل إلى المظهر المضيء" : "التبديل إلى المظهر الداكن الوقور"}
        >
          {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        
        {/* SMART CONNECTIVITY & SYNC LAYER ENGINE WIDGET */}
        <div className="flex items-center gap-2 px-1 rounded-2xl border border-slate-200/40 dark:border-slate-700/40 bg-slate-50/50 dark:bg-slate-900/50 select-none shrink-0">
          {/* Connection Quality Indicator */}
          <div 
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black transition-all",
              !isOnline 
                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                : isWeak
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 animate-pulse"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
            )}
            title={
              !isOnline 
                ? "بروتوكول دون اتصال متكامل ومفعل لتسعير المدخلات محلياً لحمايتها"
                : isWeak
                  ? "إشارة الشبكة ضعيفة بالقرية. يقوم البرنامج باستخدام IndexedDB لتسريع أداء الاستمارات وحفظ طاقاتك"
                  : "الاتصال آمن والمزامنة مباشرة بالخوادم"
            }
          >
            <span className="relative flex h-2 w-2">
              <span className={cn(
                "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
                !isOnline ? "bg-rose-400" : isWeak ? "bg-amber-400" : "bg-emerald-400"
              )}></span>
              <span className={cn(
                "relative inline-flex rounded-full h-2 w-2",
                !isOnline ? "bg-rose-500" : isWeak ? "bg-amber-500" : "bg-emerald-500"
              )}></span>
            </span>
            <span className="hidden leading-none sm:inline">
              {!isOnline ? "عمل دون اتصال" : isWeak ? "إشارة ضعيفة" : ""}
            </span>
          </div>

          {/* Sync Queue Manager Button */}
          {pendingCount > 0 ? (
            <button
              onClick={forceSync}
              disabled={isSyncing}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10.5px] font-black cursor-pointer shadow-xs active:scale-95 transition-all text-right",
                isSyncing
                  ? "bg-blue-500/20 text-blue-600 dark:text-blue-400 animate-pulse"
                  : "bg-amber-500 text-slate-950 hover:bg-amber-400 border border-amber-500"
              )}
              title={`كشف عدد (${pendingCount}) حركة معلقة محلياً بالقرية. اضغط لبث البيانات للسحابة ومطابقتها`}
            >
              <RefreshCw className={cn("w-3 h-3", isSyncing ? "animate-spin" : "")} />
              <span>
                {isSyncing ? `بث ${syncProgress}%...` : `${pendingCount} للتزامن`}
              </span>
            </button>
          ) : (
            lastSyncTime && (
              <div className="hidden xl:flex items-center gap-1 text-[9px] font-bold text-slate-400 px-2 py-1 leading-none border-r border-slate-200 dark:border-slate-700">
                <span>آخر بث:</span>
                <span className="text-slate-500 underline font-sans">{lastSyncTime}</span>
              </div>
            )
          )}
        </div>

        {/* Notifications bell */}
        <NotificationBell notifications={notifications} user={user} onNavigate={setActiveTab} />
        
        {/* Desktop User Profile Card */}
        {user && (
          <div className={cn(
            "hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-full border transition-all duration-200 shadow-sm",
            isDarkMode 
              ? "text-slate-300 bg-slate-800/50 border-slate-700/50" 
              : "text-slate-700 bg-white border-slate-200 shadow-slate-100/50"
          )}>
            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-600 text-slate-950 font-black text-xs flex items-center justify-center shadow-md">
              {user.name ? user.name[0] : 'U'}
            </div>
            <div className="text-right leading-none flex flex-col justify-center">
              <span className={cn("text-xs font-black block leading-none transition-colors duration-200", isDarkMode ? "text-white" : "text-slate-900")}>
                {user.name}
              </span>
              <span className="text-[8.5px] font-bold text-slate-400 block mt-1">
                {getRoleLabel(user.role)}
              </span>
            </div>
            
            {/* Direct Logout Button */}
            <button
              onClick={onLogout}
              className="p-1 hover:bg-red-500/10 rounded-full text-red-500 hover:text-red-600 transition-colors mr-1 cursor-pointer"
              title="تسجيل خروج آمن"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
