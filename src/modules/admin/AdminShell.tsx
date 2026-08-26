import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  StructurePanel,
  buildAdminRoute,
} from '../../config/adminModule';
import { FOUNDATION_LEGAL_NAME_AR } from './config/programsConfig';
import { useCurrentProgram } from './hooks/useCurrentProgram';
import { ProgramSelector } from './components/ProgramSelector';
import { ExecutiveOperationsShell } from './executive-operations/ExecutiveOperationsShell';
import {
  User,
  StaffMember,
  StaffPayment,
  BudgetEntry
} from '../../types';

export interface AdminShellProps {
  theme?: string;
  user: User;
  users: User[];
  staffMembers: StaffMember[];
  staffPayments: StaffPayment[];
  budgetEntries: BudgetEntry[];
}

export function AdminShell({
  user,
  users,
  staffMembers,
  staffPayments,
  budgetEntries
}: AdminShellProps) {
  const navigate = useNavigate();
  const programContext = useCurrentProgram(user);

  const handlePanelChange = React.useCallback(
    (panel: StructurePanel) => {
      navigate(buildAdminRoute('structure', { panel }), { replace: true });
    },
    [navigate]
  );

  return (
    <div className="space-y-4 bg-slate-50/50 min-h-full" dir="rtl">
      <header className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">الإدارة — الهيكل الإداري</p>
        <h1 className="text-lg font-black text-slate-900 mt-1">{FOUNDATION_LEGAL_NAME_AR}</h1>
      </header>

      <ProgramSelector programContext={programContext} />

      <main className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <ExecutiveOperationsShell
          user={user}
          users={users}
          staffMembers={staffMembers}
          staffPayments={staffPayments}
          budgetEntries={budgetEntries}
          programContext={programContext}
          onPanelChange={handlePanelChange}
        />
      </main>
    </div>
  );
}
