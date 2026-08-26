import * as React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { StaffMember } from '../../../../types';
import { formatEgpFromPiasters, readSalaryPiasters } from '../../../../lib/finance/money';
import { PersonAvatar } from '../../../../components/shared/PersonAvatar';

export interface StaffDocumentsTableProps {
  staffMembers: StaffMember[];
  canManage?: boolean;
  onView?: (staff: StaffMember) => void;
  onEdit?: (staff: StaffMember) => void;
  onDelete?: (staff: StaffMember) => void;
}

export function StaffDocumentsTable({
  staffMembers,
  canManage = false,
  onView,
  onEdit,
  onDelete
}: StaffDocumentsTableProps) {
  const colSpan = canManage ? 9 : 8;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden" dir="rtl">
      <table className="w-full text-right text-sm">
        <thead className="bg-slate-50 text-slate-600 text-xs font-black border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 w-10">#</th>
            <th className="px-4 py-3">الموظف</th>
            <th className="px-4 py-3">المسمى</th>
            <th className="px-4 py-3">الأساسي (شهري)</th>
            <th className="px-4 py-3">البدلات</th>
            <th className="px-4 py-3">الصافي</th>
            <th className="px-4 py-3">المستندات</th>
            <th className="px-4 py-3">الحالة</th>
            {canManage && <th className="px-4 py-3">الإجراءات</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {staffMembers.map((staff, index) => {
            const base = readSalaryPiasters(staff);
            const allowances = 0;
            const net = base + allowances;
            return (
              <tr
                key={staff.id}
                className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                onClick={() => onView?.(staff)}
              >
                <td className="px-4 py-3 font-black text-slate-400">{index + 1}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <PersonAvatar name={staff.name} photoUrl={staff.photoUrl} size="sm" />
                    <span className="font-black text-slate-900">{staff.name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-600">{staff.position}</td>
                <td className="px-4 py-3 font-bold">{formatEgpFromPiasters(base)} ج.م</td>
                <td className="px-4 py-3 font-bold">{formatEgpFromPiasters(allowances)} ج.م</td>
                <td className="px-4 py-3 font-black text-emerald-700">{formatEgpFromPiasters(net)} ج.م</td>
                <td className="px-4 py-3">
                  <span className="text-xs font-bold text-slate-500">أرشيف رقمي — {staff.nationalId || '—'}</span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`text-[10px] font-black px-2 py-1 rounded ${staff.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                  >
                    {staff.isActive ? 'نشط' : 'غير نشط'}
                  </span>
                </td>
                {canManage && (
                  <td className="px-4 py-3" onClick={event => event.stopPropagation()}>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit?.(staff)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[10px] font-black text-emerald-800 hover:bg-emerald-100"
                      >
                        <Pencil className="h-3 w-3" />
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete?.(staff)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10px] font-black text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        حذف/إنهاء التعيين
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
          {staffMembers.length === 0 && (
            <tr>
              <td colSpan={colSpan} className="py-10 text-center text-slate-400 font-bold">
                لا يوجد موظفون مسجلون في هذا البرنامج
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
