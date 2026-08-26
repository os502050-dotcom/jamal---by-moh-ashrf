import * as React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Toaster } from 'sonner';
import { cn } from '../../lib/utils';
import type { Notification } from '../../types';
import { AppSidebar, type AppSidebarProps } from './AppSidebar';
import { GlobalHeader } from '../navigation/GlobalHeader';

export interface DashboardShellProps extends AppSidebarProps {
  children: React.ReactNode;
  setIsDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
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
  onLogout: () => void;
}

export function DashboardShell({
  children,
  activeTab,
  currentDashboardTheme,
  isSidebarOpen,
  setIsSidebarOpen,
  setIsDarkMode,
  isOnline,
  isWeak,
  pendingCount,
  syncProgress,
  isSyncing,
  forceSync,
  lastSyncTime,
  notifications,
  navPointer,
  navHistory,
  handleGoBack,
  handleGoForward,
  onLogout,
  ...sidebarProps
}: DashboardShellProps) {
  return (
    <div className={cn('app-shell font-sans', currentDashboardTheme.bg)} dir="rtl">
      <Toaster position="top-center" richColors />
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      <AppSidebar
        {...sidebarProps}
        activeTab={activeTab}
        currentDashboardTheme={currentDashboardTheme}
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        onLogout={onLogout}
      />
      <main className="app-shell-main relative">
        <GlobalHeader
          user={sidebarProps.user}
          activeTab={activeTab}
          setActiveTab={sidebarProps.setActiveTab}
          isDarkMode={sidebarProps.isDarkMode}
          setIsDarkMode={setIsDarkMode}
          isOnline={isOnline}
          isWeak={isWeak}
          pendingCount={pendingCount}
          syncProgress={syncProgress}
          isSyncing={isSyncing}
          forceSync={forceSync}
          lastSyncTime={lastSyncTime}
          notifications={notifications}
          isSidebarOpen={isSidebarOpen}
          setIsSidebarOpen={setIsSidebarOpen}
          isSidebarCollapsed={sidebarProps.isSidebarCollapsed}
          navPointer={navPointer}
          navHistory={navHistory}
          handleGoBack={handleGoBack}
          handleGoForward={handleGoForward}
          currentDashboardTheme={currentDashboardTheme}
          onLogout={onLogout}
        />
        <div className="app-shell-content p-3 sm:p-5 lg:p-10 relative">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
