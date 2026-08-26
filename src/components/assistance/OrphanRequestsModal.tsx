import * as React from 'react';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, X, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AidRequest } from '../../types';
import { logActivity } from '../../firebase';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { formatDate, getRequestTotal } from '../../lib/utils';
import { formatEgpFromPiasters } from '../../lib/finance/money';
import { purgeOrphanAidRequest } from '../../lib/workflow/orphanRequestPurge';

export interface OrphanRequestsModalProps {
  orphanRequests: AidRequest[];
  organizationId: string | null;
  userId: string;
  canDelete: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

export function OrphanRequestsModal({
  orphanRequests,
  organizationId,
  userId,
  canDelete,
  onClose,
  onDeleted
}: OrphanRequestsModalProps) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const rows = useMemo(
    () =>
      orphanRequests.map(request => ({
        request,
        amount: getRequestTotal(request)
      })),
    [orphanRequests]
  );

  const handleDelete = async () => {
    if (!canDelete) {
      toast.error('ليس لديك صلاحية حذف هذه السجلات');
      return;
    }
    const orgId = requireOrganizationId(organizationId);
    setDeleting(true);
    let deleted = 0;
    const failures: Array<{ id: string; reason: string }> = [];

    for (const row of rows) {
      try {
        await purgeOrphanAidRequest(row.request.id, orgId);
        deleted += 1;
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'خطأ غير معروف';
        console.error('Orphan delete failed:', row.request.id, error);
        failures.push({ id: row.request.id, reason });
      }
    }

    if (deleted > 0) {
      await logActivity(
        userId,
        'حذف طلبات يتيمة',
        `تم حذف ${deleted} طلب مساعدة غير مرتبط بمستفيد${failures.length ? ` · فشل ${failures.length}` : ''}`
      );
      toast.success(`تم حذف ${deleted} سجل يتيم`);
      onDeleted?.();
      if (failures.length === 0) onClose();
    }

    if (failures.length > 0) {
      const detail = failures
        .slice(0, 2)
        .map(f => `${f.id.slice(0, 8)}… (${f.reason})`)
        .join(' · ');
      toast.error(
        deleted > 0
          ? `تم حذف ${deleted} · فشل ${failures.length}: ${detail}`
          : `تعذر الحذف: ${detail}`
      );
    } else if (deleted === 0) {
      toast.error('تعذر حذف السجلات اليتيمة. راجع الصلاحيات أو حالة الطلب.');
    }

    setDeleting(false);
    setConfirming(false);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" dir="rtl">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-5xl max-h-[90vh] overflow-hidden rounded-3xl bg-white shadow-2xl flex flex-col"
      >
        <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-amber-950">طلبات غير مرتبطة بمستفيد</h3>
              <p className="text-xs font-bold text-amber-800/80 mt-0.5">
                {rows.length} سجل يتيم — راجع القائمة قبل أي حذف نهائي
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-amber-700 hover:bg-amber-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6">
          <p className="mb-4 text-xs font-bold text-amber-800/90 leading-6">
            يُحذف السجل اليتيم عبر الخادم مباشرة (Admin / delete_aid_requests). الطلبات في حالة «تم الصرف» أو
            «Disbursement» محمية ولا يمكن حذفها.
          </p>
          <table className="w-full text-right text-sm">
            <thead className="bg-slate-50 text-xs font-black text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 w-12">#</th>
                <th className="px-4 py-3">معرّف الطلب</th>
                <th className="px-4 py-3">معرّف المستفيد (مفقود)</th>
                <th className="px-4 py-3">المحور</th>
                <th className="px-4 py-3">الحالة</th>
                <th className="px-4 py-3">التاريخ</th>
                <th className="px-4 py-3">المبلغ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, index) => (
                <tr key={row.request.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3 font-black text-slate-400">{index + 1}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{row.request.id}</td>
                  <td className="px-4 py-3 font-mono text-xs text-red-600">{row.request.beneficiaryId || '—'}</td>
                  <td className="px-4 py-3 text-slate-700">{row.request.aidCategory || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <span
                      className={
                        ['Paid', 'paid', 'Disbursement', 'Archived', 'archived'].includes(row.request.status)
                          ? 'text-red-600 font-black'
                          : ''
                      }
                    >
                      {row.request.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(row.request.createdAt)}</td>
                  <td className="px-4 py-3 font-black text-slate-800">{formatEgpFromPiasters(row.amount)} ج.م</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-100 px-6 py-4 flex flex-wrap gap-2 justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-black text-slate-600 hover:bg-slate-50"
          >
            إغلاق
          </button>
          {confirming ? (
            <>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={deleting}
                className="rounded-xl bg-slate-100 px-5 py-3 text-xs font-black text-slate-700 hover:bg-slate-200 disabled:opacity-50"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting || !canDelete}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-xs font-black text-white hover:bg-red-700 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {deleting ? 'جاري الحذف...' : 'تأكيد الحذف النهائي'}
              </button>
            </>
          ) : (
            canDelete && (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-red-50 px-5 py-3 text-xs font-black text-red-700 ring-1 ring-red-200 hover:bg-red-100"
              >
                <Trash2 className="h-4 w-4" />
                حذف السجلات اليتيمة المؤكدة
              </button>
            )
          )}
        </div>
      </motion.div>
    </div>
  );
}
