type ClientEnvErrorScreenProps = {
  message: string;
};

export function ClientEnvErrorScreen({ message }: ClientEnvErrorScreenProps) {
  return (
    <div
      className="min-h-screen flex items-center justify-center bg-slate-50 p-6"
      dir="rtl"
      lang="ar"
    >
      <div className="max-w-lg w-full bg-white border border-amber-200 rounded-3xl shadow-xl p-8 space-y-4">
        <h1 className="text-2xl font-black text-slate-900">تعذر تشغيل التطبيق</h1>
        <p className="text-slate-600 font-bold leading-relaxed whitespace-pre-line">{message}</p>
        <p className="text-xs text-slate-400 font-bold">
          للمسؤول: راجع docs/PRODUCTION_LOGIN_DEPLOY.md
        </p>
      </div>
    </div>
  );
}
