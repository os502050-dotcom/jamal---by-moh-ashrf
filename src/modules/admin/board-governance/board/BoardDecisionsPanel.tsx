import * as React from 'react';
import { useState, useMemo } from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  Download,
  Edit2,
  Eye,
  PlusCircle,
  Trash2
} from 'lucide-react';
import {
  db,
  doc as firestoreDoc,
  deleteDoc,
  setDoc,
  logActivity,
  sendNotification
} from '../../../../firebase';
import { BoardDecision, UserRole, PERMISSIONS } from '../../../../types';
import { useOrganization } from '../../../../components/dashboard/OrganizationContext';
import { useEnterpriseStore } from '../../../store/useEnterpriseStore';
import { requireOrganizationId } from '../../../../lib/security/organizationScope';
import { hasFinePermission } from '../../../../lib/rbac/uiPermissions';
import { cn, formatDate } from '../../../../lib/utils';
import { BOARD_DECISION_STATUS_LABELS } from './board.constants';
import { getDaysUntil } from './board.utils';
import type { BoardDecisionsPanelProps } from './board.types';
import { InfoRow } from './InfoRow';
import { BoardDecisionModal } from './BoardDecisionModal';
import { PrintApprovalSignatures } from '../../../printing/components/PrintApprovalSignatures';
import { SignatureDisplay } from '../../../../components/shared/SignatureDisplay';
import { findUserSignatureByUid } from '../../../../lib/signature/personalSignature';
import { openGovernmentPrintWindow } from '../../../printing/printDocumentStyles';
import { BRANDING } from '../../../../config/branding';

export function BoardDecisionsPanel({ user, users, meetings, documents, theme = 'emerald' }: BoardDecisionsPanelProps) {

  const { activeOrgId } = useOrganization();
  const decisions = useEnterpriseStore(state => state.boardDecisions);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [responsibleFilter, setResponsibleFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [editingDecision, setEditingDecision] = useState<BoardDecision | null>(null);
  const [viewingDecision, setViewingDecision] = useState<BoardDecision | null>(null);
  const [showDecisionModal, setShowDecisionModal] = useState(false);

  const canCreate = hasFinePermission(user, PERMISSIONS.BOARD_CREATE);
  const canEdit = hasFinePermission(user, PERMISSIONS.BOARD_EDIT);
  const canDelete = hasFinePermission(user, PERMISSIONS.BOARD_DELETE);

  const sortedDecisions = useMemo(() => {
    return [...decisions]
      .map(decision => {
        const days = getDaysUntil(decision.dueDate);
        const computedStatus = days !== null && days < 0 && decision.status !== 'completed' && decision.status !== 'cancelled'
          ? 'late'
          : decision.status;
        return { ...decision, status: computedStatus as BoardDecision['status'] };
      })
      .sort((a, b) => new Date(b.decisionDate || b.createdAt).getTime() - new Date(a.decisionDate || a.createdAt).getTime());
  }, [decisions]);

  const filteredDecisions = useMemo(() => {
    const normalized = searchTerm.trim().toLowerCase();
    return sortedDecisions.filter(decision => {
      const text = [decision.decisionNumber, decision.title, decision.decisionText, decision.category, decision.responsibleUserName, decision.notes].filter(Boolean).join(' ').toLowerCase();
      if (normalized && !text.includes(normalized)) return false;
      if (statusFilter !== 'all' && decision.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && decision.priority !== priorityFilter) return false;
      if (responsibleFilter !== 'all' && decision.responsibleUserId !== responsibleFilter) return false;
      if (dateFilter && decision.decisionDate !== dateFilter && decision.dueDate !== dateFilter) return false;
      return true;
    });
  }, [sortedDecisions, searchTerm, statusFilter, priorityFilter, responsibleFilter, dateFilter]);

  const decisionAlerts = useMemo(() => sortedDecisions.filter(decision => {
    const days = getDaysUntil(decision.dueDate);
    return days !== null && decision.status !== 'completed' && decision.status !== 'cancelled' && days <= 3;
  }), [sortedDecisions]);

  const handleDelete = async (decision: BoardDecision) => {
    if (!canDelete) {
      toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      return;
    }
    const linkedActionCount = meetings.flatMap(meeting => meeting.actionItems || []).filter(action => action.relatedDecisionId === decision.id).length;
    const linkedDocumentCount = documents.filter(docAsset => docAsset.linkedDecisionId === decision.id).length + (decision.relatedDocuments?.length || 0);
    if (linkedActionCount > 0 || linkedDocumentCount > 0) {
      toast.error(`لا يمكن حذف القرار لوجود ${linkedActionCount} تكليفات و${linkedDocumentCount} وثائق مرتبطة به.`);
      return;
    }
    if (!window.confirm(`هل تريد حذف القرار رقم ${decision.decisionNumber}؟`)) return;
    const organizationId = requireOrganizationId(activeOrgId);
    await deleteDoc(firestoreDoc(db, 'organizations', organizationId, 'boardDecisions', decision.id));
    await logActivity(user.uid, 'حذف قرار مجلس إدارة', `تم حذف القرار رقم ${decision.decisionNumber}`, decision, null);
    await sendNotification({
      organizationId,
      title: 'عملية حساسة في النظام',
      message: `تم حذف قرار مجلس الإدارة رقم ${decision.decisionNumber}`,
      type: 'sensitive_operation',
      severity: 'high',
      relatedModule: 'board',
      relatedEntityId: decision.id,
      relatedEntityPath: `organizations/${organizationId}/boardDecisions/${decision.id}`,
      createdBy: user.uid
    });
    toast.success('تم حذف القرار');
  };

  const handleAcknowledgeDecision = async (decision: BoardDecision) => {
    if (decision.responsibleUserId && decision.responsibleUserId !== user.uid && user.role !== UserRole.Admin) {
      toast.error('تأكيد العلم متاح للمسؤول عن القرار فقط');
      return;
    }
    const notes = window.prompt('ملاحظات تأكيد العلم بالقرار (اختياري):') || '';
    const organizationId = requireOrganizationId(activeOrgId);
    const patch = {
      acknowledgedStatus: 'acknowledged' as const,
      acknowledgedAt: new Date().toISOString(),
      acknowledgedBy: user.uid,
      acknowledgedByName: user.name,
      acknowledgmentNotes: notes,
      updatedAt: new Date().toISOString(),
      updatedBy: user.uid,
      organizationId
    };
    await setDoc(firestoreDoc(db, 'organizations', organizationId, 'boardDecisions', decision.id), patch, { merge: true });
    await logActivity(user.uid, 'تأكيد العلم بقرار مجلس إدارة', `تم تأكيد العلم بالقرار رقم ${decision.decisionNumber}`);
    toast.success('تم تسجيل تأكيد العلم بالقرار');
    setViewingDecision({ ...decision, ...patch });
  };

  const exportCsv = () => {
    const rows = [
      ['رقم القرار', 'العنوان', 'التاريخ', 'المسؤول', 'الموعد', 'الحالة', 'الأولوية', 'الإنجاز'],
      ...filteredDecisions.map(item => [
        item.decisionNumber,
        item.title || '',
        item.decisionDate,
        item.responsibleUserName || '',
        item.dueDate,
        BOARD_DECISION_STATUS_LABELS[item.status],
        item.priority || '',
        `${item.progressPercentage ?? item.progress ?? 0}%`
      ])
    ];
    const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `board-decisions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    logActivity(user.uid, 'تصدير قرارات مجلس الإدارة', `تم تصدير ${filteredDecisions.length} قرار`);
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden" dir="rtl">
      <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between bg-slate-50/60">
        <div>
          <h3 className="text-xl font-black text-slate-900">قرارات مجلس الإدارة</h3>
          <p className="text-xs font-bold text-slate-400 mt-1">إدارة القرارات ومتابعة التنفيذ والربط بالاجتماعات</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasFinePermission(user, PERMISSIONS.BOARD_EXPORT) && (
            <button onClick={exportCsv} className="px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-black text-xs flex items-center gap-2">
              <Download className="w-4 h-4" /> تصدير CSV
            </button>
          )}
          {canCreate && (
            <button onClick={() => { setEditingDecision(null); setShowDecisionModal(true); }} className="px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2">
              <PlusCircle className="w-4 h-4" /> قرار جديد
            </button>
          )}
        </div>
      </div>

      {decisionAlerts.length > 0 && (
        <div className="m-6 p-4 rounded-2xl bg-amber-50 border border-amber-100">
          <div className="flex items-center gap-2 text-amber-800 font-black text-sm mb-2">
            <AlertCircle className="w-5 h-5" />
            تنبيهات مواعيد قرارات المجلس
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {decisionAlerts.slice(0, 4).map(decision => {
              const days = getDaysUntil(decision.dueDate);
              return (
                <div key={decision.id} className="bg-white/70 rounded-xl px-3 py-2 text-xs font-bold text-slate-700">
                  {decision.title || decision.decisionNumber}: {days !== null && days < 0 ? 'متأخر' : `متبقي ${days} يوم`}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="p-6 grid grid-cols-1 md:grid-cols-5 gap-3">
        <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="بحث في القرارات..." className="md:col-span-2 rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold" />
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
          <option value="all">كل الحالات</option>
          {Object.entries(BOARD_DECISION_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
          <option value="all">كل الأولويات</option>
          <option value="low">منخفضة</option>
          <option value="medium">متوسطة</option>
          <option value="high">عالية</option>
          <option value="critical">حرجة</option>
        </select>
        <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold" />
        <select value={responsibleFilter} onChange={e => setResponsibleFilter(e.target.value)} className="md:col-span-2 rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold">
          <option value="all">كل المسؤولين</option>
          {users.map(item => <option key={item.uid} value={item.uid}>{item.name}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-right">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-6 py-4">القرار</th>
              <th className="px-6 py-4">المسؤول</th>
              <th className="px-6 py-4">الموعد</th>
              <th className="px-6 py-4">الحالة</th>
              <th className="px-6 py-4">الإنجاز</th>
              <th className="px-6 py-4">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filteredDecisions.length === 0 ? (
              <tr><td colSpan={6} className="py-16 text-center text-slate-400 font-bold">لا توجد قرارات مطابقة</td></tr>
            ) : filteredDecisions.map(decision => {
              const progress = decision.progressPercentage ?? decision.progress ?? 0;
              const days = getDaysUntil(decision.dueDate);
              return (
                <tr key={decision.id} className="hover:bg-slate-50/60">
                  <td className="px-6 py-4 min-w-72">
                    <p className="font-black text-slate-900">{decision.title || decision.decisionNumber}</p>
                    <p className="text-xs text-slate-400 font-bold mt-1">رقم {decision.decisionNumber} - {decision.decisionDate}</p>
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-slate-600">{decision.responsibleUserName || decision.responsiblePerson || 'غير محدد'}</td>
                  <td className="px-6 py-4">
                    <span className={cn("text-xs font-black px-2 py-1 rounded-lg", days !== null && days < 0 ? "bg-red-100 text-red-700" : days !== null && days <= 3 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600")}>
                      {decision.dueDate || 'بدون موعد'}
                    </span>
                  </td>
                  <td className="px-6 py-4"><span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-black">{BOARD_DECISION_STATUS_LABELS[decision.status]}</span></td>
                  <td className="px-6 py-4 min-w-36">
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${Math.min(progress, 100)}%` }} /></div>
                      <span className="text-xs font-black text-slate-500">{progress}%</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex gap-2">
                      <button onClick={() => setViewingDecision(decision)} className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"><Eye className="w-4 h-4" /></button>
                      {canEdit && <button onClick={() => { setEditingDecision(decision); setShowDecisionModal(true); }} className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"><Edit2 className="w-4 h-4" /></button>}
                      {canDelete && <button onClick={() => handleDelete(decision)} className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showDecisionModal && (
        <BoardDecisionModal
          decision={editingDecision}
          user={user}
          users={users}
          meetings={meetings}
          documents={documents}
          activeOrgId={activeOrgId}
          onClose={() => setShowDecisionModal(false)}
        />
      )}

      {viewingDecision && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/60" onClick={() => setViewingDecision(null)}>
          <div className="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-8" onClick={e => e.stopPropagation()}>
            <div id={`board-decision-print-${viewingDecision.id}`} className="space-y-4">
            <h3 className="text-xl font-black text-slate-900 mb-2">{viewingDecision.title || viewingDecision.decisionNumber}</h3>
            <p className="text-sm font-bold text-slate-500 mb-6 whitespace-pre-wrap">{viewingDecision.decisionText}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
              <InfoRow label="رقم القرار" value={viewingDecision.decisionNumber} />
              <InfoRow label="الحالة" value={BOARD_DECISION_STATUS_LABELS[viewingDecision.status]} />
              <InfoRow label="المسؤول" value={viewingDecision.responsibleUserName || viewingDecision.responsiblePerson || 'غير محدد'} />
              <InfoRow label="الموعد" value={viewingDecision.dueDate || 'غير محدد'} />
              <InfoRow label="اجتماع مرتبط" value={meetings.find(item => item.id === viewingDecision.relatedMeetingId)?.title || 'لا يوجد'} />
              <InfoRow label="وثائق مرتبطة" value={`${viewingDecision.relatedDocuments?.length || 0}`} />
              <InfoRow label="حالة العلم" value={viewingDecision.acknowledgedStatus === 'acknowledged' ? 'تم الاطلاع' : 'بانتظار الاطلاع'} />
              <InfoRow label="تاريخ العلم" value={viewingDecision.acknowledgedAt ? formatDate(viewingDecision.acknowledgedAt) : 'لم يتم بعد'} />
              <InfoRow label="من أكد العلم" value={viewingDecision.acknowledgedByName || viewingDecision.responsibleUserName || 'غير محدد'} />
              <InfoRow label="ملاحظات العلم" value={viewingDecision.acknowledgmentNotes || 'لا توجد'} />
            </div>
            <div className="mt-6 space-y-4">
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <p className="text-xs font-black text-slate-500 mb-2">توقيع المسؤول عن التنفيذ</p>
                <SignatureDisplay
                  source={findUserSignatureByUid(users, viewingDecision.responsibleUserId) || undefined}
                  fallbackName={viewingDecision.responsibleUserName || viewingDecision.responsiblePerson || undefined}
                  maxImageHeight={56}
                />
              </div>
              <div className="rounded-2xl border border-slate-100 bg-white p-4 print-signature-block">
                <PrintApprovalSignatures intro="اعتمادات قرار مجلس الإدارة:" />
              </div>
            </div>
            </div>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  const printRoot = document.getElementById(`board-decision-print-${viewingDecision.id}`);
                  if (!printRoot) return;
                  try {
                    openGovernmentPrintWindow(
                      printRoot.innerHTML,
                      `قرار مجلس إدارة - ${viewingDecision.decisionNumber}`,
                      BRANDING.organizationFullNameAr
                    );
                  } catch {
                    toast.error('يرجى السماح بالنوافذ المنبثقة للطباعة.');
                  }
                }}
                className="rounded-2xl bg-emerald-50 text-emerald-700 px-5 py-4 font-black"
              >
                طباعة القرار
              </button>
              {viewingDecision.acknowledgedStatus !== 'acknowledged' && (
                <button onClick={() => handleAcknowledgeDecision(viewingDecision)} className="flex-1 rounded-2xl bg-emerald-600 text-white py-4 font-black">تأكيد العلم بالقرار</button>
              )}
              <button onClick={() => setViewingDecision(null)} className="flex-1 rounded-2xl bg-slate-900 text-white py-4 font-black">إغلاق</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
