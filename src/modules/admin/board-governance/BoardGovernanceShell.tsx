import * as React from 'react';
import { useMemo, useState } from 'react';
import { PlusCircle, Crown, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { User, BoardMember, PERMISSIONS } from '../../../types';
import { useEnterpriseStore } from '../../store/useEnterpriseStore';
import { CurrentProgramContext } from '../hooks/useCurrentProgram';
import { hasPermission } from '../../../lib/rbac/uiPermissions';
import { BoardMemberModal } from './board/BoardMemberModal';
import { useOrganization } from '../../../components/dashboard/OrganizationContext';
import { PersonAvatar } from '../../../components/shared/PersonAvatar';
import { deleteDoc, doc, logActivity, db } from '../../../firebase';
import { requireOrganizationId } from '../../../lib/security/organizationScope';
import { deleteProfilePhoto } from '../../../lib/storage/profilePhotoUpload';
import { BoardMemberDetailSheet } from './components/BoardMemberDetailSheet';

type BoardSlot = 'chairman' | 'vice' | 'secretary' | 'member';

function classifyBoardSlot(position: string): BoardSlot {
  const p = (position || '').trim();
  if (/نائب.*رئيس|رئيس.*نائب/i.test(p)) return 'vice';
  if (/رئيس/i.test(p)) return 'chairman';
  if (/أمين/i.test(p)) return 'secretary';
  return 'member';
}

function BoardPersonCard({
  member,
  slotLabel,
  onOpen
}: {
  member: BoardMember;
  slotLabel: string;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm hover:border-emerald-300 hover:bg-emerald-50/30 hover:shadow-md transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
    >
      <div className="mx-auto mb-3 flex justify-center">
        <PersonAvatar name={member.name} photoUrl={member.photoUrl} size="lg" />
      </div>
      <p className="text-[10px] font-black text-emerald-700 uppercase tracking-widest">{slotLabel}</p>
      <h4 className="mt-1 text-base font-black text-slate-900">{member.name}</h4>
      <p className="mt-1 text-xs font-bold text-slate-500">{member.position}</p>
      <p className="mt-3 text-[10px] font-bold text-emerald-600">اضغط لعرض البيانات الكاملة</p>
    </button>
  );
}

function EmptySlot({ label, onAdd }: { label: string; onAdd?: () => void }) {
  return (
    <button
      type="button"
      onClick={onAdd}
      className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-slate-400 hover:border-emerald-400 hover:text-emerald-700 transition-all"
    >
      <p className="text-xs font-black">{label}</p>
      <p className="text-[10px] font-bold mt-1">— شاغر —</p>
    </button>
  );
}

export interface BoardGovernanceShellProps {
  user: User;
  programContext: CurrentProgramContext;
}

export function BoardGovernanceShell({ user, programContext }: BoardGovernanceShellProps) {
  const { activeOrgId } = useOrganization();
  const storeMembers = useEnterpriseStore(state => state.boardMembers);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BoardMember | null>(null);
  const [viewingMember, setViewingMember] = useState<{ member: BoardMember; slotLabel: string } | null>(null);
  const [addPosition, setAddPosition] = useState('عضو مجلس إدارة');

  const positionForSlot = (slot: BoardSlot): string => {
    const positionMap: Record<BoardSlot, string> = {
      chairman: 'رئيس مجلس الإدارة',
      vice: 'نائب رئيس مجلس الإدارة',
      secretary: 'الأمين العام',
      member: 'عضو مجلس إدارة'
    };
    return positionMap[slot];
  };

  const grouped = useMemo(() => {
    const chairman: BoardMember[] = [];
    const vice: BoardMember[] = [];
    const secretary: BoardMember[] = [];
    const members: BoardMember[] = [];
    for (const m of [...storeMembers].sort((a, b) => a.order - b.order)) {
      const slot = classifyBoardSlot(m.position);
      if (slot === 'chairman') chairman.push(m);
      else if (slot === 'vice') vice.push(m);
      else if (slot === 'secretary') secretary.push(m);
      else members.push(m);
    }
    return { chairman, vice, secretary, members };
  }, [storeMembers]);

  const canManage = hasPermission(user, PERMISSIONS.MANAGE_USERS) || programContext.isSuperAdmin;

  const openAdd = (slot: BoardSlot) => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية تعديل تشكيل مجلس الإدارة');
      return;
    }
    setAddPosition(positionForSlot(slot));
    setEditing(null);
    setModalOpen(true);
  };

  const handleDeleteMember = async (member: BoardMember) => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية حذف أعضاء مجلس الإدارة');
      return;
    }
    if (!window.confirm(`هل أنت متأكد من حذف/إنهاء عضوية "${member.name}"؟`)) return;
    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await deleteDoc(doc(db, 'organizations', organizationId, 'boardMembers', member.id));
      await deleteProfilePhoto(member.photoStoragePath);
      await logActivity(user.uid, 'حذف عضو مجلس إدارة', `تم حذف العضو: ${member.name}`);
      toast.success('تم حذف العضو بنجاح');
      setViewingMember(null);
    } catch (error) {
      console.error(error);
      toast.error('تعذر حذف العضو');
    }
  };

  if (!programContext.canAccessBoardGovernance) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center" dir="rtl">
        <p className="font-black text-red-800">لا تملك صلاحية عرض مجلس الإدارة.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div>
          <h3 className="text-lg font-black text-slate-900">مجلس الإدارة — الهيئة العليا للمؤسسة</h3>
          <p className="text-xs font-bold text-slate-500 mt-1">عرض موحد لجميع البرامج — لا يتأثر بمحدد البرنامج</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openAdd('member')}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-black text-white hover:bg-emerald-800"
          >
            <PlusCircle className="w-4 h-4" /> إضافة عضو
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <p className="text-[10px] font-black text-slate-500 mb-2 flex items-center gap-1">
            <Crown className="w-3 h-3" /> رئيس مجلس الإدارة
          </p>
          {grouped.chairman[0] ? (
            <BoardPersonCard
              member={grouped.chairman[0]}
              slotLabel="رئيس"
              onOpen={() => setViewingMember({ member: grouped.chairman[0], slotLabel: 'رئيس مجلس الإدارة' })}
            />
          ) : (
            <EmptySlot label="رئيس مجلس الإدارة" onAdd={() => openAdd('chairman')} />
          )}
        </div>
        <div>
          <p className="text-[10px] font-black text-slate-500 mb-2">نائب رئيس مجلس الإدارة</p>
          {grouped.vice[0] ? (
            <BoardPersonCard
              member={grouped.vice[0]}
              slotLabel="نائب الرئيس"
              onOpen={() => setViewingMember({ member: grouped.vice[0], slotLabel: 'نائب رئيس مجلس الإدارة' })}
            />
          ) : (
            <EmptySlot label="نائب الرئيس" onAdd={() => openAdd('vice')} />
          )}
        </div>
        <div>
          <p className="text-[10px] font-black text-slate-500 mb-2">الأمين العام</p>
          {grouped.secretary[0] ? (
            <BoardPersonCard
              member={grouped.secretary[0]}
              slotLabel="الأمين العام"
              onOpen={() => setViewingMember({ member: grouped.secretary[0], slotLabel: 'الأمين العام' })}
            />
          ) : (
            <EmptySlot label="الأمين العام" onAdd={() => openAdd('secretary')} />
          )}
        </div>
      </div>

      <div>
        <p className="text-[10px] font-black text-slate-500 mb-3 flex items-center gap-1">
          <UserCheck className="w-3 h-3" /> أعضاء مجلس الإدارة
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {grouped.members.map(m => (
            <BoardPersonCard
              key={m.id}
              member={m}
              slotLabel="عضو"
              onOpen={() => setViewingMember({ member: m, slotLabel: 'عضو مجلس إدارة' })}
            />
          ))}
          {grouped.members.length === 0 && (
            <EmptySlot label="عضو مجلس إدارة" onAdd={() => openAdd('member')} />
          )}
        </div>
      </div>

      {modalOpen && (
        <BoardMemberModal
          user={user}
          member={null}
          activeOrgId={activeOrgId}
          onClose={() => setModalOpen(false)}
          nextOrder={storeMembers.length + 1}
          defaultPosition={addPosition}
        />
      )}
      {editing && (
        <BoardMemberModal
          user={user}
          member={editing}
          activeOrgId={activeOrgId}
          onClose={() => {
            setEditing(null);
            setViewingMember(null);
          }}
          nextOrder={editing.order}
        />
      )}
      {viewingMember && !editing && (
        <BoardMemberDetailSheet
          member={viewingMember.member}
          slotLabel={viewingMember.slotLabel}
          organizationName={programContext.program.displayNameAr}
          canManage={canManage}
          onClose={() => setViewingMember(null)}
          onEdit={member => {
            setViewingMember(null);
            setEditing(member);
          }}
          onDelete={handleDeleteMember}
        />
      )}
    </div>
  );
}
