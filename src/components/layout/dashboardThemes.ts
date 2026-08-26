export type DashboardDesignVariant = 'emerald' | 'professional' | 'warm';

export interface DashboardThemeTokens {
  bg: string;
  sidebar: string;
  sidebarHeader: string;
  sidebarNav: string;
  header: string;
  accent: string;
  accentColor: string;
  accentBg: string;
  card: string;
}

export function getDashboardThemes(isDarkMode: boolean): Record<DashboardDesignVariant, DashboardThemeTokens> {
  return {
    emerald: {
      bg: isDarkMode
        ? 'bg-[#030712] text-slate-100 min-h-screen transition-colors duration-250'
        : 'bg-slate-50/50 text-slate-800 min-h-screen transition-colors duration-250',
      sidebar: isDarkMode
        ? 'bg-[#0b0f19]/80 backdrop-blur-xl border-l border-slate-800/40 text-slate-200 shadow-xl shadow-black/20'
        : 'bg-white/90 backdrop-blur-xl border-l border-slate-200/50 text-slate-700 shadow-md shadow-slate-100/50',
      sidebarHeader: isDarkMode
        ? 'p-4 px-5 border-b border-slate-800/60 bg-[#070b12]/50 backdrop-blur-md transition-colors duration-200'
        : 'p-4 px-5 border-b border-slate-100 bg-white/50 backdrop-blur-md transition-colors duration-200',
      sidebarNav: 'py-3 px-4 space-y-1.5',
      header: isDarkMode
        ? 'bg-[#0b0f19]/60 backdrop-blur-lg border-b border-slate-800/40 text-slate-100 shadow-sm shadow-black/5'
        : 'bg-white/70 backdrop-blur-lg border-b border-slate-200/50 text-slate-800 shadow-sm shadow-slate-200/10',
      accent: 'emerald',
      accentColor: isDarkMode ? 'text-emerald-400' : 'text-emerald-600',
      accentBg: 'bg-emerald-500',
      card: isDarkMode
        ? 'bg-slate-900/40 backdrop-blur-md border border-slate-800/50 shadow-[0_12px_45px_rgba(0,0,0,0.35)] rounded-3xl transition-all duration-300 hover:border-slate-700/60'
        : 'bg-white/80 backdrop-blur-md border border-slate-200/40 shadow-[0_8px_30px_rgba(0,0,0,0.02)] rounded-3xl transition-all duration-300 hover:border-slate-300/50',
    },
    professional: {
      bg: isDarkMode
        ? 'bg-[#030712] text-slate-100 min-h-screen transition-colors duration-250'
        : 'bg-slate-50/50 text-slate-800 min-h-screen transition-colors duration-250',
      sidebar: isDarkMode
        ? 'bg-[#0b0f19]/80 backdrop-blur-xl border-l border-slate-800/40 text-slate-200 shadow-xl shadow-black/20'
        : 'bg-white/90 backdrop-blur-xl border-l border-slate-200/50 text-slate-700 shadow-md shadow-slate-100/50',
      sidebarHeader: isDarkMode
        ? 'p-4 px-5 border-b border-slate-800/60 bg-[#070b12]/50 backdrop-blur-md transition-colors duration-200'
        : 'p-4 px-5 border-b border-slate-100 bg-white/50 backdrop-blur-md transition-colors duration-200',
      sidebarNav: 'py-3 px-4 space-y-1.5',
      header: isDarkMode
        ? 'bg-[#0b0f19]/60 backdrop-blur-lg border-b border-slate-800/40 text-slate-100 shadow-sm shadow-black/5'
        : 'bg-white/70 backdrop-blur-lg border-b border-slate-200/50 text-slate-805 shadow-sm shadow-slate-200/10',
      accent: 'emerald',
      accentColor: isDarkMode ? 'text-emerald-400' : 'text-emerald-600',
      accentBg: 'bg-emerald-500',
      card: isDarkMode
        ? 'bg-slate-900/40 backdrop-blur-md border border-slate-800/50 shadow-[0_12px_45px_rgba(0,0,0,0.35)] rounded-3xl transition-all duration-300 hover:border-slate-700/60'
        : 'bg-white/80 backdrop-blur-md border border-slate-200/40 shadow-[0_8px_30px_rgba(0,0,0,0.02)] rounded-3xl transition-all duration-300 hover:border-slate-300/50',
    },
    warm: {
      bg: isDarkMode
        ? 'bg-[#030712] text-slate-100 min-h-screen transition-colors duration-250'
        : 'bg-slate-50/50 text-slate-800 min-h-screen transition-colors duration-250',
      sidebar: isDarkMode
        ? 'bg-[#0b0f19]/80 backdrop-blur-xl border-l border-slate-800/40 text-slate-200 shadow-xl shadow-black/20'
        : 'bg-white/90 backdrop-blur-xl border-l border-slate-200/50 text-slate-700 shadow-md shadow-slate-100/50',
      sidebarHeader: isDarkMode
        ? 'p-4 px-5 border-b border-slate-800/60 bg-[#070b12]/50 backdrop-blur-md transition-colors duration-200'
        : 'p-4 px-5 border-b border-slate-100 bg-white/50 backdrop-blur-md transition-colors duration-200',
      sidebarNav: 'py-3 px-4 space-y-1.5',
      header: isDarkMode
        ? 'bg-[#0b0f19]/60 backdrop-blur-lg border-b border-slate-800/40 text-slate-100 shadow-sm shadow-black/5'
        : 'bg-white/70 backdrop-blur-lg border-b border-slate-200/50 text-slate-805 shadow-sm shadow-slate-200/10',
      accent: 'emerald',
      accentColor: isDarkMode ? 'text-emerald-400' : 'text-emerald-600',
      accentBg: 'bg-emerald-500',
      card: isDarkMode
        ? 'bg-slate-900/40 backdrop-blur-md border border-slate-800/50 shadow-[0_12px_45px_rgba(0,0,0,0.35)] rounded-3xl transition-all duration-300 hover:border-slate-700/60'
        : 'bg-white/80 backdrop-blur-md border border-slate-200/40 shadow-[0_8px_30px_rgba(0,0,0,0.02)] rounded-3xl transition-all duration-300 hover:border-slate-300/50',
    },
  };
}
