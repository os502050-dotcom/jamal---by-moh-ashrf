import type { ThemeStyles } from './types';

export function getThemeStyles(theme: string): ThemeStyles {
  return {
    emerald: {
      primary: 'text-emerald-700',
      primaryBg: 'bg-emerald-50',
      accent: 'border-emerald-500',
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      glow: 'shadow-emerald-100',
      cardHover: 'hover:border-emerald-300',
      buttonActive: 'bg-emerald-600 text-white shadow-lg shadow-emerald-200',
      buttonInactive: 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200',
      tableHeader: 'bg-emerald-50/80 text-emerald-950 border-emerald-100',
      lineColor: '#10b981', // Emerald
    },
    professional: {
      primary: 'text-blue-600',
      primaryBg: 'bg-blue-50/50',
      accent: 'border-blue-500',
      badge: 'bg-blue-100 text-blue-800 border-blue-200',
      glow: 'shadow-blue-100',
      cardHover: 'hover:border-blue-300',
      buttonActive: 'bg-blue-600 text-white shadow-lg shadow-blue-200',
      buttonInactive: 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200',
      tableHeader: 'bg-blue-50 text-blue-950 border-blue-100',
      lineColor: '#2563eb', // Blue
    },
    warm: {
      primary: 'text-amber-700',
      primaryBg: 'bg-amber-50/50',
      accent: 'border-amber-500',
      badge: 'bg-amber-100 text-amber-800 border-amber-200',
      glow: 'shadow-amber-100',
      cardHover: 'hover:border-amber-300',
      buttonActive: 'bg-amber-600 text-white shadow-lg shadow-amber-200',
      buttonInactive: 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200',
      tableHeader: 'bg-amber-50 text-amber-950 border-amber-100',
      lineColor: '#d97706', // Amber
    }
  }[theme] || {
    primary: 'text-emerald-700',
    primaryBg: 'bg-emerald-50',
    accent: 'border-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    glow: 'shadow-emerald-100',
    cardHover: 'hover:border-emerald-300',
    buttonActive: 'bg-emerald-600 text-white shadow-lg shadow-emerald-200',
    buttonInactive: 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200',
    tableHeader: 'bg-emerald-50/80 text-emerald-950 border-emerald-100',
    lineColor: '#10b981',
  };
}
