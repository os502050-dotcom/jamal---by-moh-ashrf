import * as React from 'react';

type RouteLoadingFallbackProps = {
  message?: string;
};

/** Arabic loading skeleton shown while lazy route chunks load. */
export function RouteLoadingFallback({
  message = 'جاري تحميل الصفحة...',
}: RouteLoadingFallbackProps) {
  return (
    <div
      className="p-12 text-center text-slate-500 bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm animate-pulse"
      role="status"
      aria-live="polite"
    >
      <div className="mx-auto mb-4 h-10 w-10 rounded-full border-2 border-slate-200 border-t-emerald-600 animate-spin" />
      <p className="text-sm font-bold">{message}</p>
    </div>
  );
}
