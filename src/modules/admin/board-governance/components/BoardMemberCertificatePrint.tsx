import * as React from 'react';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { BoardMember } from '../../../../types';
import { BRANDING } from '../../../../config/branding';
import { formatDate } from '../../../../lib/utils';
import { formatHijriDate, formatLocaleDateTime } from '../../../../lib/locale';
import { openGovernmentPrintWindow } from '../../../printing/printDocumentStyles';
import { A4PrintPreviewModal } from '../../../printing/components/A4PrintPreviewModal';
import { OfficialPrintDocumentHeader } from '../../../printing/components/OfficialPrintDocumentHeader';
import { PrintApprovalSignatures } from '../../../printing/components/PrintApprovalSignatures';

const MEMBERSHIP_STATUS_LABELS: Record<string, string> = {
  active: 'عضوية نشطة',
  inactive: 'عضوية غير نشطة',
  suspended: 'عضوية موقوفة'
};

export interface BoardMemberCertificatePrintProps {
  member: BoardMember;
  slotLabel?: string;
  organizationName?: string;
  onClose: () => void;
}

function BoardMemberPrintDocument({
  member,
  organizationName,
  slotLabel,
  fileNumber,
  gregorianDate,
  hijriDate
}: {
  member: BoardMember;
  organizationName: string;
  slotLabel?: string;
  fileNumber: string;
  gregorianDate: string;
  hijriDate: string;
}) {
  const membershipStatus =
    MEMBERSHIP_STATUS_LABELS[member.membershipStatus || 'active'] || member.membershipStatus || '—';
  const joinedDate = member.joinedAt ? formatDate(member.joinedAt) : 'غير محدد';
  const committeesLabel = member.committees?.length ? member.committees.join('، ') : '—';
  const roleLabel = slotLabel || member.position || 'عضو مجلس إدارة';

  const narrativeText = `تشهد ${BRANDING.organizationFullNameAr} — ${organizationName} — بأن ${roleLabel} المذكور أعلاه ${
    member.membershipStatus === 'inactive' || member.membershipStatus === 'suspended'
      ? 'كان عضواً في مجلس الإدارة وفق سجلات الحوكمة المؤسسية'
      : 'عضواً فاعلاً في مجلس الإدارة وفق تشكيل المجلس المعتمد'
  }، وأن بياناته الواردة في هذا المستند مطابقة لما هو مسجل بالنظام الإلكتروني للمؤسسة. أُصدِر هذا البيان بناءً على طلب المعني دون أدنى مسؤولية على المؤسسة في حال استخدامه لغير الغرض المصرح به.`;

  return (
    <>
      <OfficialPrintDocumentHeader
        fileNumber={fileNumber}
        gregorianDate={gregorianDate}
        hijriDate={hijriDate}
      />

      <div className="print-title-block relative z-10">
        <h2>شهادة عضوية مجلس الإدارة</h2>
        <p>مستند رسمي صادر عن أمانة مجلس الإدارة — للتقديم للجهات الإدارية والرقابية</p>
      </div>

      <div className="print-identity-row relative z-10">
        <div className="print-photo-box">
          {member.photoUrl ? (
            <img src={member.photoUrl} alt="" />
          ) : (
            <>
              <span className="print-photo-initial">{(member.name || '').trim().charAt(0) || '?'}</span>
              <span className="print-photo-caption">صورة شخصية</span>
            </>
          )}
        </div>
        <div className="print-identity-table">
          <table className="print-table">
            <tbody>
              <tr>
                <th>الاسم الكامل</th>
                <td>{member.name}</td>
              </tr>
              <tr>
                <th>الصفة / المنصب</th>
                <td>{member.position || '—'}</td>
              </tr>
              <tr>
                <th>التواصل</th>
                <td className="print-tabular-nums" dir="ltr">{member.contact || '—'}</td>
              </tr>
              <tr>
                <th>تاريخ الانضمام</th>
                <td>{joinedDate}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <table className="print-table relative z-10">
        <tbody>
          <tr>
            <th>المنصب في التشكيل</th>
            <td>{roleLabel}</td>
            <th>حالة العضوية</th>
            <td>{membershipStatus}</td>
          </tr>
          <tr>
            <th>اللجان</th>
            <td colSpan={3}>{committeesLabel}</td>
          </tr>
          <tr>
            <th>رمز العضو بالنظام</th>
            <td className="print-ltr print-tabular-nums" dir="ltr">{member.id}</td>
            <th>رقم ملف العضوية</th>
            <td className="print-ltr print-tabular-nums" dir="ltr">{fileNumber}</td>
          </tr>
        </tbody>
      </table>

      {member.bio ? (
        <div className="print-narrative-block print-avoid-split relative z-10">
          <h4>السيرة المختصرة:</h4>
          <p>{member.bio}</p>
        </div>
      ) : null}

      <div className="print-narrative-block print-avoid-split relative z-10">
        <h4>إفادة وشهادة عضوية:</h4>
        <p>{narrativeText}</p>
      </div>

      <PrintApprovalSignatures />
    </>
  );
}

export function BoardMemberCertificatePrint({
  member,
  slotLabel,
  organizationName = BRANDING.organizationNameAr,
  onClose
}: BoardMemberCertificatePrintProps) {
  const printAreaId = useMemo(() => `board-print-${member.id}`, [member.id]);
  const fileNumber = useMemo(() => `BRD-${member.id.slice(0, 8).toUpperCase()}`, [member.id]);

  const gregorianDate = useMemo(
    () =>
      formatLocaleDateTime(new Date(), {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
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
        `شهادة عضوية مجلس الإدارة - ${member.name}`,
        BRANDING.organizationFullNameAr
      );
    } catch {
      toast.error('يرجى السماح بالنوافذ المنبثقة من المتصفح للطباعة.');
    }
  };

  return (
    <A4PrintPreviewModal
      title="معاينة شهادة عضوية مجلس الإدارة"
      subtitle={member.name}
      printAreaId={printAreaId}
      onClose={onClose}
      onPrint={handlePrint}
    >
      <BoardMemberPrintDocument
        member={member}
        organizationName={organizationName}
        slotLabel={slotLabel}
        fileNumber={fileNumber}
        gregorianDate={gregorianDate}
        hijriDate={hijriDate}
      />
    </A4PrintPreviewModal>
  );
}
