import * as React from 'react';
import { FileText } from 'lucide-react';
import { UserRole } from '../../../../constants/roles';
import { User } from '../../../../types';
import { CurrentProgramContext } from '../../hooks/useCurrentProgram';

const ROLE_JOB_SPECS: Record<string, { goal: string; reporting: string; tasks: string[] }> = {
  [UserRole.ExecutiveDirector]: {
    goal: 'قيادة البرنامج وتحقيق أهدافه التنموية وفق سياسات المؤسسة.',
    reporting: 'مجلس الإدارة / الأمين العام',
    tasks: ['اعتماد الخطط التشغيلية', 'متابعة مؤشرات الأداء', 'تنسيق الإدارات الفرعية']
  },
  [UserRole.AdministrativeDirector]: {
    goal: 'إدارة الموارد البشرية والإجراءات الإدارية للبرنامج.',
    reporting: 'المدير التنفيذي للبرنامج',
    tasks: ['إدارة الهيكل الإداري', 'متابعة الحضور والانضباط', 'اعتماد المراسلات الإدارية']
  },
  [UserRole.FinancialDirector]: {
    goal: 'إدارة الميزانية والصرف والرقابة المالية للبرنامج.',
    reporting: 'المدير التنفيذي للبرنامج',
    tasks: ['إعداد مسير الرواتب', 'مطابقة الصرف مع البند', 'تقديم تقارير مالية دورية']
  },
  [UserRole.DataEntry]: {
    goal: 'إدخال وتحديث بيانات المستفيدين والطلبات بدقة.',
    reporting: 'المدير الإداري',
    tasks: ['تسجيل الحالات', 'مراجعة اكتمال الملفات', 'تحديث السجلات']
  },
  [UserRole.FieldResearcher]: {
    goal: 'البحث الميداني وتقييم الحالات وفق معايير الاستحقاق.',
    reporting: 'المدير الإداري',
    tasks: ['زيارات ميدانية', 'إعداد تقارير البحث', 'توصيات الصرف']
  }
};

export function JobDescriptionPanel({
  programContext,
  users,
  role
}: {
  programContext: CurrentProgramContext;
  users: User[];
  role: string;
}) {
  const spec = ROLE_JOB_SPECS[role] || {
    goal: 'تنفيذ المهام الموكلة ضمن نطاق البرنامج.',
    reporting: 'المدير المباشر',
    tasks: ['مهام تشغيلية حسب التكليف']
  };

  const holders = users.filter(u => String(u.role) === role);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4" dir="rtl">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <FileText className="w-5 h-5 text-slate-600" />
        <h4 className="font-black text-slate-900">بطاقة الوصف الوظيفي — {programContext.program.shortLabelAr}</h4>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-[10px] font-black text-slate-400 uppercase">الهدف العام</p>
          <p className="font-bold text-slate-800 mt-1">{spec.goal}</p>
        </div>
        <div>
          <p className="text-[10px] font-black text-slate-400 uppercase">التبعية</p>
          <p className="font-bold text-slate-800 mt-1">{spec.reporting}</p>
        </div>
      </div>
      <div>
        <p className="text-[10px] font-black text-slate-400 uppercase mb-2">المهام المعتمدة</p>
        <ul className="list-disc list-inside space-y-1 text-sm font-bold text-slate-700">
          {spec.tasks.map(t => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-[10px] font-black text-slate-400 uppercase mb-2">شاغلو المنصب في البرنامج</p>
        {holders.length === 0 ? (
          <p className="text-xs font-bold text-slate-400">— لا يوجد —</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {holders.map(u => (
              <span key={u.uid} className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-black text-slate-700">
                {u.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
