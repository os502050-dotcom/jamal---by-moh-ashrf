import * as React from 'react';
import { ChevronRight, ChevronLeft } from 'lucide-react';

interface NavigationControlsProps {
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  onGoHome: () => void;
  isDarkMode: boolean;
}

export const NavigationControls: React.FC<NavigationControlsProps> = ({
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  onGoHome,
  isDarkMode
}) => {
  return (
    <div className="flex items-center gap-1.5 bg-slate-100/10 dark:bg-slate-800/20 p-1 rounded-xl border border-slate-200/10" dir="rtl">
      {/* Back button (للخلف) */}
      <button
        onClick={onGoBack}
        disabled={!canGoBack}
        className={`p-2 rounded-lg transition-all duration-200 flex items-center justify-center group relative ${
          canGoBack
            ? isDarkMode
              ? 'text-slate-200 hover:bg-slate-800 hover:text-emerald-400 cursor-pointer active:scale-95'
              : 'text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 shadow-sm cursor-pointer active:scale-95'
            // Keep the light-theme chip shape while disabled: the enabled state
            // carries bg-white + border, so dropping both made a disabled arrow
            // look detached from the rest of the control group.
            : 'text-slate-400 dark:text-slate-600 opacity-40 cursor-not-allowed bg-white/60 border border-slate-200/60 dark:bg-transparent dark:border-transparent'
        }`}
        title="للخلف (الصفحة السابقة)"
        aria-label="للخلف"
      >
        <ChevronRight className="w-4.5 h-4.5 transition-transform group-hover:translate-x-0.5" />
        <span className="sr-only">للخلف</span>
      </button>

      {/* Home button (الرئيسية) */}
      <button
        onClick={onGoHome}
        className={`px-2.5 py-2 rounded-lg transition-all duration-200 flex items-center justify-center group relative text-[10px] font-black leading-none whitespace-nowrap ${
          isDarkMode
            ? 'text-slate-200 hover:bg-slate-800 hover:text-emerald-400 cursor-pointer active:scale-95'
            : 'text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 shadow-sm cursor-pointer active:scale-95'
        }`}
        title="الرئيسية (لوحة التحكم)"
        aria-label="الرئيسية"
      >
        الرئيسية
      </button>

      {/* Forward button (للأمام) */}
      <button
        onClick={onGoForward}
        disabled={!canGoForward}
        className={`p-2 rounded-lg transition-all duration-200 flex items-center justify-center group relative ${
          canGoForward
            ? isDarkMode
              ? 'text-slate-200 hover:bg-slate-800 hover:text-emerald-400 cursor-pointer active:scale-95'
              : 'text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 shadow-sm cursor-pointer active:scale-95'
            // Keep the light-theme chip shape while disabled: the enabled state
            // carries bg-white + border, so dropping both made a disabled arrow
            // look detached from the rest of the control group.
            : 'text-slate-400 dark:text-slate-600 opacity-40 cursor-not-allowed bg-white/60 border border-slate-200/60 dark:bg-transparent dark:border-transparent'
        }`}
        title="للأمام (الصفحة التالية)"
        aria-label="للأمام"
      >
        <ChevronLeft className="w-4.5 h-4.5 transition-transform group-hover:-translate-x-0.5" />
        <span className="sr-only">للأمام</span>
      </button>
    </div>
  );
};
