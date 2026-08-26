import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Shield,
  Coins,
  FileText,
  Activity,
  Briefcase,
  AlertCircle,
  Award,
  Network,
} from 'lucide-react';
import { activeOrgNameModule } from '../../lib/tenant/activeOrgName';
import type { PositionMap, ThemeStyles } from './types';

export interface AdministrativeStructureTreeViewProps {
  styles: ThemeStyles;
  positions: PositionMap;
}

export function AdministrativeStructureTreeView({ styles, positions }: AdministrativeStructureTreeViewProps) {
  const [activeNode, setActiveNode] = useState<string>('chairman');

  return (
          <div id="pdf-organogram-section" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start bg-slate-50/10 dark:bg-slate-900/10 p-4 rounded-[2.5rem] border border-slate-100 dark:border-slate-800/50">
            
            {/* Visual Organogram Tree Control */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-slate-50/50 dark:bg-slate-900/50 rounded-[2rem] p-6 border border-slate-200/60 dark:border-slate-800/60 relative overflow-hidden shadow-sm">
                
                {/* Background elements */}
                <div className="absolute top-0 left-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />
                <div className="absolute bottom-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />
    
                <div className="text-center mb-10">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black tracking-wider ${styles.badge} mb-2 uppercase`}>
                    <Network className="w-3.5 h-3.5" />
                    المخطط الهيكلي التفاعلي
                  </span>
                  <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">انقر فوق أي رتبة في الهيكل الإداري لاستعراض بطاقة توصيفها وصلاحياتها</h3>
                  <p className="text-[11px] text-slate-500 mt-1">توضح الخطوط أدناه قنوات الاتصال والتوجيه والتبعية المنوعة</p>
                </div>
    
                {/* Organogram Hierographical Nodes (Interactive SVG Connective Lines Simulated with border connectors) */}
                <div className="flex flex-col items-center gap-6 relative">
                  
                  {/* LEVEL 1: Top Chairman */}
                  <div className="w-full max-w-xs relative flex flex-col items-center">
                    <motion.button
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setActiveNode('chairman')}
                      className={`w-full p-4 rounded-2xl flex items-center gap-3 border text-right transition-all duration-300 relative ${
                        activeNode === 'chairman' 
                          ? 'bg-amber-600 text-white border-amber-500 shadow-lg shadow-amber-500/20' 
                          : 'bg-white text-slate-800 border-slate-200 hover:border-amber-300 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                        activeNode === 'chairman' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}>
                        <Award className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black">رئيس مجلس الإدارة</p>
                        <p className={`text-[10px] font-bold ${activeNode === 'chairman' ? 'text-amber-100' : 'text-slate-500'}`}>رتبة (1): القيادة والاعتماد النهائي</p>
                      </div>
                      {activeNode === 'chairman' && (
                        <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-amber-500 rounded-full border-2 border-white ring-2 ring-amber-500/50" />
                      )}
                    </motion.button>
    
                    {/* Vertical Connector Line */}
                    <div className="w-0.5 h-8 border-r-2 border-dashed border-slate-300 dark:border-slate-700" />
                  </div>
    
                  {/* LEVEL 2: directors (Administrative and Financial Side by Side) */}
                  <div className="w-full relative">
                    {/* Horizontal Bar linking both directors */}
                    <div className="absolute top-0 left-[25%] right-[25%] h-0.5 bg-dashed border-t-2 border-dashed border-slate-300 dark:border-slate-700" />
                    
                    <div className="grid grid-cols-2 gap-4 pt-4">
                      
                      {/* Administrative Director (Executive Command) */}
                      <div className="flex flex-col items-center relative">
                        {/* Vertical link connector */}
                        <div className="absolute -top-4 w-0.5 h-4 border-r-2 border-dashed border-slate-300 dark:border-slate-700" />
    
                        <motion.button
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setActiveNode('admin_director')}
                          className={`w-full p-3.5 rounded-2xl flex items-center gap-2.5 border text-right transition-all duration-300 relative ${
                            activeNode === 'admin_director' 
                              ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-500/20' 
                              : 'bg-white text-slate-800 border-slate-200 hover:border-blue-300 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                            activeNode === 'admin_director' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                          }`}>
                            <Shield className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-black truncate">المدير الإداري</p>
                            <p className={`text-[9px] font-bold ${activeNode === 'admin_director' ? 'text-blue-100' : 'text-slate-500'}`}>رتبة (2): إدارة استنفاد الحالات</p>
                          </div>
                        </motion.button>
                        
                        {/* Vertical Connector to data entries */}
                        <div className="w-0.5 h-10 border-r-2 border-dashed border-slate-300 dark:border-slate-700" />
                      </div>
    
                      {/* Financial Director (Financial Command) */}
                      <div className="flex flex-col items-center relative">
                        {/* Vertical link connector */}
                        <div className="absolute -top-4 w-0.5 h-4 border-r-2 border-dashed border-slate-300 dark:border-slate-700" />
    
                        <motion.button
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setActiveNode('finance_director')}
                          className={`w-full p-3.5 rounded-2xl flex items-center gap-2.5 border text-right transition-all duration-300 relative ${
                            activeNode === 'finance_director' 
                              ? 'bg-emerald-600 text-white border-emerald-500 shadow-lg shadow-emerald-500/20' 
                              : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                            activeNode === 'finance_director' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          }`}>
                            <Coins className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-black truncate">المدير المالي والصندوق</p>
                            <p className={`text-[9px] font-bold ${activeNode === 'finance_director' ? 'text-emerald-100' : 'text-slate-500'}`}>رتبة (2): تدقيق الميزانيات والصرف</p>
                          </div>
                        </motion.button>
                        
                        {/* Advisory dotted relation link across to admin_director */}
                        <div className="absolute top-1/2 left-0 w-8 border-b border-dashed border-emerald-200 dark:border-emerald-900/60 pointer-events-none transform -translate-x-full" />
                      </div>
    
                    </div>
                  </div>
    
                  {/* LEVEL 3: Data Entry Division (Subservient to Admin Director) */}
                  <div className="w-full flex flex-col items-center relative">
                    {/* Visual horizontal guide to anchor data entry group */}
                    <div className="w-full max-w-[85%] relative flex flex-col items-center">
                      
                      {/* Cross-linking dash to outline reporting route */}
                      <div className="absolute -top-10 right-0 left-12 h-10 border-r-2 border-dashed border-slate-300 dark:border-slate-700" style={{ right: '25%' }} />
    
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setActiveNode('data_entry')}
                        className={`w-full p-4 rounded-2xl border text-right transition-all duration-300 relative ${
                          activeNode === 'data_entry' 
                            ? 'bg-purple-600 text-white border-purple-500 shadow-lg shadow-purple-500/20' 
                            : 'bg-white text-slate-800 border-slate-200 hover:border-purple-300 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                            activeNode === 'data_entry' ? 'bg-white/20 text-white' : 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                          }`}>
                            <FileText className="w-4.5 h-4.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-black">قسم إدخال البيانات والتحقق الرقمي</p>
                              <span className={`text-[8.5px] px-1.5 py-0.5 rounded-full font-black ${
                                activeNode === 'data_entry' ? 'bg-white/30 text-white' : 'bg-purple-50 text-purple-700 dark:bg-purple-900/50'
                              }`}>2 موظفين</span>
                            </div>
                            <p className={`text-[9px] font-bold ${activeNode === 'data_entry' ? 'text-purple-100' : 'text-slate-500'} mt-0.5`}>رتبة (3): مراجعة الأوراق، جرد المستندات ورقمنتها بأمانة</p>
                          </div>
                        </div>
                      </motion.button>
                    </div>
    
                    {/* Vertical Cable to field researchers */}
                    <div className="w-0.5 h-10 border-r-2 border-dashed border-slate-300 dark:border-slate-700" />
                  </div>
    
                  {/* LEVEL 4: Field Researcher Division (Feeds documentation to Data Entry) */}
                  <div className="w-full max-w-[85%] relative flex flex-col items-center">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setActiveNode('field_researcher')}
                      className={`w-full p-4 rounded-2xl border text-right transition-all duration-300 relative ${
                        activeNode === 'field_researcher' 
                          ? 'bg-teal-600 text-white border-teal-500 shadow-lg shadow-teal-500/20' 
                          : 'bg-white text-slate-800 border-slate-200 hover:border-teal-300 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                          activeNode === 'field_researcher' ? 'bg-white/20 text-white' : 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300'
                        }`}>
                          <Users className="w-4.5 h-4.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-black">قسم البحث والتقصي الميداني</p>
                            <span className={`text-[8.5px] px-1.5 py-0.5 rounded-full font-black ${
                              activeNode === 'field_researcher' ? 'bg-white/30 text-white' : 'bg-teal-50 text-teal-700 dark:bg-teal-900/50'
                            }`}>4 باحثين</span>
                          </div>
                          <p className={`text-[9px] font-bold ${activeNode === 'field_researcher' ? 'text-teal-100' : 'text-slate-500'} mt-0.5`}>رتبة (4): زيارة المنازل، فرز الاستمارات يدوياً، المعاينات الذاتية</p>
                        </div>
                      </div>
                    </motion.button>
    
                    {/* Dotted curve representing data collection feed route */}
                    <div className="absolute top-[100%] right-10 flex flex-col items-center pointer-events-none mt-1">
                      <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 flex items-center gap-1">
                        طبيعة التغذية: يسحب ويطابق الملف الاجتماعي ➔ يرفع رقمياً ➔ يعتمد
                      </span>
                    </div>
                  </div>
    
                </div>
              </div>
    
              {/* Core Structure Synergy Note */}
              <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/15 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-right">
                  <h4 className="text-xs font-black text-amber-950 dark:text-amber-100">رؤية الفصل الوظيفي والرقابة الشاملة</h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
                    يفصل هذا الهرم الإداري بين رصد وجمع البيانات (البحث الميداني)، وتسجيلها وحفظها الكترونياً (إدخال البيانات)، والمراجعة الإدارية الشاملة للضوابط (المدير الإداري)، والتأكيد والتمويل الميزانياتي (المدير المالي)، والمصادقة والاعتماد الاستراتيجي (رئيس مجلس الإدارة). هذا الفصل الذكي يحد من الأخطاء ويوفر جداراً مانعاً ضد محاباة الحالات أو إساءة توزيع الموارد.
                  </p>
                </div>
              </div>
            </div>
    
            {/* Selected Position Detailed Card (Right) */}
            <div className="lg:col-span-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeNode}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.25 }}
                  className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[2rem] p-6 shadow-sm relative overflow-hidden h-full"
                >
                  {/* Header Badge */}
                  <div className="flex items-center justify-between mb-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center gap-3">
                      <div className={`p-2.5 rounded-xl bg-gradient-to-br ${positions[activeNode].bgGrad}`}>
                        {positions[activeNode].icon}
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">{positions[activeNode].title}</h3>
                        <p className="text-[10px] text-slate-400 font-bold mt-0.5">{positions[activeNode].count}</p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${styles.badge}`}>
                      الدرجة الوظيفية
                    </span>
                  </div>
    
                  {/* Main Attributes list */}
                  <div className="grid grid-cols-2 gap-3 mb-5 text-[10.5px]">
                    <div className="bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl text-right">
                      <p className="text-slate-400 font-bold">المرجع الإداري المباشر:</p>
                      <p className="font-extrabold text-slate-800 dark:text-slate-100 mt-1">{positions[activeNode].reportingTo}</p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl text-right">
                      <p className="text-slate-400 font-bold">يخضع لإشرافه وتبعيته:</p>
                      <p className="font-extrabold text-slate-800 dark:text-slate-100 mt-1">{positions[activeNode].supervising}</p>
                    </div>
                  </div>
    
                  {/* Description Statement */}
                  <div className="mb-6">
                    <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 mb-1.5 flex items-center gap-1">
                      <Briefcase className="w-4 h-4 text-slate-400" />
                      النظرة العامة للدور والمسؤولية
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed text-right">
                      {positions[activeNode].description}
                    </p>
                  </div>
    
                  {/* Core Duties List */}
                  <div className="mb-6">
                    <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 mb-2 flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-emerald-500" />
                      الاختصاصات والمهام التفصيلية
                    </h4>
                    <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 pr-1 text-right">
                      {positions[activeNode].coreDuties.map((duty, idx) => (
                        <li key={idx} className="flex gap-2 items-start">
                          <span className={`w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 mt-1.5`} />
                          <span>{duty}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
    
                  {/* Digital Platform Privileges Section */}
                  <div className="mb-6 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-800/80">
                    <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 mb-2 flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-indigo-500" />
                      صلاحيات النظام الإلكتروني ({activeOrgNameModule})
                    </h4>
                    <ul className="space-y-1.5 text-[10.5px] text-slate-600 dark:text-slate-300 pr-0.5 text-right">
                      {positions[activeNode].systemPrivileges.map((priv, idx) => (
                        <li key={idx} className="flex gap-2 items-start">
                          <span className="text-emerald-500 shrink-0 select-none">✔</span>
                          <span className="font-medium">{priv}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
    
                  {/* Executive Advice */}
                  <div className="border-t border-dashed border-slate-100 dark:border-slate-800/80 pt-4">
                    <p className="text-[10px] font-black italic text-slate-400 flex items-center gap-1 text-right bg-slate-500/5 p-2 rounded-lg">
                      💡 نصيحة تنظيمية: {positions[activeNode].advice}
                    </p>
                  </div>
    
                </motion.div>
              </AnimatePresence>
            </div>
    
          </div>
  );
}
