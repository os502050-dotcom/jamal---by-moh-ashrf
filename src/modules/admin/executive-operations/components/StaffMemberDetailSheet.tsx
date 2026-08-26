import * as React from 'react';
import { useMemo, useState } from 'react';
import { StaffMember } from '../../../../types';
import { formatEgpFromPiasters, readSalaryPiasters } from '../../../../lib/finance/money';
import { formatDate } from '../../../../lib/utils';
import { MemberDetailSheet } from '../../components/MemberDetailSheet';
import { StaffEmploymentStatusPrint } from './StaffEmploymentStatusPrint';

export interface StaffMemberDetailSheetProps {
  staff: StaffMember | null;
  tierLabel?: string;
  organizationName?: string;
  canManage?: boolean;
  onClose: () => void;
  onEdit: (staff: StaffMember) => void;
  onDelete: (staff: StaffMember) => void;
}

export function StaffMemberDetailSheet({
  staff,
  tierLabel,
  organizationName,
  canManage = false,
  onClose,
  onEdit,
  onDelete
}: StaffMemberDetailSheetProps) {
  const [printing, setPrinting] = useState(false);

  const rows = useMemo(() => {
    if (!staff) return [];
    return [
      { label: 'المسمى الوظيفي', value: staff.position || '—' },
      { label: 'الرقم القومي', value: staff.nationalId || '—' },
      { label: 'رقم الهاتف', value: staff.phone || '—' },
      {
        label: 'الراتب الأساسي (شهري)',
        value: `${formatEgpFromPiasters(readSalaryPiasters(staff))} ج.م`
      },
      {
        label: 'الحالة',
        value: staff.isActive ? 'نشط' : 'غير نشط'
      },
      {
        label: 'تاريخ التسجيل',
        value: staff.createdAt ? formatDate(staff.createdAt) : '—'
      }
    ];
  }, [staff]);

  if (!staff) return null;

  return (
    <>
      <MemberDetailSheet
        open
        onClose={onClose}
        name={staff.name}
        roleLabel={staff.position}
        tierLabel={tierLabel}
        photoUrl={staff.photoUrl}
        rows={rows}
        canManage={canManage}
        onEdit={() => onEdit(staff)}
        onDelete={() => onDelete(staff)}
        onPrint={() => setPrinting(true)}
        deleteLabel="حذف / إنهاء التعيين"
      />
      {printing && (
        <StaffEmploymentStatusPrint
          staff={staff}
          tierLabel={tierLabel}
          organizationName={organizationName}
          onClose={() => setPrinting(false)}
        />
      )}
    </>
  );
}
