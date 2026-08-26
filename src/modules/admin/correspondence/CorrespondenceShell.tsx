import * as React from 'react';
import { Mail } from 'lucide-react';
import { User, InternalMessage } from '../../../types';
import { useCurrentProgram } from '../hooks/useCurrentProgram';
import { ProgramSelector } from '../components/ProgramSelector';
import { InternalMessagesWindow } from '../executive-operations/messages/InternalMessagesWindow';

export interface CorrespondenceShellProps {
  theme?: string;
  user: User;
  users: User[];
  internalMessages: InternalMessage[];
}

export function CorrespondenceShell({
  theme = 'emerald',
  user,
  users,
  internalMessages
}: CorrespondenceShellProps) {
  const programContext = useCurrentProgram(user);

  return (
    <div className="space-y-4" dir="rtl">
      {programContext.canSwitchProgram && <ProgramSelector programContext={programContext} />}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
        <p className="text-xs font-black text-slate-800 flex items-center gap-2">
          <Mail className="w-4 h-4" />
          {programContext.isSuperAdmin
            ? 'مراسلات البرامج — استخدم محدد البرنامج أعلاه للتنقل بين الأرشيف'
            : `مراسلات — ${programContext.program.displayNameAr}`}
        </p>
      </div>
      <InternalMessagesWindow
        theme={theme}
        messages={internalMessages}
        users={users}
        currentUser={user}
      />
    </div>
  );
}
