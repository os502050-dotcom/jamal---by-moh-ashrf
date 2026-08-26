import * as React from 'react';
import { useState, useMemo } from 'react';
import { toast } from 'sonner';
import { Edit2, PlusCircle, Trash2, Users2 } from 'lucide-react';
import {
  db,
  doc as firestoreDoc,
  deleteDoc,
  logActivity
} from '../../../../firebase';
import { BoardMember, PERMISSIONS } from '../../../../types';
import { useOrganization } from '../../../../components/dashboard/OrganizationContext';
import { useEnterpriseStore } from '../../../store/useEnterpriseStore';
import { requireOrganizationId } from '../../../../lib/security/organizationScope';
import { hasPermission } from '../../../../lib/rbac/uiPermissions';
import type { BoardFormationProps } from './board.types';
import { InfoRow } from './InfoRow';
import { BoardMemberModal } from './BoardMemberModal';

export function BoardFormation({ user }: BoardFormationProps) {

  const { activeOrgId } = useOrganization();
  const storeMembers = useEnterpriseStore(state => state.boardMembers);
  const members = useMemo(() => {
    return [...storeMembers].sort((a, b) => a.order - b.order);
  }, [storeMembers]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingMember, setEditingMember] = useState<BoardMember | null>(null);
  const [viewingMember, setViewingMember] = useState<BoardMember | null>(null);

  const handleDelete = async (id: string) => {
    if (!hasPermission(user, PERMISSIONS.MANAGE_USERS)) {
      toast.error('ليس لديك صلاحية إدارة تشكيل مجلس الإدارة');
      return;
    }

    if (confirm('هل أنت متأكد من حذف هذا العضو؟')) {
      const organizationId = requireOrganizationId(activeOrgId);
      await deleteDoc(firestoreDoc(db, 'organizations', organizationId, 'boardMembers', id));
      await logActivity(user.uid, 'حذف عضو مجلس إدارة', 'تم حذف عضو من تشكيل مجلس الإدارة');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <h4 className="text-xl font-bold text-slate-800">قائمة أعضاء مجلس الإدارة</h4>
        {user.role === 'Admin' && (
          <button 
            onClick={() => { setEditingMember(null); setShowAdd(true); }}
            className="flex items-center gap-2 bg-emerald-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
          >
            <PlusCircle className="w-5 h-5" />
            إضافة عضو
          </button>
        )}
      </div>

      <div className="rounded-[2rem] border border-slate-100 bg-white p-6 shadow-sm">
        <div className="flex flex-col items-center gap-4">
          {members.map((member, index) => (
            <div key={member.id} className="flex w-full max-w-3xl flex-col items-center">
              {index > 0 && <div className="h-7 w-px bg-emerald-200" />}
              <button
                type="button"
                onClick={() => setViewingMember(member)}
                className="w-full rounded-3xl border border-slate-100 bg-slate-50 p-5 text-center transition-all hover:border-emerald-200 hover:bg-white hover:shadow-md"
              >
                <div className="mx-auto mb-3 h-16 w-16 overflow-hidden rounded-2xl bg-emerald-100">
                  {(member as any).photoUrl ? (
                    <img src={(member as any).photoUrl} alt={member.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-emerald-700"><Users2 className="h-8 w-8" /></div>
                  )}
                </div>
                <h5 className="text-lg font-black text-slate-900">{member.name}</h5>
                <p className="mt-1 text-xs font-black text-emerald-700">{member.position}</p>
              </button>
            </div>
          ))}
          {members.length === 0 && (
            <div className="w-full py-16 text-center text-slate-400">
              <Users2 className="w-16 h-12 mx-auto mb-4 opacity-20" />
              <p className="font-bold text-xl">لا يوجد أعضاء مسجلين حالياً</p>
              <p className="text-sm font-medium mt-1">ابدأ بإضافة أعضاء مجلس الإدارة الجدد</p>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {members.map((member) => (
          <div key={member.id} className="bg-slate-50 p-8 rounded-3xl border border-slate-200 relative group transition-all hover:bg-white hover:shadow-xl hover:shadow-slate-200/50">
            {user.role === 'Admin' && (
              <div className="absolute top-4 left-4 flex gap-2">
                <button 
                  onClick={() => { setEditingMember(member); setShowAdd(true); }}
                  className="p-2 bg-blue-50 text-blue-600 rounded-xl shadow-sm hover:bg-blue-600 hover:text-white border border-blue-100 transition-all"
                  title="تعديل"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button 
                  onClick={() => handleDelete(member.id)}
                  className="p-2 bg-red-50 text-red-600 rounded-xl shadow-sm hover:bg-red-600 hover:text-white border border-red-100 transition-all"
                  title="حذف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
            <div className="flex flex-col items-center text-center">
              <div className="w-20 h-20 bg-emerald-100 rounded-[30px] flex items-center justify-center text-emerald-600 mb-5 transform transition-transform group-hover:rotate-6">
                <Users2 className="w-10 h-10" />
              </div>
              <h5 className="font-bold text-slate-900 text-xl mb-1">{member.name}</h5>
              <p className="text-emerald-600 font-bold text-sm tracking-tight bg-emerald-50 px-3 py-1 rounded-full">{member.position}</p>
            </div>
          </div>
        ))}
        {members.length === 0 && (
          <div className="col-span-full py-20 text-center text-slate-400 bg-slate-50 rounded-[40px] border-2 border-dashed border-slate-200">
            <Users2 className="w-16 h-12 mx-auto mb-4 opacity-20" />
            <p className="font-bold text-xl">لا يوجد أعضاء مسجلين حالياً</p>
            <p className="text-sm font-medium mt-1">ابدأ بإضافة أعضاء مجلس الإدارة الجدد</p>
          </div>
        )}
      </div>

      {showAdd && (
        <BoardMemberModal 
          onClose={() => setShowAdd(false)} 
          member={editingMember} 
          user={user} 
          activeOrgId={activeOrgId}
          nextOrder={members.length > 0 ? Math.max(...members.map(m => m.order)) + 1 : 1}
        />
      )}
      {viewingMember && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 p-4" onClick={() => setViewingMember(null)}>
          <div className="w-full max-w-xl rounded-3xl bg-white p-7 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center gap-4">
              <div className="h-20 w-20 overflow-hidden rounded-3xl bg-emerald-100">
                {(viewingMember as any).photoUrl ? <img src={(viewingMember as any).photoUrl} alt={viewingMember.name} className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center text-emerald-700"><Users2 className="h-10 w-10" /></div>}
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900">{viewingMember.name}</h3>
                <p className="text-sm font-black text-emerald-700">{viewingMember.position}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 text-sm">
              <InfoRow label="السيرة المختصرة" value={viewingMember.bio || 'لا توجد سيرة مسجلة'} />
              <InfoRow label="تاريخ الانضمام" value={viewingMember.joinedAt || 'غير محدد'} />
              <InfoRow label="اللجان" value={viewingMember.committees?.join('، ') || 'غير محدد'} />
              <InfoRow label="التواصل" value={viewingMember.contact || 'غير محدد'} />
              <InfoRow label="حالة العضوية" value={viewingMember.membershipStatus || 'active'} />
            </div>
            <button onClick={() => setViewingMember(null)} className="mt-5 w-full rounded-2xl bg-slate-900 py-4 font-black text-white">إغلاق</button>
          </div>
        </div>
      )}
    </div>
  );
}
