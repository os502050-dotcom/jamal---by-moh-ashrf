import { Building2, RefreshCw } from 'lucide-react';
import type { User } from '../../types';

type AuthLoadingScreensProps = {
  loading: boolean;
  user: User | null;
  orgReady: boolean;
  activeOrgId: string | null;
  onLogout: () => void;
  onRetry?: () => void;
  sessionDegraded?: boolean;
  profileRepairFailed?: boolean;
  profileRepairAttempting?: boolean;
};

export function AuthLoadingScreens({
  loading,
  user,
  orgReady,
  activeOrgId,
  onLogout,
  onRetry,
  sessionDegraded = false,
  profileRepairFailed = false,
  profileRepairAttempting = false,
}: AuthLoadingScreensProps) {
  const handleRetry = onRetry ?? (() => window.location.reload());

  if (loading || profileRepairAttempting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 flex-col gap-6">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-600"></div>
        <p className="text-slate-400 font-bold animate-pulse">جاري الاتصال بالنظام...</p>
      </div>
    );
  }

  if (user && !orgReady && !activeOrgId) {
    if (sessionDegraded && !profileRepairFailed) {
      return null;
    }

    if (!profileRepairFailed) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 flex-col gap-6">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-600"></div>
          <p className="text-slate-400 font-bold animate-pulse">جاري استكمال ملف المستخدم...</p>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-center" dir="rtl">
        <div className="max-w-md space-y-5">
          <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-3xl flex items-center justify-center mx-auto">
            <Building2 className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-slate-900">تعذر تحديد المؤسسة النشطة</h2>
          <p className="text-slate-500 font-bold leading-relaxed">
            حسابك مسجّل دخوله لكن لا يحتوي على مؤسسة مرتبطة. قد يكون السبب قواعد Firestore
            أو نقص حقل organizationId في Firestore. جرّب «إعادة المحاولة» أو تواصل مع مدير
            النظام لتشغيل npm run sync:auth-claims.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={handleRetry}
              className="px-6 py-3 bg-white border border-slate-200 text-slate-700 rounded-2xl font-black hover:bg-slate-50 transition-all inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة المحاولة
            </button>
            <button
              onClick={onLogout}
              className="px-6 py-3 bg-emerald-600 text-white rounded-2xl font-black hover:bg-emerald-700 transition-all"
            >
              تسجيل الخروج
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
