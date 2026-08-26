import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Shield,
  Coins,
  FileText,
  Activity,
  Workflow,
  Sparkles,
  Award,
  ArrowLeft,
  ArrowRight,
  GitFork,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Send,
  UserCheck,
  Settings,
} from 'lucide-react';
import { activeOrgNameModule } from '../../lib/tenant/activeOrgName';
import { formatEgp } from '../../lib/finance/money';
import { getThemeStyles } from './themeStyles';
import { buildPositions, WORKFLOW_STEPS } from './structureData';
import { downloadAsPDF, downloadRewardsOnlyPDF } from './pdfExport';
import { useStaffRewards } from './useStaffRewards';
import { AdministrativeStructureTreeView } from './AdministrativeStructureTreeView';
import { AdministrativeStructurePdfTemplates } from './AdministrativeStructurePdfTemplates';
import { AdministrativeStructurePrintStyles } from './AdministrativeStructurePrintStyles';

export interface AdministrativeStructurePolicyTabProps {
  theme?: string;
}

export function AdministrativeStructurePolicyTab({ theme = 'emerald' }: AdministrativeStructurePolicyTabProps) {
  const [activeWorkflowStep, setActiveWorkflowStep] = useState<number>(0);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState<boolean>(false);
  const [isGeneratingSinglePDF, setIsGeneratingSinglePDF] = useState<boolean>(false);
  const { staffList, setStaffList } = useStaffRewards();

  const styles = getThemeStyles(theme);
  const positions = buildPositions();
  const workflowSteps = WORKFLOW_STEPS;

  return (
    <div className="space-y-10" id="administrative-structure-view">
            {/* Title & Top Toolbar */}
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800/85 pb-6 print:hidden">
              <div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${styles.badge} mb-2`}>
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                  التنظيم الداخلي للبرنامج
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">الهيكل الإداري والهرمي المتكامل وتوصيف الوظائف</h2>
                <p className="text-xs font-bold text-slate-500 mt-1">المعايير التنظيمية والمسؤليات الرقمية لمنصة &quot;{activeOrgNameModule}&quot; للعمل التنموي</p>
              </div>
      
              {/* Download Buttons */}
              <div className="flex flex-wrap gap-2 text-right">
                <button
                  onClick={() => downloadRewardsOnlyPDF(setIsGeneratingSinglePDF)}
                  disabled={isGeneratingSinglePDF}
                  className="flex items-center gap-2 px-5 py-2.5 text-xs font-black rounded-2xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white shadow-md shadow-emerald-150 transition-all active:scale-95 disabled:opacity-50"
                >
                  {isGeneratingSinglePDF ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>جاري تصدير كشف المكافآت...</span>
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4" />
                      <span>طباعة وتحميل كشف المكافآت (مستقل - صفحة واحدة PDF)</span>
                    </>
                  )}
                </button>
      
                <button
                  onClick={() => downloadAsPDF(setIsGeneratingPDF)}
                  disabled={isGeneratingPDF}
                  className="flex items-center gap-2 px-5 py-2.5 text-xs font-black rounded-2xl bg-slate-800 hover:bg-slate-900 text-white shadow-md transition-all active:scale-95 disabled:opacity-50"
                >
                  {isGeneratingPDF ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>جاري تصدير الكتيب...</span>
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4" />
                      <span>تحميل كتيب اللوائح والهيكل بالكامل (9 صفحات PDF)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

      <AdministrativeStructureTreeView styles={styles} positions={positions} />

            {/* SECTION 2: Interactive Case Workflow (Journey Map) */}
            <div id="pdf-workflow-section" className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 lg:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black tracking-wider ${styles.badge} mb-2 uppercase`}>
                    <Workflow className="w-3.5 h-3.5" />
                    دورة حياة الحالات ومسار المساعدات
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">Workflow المسار التتابعي الآمن لاعتماد المساعدة</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">خطوات معالجة طلب المساعدة من نقطة المسح الميداني حتى التسليم والتوثيق المالي</p>
                </div>
                
                {/* Quick wizard indicators */}
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  {workflowSteps.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setActiveWorkflowStep(idx)}
                      className={`w-7 h-7 rounded-lg text-xs font-black transition-all ${
                        activeWorkflowStep === idx 
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm' 
                          : 'text-slate-400 hover:text-slate-800 hover:bg-slate-200 dark:hover:text-white dark:hover:bg-slate-700'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
      
              {/* Selected Workflow Detailed Section */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                
                {/* Detailed step content */}
                <div className="md:col-span-8 space-y-4">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeWorkflowStep}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-4 text-right"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${workflowSteps[activeWorkflowStep].color} text-white flex items-center justify-center font-black text-sm shadow-md`}>
                          0{activeWorkflowStep + 1}
                        </div>
                        <div>
                          <h4 className="text-sm font-black text-slate-900 dark:text-white">{workflowSteps[activeWorkflowStep].title}</h4>
                          <p className="text-[10px] font-bold text-slate-400">القائم بالخطوة: {workflowSteps[activeWorkflowStep].actor}</p>
                        </div>
                      </div>
      
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-black">
                        {workflowSteps[activeWorkflowStep].desc}
                      </p>
      
                      <div className="grid grid-cols-2 gap-4 pt-2">
                        <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl">
                          <span className="text-[9px] font-bold text-slate-400">المدة الزمنية التقديرية:</span>
                          <p className="text-xs font-black text-slate-800 dark:text-slate-100 mt-1">{workflowSteps[activeWorkflowStep].delay}</p>
                        </div>
                        <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl">
                          <span className="text-[9px] font-bold text-slate-400">مخرجات المرحلة التنظيمية:</span>
                          <p className="text-xs font-black text-slate-800 dark:text-slate-100 mt-1">{workflowSteps[activeWorkflowStep].status}</p>
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
      
                  {/* Step navigation buttons */}
                  <div className="flex justify-between pt-4 border-t border-slate-100 dark:border-slate-800/80">
                    <button
                      disabled={activeWorkflowStep === 0}
                      onClick={() => setActiveWorkflowStep(prev => prev - 1)}
                      className="flex items-center gap-1.5 px-4 py-2 text-[11px] font-black rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-40 transition-colors"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>المرحلة السابقة</span>
                    </button>
                    <button
                      disabled={activeWorkflowStep === workflowSteps.length - 1}
                      onClick={() => setActiveWorkflowStep(prev => prev + 1)}
                      className="flex items-center gap-1.5 px-4 py-2 text-[11px] font-black rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors"
                    >
                      <span>المرحلة التالية</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
      
                {/* Graphical Pipeline side representation */}
                <div className="md:col-span-4 flex flex-col items-center justify-center p-4 bg-slate-50 dark:bg-slate-800/30 rounded-2xl relative">
                  <div className="text-center mb-4">
                    <span className="text-[10px] font-black text-slate-400 block">عرض شريطي تتابعي للمسار</span>
                  </div>
                  
                  <div className="space-y-4 w-full relative">
                    {/* Vertical timeline line */}
                    <div className="absolute right-4.5 top-2 bottom-2 w-0.5 bg-slate-200 dark:bg-slate-700 pointer-events-none" />
      
                    {workflowSteps.map((step, idx) => (
                      <button
                        key={idx}
                        onClick={() => setActiveWorkflowStep(idx)}
                        className={`w-full flex items-center justify-start gap-3 p-2 rounded-xl text-right transition-all text-xs font-bold ${
                          activeWorkflowStep === idx 
                            ? 'bg-white dark:bg-slate-800 shadow-sm border border-slate-200/50 scale-[1.02]' 
                            : 'opacity-45 hover:opacity-80'
                        }`}
                      >
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center font-black text-[9px] relative z-10 text-white ${
                          activeWorkflowStep === idx ? 'bg-indigo-600' : 'bg-slate-400'
                        }`}>
                          {idx + 1}
                        </div>
                        <div className="min-w-0">
                          <p className={`text-[10.5px] font-black ${activeWorkflowStep === idx ? 'text-slate-950 dark:text-white' : 'text-slate-550'}`}>{step.title.split('.')[1].trim()}</p>
                          <p className="text-[8.5px] text-slate-400 truncate mt-0.5">{step.actor.split(' ')[0]}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
      
              </div>
      
            </div>
      
            {/* SECTION 3: System Privilege Alignment Table (Arabic) */}
            <div id="pdf-privileges-section" className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 lg:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
              
              <div className="mb-6">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black tracking-wider ${styles.badge} mb-2 uppercase`}>
                  <Shield className="w-3.5 h-3.5" />
                  نظام ومصفوفة الصلاحيات الإلكترونية
                </span>
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">تطابق الرتب الإدارية مع صلاحيات منصة &quot;{activeOrgNameModule}&quot;</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">ضوابط دقيقة لمنع التداخل والتحكم الكامل في قواعد البيانات والمستندات المشفرة ومستويات الخصوصية</p>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-slate-100 dark:border-slate-800/80">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className={`border-b ${styles.tableHeader} font-black text-center text-[11px]`}>
                      <th className="p-4 rounded-rt-2xl text-right">المستوى الوظيفي والـ Role</th>
                      <th className="p-3">رؤية/تحديث الحالات العادية</th>
                      <th className="p-3">رؤية الحالات الطبية والخاصة</th>
                      <th className="p-3">تضمين المرفقات والرفع الميداني</th>
                      <th className="p-3">الموافقة والرفض الإداري</th>
                      <th className="p-3">الصرف المالي والميزانيات</th>
                      <th className="p-3 rounded-lt-2xl">إدارة المستخدمين وسجلات النظام</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium text-[11px]">
                    
                    {/* Row 1: Admin */}
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-center bg-indigo-50/10">
                      <td className="p-3 text-right font-black">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-slate-100 shrink-0 animate-ping" />
                          <span className="text-slate-900 dark:text-white">مدير النظام (Admin)</span>
                        </div>
                      </td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ كامل الصلاحية</td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ كامل الصلاحية</td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ كامل الصلاحية</td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ اعتماد مطلق</td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ سيطرة كاملة</td>
                      <td className="p-3 text-indigo-700 dark:text-indigo-400 font-black">✔ تحكم كامل بالصلاحيات وسجلات الأمان</td>
                    </tr>
      
                    {/* Row 2: Chairman */}
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-center">
                      <td className="p-3 text-right font-black">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                          <span>رئيس مجلس الإدارة (BoardChairman)</span>
                        </div>
                      </td>
                      <td className="p-3 text-emerald-600 font-semibold">✔ عرض، تعديل وحذف كامل</td>
                      <td className="p-3 text-amber-600 font-extrabold">✔ الحالات الفائقة والحاصة بالسرية</td>
                      <td className="p-3 text-emerald-600 font-semibold">✔ كامل الصلاحية</td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ اعتماد نهائي وقبول دائم</td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ اعتماد وصرف ميزانيات المواسم</td>
                      <td className="p-3 text-slate-400 font-bold">✖ حظر لوجهة الأمان الأولى</td>
                    </tr>
      
                    {/* Row 3: ViceChairman */}
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-center bg-slate-50/20">
                      <td className="p-3 text-right font-black">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-orange-400 shrink-0" />
                          <span>نائب رئيس مجلس الإدارة (ViceChairman)</span>
                        </div>
                      </td>
                      <td className="p-3 text-emerald-600 font-semibold">✔ عرض وتعديل وحذف مستمر</td>
                      <td className="p-3 text-red-500 font-extrabold">✖ حظر حماية الحالات السرية الراقية</td>
                      <td className="p-3 text-emerald-600 font-semibold">✔ كامل الصلاحية</td>
                      <td className="p-3 text-emerald-600 font-semibold">✔ اعتماد ومطابقة إدارية</td>
                      <td className="p-3 text-emerald-600 font-semibold">✔ إمضاء الصرف والمستندات</td>
                      <td className="p-3 text-slate-400">✖ حظر الصياغة والكلمات</td>
                    </tr>
      
                    {/* Row 4: FinanceManager */}
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-center">
                      <td className="p-3 text-right font-black">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                          <span>المدير المالي (FinanceManager)</span>
                        </div>
                      </td>
                      <td className="p-3 text-slate-700 dark:text-slate-300">✔ قراءة وعرض الفرز الأولي</td>
                      <td className="p-3 text-slate-400">✖ حظر استعراض التقارير الطبية</td>
                      <td className="p-3 text-slate-400">✖ حظر الرفع الميداني المباشر</td>
                      <td className="p-3 text-slate-400">✖ حظر القبول الإداري الفني</td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ تحكم مالي، تسوية فواتير وصرف</td>
                      <td className="p-3 text-slate-400">✖ حظر مطلق</td>
                    </tr>
      
                    {/* Row 5: InspectionManager */}
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-center bg-slate-50/20">
                      <td className="p-3 text-right font-black">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                          <span>رئيس لجنة الفحص (InspectionManager)</span>
                        </div>
                      </td>
                      <td className="p-3 text-slate-700 dark:text-slate-300">✔ عرض ومراجعة تفصيلية للبحث</td>
                      <td className="p-3 text-emerald-600 font-semibold">✔ عرض ملفات اللجنة وتوافق الإقرار</td>
                      <td className="p-3 text-slate-400">✖ حظر الأرشفة والتعديل المباشر</td>
                      <td className="p-3 text-indigo-600 font-bold">✔ اعتماد اللجنة وتوثيق البحث الاجتماعي</td>
                      <td className="p-3 text-slate-400">✖ حظر الصرف المالي</td>
                      <td className="p-3 text-slate-400">✖ حظر مطلق</td>
                    </tr>
      
                    {/* Row 6: BoardMember */}
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-center">
                      <td className="p-3 text-right font-black">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-teal-600 shrink-0" />
                          <span>عضو مجلس إدارة (BoardMember)</span>
                        </div>
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-400">✔ قراءة واستعراض وإحصاء</td>
                      <td className="p-3 text-slate-400">✖ حظر استعراض الأوراق الخاصة</td>
                      <td className="p-3 text-slate-400">✖ حظر الرفع المادي</td>
                      <td className="p-3 text-slate-400">✖ حظر القبول والاعتماد الفردي</td>
                      <td className="p-3 text-slate-700 dark:text-slate-300">✔ مراجعة الموازنة والتخطيط السنوي</td>
                      <td className="p-3 text-slate-400">✖ حظر مطلق</td>
                    </tr>
      
                    {/* Row 7: DataEntry */}
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-center bg-slate-50/20">
                      <td className="p-3 text-right font-black">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0" />
                          <span>مدخل بيانات (DataEntry)</span>
                        </div>
                      </td>
                      <td className="p-3 text-slate-950 dark:text-white font-extrabold">✔ إدخال، تعديل وأرشفة شاملة</td>
                      <td className="p-3 text-red-500">✖ حظر استعراض المستندات الحرجة للخصوصية</td>
                      <td className="p-3 text-emerald-600 font-extrabold">✔ رفع المستندات والمرفقات كاملة</td>
                      <td className="p-3 text-slate-400">✖ حظر اتخاذ قرار معلق</td>
                      <td className="p-3 text-slate-400">✖ حظر مطلق</td>
                      <td className="p-3 text-slate-400">✖ حظر مطلق</td>
                    </tr>
      
                    {/* Row 8: Field Staff */}
                    <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-center">
                      <td className="p-3 text-right font-black">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-teal-400 shrink-0" />
                          <span>الباحثين الميدانيين (Field Staff)</span>
                        </div>
                      </td>
                      <td className="p-3 text-slate-500">✔ استعراض وقراءة استماراتهم وبطاقاتهم الميدانية</td>
                      <td className="p-3 text-emerald-600 font-semibold">✔ معاينة طبيعية وعينية على الواقع</td>
                      <td className="p-3 text-slate-500">✔ جرد وتأكيد الاستحقاق الورقي يدوياً</td>
                      <td className="p-3 text-slate-400">✖ حظر اتخاذ قرار رقمي بالنظام</td>
                      <td className="p-3 text-slate-400">✖ حظر مطلق</td>
                      <td className="p-3 text-slate-400">✖ حظر مطلق</td>
                    </tr>
      
                  </tbody>
                </table>
              </div>
            </div>
      
            {/* SECTION 4: Professional Charity Organizing Advisory / Recommendations */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              
              {/* Advisory Card 1: Segregation of Duties */}
              <div className="bg-slate-900 text-white rounded-[2rem] p-6 lg:p-8 relative overflow-hidden flex flex-col justify-between">
                <div className="absolute top-0 right-0 w-44 h-44 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
                
                <div className="space-y-4">
                  <h4 className="text-sm font-black text-blue-400 flex items-center gap-2 text-right">
                    <Shield className="w-5 h-5 text-blue-400" />
                    قاعدة الفصل بين الصلاحيات ومتانة التدقيق المتبادل
                  </h4>
                  <div className="space-y-3 text-[11px] text-slate-300 leading-relaxed text-right">
                    <p>
                      تم رص الحصانات الإلكترونية بمدونة المنصة وفقاً للمقاييس العالمية لإدارة الموارد والمساعدات (ERP)؛ حيث يتم تطبيق:
                    </p>
                    <ul className="space-y-1.5 pr-2">
                      <li>• <b>مبدأ الأعين الأربعة (Four-Eyes Principle)</b>: لا ينفرد أي موظف بإعداد وقبول وصرف أي معاملة مالية. يُفرز الورق ميدانياً، ويدقم إلكترونياً، ويثبت إدارياً، ثم يشرف عليه ومستنداته مالياً.</li>
                      <li>• <b>تقييد الحالات الخاصة</b>: تقتصر الحالات الخاصة بالمرض والزواج الحرج على المدير الإداري ورئيس مجلس الإدارة مع تشفير المرفقات حماية لخصوصية المحتاجين والتزاماً بالبند الدستوري والقانوني.</li>
                      <li>• <b>سجل الرصد العملياتي (System Trails)</b>: تسير كافة التعديلات، إدخال الملفات، تعديل العناوين، وإجراءات الدفع تحت مكنسة رصد آلية مستمرة توثق التوقيت وتكبح جماح التسريبات أو الصفقات الفردية.</li>
                    </ul>
                  </div>
                </div>
                
                <div className="pt-4 border-t border-white/5 mt-4 text-[9.5px] italic text-slate-400 text-right">
                  ★ نظام متوافق بالكامل مع معايير الشفافية والحكم الرشيد المنبثقة من وزارة التضامن الاجتماعي
                </div>
              </div>
      
              {/* Advisory Card 2: Strategic Optimization recommendations */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2rem] p-6 lg:p-8 flex flex-col justify-between">
                <div className="space-y-4">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 text-right">
                    <Workflow className="w-5 h-5 text-indigo-500" />
                    توصيات التحسين والأمثلية للعمل اليدوي والميداني
                  </h4>
                  <div className="space-y-3 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed text-right">
                    <p>
                      من واقع خبرتنا الممتدة في تشغيل النظم التنموية والمؤسسية، يوصي مطورو المنصة بتطبيق هذه الإجراءات التطويرية المساندة:
                    </p>
                    <ul className="space-y-1.5 pr-2">
                      <li>• <b>سير العمل المقيد بالجغرافيا</b>: يفضل تعيين الملفات الميدانية للباحثين حسب التوزيع الجغرافي للمناطق السكنية لتقليل تكلفة الحركة والتسريع في جودة المقابلات.</li>
                      <li>• <b>توقيعات الباركود (QR Code Traceability)</b>: ينصح بإلصاق ملصق QR مرجعي على الاستمارات الورقية فور ولادتها ميدانياً، ليقوم مدخل البيانات بمسحها وحفظ الرابط المتزامن لضمان دقة الأرشفة.</li>
                      <li>• <b>المصادقة الثنائية (2FA) للأموال</b>: نقترح اشتراط تفعيل ميزة تأمين الهوية للمدير المالي ورئيس مجلس الإدارة عند معالجة طلبات الصرف الكبرى لحماية التدفق المالي.</li>
                    </ul>
                  </div>
                </div>
      
                <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 text-[10px] font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 justify-end">
                  <span>لوحة التوصيات الهيكلية للمؤسسات v2.4</span>
                  <Activity className="w-4 h-4" />
                </div>
              </div>
      
            </div>
      
            {/* SECTION 5: Staff Registry & Monthly Rewards Statement */}
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 lg:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden animate-fade-in" id="staff-rewards-section">
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-6 mb-6">
                <div className="print:hidden">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black tracking-wider ${styles.badge} mb-2 uppercase`}>
                    <Coins className="w-3.5 h-3.5 text-emerald-500" />
                    الموازنة والرواتب الشهرية للبرنامج
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    كشف الهيكل الإداري والمكافآت الشهرية لـ {activeOrgNameModule}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    وثيقة تنظيمية معتمدة تحدد أسماء العاملين، مهامهم، وقيم المكافآت الدورية المخصصة لهم داخل البرنامج.
                  </p>
                </div>
                
                <div className="flex flex-wrap gap-2 print:hidden select-none w-full sm:w-auto justify-end">
                  <button
                    onClick={() => downloadRewardsOnlyPDF(setIsGeneratingSinglePDF)}
                    disabled={isGeneratingSinglePDF}
                    className="px-3.5 py-1.5 rounded-xl text-[10.5px] font-black border border-red-200 bg-red-50 text-red-800 hover:bg-red-100 transition-colors flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-50"
                  >
                    {isGeneratingSinglePDF ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-red-800 border-t-transparent rounded-full animate-spin" />
                        <span>جاري تصدير الكشف...</span>
                      </>
                    ) : (
                      <>
                        <FileText className="w-3.5 h-3.5 text-red-600" />
                        <span>طباعة وتحميل كشف المكافآت مستقل (صفحة واحدة PDF)</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setStaffList([
                        { id: 'chairman', title: 'رئيس مجلس الإدارة', desc: 'الاعتماد النهائي للقرارات المالية والإدارية، والإشراف الاستراتيجي الشامل وكافة الصلاحيات.', name: 'الشيخ عبد الرحمن محمد علي', reward: '0' },
                        { id: 'admin_director', title: 'المدير الإداري للبرنامج', desc: 'المتابعة اليومية وإدارة الباحثين والمدخلين، مراجعة الحالات وقبولها أو رفضها إدارياً.', name: 'أ. محمود حمدي سلامة', reward: '6000' },
                        { id: 'finance_director', title: 'المدير المالي والصندوق', desc: 'اعتماد وصرف ميزانيات البرامج والمشاريع والمراجعة الحسابية والرقابة على الصرف.', name: 'أ. علاء الدين حسني', reward: '5500' },
                        { id: 'data_entry_1', title: 'مدخل بيانات ومراجع إلكتروني (1)', desc: 'استلام الاستمارات الورقية وتدقيقها جغرافياً وعائلياً، وأرشفة الحالات إلكترونياً على المنصة.', name: 'م. أسماء يوسف رجب', reward: '3200' },
                        { id: 'data_entry_2', title: 'مدخل بيانات ومراجع إلكتروني (2)', desc: 'استلام الاستمارات الورقية وتدقيقها جغرافياً وعائلياً، وأرشفة الحالات إلكترونياً على المنصة.', name: 'م. أحمد جلال سيد', reward: '3200' },
                        { id: 'field_researcher_1', title: 'باحث ميداني اجتماعي (1)', desc: 'النزول الميداني المعاين للواقع، رصد بيئة الإقامة، إثبات الدخل المالي وتدبيس المستندات الورقية.', name: 'أ. خالد عبد القيوم', reward: '2800' },
                        { id: 'field_researcher_2', title: 'باحث ميداني اجتماعي (2)', desc: 'النزول الميداني المعاين للواقع، رصد بيئة الإقامة، إثبات الدخل المالي وتدبيس المستندات الورقية.', name: 'أ. مروة الشربيني الديب', reward: '2800' },
                        { id: 'field_researcher_3', title: 'باحث ميداني اجتماعي (3)', desc: 'النزول الميداني المعاين للواقع، رصد بيئة الإقامة، إثبات الدخل المالي وتدبيس المستندات الورقية.', name: 'أ. صبري أحمد عبد الله', reward: '2700' },
                        { id: 'field_researcher_4', title: 'باحث ميداني اجتماعي (4)', desc: 'النزول الميداني المعاين للواقع، رصد بيئة الإقامة، إثبات الدخل المالي وتدبيس المستندات الورقية.', name: 'أ. هبة الله عمر شمس', reward: '2700' },
                      ]);
                    }}
                    className="px-3.5 py-1.5 rounded-xl text-[10.5px] font-black border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
                  >
                    ⚡ تعبئة نموذجية تجريبية
                  </button>
                  <button
                    onClick={() => {
                      setStaffList(staffList.map(item => ({ ...item, name: '', reward: '' })));
                    }}
                    className="px-3.5 py-1.5 rounded-xl text-[10.5px] font-black border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    مسح البيانات
                  </button>
                </div>
              </div>
      
              {/* Informative Alert for dynamic behavior */}
              <p className="text-[11px] font-bold text-slate-500 mb-4 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-200/50 dark:border-slate-800 print:hidden">
                💡 يمكنك كتابة الأسماء وتعديل قيم المكافآت مباشرة داخل الجدول أدناه. سيتكفل النظام بجمع الموازنة تلقائياً.
              </p>
      
              {/* Dynamic Interactive Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200/60 dark:border-slate-850 shadow-sm print:shadow-none print:border-slate-600">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className={`border-b ${styles.tableHeader} font-black text-[11px] print:bg-slate-100 print:text-black`}>
                      <th className="p-4 w-12 text-center border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400">#</th>
                      <th className="p-4 w-1/4 border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400">المسمى الوظيفي / الرتبة</th>
                      <th className="p-4 w-1/4 border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400">اسم الموظف / المسؤول</th>
                      <th className="p-4 border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400">توصيف الدور المسؤول داخل البرنامج</th>
                      <th className="p-4 w-40 text-center">المكافأة الشهرية (ج.م)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 print:divide-slate-400 text-slate-700 dark:text-slate-300">
                    {staffList.map((person, idx) => (
                      <tr 
                        key={person.id} 
                        className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/10 transition-colors ${
                          idx % 2 === 0 ? 'bg-slate-50/20 dark:bg-slate-900/30' : 'bg-white dark:bg-slate-900'
                        } print:bg-transparent`}
                      >
                        <td className="p-4 font-bold text-center border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400 print:text-black">
                          {idx + 1}
                        </td>
                        
                        <td className="p-4 border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400 font-extrabold text-slate-900 dark:text-white print:text-black">
                          <span className="flex items-center gap-1.5">
                            {person.id.startsWith('chairman') && <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                            {person.id.startsWith('admin_director') && <Shield className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
                            {person.id.startsWith('finance_director') && <Coins className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                            {person.id.startsWith('data_entry') && <FileText className="w-3.5 h-3.5 text-purple-500 shrink-0" />}
                            {person.id.startsWith('field_researcher') && <Users className="w-3.5 h-3.5 text-teal-500 shrink-0" />}
                            {person.title}
                          </span>
                        </td>
      
                        {/* Name field (input with realistic arab placeholders) */}
                        <td className="p-3 border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400">
                          <input 
                            type="text"
                            dir="rtl"
                            value={person.name}
                            onChange={(e) => {
                              const updated = [...staffList];
                              updated[idx].name = e.target.value;
                              setStaffList(updated);
                            }}
                            placeholder="........................................ (يكتب الاسم يدوياً أو يُعبأ)"
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 dark:bg-slate-900/40 text-xs text-right font-black focus:border-indigo-500 dark:focus:border-indigo-400 focus:outline-none transition-all placeholder:text-slate-300 dark:placeholder:text-slate-600 print:border-b print:border-t-0 print:border-l-0 print:border-r-0 print:border-dashed print:border-slate-400 print:text-black print:placeholder:text-transparent"
                          />
                        </td>
      
                        {/* Job scope description */}
                        <td className="p-4 text-[11px] border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400 leading-relaxed text-slate-500 dark:text-slate-400 print:text-black font-medium">
                          {person.desc}
                        </td>
      
                        {/* Financial Reward Field */}
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            <input 
                              type="text"
                              pattern="[0-9]*"
                              value={person.reward}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                const updated = [...staffList];
                                updated[idx].reward = val;
                                setStaffList(updated);
                              }}
                              placeholder="0.00"
                              className="w-full text-center px-2 py-1.5 font-mono text-xs font-black rounded-lg border border-slate-200 dark:border-slate-800 dark:bg-slate-900/40 focus:border-indigo-500 dark:focus:border-indigo-400 focus:outline-none transition-all placeholder:text-slate-300 dark:placeholder:text-slate-600 print:border-b print:border-t-0 print:border-l-0 print:border-r-0 print:border-dashed print:border-slate-400 print:text-black print:placeholder:text-transparent"
                            />
                            <span className="text-[10px] text-slate-400 dark:text-slate-600 font-bold print:text-black">ج.م</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                    
                    {/* Dynamic total Rewards row */}
                    <tr className="bg-slate-100 dark:bg-slate-950 font-black text-slate-900 dark:text-white print:bg-slate-100 print:text-black text-sm">
                      <td colSpan={4} className="p-4 text-left border-l border-slate-200/60 dark:border-slate-800 print:border-slate-400">
                        <span className="inline-flex items-center gap-2">
                          <Coins className="w-4 h-4 text-emerald-600" />
                          إجمالي رواتب ومكافآت الطاقم الإداري شهرياً:
                        </span>
                      </td>
                      <td className="p-4 text-center font-mono text-base border-t border-slate-200 dark:border-slate-800 print:border-slate-400">
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="text-emerald-600 print:text-black font-black">
                            {formatEgp(staffList.reduce((sum, item) => sum + (parseFloat(item.reward) || 0), 0))}
                          </span>
                          <span className="text-xs text-slate-500 print:text-black font-extrabold">جنيه مصري</span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

      <AdministrativeStructurePdfTemplates
        positions={positions}
        workflowSteps={workflowSteps}
        staffList={staffList}
      />

      <AdministrativeStructurePrintStyles />
    </div>
  );
}
