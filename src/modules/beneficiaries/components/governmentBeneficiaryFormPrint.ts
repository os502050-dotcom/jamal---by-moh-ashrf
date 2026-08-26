import { BRANDING } from '../../../config/branding';
import { formatLocaleDateTime } from '../../../lib/locale';
import { openGovernmentPrintWindow } from '../../printing/printDocumentStyles';

const COMPACT_FORM_PRINT_STYLES = `
  .print-beneficiary-form { font-size: 8pt; line-height: 1.35; }
  .print-beneficiary-form .print-section-title {
    font-size: 8.5pt;
    font-weight: 900;
    margin: 6px 0 4px;
    padding-bottom: 2px;
    border-bottom: 1px solid #374151;
    page-break-after: avoid;
  }
  .print-beneficiary-form .print-compact-table th,
  .print-beneficiary-form .print-compact-table td {
    padding: 3px 5px;
    font-size: 7.5pt;
    line-height: 1.3;
  }
  .print-beneficiary-form .print-compact-table th {
    width: 22%;
    background: #f3f4f6;
    font-weight: 800;
  }
  .print-beneficiary-form .print-narrative-compact {
    border: 1px solid #374151;
    border-radius: 4px;
    padding: 6px 8px;
    min-height: 14mm;
    max-height: 22mm;
    font-size: 7.5pt;
    line-height: 1.45;
    white-space: pre-wrap;
    overflow: hidden;
  }
  .print-beneficiary-form .print-signatures-compact {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-top: 8px;
    font-size: 7.5pt;
    text-align: center;
  }
  .print-beneficiary-form .print-signatures-compact span { font-weight: 800; text-decoration: underline; }
  .print-beneficiary-form .print-signatures-compact p { margin: 18px 0 0; color: #374151; }
`;

function cell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  return String(value);
}

function row(label: string, value: unknown): string {
  return `<tr><th>${label}</th><td>${cell(value)}</td></tr>`;
}

function pairRow(labelA: string, valueA: unknown, labelB: string, valueB: unknown): string {
  return `<tr>
    <th>${labelA}</th><td>${cell(valueA)}</td>
    <th>${labelB}</th><td>${cell(valueB)}</td>
  </tr>`;
}

export function printGovernmentBeneficiaryForm(
  formData: Record<string, unknown>,
  organizationName?: string
): void {
  const orgName = organizationName || BRANDING.organizationFullNameAr;
  const printedAt = formatLocaleDateTime(new Date(), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    calendar: 'gregorian'
  });

  const html = `
    <style>${COMPACT_FORM_PRINT_STYLES}</style>
    <div class="print-beneficiary-form">
      <header class="print-header-official">
        <div class="print-header-brand">
          <img class="print-header-logo" src="${BRANDING.logos.icon}" alt="" />
          <div>
            <h1>جمهورية مصر العربية — ${orgName}</h1>
            <p style="margin:2px 0 0;font-size:8pt;font-weight:700;">استمارة تسجيل مستفيد جديد — بحث ميداني</p>
          </div>
        </div>
        <div class="print-header-dates">
          <span class="print-file-badge">استمارة فارغة / معبأة</span>
          <p>تاريخ الطباعة: ${printedAt}</p>
        </div>
      </header>

      <div class="print-title-block">
        <h2>استمارة المستفيد والتقرير الاجتماعي</h2>
      </div>

      <h3 class="print-section-title">أولاً: بيانات مُدخل وباحث الحالة الميداني</h3>
      <table class="print-table print-compact-table">
        <tbody>
          ${pairRow('تاريخ الاستبيان', formData.submitDate, 'المستشار الميداني', formData.registeredBy)}
          ${row('الوسيط / الجهة المُرشِحة', formData.broker)}
        </tbody>
      </table>

      <h3 class="print-section-title">ثانياً: البيانات الرسمية للمستفيد</h3>
      <table class="print-table print-compact-table">
        <tbody>
          ${pairRow('الاسم الرباعي', formData.fullName, 'الرقم القومي', formData.nationalId)}
          ${pairRow('تاريخ الميلاد', formData.birthDate, 'العمر', formData.age)}
          ${pairRow('الجنس', formData.gender, 'الحالة الاجتماعية', formData.maritalStatus)}
          ${pairRow('المهنة', formData.profession, 'جهة العمل', formData.workplace)}
          ${pairRow('الهاتف', formData.phone, 'المحافظة', formData.province)}
          ${pairRow('المركز / الحي', formData.center, 'القرية / الشارع', formData.village)}
        </tbody>
      </table>

      <h3 class="print-section-title">ثالثاً: بيانات أسرة المستفيد</h3>
      <table class="print-table print-compact-table">
        <tbody>
          ${pairRow('الدور العائلي', formData.familyPosition, 'عدد أفراد الأسرة', formData.familySize)}
          ${row('عدد الأطفال / الأبناء', formData.childrenCount)}
        </tbody>
      </table>

      <h3 class="print-section-title">رابعاً: الوصف الاجتماعي للحالة</h3>
      <div class="print-narrative-compact">${cell(formData.caseDescription)}</div>

      <div class="print-signatures-compact print-avoid-split">
        <div><span>توقيع الباحث الميداني</span><p>&nbsp;</p></div>
        <div><span>توقيع مقدّم الحالة</span><p>&nbsp;</p></div>
        <div><span>اعتماد الإدارة</span><p>&nbsp;</p></div>
      </div>
    </div>
  `;

  openGovernmentPrintWindow(html, `استمارة مستفيد — ${orgName}`, orgName);
}
