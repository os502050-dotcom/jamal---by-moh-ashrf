import { useMemo, useState } from 'react';
import { Activity, Eye, EyeOff, Search, Download } from 'lucide-react';
import { User } from '../../../../types';
import { useEnterpriseStore } from '../../../store/useEnterpriseStore';
import { logActivity } from '../../../../firebase';
import { cn, formatDate, formatTime } from '../../../../lib/utils';

export function AuditLogsTable({ theme = 'emerald', logs, users }: { theme?: string, logs: any[], users: User[] }) {
  const [searchTerm, setSearchTerm] = useState('');
    const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [userFilter, setUserFilter] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [operationFilter, setOperationFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const currentUser = useEnterpriseStore(state => state.user);

  const styles = {
    emerald: {
      accent: "text-emerald-700 bg-emerald-50 ring-emerald-100",
      inputFocus: "focus:border-emerald-500",
      searchIcon: "group-hover:text-emerald-500"
    },
    professional: {
      accent: "text-blue-700 bg-blue-50 ring-blue-100",
      inputFocus: "focus:border-blue-500",
      searchIcon: "group-hover:text-blue-500"
    },
    warm: {
      accent: "text-amber-700 bg-amber-50 ring-amber-100",
      inputFocus: "focus:border-amber-500",
      searchIcon: "group-hover:text-amber-500"
    }
  };

  const currentStyle = styles[theme as keyof typeof styles] || styles.emerald;

  const enrichLog = (log: any) => {
    const actionText = `${log.action || ''} ${log.details || ''}`;
    const inferredModule =
      log.module ||
      (actionText.includes('قرار') ? 'board' :
       actionText.includes('اجتماع') || actionText.includes('تكليف') ? 'meetings' :
       actionText.includes('وثيقة') || actionText.includes('مستند') ? 'documents' :
       actionText.includes('صلاحية') || actionText.includes('مستخدم') ? 'users' :
       actionText.includes('ميزانية') ? 'budgets' :
       actionText.includes('طلب') ? 'assistanceRequests' : 'general');
    const inferredOperation =
      log.operationType ||
      (actionText.includes('حذف') ? 'delete' :
       actionText.includes('تعديل') || actionText.includes('تحديث') ? 'update' :
       actionText.includes('اعتماد') ? 'approve' :
       actionText.includes('رفض') ? 'reject' :
       actionText.includes('طباعة') ? 'print' :
       actionText.includes('تصدير') ? 'export' :
       actionText.includes('إنشاء') || actionText.includes('إضافة') || actionText.includes('رفع') ? 'create' : 'update');
    const inferredSeverity =
      log.severity ||
      (['delete', 'permission_change', 'reject'].includes(inferredOperation) ? 'high' :
       ['approve', 'export', 'status_change'].includes(inferredOperation) ? 'medium' : 'low');
    return { ...log, inferredModule, inferredOperation, inferredSeverity };
  };

  const filteredLogs = useMemo(() => {
    return logs.map(enrichLog).filter(log => {
      const query = searchTerm.trim();
      const matchesSearch = !query ||
        (log.action || '').includes(query) ||
        (log.details || '').includes(query) ||
        (users.find(u => u.uid === log.userId)?.name || '').includes(query);
      if (!matchesSearch) return false;
      if (userFilter !== 'all' && log.userId !== userFilter) return false;
      if (moduleFilter !== 'all' && log.inferredModule !== moduleFilter) return false;
      if (operationFilter !== 'all' && log.inferredOperation !== operationFilter) return false;
      if (severityFilter !== 'all' && log.inferredSeverity !== severityFilter) return false;
      if (dateFilter && !String(log.timestamp || '').startsWith(dateFilter)) return false;
      return true;
    });
  }, [logs, searchTerm, users, userFilter, moduleFilter, operationFilter, severityFilter, dateFilter]);

  const exportAuditCsv = () => {
    const rows = [
      ['التاريخ', 'المستخدم', 'نوع العملية', 'القسم', 'الخطورة', 'الإجراء', 'الوصف', 'المسار'],
      ...filteredLogs.map(log => [
        log.timestamp,
        users.find(u => u.uid === log.userId)?.name || 'مجهول',
        log.inferredOperation,
        log.inferredModule,
        log.inferredSeverity,
        log.action,
        log.details,
        log.relatedEntityPath || ''
      ])
    ];
    const csv = rows.map(row => row.map(value => `"${String(value || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-center-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    if (currentUser) {
      logActivity(currentUser.uid, 'تصدير Audit Logs', `تم تصدير ${filteredLogs.length} سجل من مركز التدقيق`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 mb-1">سجل نشاطات النظام</h2>
          <p className="text-sm font-bold text-slate-400 uppercase tracking-widest leading-none">Enterprise Audit Center - سجلات غير قابلة للحذف من الواجهة</p>
        </div>
        <div className="relative w-full md:w-96 group">
          <input 
            type="text" 
            placeholder="بحث في السجلات..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={cn(
              "w-full pr-12 pl-4 py-4 bg-white border-2 border-slate-100 rounded-2xl outline-none transition-all font-bold placeholder:text-slate-300 shadow-sm group-hover:shadow-md",
              currentStyle.inputFocus
            )}
          />
          <Search className={cn("absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 w-5 h-5 transition-colors", currentStyle.searchIcon)} />
        </div>
        <button 
          onClick={exportAuditCsv}
          className={cn(
            "flex items-center gap-2 px-6 py-4 rounded-2xl font-black text-sm transition-all shadow-lg whitespace-nowrap",
            theme === 'warm' ? "bg-amber-700 hover:bg-amber-800 text-white" : "bg-slate-900 text-white hover:bg-slate-800"
          )}
        >
          <Download className="w-6 h-6" />
          <span>تصدير CSV</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-white rounded-3xl border border-slate-100 p-4">
        <select value={userFilter} onChange={e => setUserFilter(e.target.value)} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
          <option value="all">كل المستخدمين</option>
          {users.map(item => <option key={item.uid} value={item.uid}>{item.name}</option>)}
        </select>
        <select value={moduleFilter} onChange={e => setModuleFilter(e.target.value)} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
          <option value="all">كل الأقسام</option>
          {['beneficiaries','assistanceRequests','budgets','seasons','reports','users','board','meetings','documents','settings','general'].map(item => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={operationFilter} onChange={e => setOperationFilter(e.target.value)} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
          <option value="all">كل العمليات</option>
          {['create','update','delete','approve','reject','print','export','login','permission_change','status_change','override_duplicate_warning'].map(item => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={severityFilter} onChange={e => setSeverityFilter(e.target.value)} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
          <option value="all">كل مستويات الخطورة</option>
          {['low','medium','high','critical'].map(item => <option key={item} value={item}>{item}</option>)}
        </select>
        <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold" />
      </div>

      <div className={cn(
        "bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden",
        theme === 'warm' ? "border-amber-100" : ""
      )}>
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-sm font-black border-b border-slate-100">
                <th className="px-6 py-5">الوقت والتاريخ</th>
                <th className="px-6 py-5">المستخدم</th>
                <th className="px-6 py-5">الإجراء</th>
                <th className="px-6 py-5">القسم/الخطورة</th>
                <th className="px-6 py-5">التفاصيل</th>
                <th className="px-6 py-5">تعديلات CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filteredLogs.length > 0 ? (
                [...filteredLogs].sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).flatMap((log) => {
                  const logUser = users.find(u => u.uid === log.userId);
                  const hasDetails = log.oldValue || log.newValue;
                  const isExpanded = expandedLogId === log.id;
                  
                  return [
                    <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-slate-900">{formatDate(log.timestamp)}</span>
                          <span className="text-xs text-slate-400 font-bold tracking-tighter">{formatTime(log.timestamp)}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-8 h-8 rounded-full flex items-center justify-center text-xs font-black",
                            theme === 'emerald' ? "bg-emerald-100 text-emerald-700" :
                            theme === 'professional' ? "bg-blue-100 text-blue-700" :
                            "bg-amber-100 text-amber-700"
                          )}>
                            {logUser?.name?.[0] || '?'}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900">{logUser?.name || 'مستخدم غير معروف'}</p>
                            <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest leading-none">{logUser?.role || '---'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "inline-flex items-center px-3 py-1 rounded-full text-xs font-black ring-1",
                          currentStyle.accent
                        )}>
                          {log.action}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-black text-slate-700">{log.inferredModule}</span>
                          <span className={cn("w-fit px-2 py-0.5 rounded-lg text-[10px] font-black", log.inferredSeverity === 'high' || log.inferredSeverity === 'critical' ? "bg-red-100 text-red-700" : log.inferredSeverity === 'medium' ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600")}>{log.inferredSeverity}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 max-w-xs">
                        <p className="text-sm text-slate-500 font-bold leading-relaxed">{log.details}</p>
                      </td>
                      <td className="px-6 py-4">
                        {hasDetails ? (
                          <button
                            onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 transition-all shadow-sm"
                          >
                            {isExpanded ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{isExpanded ? 'إخفاء الفروقات' : 'مقارنة القيم'}</span>
                          </button>
                        ) : (
                          <span className="text-slate-300 text-xs font-bold">بدون فروقات</span>
                        )}
                      </td>
                    </tr>,
                    isExpanded && hasDetails && (
                      <tr key={`${log.id}-expanded`} className="bg-slate-50/60">
                        <td colSpan={6} className="px-8 py-6 border-y border-dashed border-slate-200">
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-right">
                            <div className="bg-red-50/40 border border-red-100/70 rounded-2xl p-4">
                              <span className="text-[10px] font-black text-red-600 uppercase tracking-widest block mb-2">القيمة السابقة (Old Value)</span>
                              <pre className="text-xs font-mono text-red-700 overflow-x-auto whitespace-pre-wrap max-h-96 leading-relaxed">
                                {JSON.stringify(log.oldValue, null, 2)}
                              </pre>
                            </div>
                            <div className="bg-emerald-50/40 border border-emerald-100/70 rounded-2xl p-4">
                              <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest block mb-2">القيمة الجديدة (New Value)</span>
                              <pre className="text-xs font-mono text-emerald-700 overflow-x-auto whitespace-pre-wrap max-h-96 leading-relaxed">
                                {JSON.stringify(log.newValue, null, 2)}
                              </pre>
                            </div>
                          </div>
                          <div className="mt-4 bg-white border border-slate-100 rounded-2xl p-4 text-xs font-bold text-slate-500 space-y-1">
                            <p>نوع العملية: {log.inferredOperation}</p>
                            <p>المسار المرتبط: {log.relatedEntityPath || 'غير متاح'}</p>
                            <p>الجهاز/IP: {log.deviceInfo || 'غير متاح من بيئة الويب الحالية'}</p>
                            {log.metadata && <pre className="overflow-x-auto whitespace-pre-wrap">{JSON.stringify(log.metadata, null, 2)}</pre>}
                          </div>
                        </td>
                      </tr>
                    )
                  ].filter(Boolean);
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-20 text-center">
                    <Activity className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                    <p className="text-slate-400 font-bold">لا يوجد سجلات مطابقة للبحث</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}