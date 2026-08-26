import * as React from 'react';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { X, FileText } from 'lucide-react';
import { AidRequest, Beneficiary } from '../../types';
import { formatEgpFromPiasters } from '../../lib/finance/money';
import { getRequestOutstandingAmount } from '../../lib/dashboard/kpiMetrics';
import { formatDate } from '../../lib/utils';

export interface ApprovedPendingModalProps {
  requests: AidRequest[];
  beneficiaries: Beneficiary[];
  onClose: () => void;
}

export function ApprovedPendingModal({ requests, beneficiaries, onClose }: ApprovedPendingModalProps) {
  const rows = useMemo(
    () =>
      requests.map(request => {
        const beneficiary = beneficiaries.find(b => b.id === request.beneficiaryId);
        return {
          request,
          beneficiaryName: beneficiary?.fullName || '—',
          amount: getRequestOutstandingAmount(request)
        };
      }),
    [requests, beneficiaries]
  );

  const total = rows.reduce((sum, row) => sum + row.amount, 0);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" dir="rtl">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-3xl bg-white shadow-2xl flex flex-col"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900">طلبات معلقة — تفاصيل المبالغ المحجوزة</h3>
              <p className="text-xs font-bold text-slate-500 mt-0.5">
                {rows.length} طلب · إجمالي {formatEgpFromPiasters(total)} ج.م
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6">
          {rows.length === 0 ? (
            <p className="text-center text-sm font-bold text-slate-400 py-12">لا توجد طلبات معلقة في مسار المعالجة</p>
          ) : (
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs font-black text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 w-12">#</th>
                  <th className="px-4 py-3">المستفيد</th>
                  <th className="px-4 py-3">المحور</th>
                  <th className="px-4 py-3">التاريخ</th>
                  <th className="px-4 py-3">المبلغ المستحق</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, index) => (
                  <tr key={row.request.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-black text-slate-400">{index + 1}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{row.beneficiaryName}</td>
                    <td className="px-4 py-3 text-slate-600">{row.request.aidCategory || '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(row.request.createdAt)}</td>
                    <td className="px-4 py-3 font-black text-emerald-700">{formatEgpFromPiasters(row.amount)} ج.م</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-emerald-50 font-black">
                  <td colSpan={4} className="px-4 py-3 text-slate-800">الإجمالي</td>
                  <td className="px-4 py-3 text-emerald-800">{formatEgpFromPiasters(total)} ج.م</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        <div className="border-t border-slate-100 px-6 py-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-6 py-3 text-xs font-black text-white hover:bg-slate-800"
          >
            إغلاق
          </button>
        </div>
      </motion.div>
    </div>
  );
}
