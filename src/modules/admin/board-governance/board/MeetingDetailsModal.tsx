import * as React from 'react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, ExternalLink, FileText, Upload, X } from 'lucide-react';
import {
  db,
  collection as firestoreCollection,
  doc as firestoreDoc,
  setDoc,
  logActivity,
  sendNotification
} from '../../../../firebase';
import { BoardDecision, Meeting, MeetingActionItem, PERMISSIONS } from '../../../../types';
import { requireOrganizationId } from '../../../../lib/security/organizationScope';
import { hasFinePermission } from '../../../../lib/rbac/uiPermissions';
import { cn } from '../../../../lib/utils';
import {
  uploadMeetingMinutesPdf,
  validateMeetingMinutesPdf
} from '../../../../lib/storage/meetingMinutesUpload';
import { ACTION_STATUS_LABELS, BOARD_DECISION_STATUS_LABELS } from './board.constants';
import { getDaysUntil } from './board.utils';
import type { MeetingDetailsModalProps, MeetingDetailsTab } from './board.types';
import { MeetingMinutesPrintButton } from '../components/MeetingMinutesPrint';

export function MeetingDetailsModal({ meeting, user, users, decisions, activeOrgId, initialTab = 'agenda', onClose }: MeetingDetailsModalProps) {

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<MeetingDetailsTab>(initialTab);
  const [minutesText, setMinutesText] = useState(meeting.minutesText || '');
  const [minutesPdfUrl, setMinutesPdfUrl] = useState(meeting.minutesPdfUrl || '');
  const [minutesPdfPath, setMinutesPdfPath] = useState(meeting.minutesPdfPath || '');
  const [minutesPdfFileName, setMinutesPdfFileName] = useState(meeting.minutesPdfFileName || '');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [actionDraft, setActionDraft] = useState({
    title: '',
    description: '',
    assignedToUserId: '',
    dueDate: '',
    relatedDecisionId: '',
    notes: ''
  });

  const meetingDecisions = decisions.filter(decision => decision.relatedMeetingId === meeting.id || meeting.decisions?.includes(decision.id));
  const actionItems = meeting.actionItems || [];

  const saveMeeting = async (patch: Partial<Meeting>, action: string) => {
    if (!hasFinePermission(user, PERMISSIONS.MEETINGS_EDIT)) {
      toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      return;
    }
    const organizationId = requireOrganizationId(activeOrgId);
    const payload = {
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy: user.uid,
      organizationId
    };
    await setDoc(firestoreDoc(db, 'organizations', organizationId, 'meetings', meeting.id), payload, { merge: true });
    await logActivity(user.uid, action, `اجتماع: ${meeting.title}`, meeting, { ...meeting, ...payload });
    toast.success('تم حفظ التغييرات');
  };

  const handleSaveMinutes = () => saveMeeting({ minutesText, status: 'held' }, 'تحديث محضر اجتماع');

  const handleApproveMinutes = () => saveMeeting({ minutesText, status: 'minutes_approved' }, 'اعتماد محضر اجتماع');

  const handlePdfReplace = async (file: File | null) => {
    if (!file) return;
    if (!hasFinePermission(user, PERMISSIONS.MEETINGS_EDIT)) {
      toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      return;
    }
    const error = validateMeetingMinutesPdf(file);
    if (error) {
      toast.error(error);
      return;
    }
    const organizationId = requireOrganizationId(activeOrgId);
    setUploadingPdf(true);
    try {
      const uploaded = await uploadMeetingMinutesPdf({ organizationId, meetingId: meeting.id, file });
      setMinutesPdfUrl(uploaded.minutesPdfUrl);
      setMinutesPdfPath(uploaded.minutesPdfPath);
      setMinutesPdfFileName(uploaded.minutesPdfFileName);
      await saveMeeting({
        minutesPdfUrl: uploaded.minutesPdfUrl,
        minutesPdfPath: uploaded.minutesPdfPath,
        minutesPdfFileName: uploaded.minutesPdfFileName,
        status: 'held'
      }, 'رفع محضر PDF');
    } catch (err) {
      console.error('PDF upload failed:', err);
      toast.error(err instanceof Error ? err.message : 'تعذر رفع ملف PDF');
    } finally {
      setUploadingPdf(false);
    }
  };

  const createDecisionFromText = async (sourceText: string) => {
    if (!hasFinePermission(user, PERMISSIONS.BOARD_CREATE)) {
      toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      return;
    }
    const organizationId = requireOrganizationId(activeOrgId);
    const id = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'boardDecisions')).id;
    const today = new Date().toISOString().slice(0, 10);
    const payload: BoardDecision = {
      id,
      organizationId,
      decisionNumber: `M-${meeting.id.slice(0, 6)}-${Date.now().toString().slice(-4)}`,
      decisionDate: today,
      title: sourceText.slice(0, 80) || `قرار من اجتماع ${meeting.title}`,
      decisionText: sourceText || minutesText || `قرار مستخرج من محضر اجتماع ${meeting.title}`,
      category: 'اجتماعات',
      priority: 'medium',
      dueDate: today,
      status: 'not_started',
      progressPercentage: 0,
      relatedMeetingId: meeting.id,
      relatedDocuments: [],
      notes: `تم التحويل من اجتماع: ${meeting.title}`,
      createdAt: new Date().toISOString(),
      createdBy: user.uid,
      updatedAt: new Date().toISOString(),
      updatedBy: user.uid
    };
    await setDoc(firestoreDoc(db, 'organizations', organizationId, 'boardDecisions', id), payload);
    await saveMeeting({ decisions: Array.from(new Set([...(meeting.decisions || []), id])) }, 'تحويل بند اجتماع إلى قرار');
    await sendNotification({
      organizationId,
      title: 'تم إنشاء قرار من اجتماع',
      message: `تم إنشاء قرار مرتبط باجتماع ${meeting.title}`,
      type: 'sensitive_operation',
      severity: 'medium',
      relatedModule: 'board',
      relatedEntityId: id,
      relatedEntityPath: `organizations/${organizationId}/boardDecisions/${id}`,
      createdBy: user.uid,
      data: { actionLink: 'admin-board' }
    });
  };

  const handleCreateAction = async () => {
    if (!actionDraft.title.trim()) {
      toast.error('أدخل عنوان التكليف');
      return;
    }
    const assignedUser = users.find(item => item.uid === actionDraft.assignedToUserId);
    const days = getDaysUntil(actionDraft.dueDate);
    const actionItem: MeetingActionItem = {
      id: firestoreDoc(firestoreCollection(db, 'organizations', requireOrganizationId(activeOrgId), 'meetings')).id,
      title: actionDraft.title,
      description: actionDraft.description,
      assignedToUserId: actionDraft.assignedToUserId,
      assignedToUserName: assignedUser?.name || '',
      dueDate: actionDraft.dueDate,
      status: days !== null && days < 0 ? 'late' : 'not_started',
      progressPercentage: 0,
      relatedDecisionId: actionDraft.relatedDecisionId || undefined,
      notes: actionDraft.notes,
      createdAt: new Date().toISOString(),
      createdBy: user.uid,
      updatedAt: new Date().toISOString(),
      updatedBy: user.uid
    };
    await saveMeeting({ actionItems: [...actionItems, actionItem] }, 'إنشاء تكليف اجتماع');
    if (days !== null && days < 0) {
      await sendNotification({
        organizationId: requireOrganizationId(activeOrgId),
        title: 'تكليف اجتماع متأخر',
        message: `التكليف "${actionItem.title}" متأخر عن موعده`,
        type: 'action_overdue',
        severity: 'high',
        recipientId: actionItem.assignedToUserId,
        targetUserId: actionItem.assignedToUserId,
        relatedModule: 'meetings',
        relatedEntityId: meeting.id,
        relatedEntityPath: `organizations/${requireOrganizationId(activeOrgId)}/meetings/${meeting.id}`,
        createdBy: user.uid,
        data: { actionLink: 'admin-board' }
      });
    }
    setActionDraft({ title: '', description: '', assignedToUserId: '', dueDate: '', relatedDecisionId: '', notes: '' });
  };

  const updateActionItem = async (item: MeetingActionItem, patch: Partial<MeetingActionItem>) => {
    const updated = actionItems.map(action => action.id === item.id ? { ...action, ...patch, updatedAt: new Date().toISOString(), updatedBy: user.uid } : action);
    await saveMeeting({ actionItems: updated }, 'تغيير حالة تكليف اجتماع');
  };

  const tabButton = (id: typeof activeTab, label: string) => (
    <button type="button" onClick={() => setActiveTab(id)} className={cn("px-4 py-2 rounded-xl text-xs font-black", activeTab === id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600")}>
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm" dir="rtl">
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        <div className="p-6 border-b border-slate-100 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-xl font-black text-slate-900">{meeting.title}</h3>
            <p className="text-xs font-bold text-slate-400 mt-1">{meeting.meetingDate || meeting.date} - {meeting.startTime || meeting.time} - {meeting.location || 'بدون مكان محدد'}</p>
          </div>
          <button onClick={onClose} className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>
        <div className="px-6 py-4 flex flex-wrap gap-2 border-b border-slate-100">
          {tabButton('agenda', 'جدول الأعمال')}
          {tabButton('minutes', 'المحضر')}
          {tabButton('decisions', 'القرارات')}
          {tabButton('actions', 'التكليفات')}
          {tabButton('attachments', 'المرفقات')}
        </div>
        <div className="p-6 overflow-y-auto flex-1">
          {activeTab === 'agenda' && (
            <div className="space-y-3">
              {(meeting.agendaItems || []).length === 0 ? <p className="text-slate-400 font-bold text-center py-12">لا يوجد جدول أعمال مسجل</p> : (meeting.agendaItems || []).map((item, index) => (
                <div key={`${item}-${index}`} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <span className="font-bold text-slate-700">{index + 1}. {item}</span>
                  <div className="flex gap-2">
                    <button onClick={() => createDecisionFromText(item)} className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-black">تحويل إلى قرار</button>
                    <button onClick={() => { setActiveTab('actions'); setActionDraft(prev => ({ ...prev, title: item })); }} className="px-3 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-black">إنشاء تكليف</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {activeTab === 'minutes' && (
            <div className="space-y-4">
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={e => handlePdfReplace(e.target.files?.[0] || null)}
              />
              {minutesPdfUrl ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 text-red-700 text-xs font-black">
                      <FileText className="w-4 h-4" />
                      {minutesPdfFileName || 'محضر PDF'}
                    </span>
                    <a href={minutesPdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 text-xs font-black">
                      <ExternalLink className="w-4 h-4" /> فتح
                    </a>
                    <a href={minutesPdfUrl} download={minutesPdfFileName || `${meeting.title}.pdf`} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-black">
                      <Download className="w-4 h-4" /> تنزيل
                    </a>
                    {hasFinePermission(user, PERMISSIONS.MEETINGS_EDIT) && (
                      <button
                        type="button"
                        onClick={() => pdfInputRef.current?.click()}
                        disabled={uploadingPdf}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-black disabled:opacity-60"
                      >
                        <Upload className="w-4 h-4" /> {uploadingPdf ? 'جاري الرفع...' : 'استبدال PDF'}
                      </button>
                    )}
                  </div>
                  <iframe title={minutesPdfFileName || meeting.title} src={minutesPdfUrl} className="w-full h-[45vh] rounded-2xl border border-slate-100 bg-slate-50" />
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                  <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm font-bold text-slate-500 mb-4">لا يوجد ملف PDF للمحضر</p>
                  {hasFinePermission(user, PERMISSIONS.MEETINGS_EDIT) && (
                    <button
                      type="button"
                      onClick={() => pdfInputRef.current?.click()}
                      disabled={uploadingPdf}
                      className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white text-xs font-black disabled:opacity-60"
                    >
                      <Upload className="w-4 h-4" /> {uploadingPdf ? 'جاري الرفع...' : 'رفع ملف PDF'}
                    </button>
                  )}
                </div>
              )}
              <textarea rows={8} value={minutesText} onChange={e => setMinutesText(e.target.value)} placeholder="ملاحظات أو ملخص نصي (اختياري)" className="w-full rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 font-bold resize-none" />
              <div className="flex flex-wrap gap-2">
                <MeetingMinutesPrintButton
                  meeting={{ ...meeting, minutesText, minutesPdfUrl, minutesPdfFileName }}
                  user={user}
                  label="طباعة المحضر"
                />
                <button onClick={handleSaveMinutes} className="px-4 py-3 rounded-xl bg-emerald-600 text-white text-xs font-black">حفظ المحضر</button>
                <button onClick={handleApproveMinutes} className="px-4 py-3 rounded-xl bg-slate-900 text-white text-xs font-black">اعتماد المحضر</button>
                <button onClick={() => createDecisionFromText(minutesText)} className="px-4 py-3 rounded-xl bg-blue-50 text-blue-700 text-xs font-black">تحويل المحضر إلى قرار</button>
              </div>
            </div>
          )}
          {activeTab === 'decisions' && (
            <div className="space-y-3">
              {meetingDecisions.length === 0 ? <p className="text-slate-400 font-bold text-center py-12">لا توجد قرارات مرتبطة بهذا الاجتماع</p> : meetingDecisions.map(decision => (
                <div key={decision.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-black text-slate-900">{decision.title || decision.decisionNumber}</p>
                      <p className="text-xs font-bold text-slate-400">{BOARD_DECISION_STATUS_LABELS[decision.status]} - {decision.progressPercentage ?? decision.progress ?? 0}%</p>
                    </div>
                    <span className="text-xs font-black text-slate-500">{decision.dueDate}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          {activeTab === 'actions' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                <input value={actionDraft.title} onChange={e => setActionDraft({ ...actionDraft, title: e.target.value })} placeholder="عنوان التكليف" className="rounded-xl bg-white border border-slate-100 px-4 py-3 font-bold" />
                <select value={actionDraft.assignedToUserId} onChange={e => setActionDraft({ ...actionDraft, assignedToUserId: e.target.value })} className="rounded-xl bg-white border border-slate-100 px-4 py-3 font-bold">
                  <option value="">اختر المكلف</option>
                  {users.map(item => <option key={item.uid} value={item.uid}>{item.name}</option>)}
                </select>
                <input type="date" value={actionDraft.dueDate} onChange={e => setActionDraft({ ...actionDraft, dueDate: e.target.value })} className="rounded-xl bg-white border border-slate-100 px-4 py-3 font-bold" />
                <select value={actionDraft.relatedDecisionId} onChange={e => setActionDraft({ ...actionDraft, relatedDecisionId: e.target.value })} className="rounded-xl bg-white border border-slate-100 px-4 py-3 font-bold">
                  <option value="">بدون قرار مرتبط</option>
                  {decisions.map(item => <option key={item.id} value={item.id}>{item.title || item.decisionNumber}</option>)}
                </select>
                <textarea value={actionDraft.description} onChange={e => setActionDraft({ ...actionDraft, description: e.target.value })} placeholder="الوصف" className="md:col-span-2 rounded-xl bg-white border border-slate-100 px-4 py-3 font-bold resize-none" />
                <button onClick={handleCreateAction} className="md:col-span-2 rounded-xl bg-emerald-600 text-white py-3 font-black">إضافة تكليف</button>
              </div>
              {actionItems.length === 0 ? <p className="text-slate-400 font-bold text-center py-8">لا توجد تكليفات</p> : actionItems.map(item => {
                const days = getDaysUntil(item.dueDate);
                const status = days !== null && days < 0 && item.status !== 'completed' && item.status !== 'cancelled' ? 'late' : item.status;
                return (
                  <div key={item.id} className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <p className="font-black text-slate-900">{item.title}</p>
                        <p className="text-xs font-bold text-slate-400">{item.assignedToUserName || 'غير محدد'} - {item.dueDate || 'بدون موعد'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={cn("px-2 py-1 rounded-lg text-xs font-black", status === 'late' ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600")}>{ACTION_STATUS_LABELS[status]}</span>
                        <select value={item.status} onChange={e => updateActionItem(item, { status: e.target.value as MeetingActionItem['status'] })} className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs font-bold">
                          {Object.entries(ACTION_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                        <input type="number" min={0} max={100} value={item.progressPercentage} onChange={e => updateActionItem(item, { progressPercentage: Number(e.target.value) || 0 })} className="w-20 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs font-bold" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {activeTab === 'attachments' && (
            <div className="space-y-4">
              {minutesPdfUrl ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <FileText className="w-8 h-8 text-red-600" />
                    <div>
                      <p className="font-black text-slate-900">{minutesPdfFileName || 'محضر الاجتماع PDF'}</p>
                      <p className="text-xs font-bold text-slate-400">مرفق المحضر الرئيسي</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <a href={minutesPdfUrl} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-black">فتح</a>
                    <a href={minutesPdfUrl} download={minutesPdfFileName || `${meeting.title}.pdf`} className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-black">تنزيل</a>
                  </div>
                </div>
              ) : (
                <p className="text-center py-12 text-slate-400 font-bold">لا توجد مرفقات PDF لهذا الاجتماع</p>
              )}
            </div>
          )}
        </div>
        <div className="sticky bottom-0 bg-white border-t border-slate-100 p-5">
          <button onClick={onClose} className="w-full rounded-2xl bg-slate-900 text-white py-4 font-black">إغلاق</button>
        </div>
      </div>
    </div>
  );
}
