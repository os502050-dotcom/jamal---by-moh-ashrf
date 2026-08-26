import * as React from 'react';
import { useState, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Calendar,
  Clock,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  ListChecks,
  PlusCircle,
  Trash2,
  Video
} from 'lucide-react';
import {
  db,
  doc as firestoreDoc,
  deleteDoc,
  logActivity,
  sendNotification
} from '../../../../firebase';
import { Meeting, PERMISSIONS } from '../../../../types';
import { useOrganization } from '../../../../components/dashboard/OrganizationContext';
import { useEnterpriseStore } from '../../../store/useEnterpriseStore';
import { requireOrganizationId } from '../../../../lib/security/organizationScope';
import { hasPermission, hasFinePermission } from '../../../../lib/rbac/uiPermissions';
import { cn, formatDate } from '../../../../lib/utils';
import { deleteMeetingMinutesPdf } from '../../../../lib/storage/meetingMinutesUpload';
import type { BoardMeetingsPanelProps } from './board.types';
import { resolveBoardTheme } from './boardTheme';
import { MEETING_STATUS_LABELS } from './board.constants';
import { MeetingCalendar } from './MeetingCalendar';
import { AddMeetingModal } from './AddMeetingModal';
import { MeetingDetailsModal } from './MeetingDetailsModal';
import { InfoRow } from './InfoRow';
import { MeetingMinutesPrintButton } from '../components/MeetingMinutesPrint';

export function BoardMeetingsPanel({ theme = 'emerald', user, variant = 'full' }: BoardMeetingsPanelProps) {
  const isMinutesOnly = variant === 'minutes';
  const { activeOrgId } = useOrganization();
  const currentStyle = resolveBoardTheme(theme);
  const meetings = useEnterpriseStore(state => state.meetings);
  const users = useEnterpriseStore(state => state.users);
  const decisions = useEnterpriseStore(state => state.boardDecisions);

  const [showAddMeeting, setShowAddMeeting] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [viewingMeeting, setViewingMeeting] = useState<Meeting | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const canCreate = hasFinePermission(user, PERMISSIONS.MEETINGS_CREATE);
  const canEdit = hasFinePermission(user, PERMISSIONS.MEETINGS_EDIT);
  const canDelete = hasFinePermission(user, PERMISSIONS.MEETINGS_DELETE);

  const panelTitle = isMinutesOnly ? 'محاضر الاجتماعات' : 'الاجتماعات';
  const PanelIcon = isMinutesOnly ? FileText : Video;

  const getMeetingDate = (meeting: Meeting) => meeting.meetingDate || meeting.date || '';
  const getMeetingTime = (meeting: Meeting) => meeting.startTime || meeting.time || '';
  const getAttendeeCount = (meeting: Meeting) => meeting.attendees?.length || 0;
  const getDecisionCount = (meeting: Meeting) => {
    const linked = decisions.filter(
      decision => decision.relatedMeetingId === meeting.id || meeting.decisions?.includes(decision.id)
    ).length;
    return linked || meeting.decisions?.length || 0;
  };
  const getMeetingStatus = (meeting: Meeting) => MEETING_STATUS_LABELS[meeting.status || 'scheduled'];
  const hasMinutesPdf = (meeting: Meeting) => Boolean(meeting.minutesPdfUrl);
  const getMinutesPreview = (meeting: Meeting) => {
    if (meeting.minutesPdfFileName) return meeting.minutesPdfFileName;
    if (hasMinutesPdf(meeting)) return 'ملف PDF مرفق';
    return meeting.minutesText?.trim() || 'لا يوجد محضر بعد';
  };

  const sortedMeetings = useMemo(() => {
    return [...meetings].sort(
      (a, b) => new Date(getMeetingDate(b) || b.createdAt).getTime() - new Date(getMeetingDate(a) || a.createdAt).getTime()
    );
  }, [meetings]);

  const filteredMeetings = useMemo(() => {
    const normalized = searchTerm.trim().toLowerCase();
    return sortedMeetings.filter(meeting => {
      const text = [
        meeting.title,
        meeting.meetingNumber,
        meeting.minutesPdfFileName,
        meeting.minutesText,
        meeting.location,
        ...(meeting.attendees || []),
        ...(meeting.agendaItems || [])
      ].filter(Boolean).join(' ').toLowerCase();
      if (normalized && !text.includes(normalized)) return false;
      if (statusFilter !== 'all' && (meeting.status || 'scheduled') !== statusFilter) return false;
      return true;
    });
  }, [sortedMeetings, searchTerm, statusFilter]);

  const handleDelete = async (meeting: Meeting) => {
    if (!canDelete) {
      toast.error('ليس لديك صلاحية لتنفيذ هذا الإجراء');
      return;
    }
    const linkedDecisionCount = getDecisionCount(meeting);
    const actionItemCount = meeting.actionItems?.length || 0;
    if (linkedDecisionCount > 0 || actionItemCount > 0) {
      toast.error(`لا يمكن حذف المحضر لوجود ${linkedDecisionCount} قرارات و${actionItemCount} تكليفات مرتبطة به.`);
      return;
    }
    if (!window.confirm(`هل تريد حذف محضر "${meeting.title}"؟`)) return;
    const organizationId = requireOrganizationId(activeOrgId);
    await deleteMeetingMinutesPdf(meeting.minutesPdfPath);
    await deleteDoc(firestoreDoc(db, 'organizations', organizationId, 'meetings', meeting.id));
    await logActivity(user.uid, 'حذف محضر اجتماع', `تم حذف محضر: ${meeting.title}`, meeting, null);
    await sendNotification({
      organizationId,
      title: 'عملية حساسة في النظام',
      message: `تم حذف محضر اجتماع: ${meeting.title}`,
      type: 'sensitive_operation',
      severity: 'high',
      relatedModule: 'meetings',
      relatedEntityId: meeting.id,
      relatedEntityPath: `organizations/${organizationId}/meetings/${meeting.id}`,
      createdBy: user.uid
    });
    toast.success('تم حذف المحضر');
  };

  if (isMinutesOnly) {
    return (
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden" dir="rtl">
        <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between bg-slate-50/60">
          <div className="flex items-center gap-3">
            <PanelIcon className={cn('w-6 h-6', currentStyle.accentText)} />
            <div>
              <h3 className="text-xl font-black text-slate-900">{panelTitle}</h3>
              <p className="text-xs font-bold text-slate-400 mt-1">أرشفة واعتماد محاضر اجتماعات مجلس الإدارة</p>
            </div>
          </div>
          {canCreate && (
            <button
              onClick={() => setShowAddMeeting(true)}
              className={cn('px-4 py-3 rounded-xl text-white font-black text-xs flex items-center gap-2', currentStyle.button)}
            >
              <PlusCircle className="w-4 h-4" /> إضافة محضر
            </button>
          )}
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="بحث في المحاضر..."
            className="md:col-span-2 rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold"
          />
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold"
          >
            <option value="all">كل الحالات</option>
            {Object.entries(MEETING_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-6 py-4">المحضر</th>
                <th className="px-6 py-4">التاريخ</th>
                <th className="px-6 py-4">PDF</th>
                <th className="px-6 py-4">الحالة</th>
                <th className="px-6 py-4">الحضور</th>
                <th className="px-6 py-4">القرارات</th>
                <th className="px-6 py-4">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filteredMeetings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400 font-bold">
                    لا توجد محاضر مطابقة
                  </td>
                </tr>
              ) : filteredMeetings.map(meeting => (
                <tr key={meeting.id} className="hover:bg-slate-50/60">
                  <td className="px-6 py-4 min-w-72">
                    <p className="font-black text-slate-900">{meeting.title}</p>
                    {meeting.meetingNumber && (
                      <p className="text-[10px] font-black text-emerald-600 mt-1">#{meeting.meetingNumber}</p>
                    )}
                    <p className="text-xs text-slate-400 font-bold mt-1 line-clamp-2">
                      {getMinutesPreview(meeting)}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm font-bold text-slate-600">{getMeetingDate(meeting) || 'غير محدد'}</p>
                    {getMeetingTime(meeting) && (
                      <p className="text-xs font-bold text-slate-400 mt-1">{getMeetingTime(meeting)}</p>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {hasMinutesPdf(meeting) ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 text-red-700 text-[10px] font-black">
                          <FileText className="w-3 h-3" /> PDF
                        </span>
                        <a
                          href={meeting.minutesPdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center"
                          title="فتح PDF"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={meeting.minutesPdfUrl}
                          download={meeting.minutesPdfFileName || `${meeting.title}.pdf`}
                          className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center"
                          title="تنزيل PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    ) : (
                      <span className="text-xs font-bold text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-black">
                      {getMeetingStatus(meeting)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-slate-600">{getAttendeeCount(meeting)}</td>
                  <td className="px-6 py-4 text-sm font-bold text-slate-600">{getDecisionCount(meeting)}</td>
                  <td className="px-6 py-4">
                    <div className="flex gap-2">
                      <button
                        onClick={() => setViewingMeeting(meeting)}
                        className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <MeetingMinutesPrintButton meeting={meeting} user={user} iconOnly />
                      {canEdit && (
                        <button
                          onClick={() => setSelectedMeeting(meeting)}
                          className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => handleDelete(meeting)}
                          className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showAddMeeting && (
          <AddMeetingModal
            variant="minutes"
            onClose={() => setShowAddMeeting(false)}
            user={user}
            users={users}
            activeOrgId={activeOrgId}
          />
        )}
        {selectedMeeting && (
          <MeetingDetailsModal
            meeting={selectedMeeting}
            user={user}
            users={users}
            decisions={decisions}
            activeOrgId={activeOrgId}
            initialTab="minutes"
            onClose={() => setSelectedMeeting(null)}
          />
        )}
        {viewingMeeting && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/60" onClick={() => setViewingMeeting(null)}>
            <div className="bg-white w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl p-8" onClick={e => e.stopPropagation()}>
              <h3 className="text-xl font-black text-slate-900 mb-2">{viewingMeeting.title}</h3>
              {viewingMeeting.meetingNumber && (
                <p className="text-xs font-black text-emerald-600 mb-4">رقم الاجتماع: {viewingMeeting.meetingNumber}</p>
              )}
              {viewingMeeting.minutesPdfUrl ? (
                <div className="space-y-4 mb-6">
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={viewingMeeting.minutesPdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-black"
                    >
                      <ExternalLink className="w-4 h-4" /> فتح PDF في تبويب جديد
                    </a>
                    <a
                      href={viewingMeeting.minutesPdfUrl}
                      download={viewingMeeting.minutesPdfFileName || `${viewingMeeting.title}.pdf`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-black"
                    >
                      <Download className="w-4 h-4" /> تنزيل PDF
                    </a>
                  </div>
                  <iframe
                    title={viewingMeeting.minutesPdfFileName || viewingMeeting.title}
                    src={viewingMeeting.minutesPdfUrl}
                    className="w-full h-[55vh] rounded-2xl border border-slate-100 bg-slate-50"
                  />
                </div>
              ) : (
                <p className="text-sm font-bold text-slate-500 mb-6 whitespace-pre-wrap">
                  {viewingMeeting.minutesText?.trim() || 'لا يوجد محضر مسجل'}
                </p>
              )}
              {viewingMeeting.minutesText?.trim() && viewingMeeting.minutesPdfUrl && (
                <div className="mb-6 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-xs font-black text-slate-500 mb-2">ملاحظات نصية</p>
                  <p className="text-sm font-bold text-slate-600 whitespace-pre-wrap">{viewingMeeting.minutesText}</p>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                <InfoRow label="التاريخ" value={getMeetingDate(viewingMeeting) || 'غير محدد'} />
                <InfoRow label="الوقت" value={getMeetingTime(viewingMeeting) || 'غير محدد'} />
                <InfoRow label="المكان" value={viewingMeeting.location || 'غير محدد'} />
                <InfoRow label="الحالة" value={getMeetingStatus(viewingMeeting)} />
                <InfoRow label="عدد الحضور" value={`${getAttendeeCount(viewingMeeting)}`} />
                <InfoRow label="القرارات المرتبطة" value={`${getDecisionCount(viewingMeeting)}`} />
                <InfoRow label="آخر تحديث" value={viewingMeeting.updatedAt ? formatDate(viewingMeeting.updatedAt) : 'غير محدد'} />
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <MeetingMinutesPrintButton meeting={viewingMeeting} user={user} label="طباعة المحضر" />
                {canEdit && (
                  <button
                    onClick={() => { setViewingMeeting(null); setSelectedMeeting(viewingMeeting); }}
                    className="flex-1 rounded-2xl bg-amber-500 text-white py-4 font-black min-w-[140px]"
                  >
                    تعديل المحضر
                  </button>
                )}
                <button onClick={() => setViewingMeeting(null)} className="flex-1 rounded-2xl bg-slate-900 text-white py-4 font-black min-w-[140px]">
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl shadow-sm border border-slate-100 flex flex-col overflow-hidden min-h-[480px]">
      <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-3">
          <PanelIcon className={cn("w-6 h-6", currentStyle.accentText)} />
          <h3 className="font-bold text-slate-900">{panelTitle}</h3>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-white rounded-lg p-1 border border-slate-200">
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                "p-1.5 rounded-md transition-all",
                viewMode === 'list'
                  ? (theme === 'emerald' ? "bg-emerald-100 text-emerald-700" : theme === 'professional' ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700")
                  : "text-slate-400 hover:text-slate-600"
              )}
            >
              <ListChecks className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={cn(
                "p-1.5 rounded-md transition-all",
                viewMode === 'calendar'
                  ? (theme === 'emerald' ? "bg-emerald-100 text-emerald-700" : theme === 'professional' ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700")
                  : "text-slate-400 hover:text-slate-600"
              )}
            >
              <Calendar className="w-4 h-4" />
            </button>
          </div>
          {hasPermission(user, PERMISSIONS.MANAGE_MEETINGS) && (
            <button onClick={() => setShowAddMeeting(true)} className={cn("p-2 text-white rounded-lg shadow-sm transition-all", currentStyle.button)}>
              <PlusCircle className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        {viewMode === 'list' ? (
          <div className="space-y-4">
            {meetings.map(meeting => (
              <div key={meeting.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <h4 className="font-bold text-slate-900 mb-2">{meeting.title}</h4>
                <div className="flex items-center gap-4 text-xs text-slate-500 mb-4">
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>{getMeetingDate(meeting)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>{getMeetingTime(meeting)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="px-2 py-1 rounded-lg bg-white text-[10px] font-black text-slate-500 border border-slate-100">
                    {getMeetingStatus(meeting)}
                  </span>
                  <button
                    onClick={() => setSelectedMeeting(meeting)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[10px] font-black"
                  >
                    تفاصيل الاجتماع
                  </button>
                </div>
                {meeting.link && (
                  <a
                    href={meeting.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn("w-full flex items-center justify-center gap-2 text-white py-2 rounded-xl text-sm font-bold transition-colors", currentStyle.button)}
                  >
                    <Video className="w-4 h-4" />
                    <span>انضم للاجتماع</span>
                  </a>
                )}
              </div>
            ))}
            {meetings.length === 0 && (
              <div className="text-center py-12 text-slate-400">
                <PanelIcon className="w-12 h-12 mx-auto mb-4 opacity-20" />
                <p>لا توجد اجتماعات مجدولة حالياً</p>
              </div>
            )}
          </div>
        ) : (
          <MeetingCalendar meetings={meetings} />
        )}
      </div>

      {showAddMeeting && <AddMeetingModal onClose={() => setShowAddMeeting(false)} user={user} users={users} activeOrgId={activeOrgId} />}
      {selectedMeeting && (
        <MeetingDetailsModal
          meeting={selectedMeeting}
          user={user}
          users={users}
          decisions={decisions}
          activeOrgId={activeOrgId}
          onClose={() => setSelectedMeeting(null)}
        />
      )}
    </div>
  );
}
