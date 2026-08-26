import type { BoardDecision, Meeting, MeetingActionItem } from '../../../../types';

export const MEETING_STATUS_LABELS: Record<NonNullable<Meeting['status']>, string> = {
  scheduled: 'مجدول',
  held: 'منعقد',
  minutes_approved: 'تم اعتماد المحضر',
  cancelled: 'ملغي'
};

export const BOARD_DECISION_STATUS_LABELS: Record<BoardDecision['status'], string> = {
  not_started: 'لم يبدأ',
  in_progress: 'تحت التنفيذ',
  completed: 'مكتمل',
  late: 'متأخر',
  cancelled: 'ملغي'
};

export const ACTION_STATUS_LABELS: Record<MeetingActionItem['status'], string> = {
  not_started: 'لم يبدأ',
  in_progress: 'تحت التنفيذ',
  completed: 'مكتمل',
  late: 'متأخر',
  cancelled: 'ملغي'
};
