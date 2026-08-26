import * as React from 'react';
import { useState } from 'react';
import { ArrowRight, FolderOpen, ListChecks, Users2, Video } from 'lucide-react';
import { useEnterpriseStore } from '../../../store/useEnterpriseStore';
import { DocumentsManager } from '../../../documents/DocumentsManager';
import type { BoardManagementHubProps, BoardSection } from './board.types';
import { BoardFormation } from './BoardFormation';
import { BoardMeetingsPanel } from './BoardMeetingsPanel';
import { BoardDecisionsPanel } from './BoardDecisionsPanel';

export function BoardManagementHub({
  user,
  users,
  meetings,
  documents,
  theme = 'emerald',
  initialSection = 'home',
  onSectionChange
}: BoardManagementHubProps) {

  const [section, setSection] = useState<BoardSection>(initialSection);

  React.useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const navigateSection = (next: BoardSection) => {
    setSection(next);
    onSectionChange?.(next);
  };
  const decisions = useEnterpriseStore(state => state.boardDecisions);
  const boardMembers = useEnterpriseStore(state => state.boardMembers);
  const boardDocuments = documents.filter(docAsset => docAsset.linkedDecisionId || docAsset.linkedMeetingId || String((docAsset as any).type || '').includes('board') || String(docAsset.documentType || '').includes('قرار'));

  if (section !== 'home') {
    return (
      <div className="space-y-5">
        <button onClick={() => navigateSection('home')} className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-xs font-black text-white">
          <ArrowRight className="w-4 h-4" />
          العودة لبطاقات مجلس الإدارة
        </button>
        {section === 'members' && <BoardFormation user={user} />}
        {section === 'meetings' && (
          <div className="space-y-5">
            <div className="rounded-3xl border border-blue-100 bg-blue-50 p-5 text-blue-900">
              <h3 className="text-sm font-black">اجتماعات ومحاضر مجلس الإدارة</h3>
              <p className="mt-1 text-xs font-bold leading-6">جدولة الاجتماعات، المحاضر، وروابط الانضمام. الاجتماعات المرئية/المسموعة تعتمد على رابط خارجي محفوظ في الاجتماع، ولا يوجد WebRTC داخلي مفعّل حالياً.</p>
            </div>
            <BoardMeetingsPanel theme={theme} user={user} />
          </div>
        )}
        {section === 'decisions' && <BoardDecisionsPanel user={user} users={users} meetings={meetings} documents={documents} theme={theme} />}
        {section === 'documents' && (
          <DocumentsManager type="board-documents" user={user} documents={boardDocuments} />
        )}
      </div>
    );
  }

  const cards = [
    { id: 'members' as const, title: 'أعضاء مجلس الإدارة', description: 'تشكيل المجلس كشجرة تنظيمية وملفات الأعضاء.', icon: <Users2 className="w-7 h-7" />, count: boardMembers.length },
    { id: 'meetings' as const, title: 'اجتماعات ومحاضر مجلس الإدارة', description: 'جدولة الاجتماعات، روابط الانضمام، ومحاضر الاجتماعات.', icon: <Video className="w-7 h-7" />, count: meetings.length },
    { id: 'decisions' as const, title: 'قرارات مجلس الإدارة', description: 'إدارة القرارات، المسؤوليات، والمتابعة وتأكيد العلم.', icon: <ListChecks className="w-7 h-7" />, count: decisions.length },
    { id: 'documents' as const, title: 'وثائق المجلس', description: 'الوثائق المرتبطة بالاجتماعات والقرارات.', icon: <FolderOpen className="w-7 h-7" />, count: boardDocuments.length }
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-[2rem] border border-slate-100 bg-white p-7 shadow-sm">
        <h2 className="text-2xl font-black text-slate-900">مجلس الإدارة</h2>
        <p className="mt-2 text-sm font-bold text-slate-500">بوابة موحدة لإدارة أعضاء المجلس، الاجتماعات، المحاضر، والقرارات.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {cards.map(card => (
          <button key={card.id} onClick={() => navigateSection(card.id)} className="rounded-[2rem] border border-slate-100 bg-white p-6 text-right shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg">
            <div className="mb-5 flex items-center justify-between">
              <div className="rounded-2xl bg-emerald-50 p-3 text-emerald-700">{card.icon}</div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-500">{card.count}</span>
            </div>
            <h3 className="text-lg font-black text-slate-900">{card.title}</h3>
            <p className="mt-2 text-xs font-bold leading-6 text-slate-500">{card.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

