import * as React from 'react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { UserRole } from '../../../constants/roles';
import { User, StaffMember, StaffPayment, BudgetEntry, PERMISSIONS } from '../../../types';
import { CurrentProgramContext } from '../hooks/useCurrentProgram';
import { StructurePanel, parseStructurePanel } from '../../../config/adminModule';
import { cn } from '../../../lib/utils';
import { PayrollBudgetPanel } from './components/PayrollBudgetPanel';
import { JobDescriptionPanel } from './components/JobDescriptionPanel';
import { useLocation } from 'react-router-dom';
import { normalizeOrganizationId } from '../config/programsConfig';
import { PersonAvatar } from '../../../components/shared/PersonAvatar';
import { hasPermission } from '../../../lib/rbac/uiPermissions';
import { AddStaffModal, EditStaffModal } from '../../../components/modals/StaffModals';
import { terminateStaffMember } from '../../../lib/admin/staffLifecycle';
import {
  filterStaffByStructureTier,
  getStaffTierLabel,
  getVacantTierLabel,
  STAFF_TIER_SPECS,
  StaffStructureTier
} from './staffStructureTiers';

const STRUCTURE_PANELS: Array<{ id: StructurePanel; label: string; requiresManage?: boolean }> = [
  { id: 'payroll', label: 'المستحقات' },
  { id: 'jobdesc', label: 'بطاقة الوصف الوظيفي' },
  // "الموظفون" replaces the old staff/users pair: they described the same
  // people from two sides (HR record vs login account) and forced anyone to
  // look each person up twice.
  { id: 'staff', label: 'الموظفون' }
];

import { StaffMemberDetailSheet } from './components/StaffMemberDetailSheet';
import { StaffDirectory } from './components/StaffDirectory';

function TierCard({
  title,
  staff,
  onSelectStaff
}: {
  title: string;
  staff: StaffMember[];
  onSelectStaff: (member: StaffMember, tierLabel: string) => void;
}) {
  const vacantLabel = getVacantTierLabel();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[10px] font-black text-slate-500 mb-3">{title}</p>
      {staff.length === 0 ? (
        <p className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
          {vacantLabel}
        </p>
      ) : (
        <div className="space-y-2">
          {staff.map(member => (
            <button
              key={member.id}
              type="button"
              onClick={() => onSelectStaff(member, title)}
              className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-right transition-all hover:bg-emerald-50 hover:ring-1 hover:ring-emerald-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <div className="flex items-center gap-2 min-w-0">
                <PersonAvatar name={member.name} photoUrl={member.photoUrl} size="sm" />
                <span className="text-sm font-black text-slate-900 truncate">{member.name}</span>
              </div>
              <span className="text-[10px] font-bold text-slate-500 shrink-0 max-w-[40%] truncate">
                {member.position}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export interface ExecutiveOperationsShellProps {
  user: User;
  users: User[];
  staffMembers: StaffMember[];
  staffPayments: StaffPayment[];
  budgetEntries: BudgetEntry[];
  programContext: CurrentProgramContext;
  onPanelChange?: (panel: StructurePanel) => void;
}

export function ExecutiveOperationsShell({
  user,
  users,
  staffMembers,
  staffPayments,
  budgetEntries,
  programContext,
  onPanelChange
}: ExecutiveOperationsShellProps) {
  const location = useLocation();
  const panel = parseStructurePanel(new URLSearchParams(location.search).get('panel'));
  const [selectedRole, setSelectedRole] = useState<string>(UserRole.ExecutiveDirector);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [viewingStaff, setViewingStaff] = useState<{ staff: StaffMember; tierLabel: string } | null>(null);

  const canManage = hasPermission(user, PERMISSIONS.MANAGE_USERS) || programContext.isSuperAdmin;

  const scopedUsers = useMemo(() => {
    const orgId = programContext.organizationId;
    if (!orgId) return users;
    const canonical = normalizeOrganizationId(orgId);
    return users.filter(u => normalizeOrganizationId(u.organizationId) === canonical);
  }, [users, programContext.organizationId]);

  const scopedStaff = staffMembers;

  const scopedPayments = useMemo(() => {
    const staffIds = new Set(scopedStaff.map(s => s.id));
    return staffPayments.filter(p => staffIds.has(p.staffId));
  }, [staffPayments, scopedStaff]);

  const tiers = useMemo(() => {
    return STAFF_TIER_SPECS.map(tier => ({
      ...tier,
      staff: filterStaffByStructureTier(scopedStaff, tier.key as StaffStructureTier)
    }));
  }, [scopedStaff]);

  const handleDeleteStaff = async (staff: StaffMember) => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية حذف الموظفين');
      return;
    }
    const orgId = programContext.organizationId;
    if (!orgId) {
      toast.error('تعذر تحديد البرنامج النشط');
      return;
    }
    if (!window.confirm(`هل أنت متأكد من حذف/إنهاء تعيين "${staff.name}"؟\nسيتم حذف المدفوعات وقيود الميزانية المرتبطة.`)) {
      return;
    }
    try {
      const result = await terminateStaffMember({ organizationId: orgId, staff, user });
      toast.success(
        `تم إنهاء التعيين (${result.removedPayments} مدفوعات، ${result.removedBudgetEntries} قيود ميزانية)`
      );
      setViewingStaff(null);
    } catch (error) {
      console.error(error);
      toast.error('تعذر حذف الموظف');
    }
  };

  if (!programContext.canAccessExecutiveOperations) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-8 text-center" dir="rtl">
        <p className="font-black text-amber-900">الهيكل الإداري مقيد بالبرنامج المصرّح لك: {programContext.program.displayNameAr}</p>
        <p className="text-xs font-bold text-amber-800/70 mt-2">لا يمكنك الاطلاع على هياكل البرامج الأخرى.</p>
      </div>
    );
  }

  const setPanelAndNotify = (next: StructurePanel) => {
    onPanelChange?.(next);
  };

  return (
    <div className="space-y-5" dir="rtl">
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <p className="text-xs font-black text-slate-700">
          الهيكل الإداري — <span className="text-emerald-700">{programContext.program.displayNameAr}</span>
        </p>
        <p className="text-[10px] font-bold text-slate-500 mt-1">جميع البيانات أدناه معزولة عن البرامج الأخرى</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {tiers.map(tier => (
          <TierCard
            key={tier.key}
            title={tier.label}
            staff={tier.staff}
            onSelectStaff={(member, tierLabel) => setViewingStaff({ staff: member, tierLabel })}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-1">
        {STRUCTURE_PANELS.filter(p => !p.requiresManage || canManage).map(p => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPanelAndNotify(p.id)}
            className={cn(
              'px-4 py-2 text-xs font-black rounded-t-lg border border-b-0 transition-colors',
              panel === p.id
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-slate-100 border-transparent text-slate-500 hover:text-slate-800'
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 min-h-[200px]">
        {panel === 'payroll' && (
          <PayrollBudgetPanel
            programContext={programContext}
            staffMembers={scopedStaff}
            staffPayments={scopedPayments}
            budgetEntries={budgetEntries}
          />
        )}
        {panel === 'jobdesc' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                UserRole.ExecutiveDirector,
                UserRole.AdministrativeDirector,
                UserRole.FinancialDirector,
                UserRole.DataEntry,
                UserRole.FieldResearcher
              ].map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRole(r)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-[10px] font-black',
                    selectedRole === r ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
            <JobDescriptionPanel programContext={programContext} users={scopedUsers} role={selectedRole} />
          </div>
        )}
        {panel === 'staff' && (
          <StaffDirectory
            staffMembers={scopedStaff}
            users={scopedUsers}
            currentUser={user}
            canManage={canManage}
            onAddStaff={() => setShowAddStaff(true)}
            onViewStaff={staff =>
              setViewingStaff({ staff, tierLabel: getStaffTierLabel(staff.position) })
            }
            onEditStaff={staff => setEditingStaff(staff)}
            onDeleteStaff={handleDeleteStaff}
          />
        )}
      </div>

      {showAddStaff && <AddStaffModal user={user} onClose={() => setShowAddStaff(false)} />}
      {editingStaff && (
        <EditStaffModal
          staff={editingStaff}
          user={user}
          onClose={() => {
            setEditingStaff(null);
            setViewingStaff(null);
          }}
        />
      )}
      {viewingStaff && !editingStaff && (
        <StaffMemberDetailSheet
          staff={viewingStaff.staff}
          tierLabel={viewingStaff.tierLabel}
          organizationName={programContext.program.displayNameAr}
          canManage={canManage}
          onClose={() => setViewingStaff(null)}
          onEdit={staff => {
            setViewingStaff(null);
            setEditingStaff(staff);
          }}
          onDelete={handleDeleteStaff}
        />
      )}
    </div>
  );
}
