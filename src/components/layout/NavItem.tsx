import * as React from 'react';
import { cn } from '../../lib/utils';
import type { DashboardDesignVariant } from './dashboardThemes';

interface NavItemProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  theme?: DashboardDesignVariant | string;
  isDarkMode?: boolean;
  isCollapsed?: boolean;
  isSubItem?: boolean;
}

export function NavItem({
  active,
  onClick,
  icon,
  label,
  theme = 'emerald',
  isDarkMode = true,
  isCollapsed = false,
  isSubItem = false,
}: NavItemProps) {
  const themes = {
    emerald: {
      active: isDarkMode
        ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-slate-950 font-black shadow-lg shadow-emerald-500/10'
        : 'bg-emerald-600 text-white font-bold shadow-md shadow-emerald-600/20',
      inactive: isDarkMode
        ? 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
        : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700',
    },
    professional: {
      active: isDarkMode
        ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-slate-950 font-black shadow-lg shadow-emerald-500/10'
        : 'bg-emerald-600 text-white font-bold shadow-md shadow-emerald-600/20',
      inactive: isDarkMode
        ? 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
        : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700',
    },
    warm: {
      active: isDarkMode
        ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-slate-950 font-black shadow-lg shadow-emerald-500/10'
        : 'bg-emerald-600 text-white font-bold shadow-md shadow-emerald-600/20',
      inactive: isDarkMode
        ? 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
        : 'text-slate-[#605a4e] hover:bg-amber-50 hover:text-[#7a4b14]',
    },
  };

  const current = themes[theme as keyof typeof themes] || themes.emerald;

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={cn(
        'w-full flex items-center rounded-lg transition-all font-bold relative group overflow-hidden duration-300',
        isSubItem ? 'text-[11.5px] font-bold px-3 py-1.5 mr-2' : 'text-[12.5px] px-3 py-1.5',
        isCollapsed ? 'justify-center p-2.5 h-10 w-10 shrink-0' : 'justify-between',
        active ? current.active : current.inactive,
        !isCollapsed && !active && 'hover:translate-x-[-4px]'
      )}
    >
      <div className={cn('flex items-center gap-2.5 z-10', isCollapsed && 'justify-center w-full')}>
        <span
          className={cn(
            'w-4 h-4 [&>svg]:w-4 [&>svg]:h-4 flex items-center justify-center transition-transform duration-300',
            active ? 'scale-115' : 'opacity-80 group-hover:scale-120 group-hover:opacity-100'
          )}
        >
          {icon}
        </span>
        {!isCollapsed && <span className="transition-colors duration-200 truncate">{label}</span>}
      </div>
      {active && !isCollapsed && (
        <span className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full animate-ping opacity-75 bg-current" />
      )}
    </button>
  );
}
