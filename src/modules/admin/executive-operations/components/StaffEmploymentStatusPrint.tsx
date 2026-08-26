import * as React from 'react';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { StaffMember } from '../../../../types';
import { BRANDING } from '../../../../config/branding';
import { formatEgpFromPiasters, readSalaryPiasters } from '../../../../lib/finance/money';
import { formatDate } from '../../../../lib/utils';
import { formatHijriDate, formatLocaleDateTime } from '../../../../lib/locale';
import { openGovernmentPrintWindow } from '../../../printing/printDocumentStyles';
import { A4PrintPreviewModal } from '../../../printing/components/A4PrintPreviewModal';
import { OfficialPrintDocumentHeader } from '../../../printing/components/OfficialPrintDocumentHeader';
import { PrintApprovalSignatures } from '../../../printing/components/PrintApprovalSignatures';

export interface StaffEmploymentStatusPrintProps {
  staff: StaffMember;
  organizationName?: string;
  tierLabel?: string;
  onClose: () => void;
}

function StaffPrintDocument({
  staff,
  organizationName,
  tierLabel,
  fileNumber,
  gregorianDate,
  hijriDate
}: {
  staff: StaffMember;
  organizationName: string;
  tierLabel?: string;
  fileNumber: string;
  gregorianDate: string;
  hijriDate: string;
}) {
  const salaryLabel = `${formatEgpFromPiasters(readSalaryPiasters(staff))} جنيهاً مصرياً`;
  const statusLabel = staff.isActive ? 'نشط — على رأس العمل' : 'غير نشط — منتهٍ / موقوف';
  const registrationDate = staff.createdAt ? formatDate(staff.createdAt) : 'غير مسجل';
  const structuralUnit = tierLabel || staff.position || '—';

  const narrativeText = `تشهد ${BRANDING.organizationFullNameAr} — ${organizationName} — بأن الموظف المذكور أعلاه ${
    staff.isActive ? 'لا يزال على رأس العمل' : 'كان على رأس العمل وتم إيقاف/إنهاء التعيين'
  } وفق سجلات الهيكل الإداري والموارد البشرية للبرنامج، وأن بياناته الواردة في هذا المستند مطابقة لما هو مسجل بالنظام الإلكتروني للمؤسسة. أُصدِر هذا البيان بناءً على طلب المعني دون أدنى مسؤولية على المؤسسة في حال استخدامه لغير الغرض المصرح به.`;

  return (
    <>
      <OfficialPrintDocumentHeader
        fileNumber={fileNumber}
        gregorianDate={gregorianDate}
        hijriDate={hijriDate}
      />

      <div className="print-title-block relative z-10">
        <h2>بيان الحالة الوظيفية</h2>
        <p>مستند رسمي صادر عن إدارة الموارد البشرية — للتقديم للجهات الإدارية والمالية</p>
      </div>

      <div className="print-identity-row relative z-10">
        <div className="print-photo-box">
          {staff.photoUrl ? (
            <img src={staff.photoUrl} alt="" />
          ) : (
            <>
              <span className="print-photo-initial">{(staff.name || '').trim().charAt(0) || '?'}</span>
              <span className="print-photo-caption">صورة شخصية</span>
            </>
          )}
        </div>
        <div className="print-identity-table">
          <table className="print-table">
            <tbody>
              <tr>
                <th>الاسم الكامل</th>
                <td>{staff.name}</td>
              </tr>
              <tr>
                <th>الرقم القومي</th>
                <td className="print-ltr print-tabular-nums" dir="ltr">{staff.nationalId || '—'}</td>
              </tr>
              <tr>
                <th>رقم الهاتف</th>
                <td className="print-tabular-nums" dir="ltr">{staff.phone || '—'}</td>
              </tr>
              <tr>
                <th>المسمى الوظيفي</th>
                <td>{staff.position || '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <table className="print-table relative z-10">
        <tbody>
          <tr>
            <th>الوحدة الإدارية / المنصب</th>
            <td>{structuralUnit}</td>
            <th>الراتب الأساسي الشهري</th>
            <td className="print-tabular-nums">{salaryLabel}</td>
          </tr>
          <tr>
            <th>حالة التعيين</th>
            <td>{statusLabel}</td>
            <th>تاريخ التسجيل بالنظام</th>
            <td>{registrationDate}</td>
          </tr>
          <tr>
            <th>رمز الموظف بالنظام</th>
            <td className="print-ltr print-tabular-nums" dir="ltr">{staff.id}</td>
            <th>رقم ملف الموارد البشرية</th>
            <td className="print-ltr print-tabular-nums" dir="ltr">{fileNumber}</td>
          </tr>
        </tbody>
      </table>

      <div className="print-narrative-block print-avoid-split relative z-10">
        <h4>إفادة وشهادة حالة وظيفية:</h4>
        <p>{narrativeText}</p>
      </div>

      <PrintApprovalSignatures />
    </>
  );
}

export function StaffEmploymentStatusPrint({
  staff,
  organizationName = BRANDING.organizationNameAr,
  tierLabel,
  onClose
}: StaffEmploymentStatusPrintProps) {
  const printAreaId = useMemo(() => `staff-print-${staff.id}`, [staff.id]);
  const fileNumber = useMemo(() => `EMP-${staff.id.slice(0, 8).toUpperCase()}`, [staff.id]);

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
        `بيان الحالة الوظيفية - ${staff.name}`,
        BRANDING.organizationFullNameAr
      );
    } catch {
      toast.error('يرجى السماح بالنوافذ المنبثقة من المتصفح للطباعة.');
    }
  };

  return (
    <A4PrintPreviewModal
      title="معاينة بيان الحالة الوظيفية"
      subtitle={staff.name}
      printAreaId={printAreaId}
      onClose={onClose}
      onPrint={handlePrint}
    >
      <StaffPrintDocument
        staff={staff}
        organizationName={organizationName}
        tierLabel={tierLabel}
        fileNumber={fileNumber}
        gregorianDate={gregorianDate}
        hijriDate={hijriDate}
      />
    </A4PrintPreviewModal>
  );
}
