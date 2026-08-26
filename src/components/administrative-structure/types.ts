import type React from 'react';

export interface PositionDetail {
  id: string;
  title: string;
  count: string;
  tier: string;
  reportingTo: string;
  supervising: string;
  icon: React.ReactNode;
  bgGrad: string;
  borderColor: string;
  textColor: string;
  description: string;
  coreDuties: string[];
  systemPrivileges: string[];
  advice: string;
}

export interface StaffMember {
  id: string;
  title: string;
  desc: string;
  name: string;
  reward: string;
}

export interface ThemeStyles {
  primary: string;
  primaryBg: string;
  accent: string;
  badge: string;
  glow: string;
  cardHover: string;
  buttonActive: string;
  buttonInactive: string;
  tableHeader: string;
  lineColor: string;
}

export interface WorkflowStep {
  title: string;
  actor: string;
  desc: string;
  delay: string;
  status: string;
  color: string;
}

export type PositionMap = Record<string, PositionDetail>;
