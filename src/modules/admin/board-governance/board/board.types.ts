import type { ReactNode } from 'react';
import type { User, Meeting, DocAsset, BoardDecision, BoardMember } from '../../../../types';
import type { BoardSection } from '../../../../config/adminModule';

export type { BoardSection };

export interface BoardThemeProps {
  theme?: string;
}

export interface BoardMeetingsPanelProps extends BoardThemeProps {
  user: User;
  /** `minutes` hides scheduling controls and focuses on meeting minutes. */
  variant?: 'full' | 'minutes';
}

export interface BoardManagementHubProps extends BoardThemeProps {
  user: User;
  users: User[];
  meetings: Meeting[];
  documents: DocAsset[];
  initialSection?: BoardSection;
  onSectionChange?: (section: BoardSection) => void;
}

export interface BoardDecisionsPanelProps extends BoardThemeProps {
  user: User;
  users: User[];
  meetings: Meeting[];
  documents: DocAsset[];
}

export interface BoardFormationProps {
  user: User;
}

export interface MeetingCalendarProps {
  meetings: Meeting[];
}

export interface AddMeetingModalProps {
  onClose: () => void;
  user: User;
  users: User[];
  activeOrgId?: string | null;
  /** `minutes` focuses the form on recording meeting minutes. */
  variant?: 'full' | 'minutes';
}

export interface MeetingDetailsModalProps {
  meeting: Meeting;
  user: User;
  users: User[];
  decisions: BoardDecision[];
  activeOrgId?: string | null;
  initialTab?: MeetingDetailsTab;
  onClose: () => void;
}

export interface BoardDecisionModalProps {
  decision: BoardDecision | null;
  user: User;
  users: User[];
  meetings: Meeting[];
  documents: DocAsset[];
  activeOrgId?: string | null;
  onClose: () => void;
}

export interface BoardMemberModalProps {
  onClose: () => void;
  member: BoardMember | null;
  user: User;
  activeOrgId?: string | null;
  nextOrder: number;
  defaultPosition?: string;
}

export interface InfoRowProps {
  label: string;
  value: ReactNode;
}

export interface BoardNoticeEmailPayload {
  to?: string;
  subject: string;
  title: string;
  body: string;
  programName?: string;
  actionUrl?: string;
  organizationId?: string;
}

export type MeetingDetailsTab = 'agenda' | 'minutes' | 'decisions' | 'actions' | 'attachments';
