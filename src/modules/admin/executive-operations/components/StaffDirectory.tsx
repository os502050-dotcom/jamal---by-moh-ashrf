import React, { useMemo, useState } from 'react';
import { Search, ShieldCheck, ShieldAlert, UserPlus, Eye, Pencil, Trash2, KeyRound } from 'lucide-react';
import { PERMISSIONS, type StaffMember, type User } from '../../../../types';
import { UsersManagement } from './UsersManagement';

/**
 * Unified "الموظفون" directory.
 *
 * The application keeps two separate records for the same person: a
 * StaffMember (the HR record — position, national id, salary, documents) and
 * a User (the login account — email, role, status, permissions), joined by
 * StaffMember.linkedUserId. They were presented as two unrelated tabs, so the
 * same employee had to be looked up twice and it was never obvious whether a
 * given employee could actually sign in.
 *
 * This view joins them into one row per person, and keeps both directions
 * visible: an employee with no account, and an account with no employee
 * record (the platform administrators, for instance) would otherwise vanish
 * from the screen entirely.
 */

export type DirectoryEntry = {
  key: string;
  staff: StaffMember | null;
  account: User | null;
};

const hasPermission = (user: User | null, permission: string): boolean => {
  if (!user) return false;
  if (user.isSuperAdmin === true) return true;
  if (user.role === 'Admin') return true;
  return Array.isArray(user.permissions) && user.permissions.includes(permission);
};

export function buildDirectory(staffMembers: StaffMember[], users: User[]): DirectoryEntry[] {
  const byUid = new Map(users.map(u => [u.uid, u]));
  const claimed = new Set<string>();

  const fromStaff = staffMembers.map<DirectoryEntry>(staff => {
    const account = staff.linkedUserId ? byUid.get(staff.linkedUserId) ?? null : null;
    if (account) claimed.add(account.uid);
    return { key: `staff:${staff.id}`, staff, account };
  });

  // Accounts nobody claimed still belong in the directory — dropping them
  // would hide every administrator who has no HR record.
  const orphanAccounts = users
    .filter(u => !claimed.has(u.uid))
    .map<DirectoryEntry>(account => ({ key: `user:${account.uid}`, staff: null, account }));

  return [...fromStaff, ...orphanAccounts];
}

const displayName = (entry: DirectoryEntry) =>
  entry.staff?.name || entry.account?.name || entry.account?.email || 'بدون اسم';

const formatSalary = (piasters?: number) =>
  typeof piasters === 'number' ? `${(piasters / 100).toLocaleString('ar-EG')} ج.م` : '—';

export function StaffDirectory({
  staffMembers,
  users,
  currentUser,
  canManage,
  onAddStaff,
  onViewStaff,
  onEditStaff,
  onDeleteStaff
}: Readonly<{
  staffMembers: StaffMember[];
  users: User[];
  currentUser: User | null;
  canManage: boolean;
  onAddStaff: () => void;
  onViewStaff: (staff: StaffMember) => void;
  onEditStaff: (staff: StaffMember) => void;
  onDeleteStaff: (staff: StaffMember) => void;
}>) {
  const [search, setSearch] = useState('');
  const [showAccounts, setShowAccounts] = useState(false);

  // What each viewer may see is decided here, once, rather than scattered
  // through the markup.
  const maySeeSalaries = hasPermission(currentUser, PERMISSIONS.MANAGE_PAYROLL) ||
    hasPermission(currentUser, PERMISSIONS.MANAGE_FINANCE);
  const maySeeAccounts = hasPermission(currentUser, PERMISSIONS.MANAGE_USERS);
  const maySeeIdentifiers = maySeeAccounts || maySeeSalaries;

  const entries = useMemo(() => buildDirectory(staffMembers, users), [staffMembers, users]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return entries;
    return entries.filter(entry =>
      [displayName(entry), entry.staff?.position, entry.account?.email, entry.staff?.phone]
        .filter(Boolean)
        .some(field => String(field).toLowerCase().includes(term))
    );
  }, [entries, search]);

  const withoutAccount = entries.filter(e => e.staff && !e.account).length;
  const withoutStaffRecord = entries.filter(e => !e.staff && e.account).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو الوظيفة أو البريد..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-4 text-xs font-bold text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200"
          />
        </div>
        {canManage && (
          <button
            type="button"
            onClick={onAddStaff}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white hover:bg-emerald-700 shadow-sm"
          >
            <UserPlus className="h-4 w-4" />
            إضافة موظف
          </button>
        )}
        {maySeeAccounts && (
          <button
            type="button"
            onClick={() => setShowAccounts(value => !value)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-black text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            <KeyRound className="h-4 w-4" />
            {showAccounts ? 'إخفاء إدارة الحسابات' : 'إدارة الحسابات والصلاحيات'}
          </button>
        )}
      </div>

      {maySeeAccounts && (withoutAccount > 0 || withoutStaffRecord > 0) && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-bold text-amber-800">
          {withoutAccount > 0 && `${withoutAccount} موظف بلا حساب دخول. `}
          {withoutStaffRecord > 0 && `${withoutStaffRecord} حساب بلا سجل موظف.`}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-150 dark:border-slate-800">
        <table className="w-full min-w-[720px] text-right">
          <thead className="bg-slate-50 dark:bg-slate-900/60 text-[11px] font-black text-slate-500">
            <tr>
              <th className="p-3 px-4">الموظف</th>
              <th className="p-3 px-4">الوظيفة</th>
              {maySeeIdentifiers && <th className="p-3 px-4">التواصل</th>}
              <th className="p-3 px-4">حساب الدخول</th>
              {maySeeSalaries && <th className="p-3 px-4">الراتب</th>}
              {canManage && <th className="p-3 px-4 text-left">إجراءات</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-xs font-bold text-slate-400">
                  لا توجد نتائج مطابقة.
                </td>
              </tr>
            )}
            {visible.map(entry => (
              <tr key={entry.key} className="text-xs font-bold text-slate-700 dark:text-slate-300">
                <td className="p-3 px-4">
                  <div className="font-black text-slate-900 dark:text-slate-100">{displayName(entry)}</div>
                  {!entry.staff && (
                    <span className="text-[10px] font-bold text-slate-400">حساب بلا سجل موظف</span>
                  )}
                </td>
                <td className="p-3 px-4">{entry.staff?.position || '—'}</td>
                {maySeeIdentifiers && (
                  <td className="p-3 px-4">
                    <div>{entry.staff?.phone || '—'}</div>
                    <div className="text-[10px] text-slate-400" dir="ltr">{entry.account?.email || ''}</div>
                  </td>
                )}
                <td className="p-3 px-4">
                  {entry.account ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-700">
                      <ShieldCheck className="h-3 w-3" />
                      {entry.account.role}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-black text-slate-500">
                      <ShieldAlert className="h-3 w-3" />
                      لا يوجد حساب
                    </span>
                  )}
                </td>
                {maySeeSalaries && (
                  <td className="p-3 px-4">{entry.staff ? formatSalary(entry.staff.salaryPiasters) : '—'}</td>
                )}
                {canManage && (
                  <td className="p-3 px-4">
                    <div className="flex items-center justify-end gap-1" dir="ltr">
                      {entry.staff && (
                        <>
                          <button
                            type="button"
                            onClick={() => onViewStaff(entry.staff!)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                            title="عرض الملف"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditStaff(entry.staff!)}
                            className="rounded-lg p-2 text-blue-500 hover:bg-blue-50"
                            title="تعديل بيانات الموظف"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStaff(entry.staff!)}
                            className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                            title="حذف الموظف"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {maySeeAccounts && showAccounts && (
        <div className="rounded-2xl border border-slate-150 p-1 dark:border-slate-800">
          <UsersManagement theme="emerald" users={users} currentUser={currentUser} />
        </div>
      )}
    </div>
  );
}
