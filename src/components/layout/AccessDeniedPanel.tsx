import { Lock as LockIcon } from 'lucide-react';
import { BRANDING } from '../../config/branding';

interface AccessDeniedPanelProps {
  activeTab: string;
  onGoHome: () => void;
}

export function AccessDeniedPanel({ activeTab, onGoHome }: AccessDeniedPanelProps) {
  return (
    <div
      className="flex flex-col items-center justify-center min-h-[50vh] text-center p-8 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-xl rounded-[2.5rem]"
      dir="rtl"
    >
      <div className="p-5 bg-red-500/10 text-red-600 rounded-2xl mb-5 flex items-center justify-center">
        <LockIcon className="w-12 h-12 animate-pulse" />
      </div>
      <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">غير مصرح بالوصول (403 Access Denied)</h2>
      <p className="text-slate-500 dark:text-slate-400 font-bold max-w-md mx-auto text-xs leading-relaxed mb-6">
        عذراً، لا تملك الصلاحية الأمنية الكافية لاستعراض محتويات قسم{' '}
        <span className="text-red-500 font-extrabold">&quot;{activeTab}&quot;</span> بموجب سياسات الحوكمة المنظمة
        للأعمال في منصة «{BRANDING.organizationNameAr}».
      </p>
      <button
        type="button"
        onClick={onGoHome}
        className="px-5 py-3 bg-slate-950 dark:bg-slate-800 text-white font-sans font-extrabold text-xs rounded-xl hover:bg-slate-900 dark:hover:bg-slate-700 transition-all cursor-pointer animate-pulse-subtle"
      >
        العودة للوحة الرئيسية الآمنة
      </button>
    </div>
  );
}
