import * as React from 'react';
import { usePrintApprovalSignatures } from '../usePrintApprovalSignatures';
import { SignatureDisplay } from '../../../components/shared/SignatureDisplay';
import type { PersonalSignatureFields } from '../../../lib/signature/personalSignature';

export interface PrintApprovalSignaturesProps {
  intro?: string;
  adminDirectorName?: string | null;
  secretaryGeneralName?: string | null;
  boardChairmanName?: string | null;
  adminDirectorSignature?: PersonalSignatureFields | null;
  secretaryGeneralSignature?: PersonalSignatureFields | null;
  boardChairmanSignature?: PersonalSignatureFields | null;
}

function SignatureColumn({
  title,
  name,
  signature
}: {
  title: string;
  name?: string | null;
  signature?: PersonalSignatureFields | null;
}) {
  return (
    <div className="print-signature-col">
      <span>{title}</span>
      {name ? <p className="print-signature-name">{name}</p> : null}
      <div className="print-signature-visual mt-2 min-h-[52px] flex items-center justify-center">
        <SignatureDisplay source={signature || undefined} fallbackName={name || undefined} maxImageHeight={52} />
      </div>
      <p>التوقيع والختم</p>
    </div>
  );
}

export function PrintApprovalSignatures({
  intro = 'اعتمادات الإدارة المختصة:',
  adminDirectorName: adminDirectorOverride,
  secretaryGeneralName: secretaryOverride,
  boardChairmanName: chairmanOverride,
  adminDirectorSignature: adminSignatureOverride,
  secretaryGeneralSignature: secretarySignatureOverride,
  boardChairmanSignature: chairmanSignatureOverride
}: PrintApprovalSignaturesProps) {
  const resolved = usePrintApprovalSignatures();

  const adminDirectorName = adminDirectorOverride ?? resolved.adminDirectorName;
  const secretaryGeneralName = secretaryOverride ?? resolved.secretaryGeneralName;
  const boardChairmanName = chairmanOverride ?? resolved.boardChairmanName;
  const adminDirectorSignature = adminSignatureOverride ?? resolved.adminDirectorSignature;
  const secretaryGeneralSignature = secretarySignatureOverride ?? resolved.secretaryGeneralSignature;
  const boardChairmanSignature = chairmanSignatureOverride ?? resolved.boardChairmanSignature;

  return (
    <div className="print-signature-block print-avoid-split relative z-10">
      <p className="print-signature-intro">{intro}</p>
      <div className="print-signature-grid">
        <SignatureColumn title="المدير الإداري" name={adminDirectorName} signature={adminDirectorSignature} />
        <SignatureColumn title="الأمين العام للمؤسسة" name={secretaryGeneralName} signature={secretaryGeneralSignature} />
        <SignatureColumn title="رئيس مجلس الإدارة" name={boardChairmanName} signature={boardChairmanSignature} />
      </div>
    </div>
  );
}
