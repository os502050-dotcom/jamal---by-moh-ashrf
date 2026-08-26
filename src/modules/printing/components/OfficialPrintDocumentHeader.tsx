import * as React from 'react';
import { BRANDING } from '../../../config/branding';

export interface OfficialPrintDocumentHeaderProps {
  fileNumber: string;
  gregorianDate: string;
  hijriDate: string;
}

export function OfficialPrintDocumentHeader({
  fileNumber,
  gregorianDate,
  hijriDate
}: OfficialPrintDocumentHeaderProps) {
  return (
    <>
      <div className="print-watermark">
        {BRANDING.organizationFullNameAr}
        <span className="print-watermark-sub">{BRANDING.subtitleAr}</span>
      </div>

      <header className="print-header-official relative z-10">
        <div className="print-header-brand">
          <img src={BRANDING.logos.print} alt="" className="print-header-logo" />
          <h1>{BRANDING.organizationFullNameAr}</h1>
        </div>
        <div className="print-header-dates">
          <span className="print-file-badge">رقم الملف: {fileNumber}</span>
          <p>ميلادي: {gregorianDate}</p>
          <p>هجري: {hijriDate}</p>
        </div>
      </header>
    </>
  );
}
