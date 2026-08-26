import * as React from 'react';
import { User } from '../../../types';
import { useEnterpriseStore } from '../../store/useEnterpriseStore';
import { BoardMeetingsPanel } from './board/BoardMeetingsPanel';
import { BoardDecisionsPanel } from './board/BoardDecisionsPanel';
import type { CurrentProgramContext } from '../hooks/useCurrentProgram';

export interface BoardMeetingsDecisionsShellProps {
  user: User;
  users: User[];
  programContext: CurrentProgramContext;
  theme?: string;
}

export function BoardMeetingsDecisionsShell({
  user,
  users,
  programContext,
  theme = 'emerald',
}: BoardMeetingsDecisionsShellProps) {
  const meetings = useEnterpriseStore((state) => state.meetings);
  const documents = useEnterpriseStore((state) => state.documents);

  if (!programContext.canAccessBoardGovernance) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center" dir="rtl">
        <p className="font-black text-red-800">لا تملك صلاحية عرض مجلس الإدارة.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8" dir="rtl">
      <section className="space-y-4">
        <div>
          <h4 className="text-sm font-black text-slate-900">محاضر اجتماعات مجلس الإدارة</h4>
          <p className="mt-1 text-xs font-bold text-slate-500">أرشفة واعتماد محاضر الاجتماعات ومحتواها</p>
        </div>
        <BoardMeetingsPanel theme={theme} user={user} variant="minutes" />
      </section>

      <section className="space-y-4 border-t border-slate-200 pt-6">
        <div>
          <h4 className="text-sm font-black text-slate-900">قرارات مجلس الإدارة</h4>
          <p className="mt-1 text-xs font-bold text-slate-500">إدارة القرارات، المسؤوليات، والمتابعة</p>
        </div>
        <BoardDecisionsPanel
          theme={theme}
          user={user}
          users={users}
          meetings={meetings}
          documents={documents}
        />
      </section>
    </div>
  );
}
