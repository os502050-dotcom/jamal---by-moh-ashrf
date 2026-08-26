import { useMemo } from 'react';
import { useEnterpriseStore } from '../store/useEnterpriseStore';
import { findBoardChairman, findBoardSecretaryGeneral } from '../admin/board-governance/board/board.utils';
import { findStaffByStructureTier } from '../admin/executive-operations/staffStructureTiers';
import {
  findUserSignatureByName,
  findUserSignatureByUid,
  resolvePersonalSignature,
  type PersonalSignatureFields
} from '../../lib/signature/personalSignature';
import type { BoardMember, StaffMember, User } from '../../types';

export interface PrintSignatureSlot {
  name: string | null;
  signature: PersonalSignatureFields | null;
}

export interface PrintApprovalSignaturesData {
  adminDirectorName: string | null;
  secretaryGeneralName: string | null;
  boardChairmanName: string | null;
  adminDirectorSignature: PersonalSignatureFields | null;
  secretaryGeneralSignature: PersonalSignatureFields | null;
  boardChairmanSignature: PersonalSignatureFields | null;
}

function resolveMemberSignature(
  users: User[],
  member: (StaffMember | BoardMember) | null
): PersonalSignatureFields | null {
  if (!member) return null;
  const linkedUid = 'linkedUserId' in member ? member.linkedUserId : undefined;
  const fromUser = findUserSignatureByUid(users, linkedUid) || findUserSignatureByName(users, member.name);
  if (fromUser) return fromUser;
  if (member.personalSignature || member.signatureImageUrl || member.signatureType) {
    return member;
  }
  return null;
}

export function usePrintApprovalSignatures(): PrintApprovalSignaturesData {
  const boardMembers = useEnterpriseStore(state => state.boardMembers);
  const staffMembers = useEnterpriseStore(state => state.staffMembers);
  const users = useEnterpriseStore(state => state.users);

  return useMemo(() => {
    const adminDirector = findStaffByStructureTier(staffMembers, 'admin_director');
    const secretaryGeneral = findBoardSecretaryGeneral(boardMembers);
    const boardChairman = findBoardChairman(boardMembers);

    const adminDirectorSignature = resolveMemberSignature(users, adminDirector);
    const secretaryGeneralSignature = resolveMemberSignature(users, secretaryGeneral);
    const boardChairmanSignature = resolveMemberSignature(users, boardChairman);

    return {
      adminDirectorName: adminDirector?.name ?? null,
      secretaryGeneralName: secretaryGeneral?.name ?? null,
      boardChairmanName: boardChairman?.name ?? null,
      adminDirectorSignature,
      secretaryGeneralSignature,
      boardChairmanSignature
    };
  }, [boardMembers, staffMembers, users]);
}

export function resolvePrintSignatureLabel(source: PersonalSignatureFields | null, fallbackName?: string | null): string {
  const resolved = resolvePersonalSignature(source || undefined);
  if (resolved.type !== 'none') {
    if (resolved.type === 'typed') return resolved.text;
    return fallbackName || resolved.text || '—';
  }
  return fallbackName || '—';
}
