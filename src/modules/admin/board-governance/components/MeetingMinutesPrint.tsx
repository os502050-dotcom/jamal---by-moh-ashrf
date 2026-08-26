import * as React from 'react';
import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Meeting, User, PERMISSIONS } from '../../../../types';
import { BRANDING, resolveOrganizationDisplayName } from '../../../../config/branding';
import { formatHijriDate, formatLocaleDateTime } from '../../../../lib/locale';
import { hasFinePermission } from '../../../../lib/rbac/uiPermissions';
import { useOrganization } from '../../../../components/dashboard/OrganizationContext';
import { openGovernmentPrintWindow } from '../../../printing/printDocumentStyles';
import { A4PrintPreviewModal } from '../../../printing/components/A4PrintPreviewModal';
import { OfficialPrintDocumentHeader } from '../../../printing/components/OfficialPrintDocumentHeader';
import { PrintApprovalSignatures } from '../../../printing/components/PrintApprovalSignatures';
import { MEETING_STATUS_LABELS } from '../board/board.constants';
import { cn } from '../../../../lib/utils';

export function canPrintMeetingMinutes(user: User | null | undefined): boolean {
  return (
    hasFinePermission(user, PERMISSIONS.MEETINGS_PRINT) ||
    hasFinePermission(user, PERMISSIONS.MEETINGS_VIEW)
  );
}

function MeetingMinutesPrintDocument({
  meeting,
  organizationName,
  printedByName,
  fileNumber,
  gregorianDate,
  hijriDate
}: {
  meeting: Meeting;
  organizationName: string;
  printedByName: string;
  fileNumber: string;
  gregorianDate: string;
  hijriDate: string;
}) {
  const meetingDate = meeting.meetingDate || meeting.date || 'غير محدد';
  const meetingTime = meeting.startTime || meeting.time || 'غير محدد';
  const statusLabel = MEETING_STATUS_LABELS[meeting.status || 'scheduled'];
  const attendees = meeting.attendees?.filter(Boolean) || [];
  const agendaItems = meeting.agendaItems?.filter(Boolean) || [];
  const minutesText = meeting.minutesText?.trim() || '';
  const hasPdf = Boolean(meeting.minutesPdfUrl);

  return (
    <>
      <OfficialPrintDocumentHeader
        fileNumber={fileNumber}
        gregorianDate={gregorianDate}
        hijriDate={hijriDate}
      />

      <div className="print-title-block relative z-10">
        <h2>محضر اجتماع مجلس الإدارة</h2>
        <p>مستند رسمي صادر عن أمانة مجلس الإدارة — {organizationName}</p>
      </div>

      <table className="print-table relative z-10">
        <tbody>
          <tr>
            <th>عنوان الاجتماع</th>
            <td colSpan={3}>{meeting.title}</td>
          </tr>
          <tr>
            <th>رقم الاجتماع</th>
            <td>{meeting.meetingNumber || '—'}</td>
            <th>حالة المحضر</th>
            <td>{statusLabel}</td>
          </tr>
          <tr>
            <th>تاريخ الاجتماع</th>
            <td>{meetingDate}</td>
            <th>وقت الاجتماع</th>
            <td>{meetingTime}</td>
          </tr>
          <tr>
            <th>مكان الانعقاد</th>
            <td>{meeting.location || 'غير محدد'}</td>
            <th>عدد الحضور</th>
            <td className="print-tabular-nums">{attendees.length || '—'}</td>
          </tr>
          <tr>
            <th>القائم بالطباعة</th>
            <td>{printedByName}</td>
            <th>رمز المحضر</th>
            <td className="print-ltr print-tabular-nums" dir="ltr">{fileNumber}</td>
          </tr>
        </tbody>
      </table>

      {attendees.length > 0 ? (
        <div className="print-narrative-block print-avoid-split relative z-10">
          <h4>قائمة الحضور:</h4>
          <p>{attendees.join(' — ')}</p>
        </div>
      ) : null}

      {agendaItems.length > 0 ? (
        <div className="print-narrative-block print-avoid-split relative z-10">
          <h4>جدول الأعمال:</h4>
          <p>{agendaItems.map((item, index) => `${index + 1}. ${item}`).join('\n')}</p>
        </div>
      ) : null}

      {hasPdf ? (
        <div className="print-narrative-block print-avoid-split relative z-10">
          <h4>المرفق الإلكتروني للمحضر (PDF):</h4>
          <p>
            يُرفق بالمحضر الملف المعتمد: <strong>{meeting.minutesPdfFileName || 'محضر الاجتماع.pdf'}</strong>
            {' '}والمؤرشف إلكترونياً ضمن سجلات {organizationName}. للحصول على النسخة الكاملة بالتنسيق
            الأصلي، يُرجى الرجوع إلى المرفق الإلكتروني بالنظام أو طباعة ملف PDF مباشرةً من الأرشيف.
          </p>
        </div>
      ) : null}

      {minutesText ? (
        <div className="print-narrative-block print-avoid-split relative z-10">
          <h4>نص المحضر:</h4>
          <p style={{ whiteSpace: 'pre-wrap' }}>{minutesText}</p>
        </div>
      ) : !hasPdf ? (
        <div className="print-narrative-block print-avoid-split relative z-10">
          <h4>نص المحضر:</h4>
          <p>لا يوجد محضر مسجل لهذا الاجتماع حتى تاريخ الطباعة.</p>
        </div>
      ) : null}

      <PrintApprovalSignatures intro="اعتمادات أمانة مجلس الإدارة:" />
    </>
  );
}

export interface MeetingMinutesPrintPreviewProps {
  meeting: Meeting;
  user: User;
  onClose: () => void;
}

export function MeetingMinutesPrintPreview({ meeting, user, onClose }: MeetingMinutesPrintPreviewProps) {
  const { activeOrgId, currentOrganization } = useOrganization();
  const printAreaId = useMemo(() => `meeting-minutes-print-${meeting.id}`, [meeting.id]);
  const fileNumber = useMemo(
    () => `MTG-${(meeting.meetingNumber || meeting.id).slice(0, 12).toUpperCase()}`,
    [meeting.id, meeting.meetingNumber]
  );

  const organizationName = useMemo(
    () =>
      resolveOrganizationDisplayName(
        activeOrgId,
        currentOrganization?.branding?.organizationNameAr || currentOrganization?.organizationName
      ),
    [activeOrgId, currentOrganization]
  );

  const gregorianDate = useMemo(
    () =>
      formatLocaleDateTime(new Date(), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        calendar: 'gregorian'
      }),
    []
  );
  const hijriDate = useMemo(() => formatHijriDate(new Date()), []);

  const handlePrint = () => {
    const printContent = document.getElementById(printAreaId);
    if (!printContent) return;
    try {
      openGovernmentPrintWindow(
        printContent.innerHTML,
        `محضر اجتماع - ${meeting.title}`,
        BRANDING.organizationFullNameAr
      );
    } catch {
      toast.error('يرجى السماح بالنوافذ المنبثقة من المتصفح للطباعة.');
    }
  };

  return (
    <A4PrintPreviewModal
      title="معاينة محضر الاجتماع للطباعة الرسمية"
      subtitle={meeting.title}
      printAreaId={printAreaId}
      onClose={onClose}
      onPrint={handlePrint}
    >
      <MeetingMinutesPrintDocument
        meeting={meeting}
        organizationName={organizationName}
        printedByName={user.name || 'مستخدم النظام'}
        fileNumber={fileNumber}
        gregorianDate={gregorianDate}
        hijriDate={hijriDate}
      />
    </A4PrintPreviewModal>
  );
}

export interface MeetingMinutesPrintButtonProps {
  meeting: Meeting;
  user: User;
  className?: string;
  iconOnly?: boolean;
  label?: string;
}

export function MeetingMinutesPrintButton({
  meeting,
  user,
  className,
  iconOnly = false,
  label = 'طباعة المحضر'
}: MeetingMinutesPrintButtonProps) {
  const [showPreview, setShowPreview] = useState(false);

  if (!canPrintMeetingMinutes(user)) return null;

  const hasContent = Boolean(meeting.minutesPdfUrl || meeting.minutesText?.trim());
  const handleClick = () => {
    if (!hasContent) {
      toast.error('لا يوجد محضر متاح للطباعة');
      return;
    }
    setShowPreview(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={label}
        className={cn(
          iconOnly
            ? 'w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center'
            : 'inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black',
          className
        )}
      >
        <Printer className={iconOnly ? 'w-4 h-4' : 'w-4 h-4'} />
        {!iconOnly ? <span>{label}</span> : null}
      </button>
      {showPreview ? (
        <MeetingMinutesPrintPreview meeting={meeting} user={user} onClose={() => setShowPreview(false)} />
      ) : null}
    </>
  );
}
