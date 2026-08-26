import * as React from 'react';
import { useMemo, useState } from 'react';
import { BoardMember } from '../../../../types';
import { formatDate } from '../../../../lib/utils';
import { MemberDetailSheet } from '../../components/MemberDetailSheet';
import { BoardMemberCertificatePrint } from './BoardMemberCertificatePrint';

const MEMBERSHIP_STATUS_LABELS: Record<string, string> = {
  active: 'نشطة',
  inactive: 'غير نشطة',
  suspended: 'موقوفة'
};

export interface BoardMemberDetailSheetProps {
  member: BoardMember | null;
  slotLabel?: string;
  organizationName?: string;
  canManage?: boolean;
  onClose: () => void;
  onEdit: (member: BoardMember) => void;
  onDelete: (member: BoardMember) => void;
}

export function BoardMemberDetailSheet({
  member,
  slotLabel,
  organizationName,
  canManage = false,
  onClose,
  onEdit,
  onDelete
}: BoardMemberDetailSheetProps) {
  const [printing, setPrinting] = useState(false);

  const rows = useMemo(() => {
    if (!member) return [];
    return [
      { label: 'الصفة / المنصب', value: member.position || '—' },
      { label: 'السيرة المختصرة', value: member.bio || 'لا توجد سيرة مسجلة' },
      {
        label: 'تاريخ الانضمام',
        value: member.joinedAt ? formatDate(member.joinedAt) : 'غير محدد'
      },
      { label: 'اللجان', value: member.committees?.length ? member.committees.join('، ') : 'غير محدد' },
      { label: 'التواصل', value: member.contact || 'غير محدد' },
      {
        label: 'حالة العضوية',
        value: MEMBERSHIP_STATUS_LABELS[member.membershipStatus || 'active'] || member.membershipStatus || '—'
      }
    ];
  }, [member]);

  if (!member) return null;

  return (
    <>
      <MemberDetailSheet
        open
        onClose={onClose}
        name={member.name}
        roleLabel={member.position}
        tierLabel={slotLabel}
        photoUrl={member.photoUrl}
        rows={rows}
        canManage={canManage}
        onEdit={() => onEdit(member)}
        onDelete={() => onDelete(member)}
        onPrint={() => setPrinting(true)}
        deleteLabel="حذف / إنهاء العضوية"
      />
      {printing && (
        <BoardMemberCertificatePrint
          member={member}
          slotLabel={slotLabel}
          organizationName={organizationName}
          onClose={() => setPrinting(false)}
        />
      )}
    </>
  );
}
