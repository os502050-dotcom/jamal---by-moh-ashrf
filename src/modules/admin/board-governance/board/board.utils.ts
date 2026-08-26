import { auth } from '../../../../firebase';
import type { BoardMember } from '../../../../types';
import type { BoardNoticeEmailPayload } from './board.types';

export type BoardSlot = 'chairman' | 'vice' | 'secretary' | 'member';

export function classifyBoardSlot(position: string): BoardSlot {
  const p = (position || '').trim();
  if (/نائب.*رئيس|رئيس.*نائب/i.test(p)) return 'vice';
  if (/رئيس/i.test(p)) return 'chairman';
  if (/أمين/i.test(p)) return 'secretary';
  return 'member';
}

export function findBoardMemberBySlot(members: BoardMember[], slot: BoardSlot): BoardMember | null {
  return (
    [...members]
      .filter(member => classifyBoardSlot(member.position) === slot)
      .sort((a, b) => a.order - b.order)[0] ?? null
  );
}

export function findBoardSecretaryGeneral(members: BoardMember[]): BoardMember | null {
  return findBoardMemberBySlot(members, 'secretary');
}

export function findBoardChairman(members: BoardMember[]): BoardMember | null {
  return findBoardMemberBySlot(members, 'chairman');
}

export const getDaysUntil = (dateInput?: string) => {
  if (!dateInput) return null;
  const due = new Date(`${dateInput}T23:59:59`);
  if (isNaN(due.getTime())) return null;
  return Math.ceil((due.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
};

export async function sendBoardNoticeEmail(payload: BoardNoticeEmailPayload) {
  if (!payload.to) return { sent: false, skipped: true };
  const token = await auth.currentUser?.getIdToken();
  if (!token) return { sent: false, skipped: true };
  const response = await fetch('/api/admin/send-board-notice-email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response.json();
}
