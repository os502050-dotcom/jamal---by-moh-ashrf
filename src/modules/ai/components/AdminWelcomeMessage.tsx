import * as React from 'react';
import { BookOpen, FileBarChart, ShieldCheck, Sparkles } from 'lucide-react';

export interface AdminWelcomeMessageProps {
  onStarterPrompt?: (prompt: string) => void;
}

const STARTER_PROMPTS = [
  'تقرير الميزانية العامة لشهر مايو 2026',
  'كيف أسجل مستفيداً جديداً؟',
  'من يعتمد طلباً يتجاوز 120,000 ج.م؟'
];

const PILLARS = [
  {
    icon: BookOpen,
    title: 'الإجراءات (Procedures)',
    body:
      'اسأل عن خطوات التشغيل: تسجيل المستفيدين، دورة طلبات المساعدة، الصلاحيات، والتنقل في المنصة — يُجاب من دليل التشغيل الإداري دون جلب بيانات حية.'
  },
  {
    icon: FileBarChart,
    title: 'التقارير (Reports)',
    body:
      'اطلب تقارير HTML رسمية: ميزانية شهرية، مستفيدين، حالات مساعدة، أو تبرعات. للتقارير العامة يُعرض عليك اختيار الأعمدة قبل الإنشاء، ثم طباعة أو تحميل PDF.'
  },
  {
    icon: ShieldCheck,
    title: 'الحوكمة (Governance)',
    body:
      'جميع الاستعلامات مقيدة بمؤسستك النشطة (orgId). المبالغ التي تتجاوز 120,000 ج.م تُبرز كـ «استثناءات إدارية» وتتطلب اعتماد المدير التنفيذي.'
  }
] as const;

export function AdminWelcomeMessage({ onStarterPrompt }: AdminWelcomeMessageProps) {
  return (
    <div className="admin-welcome-message rounded-2xl border border-dashed border-emerald-200 bg-gradient-to-b from-emerald-50/80 to-white p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h4 className="text-sm font-black text-slate-900">
            مسؤول الإدارة الأول — نظام جمال الخير
          </h4>
          <p className="mt-1 text-xs font-bold leading-relaxed text-slate-600">
            مرحباً بك في المنصة الإدارية الذكية. أنا مسؤول الإدارة الأول — أدير الإجراءات
            والتقارير والحوكمة وفق معايير مؤسسة جمال الخير.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {PILLARS.map(pillar => {
          const Icon = pillar.icon;
          return (
            <div
              key={pillar.title}
              className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
            >
              <div className="mb-2 flex items-center gap-2">
                <Icon className="h-4 w-4 text-emerald-700" />
                <p className="text-[11px] font-black text-slate-900">{pillar.title}</p>
              </div>
              <p className="text-[10px] font-bold leading-relaxed text-slate-500">{pillar.body}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-4">
        <p className="mb-2 text-[10px] font-black uppercase tracking-wide text-slate-400">
          ابدأ بأحد الأمثلة
        </p>
        <div className="flex flex-wrap gap-2">
          {STARTER_PROMPTS.map(prompt => (
            <button
              key={prompt}
              type="button"
              onClick={() => onStarterPrompt?.(prompt)}
              className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-[11px] font-black text-emerald-800 transition hover:bg-emerald-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
