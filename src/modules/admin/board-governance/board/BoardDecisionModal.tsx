import * as React from 'react';
import { useState } from 'react';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import {
  db,
  collection as firestoreCollection,
  doc as firestoreDoc,
  setDoc,
  logActivity,
  sendNotification
} from '../../../../firebase';
import { BoardDecision, PERMISSIONS } from '../../../../types';
import { requireOrganizationId } from '../../../../lib/security/organizationScope';
import { hasFinePermission } from '../../../../lib/rbac/uiPermissions';
import { BOARD_DECISION_STATUS_LABELS } from './board.constants';
import { getDaysUntil, sendBoardNoticeEmail } from './board.utils';
import type { BoardDecisionModalProps } from './board.types';

export function BoardDecisionModal({ decision, user, users, meetings, documents, activeOrgId, onClose }: BoardDecisionModalProps) {

  const [formData, setFormData] = useState({
    decisionNumber: decision?.decisionNumber || '',
    decisionDate: decision?.decisionDate || new Date().toISOString().slice(0, 10),
    title: decision?.title || '',
    decisionText: decision?.decisionText || '',
    category: decision?.category || '',
    priority: decision?.priority || 'medium',
    responsibleUserId: decision?.responsibleUserId || '',
    dueDate: decision?.dueDate || '',
    status: decision?.status || 'not_started',
    progressPercentage: String(decision?.progressPercentage ?? decision?.progress ?? 0),
    relatedMeetingId: decision?.relatedMeetingId || '',
    relatedDocumentIds: (decision?.relatedDocuments || []).map(doc => doc.id),
    notes: decision?.notes || ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const canSave = decision ? hasFinePermission(user, PERMISSIONS.BOARD_EDIT) : hasFinePermission(user, PERMISSIONS.BOARD_CREATE);
    if (!canSave) {
      toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      return;
    }

    const organizationId = requireOrganizationId(activeOrgId);
    const id = decision?.id || firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'boardDecisions')).id;
    const responsibleUser = users.find(item => item.uid === formData.responsibleUserId);
    const relatedDocuments = documents.filter(item => formData.relatedDocumentIds.includes(item.id));
    const now = new Date().toISOString();
    const payload: BoardDecision = {
      id,
      organizationId,
      decisionNumber: formData.decisionNumber,
      decisionDate: formData.decisionDate,
      title: formData.title,
      decisionText: formData.decisionText,
      category: formData.category,
      priority: formData.priority as BoardDecision['priority'],
      responsibleUserId: formData.responsibleUserId,
      responsibleUserName: responsibleUser?.name || '',
      dueDate: formData.dueDate,
      status: formData.status as BoardDecision['status'],
      progressPercentage: Math.max(0, Math.min(100, Number(formData.progressPercentage) || 0)),
      relatedMeetingId: formData.relatedMeetingId || undefined,
      relatedDocuments,
      acknowledgedStatus: decision?.acknowledgedStatus || 'pending',
      acknowledgedAt: decision?.acknowledgedAt,
      acknowledgedBy: decision?.acknowledgedBy,
      acknowledgedByName: decision?.acknowledgedByName,
      acknowledgmentNotes: decision?.acknowledgmentNotes,
      notes: formData.notes,
      createdAt: decision?.createdAt || now,
      createdBy: decision?.createdBy || user.uid,
      updatedAt: now,
      updatedBy: user.uid
    };
    await setDoc(firestoreDoc(db, 'organizations', organizationId, 'boardDecisions', id), payload, { merge: true });

    const days = getDaysUntil(payload.dueDate);
    if (days !== null && payload.status !== 'completed' && payload.status !== 'cancelled' && days <= 3) {
      await sendNotification({
        organizationId,
        title: days < 0 ? 'قرار مجلس إدارة متأخر' : 'قرار مجلس إدارة يقترب موعده',
        message: `${payload.title || payload.decisionNumber} ${days < 0 ? 'تجاوز موعد التنفيذ' : `متبقي على موعده ${days} يوم`}`,
        type: days < 0 ? 'decision_overdue' : 'decision_due_soon',
        severity: days < 0 ? 'high' : 'medium',
        targetUserId: payload.responsibleUserId,
        recipientId: payload.responsibleUserId,
        relatedModule: 'board',
        relatedEntityId: id,
        relatedEntityPath: `organizations/${organizationId}/boardDecisions/${id}`,
        createdBy: user.uid,
        data: { actionLink: 'admin-board' }
      });
    }

    await logActivity(user.uid, decision ? 'تعديل قرار مجلس إدارة' : 'إنشاء قرار مجلس إدارة', `تم ${decision ? 'تعديل' : 'إنشاء'} القرار رقم ${payload.decisionNumber}`, decision, payload);
    if (responsibleUser?.email && (!decision || decision.responsibleUserId !== payload.responsibleUserId)) {
      sendBoardNoticeEmail({
        to: responsibleUser.email,
        subject: 'تكليف بتنفيذ قرار مجلس إدارة',
        title: payload.title || payload.decisionNumber,
        body: [
          `تم تعيينكم مسؤولاً عن تنفيذ قرار مجلس الإدارة رقم ${payload.decisionNumber}.`,
          `نص القرار: ${payload.decisionText}`,
          payload.dueDate ? `موعد التنفيذ: ${payload.dueDate}` : '',
          'يرجى الدخول إلى النظام وتأكيد العلم بالقرار من بطاقة تفاصيل القرار.'
        ].filter(Boolean).join('\n'),
        organizationId,
        actionUrl: `${typeof window !== 'undefined' ? window.location.origin : ''}/#/admin-board`
      }).catch(error => console.warn('Board decision email failed:', error));
    }
    toast.success(decision ? 'تم حفظ القرار' : 'تم إنشاء القرار');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm" dir="rtl">
      <form onSubmit={handleSubmit} className="bg-white w-full max-w-4xl max-h-[92vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-xl font-black text-slate-900">{decision ? 'تعديل قرار مجلس إدارة' : 'إنشاء قرار مجلس إدارة'}</h3>
          <button type="button" onClick={onClose} className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input required value={formData.decisionNumber} onChange={e => setFormData({ ...formData, decisionNumber: e.target.value })} placeholder="رقم القرار" className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold" />
            <input required type="date" value={formData.decisionDate} onChange={e => setFormData({ ...formData, decisionDate: e.target.value })} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold" />
            <input type="date" value={formData.dueDate} onChange={e => setFormData({ ...formData, dueDate: e.target.value })} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold" />
          </div>
          <input required value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} placeholder="عنوان القرار" className="w-full rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold" />
          <textarea required rows={5} value={formData.decisionText} onChange={e => setFormData({ ...formData, decisionText: e.target.value })} placeholder="نص القرار" className="w-full rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold resize-none" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <input value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })} placeholder="التصنيف" className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold" />
            <select value={formData.priority} onChange={e => setFormData({ ...formData, priority: e.target.value as BoardDecision['priority'] })} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold">
              <option value="low">منخفضة</option>
              <option value="medium">متوسطة</option>
              <option value="high">عالية</option>
              <option value="critical">حرجة</option>
            </select>
            <select value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value as BoardDecision['status'] })} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold">
              {Object.entries(BOARD_DECISION_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <input type="number" min={0} max={100} value={formData.progressPercentage} onChange={e => setFormData({ ...formData, progressPercentage: e.target.value })} placeholder="نسبة الإنجاز" className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <select value={formData.responsibleUserId} onChange={e => setFormData({ ...formData, responsibleUserId: e.target.value })} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold">
              <option value="">اختر المسؤول عن التنفيذ</option>
              {users.map(item => <option key={item.uid} value={item.uid}>{item.name}</option>)}
            </select>
            <select value={formData.relatedMeetingId} onChange={e => setFormData({ ...formData, relatedMeetingId: e.target.value })} className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold">
              <option value="">بدون اجتماع مرتبط</option>
              {meetings.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400">وثائق مرتبطة</label>
            <select multiple value={formData.relatedDocumentIds} onChange={e => setFormData({ ...formData, relatedDocumentIds: Array.from(e.target.selectedOptions).map(option => option.value) })} className="w-full min-h-28 rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold">
              {documents.map(item => <option key={item.id} value={item.id}>{item.title || item.name}</option>)}
            </select>
          </div>
          <textarea rows={3} value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} placeholder="ملاحظات" className="w-full rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold resize-none" />
        </div>
        <div className="sticky bottom-0 p-5 border-t border-slate-100 bg-white flex gap-3">
          <button type="button" onClick={onClose} className="px-6 py-4 rounded-2xl bg-slate-100 text-slate-700 font-black">إلغاء</button>
          <button type="submit" className="flex-1 py-4 rounded-2xl bg-emerald-600 text-white font-black">حفظ القرار</button>
        </div>
      </form>
    </div>
  );
}
