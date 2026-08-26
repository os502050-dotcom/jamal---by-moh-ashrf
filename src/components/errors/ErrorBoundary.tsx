import * as React from 'react';
import { AlertCircle } from 'lucide-react';

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; name?: string },
  { hasError: boolean; error: unknown }
> {
  constructor(props: { children: React.ReactNode; name?: string }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, error };
  }

  componentDidCatch(error: unknown, errorInfo: unknown) {
    console.error(`ErrorBoundary [${this.props.name || 'Global'}] caught an error`, error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.name) {
        return (
          <div className="bg-red-50/50 border border-red-100 rounded-3xl p-6 text-center space-y-3" dir="rtl">
            <span className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-1">
              <AlertCircle className="w-5 h-5" />
            </span>
            <h4 className="font-black text-slate-800 text-sm">أخفق تحميل قسم: {this.props.name}</h4>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              خطأ برمجى مؤقت. لم يتم إيقاف تشغيل المنصة بفضل العزل والتعافي الذاتي الداخلي.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all"
            >
              إعادة محاولة تحميل القسم
            </button>
          </div>
        );
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-center" dir="rtl">
          <div className="max-w-md space-y-6">
            <div className="w-20 h-20 bg-red-100 text-red-600 rounded-3xl flex items-center justify-center mx-auto">
              <AlertCircle className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-black text-slate-900">عذراً، حدث خطأ غير متوقع</h2>
            <p className="text-slate-500 font-bold">يرجى إعادة تحميل الصفحة أو التواصل مع الدعم الفني إذا استمرت المشكلة.</p>
            <div className="flex gap-4 justify-center">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, error: null })}
                className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-black transition-all shadow-md"
              >
                تجاوز والمتابعة
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-6 py-3 bg-emerald-600 text-white rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-md"
              >
                إعادة تحميل الصفحة
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
