import * as React from 'react';
import { toast } from 'sonner';
import {
  auth, db, collection as firestoreCollection, doc as firestoreDoc, logActivity
} from '../../../firebase';
import { Beneficiary, PERMISSIONS, User } from '../../../types';
import { findPotentialDuplicateBeneficiaries } from '../../../lib/utils';
import { useSync } from '../../../context/SyncContext';
import { GovernmentBeneficiaryForm } from '../../../modules/beneficiaries/components/GovernmentBeneficiaryForm';
import { hasPermission, requireOrganizationId } from './shared';

export function AddBeneficiaryModal({ theme = 'emerald', onClose, user, beneficiaries, isSecret = false, activeOrgId }: { theme?: string, onClose: () => void, user: User, beneficiaries: Beneficiary[], isSecret?: boolean, activeOrgId?: string }) {
  const { queueOperation } = useSync();
  const organizationId = requireOrganizationId(activeOrgId);

  const handleSaveData = async (data: any) => {
    if (!hasPermission(user, PERMISSIONS.EDIT_BENEFICIARIES)) {
      toast.error('ليس لديك صلاحية إضافة المستفيدين');
      return;
    }

    try {
      const normalizedNationalId = String(data.nationalId || '').trim();
      if (/^[0-9]{14}$/.test(normalizedNationalId)) {
        try {
          const token = await auth.currentUser?.getIdToken();
          if (token) {
            const response = await fetch('/api/admin/check-national-id', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
              },
              body: JSON.stringify({ nationalId: normalizedNationalId, organizationId })
            });
            if (response.ok) {
              const result = await response.json();
              if (result.exists === true) {
                toast.error(`هذا الرقم القومي مسجل بالفعل في برنامج: ${result.programName || 'برنامج آخر'}`);
                return;
              }
            } else {
              console.warn('Cross-program national ID check failed:', await response.text());
            }
          }
        } catch (crossOrgError) {
          console.warn('Cross-program national ID check unavailable:', crossOrgError);
        }
      }
      const exactLocalDuplicate = beneficiaries.find(item =>
        String(item.nationalId || '').trim() === normalizedNationalId
      );
      if (exactLocalDuplicate) {
        toast.error(`لا يمكن تسجيل نفس الرقم القومي أكثر من مرة. الحالة المسجلة: ${exactLocalDuplicate.fullName}`);
        return;
      }
      const duplicateMatches = findPotentialDuplicateBeneficiaries({ ...data, nationalId: normalizedNationalId }, beneficiaries);
      if (duplicateMatches.length > 0) {
        const confirmed = window.confirm(`تم العثور على ${duplicateMatches.length} حالة محتملة التكرار. هل تريد المتابعة والحفظ مع تسجيل تجاوز التحذير؟`);
        if (!confirmed) {
          toast.warning('تم إيقاف الحفظ لمراجعة الحالات المحتملة التكرار.');
          return;
        }
        await logActivity(user.uid, 'تجاوز تحذير تكرار مستفيد', `تم تجاوز تحذير تكرار عند إضافة: ${data.fullName}. أقرب تطابق: ${duplicateMatches[0].beneficiary.fullName}`);
      }

      const id = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'beneficiaries')).id;
      const code = `BEN-${Math.floor(1000 + Math.random() * 9000)}`;
      const applicationDate = data.applicationDate || data.submitDate || new Date().toISOString().split('T')[0];
      const selectedOperationalYear = Number(localStorage.getItem('wama_runtime_selected_year'));
      const operationYear = selectedOperationalYear || new Date(applicationDate).getFullYear() || new Date().getFullYear();
      const normalizedData = {
        ...data,
        nationalId: normalizedNationalId,
        address: data.address || [data.province, data.center, data.village].filter(Boolean).join(' - '),
        city: data.city || data.center || '',
        neighborhood: data.neighborhood || data.village || '',
        familyMembers: Number(data.familyMembers ?? data.familySize ?? 1) || 1,
        notes: data.notes || data.caseDescription || '',
        referredBy: data.referredBy || data.broker || '',
        applicationDate,
        year: operationYear,
        registeredBy: data.registeredBy || user.name || 'غير معروف',
        qualification: data.qualification || '',
        incomeSource: data.incomeSource || '',
        totalFamilyIncome: Number(data.totalFamilyIncome || 0),
        debts: Number(data.debts || 0),
        healthStatus: data.healthStatus || '',
        housingType: data.housingType || '',
        rentValue: Number(data.rentValue || 0),
        roomsCount: Number(data.roomsCount || 0),
        housingCondition: data.housingCondition || '',
        hasElectricity: Boolean(data.hasElectricity),
        hasWater: Boolean(data.hasWater),
        hasSewage: Boolean(data.hasSewage),
        needsRestoration: Boolean(data.needsRestoration),
        attachments: Array.isArray(data.attachments) ? data.attachments : []
      };

      const beneficiaryPayload = {
        ...normalizedData,
        id,
        isSecret,
        beneficiaryCode: code,
        createdBy: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
        updatedByName: user.name,
        organizationId,
        status: 'جديد'
      };

      await queueOperation('CREATE_BENEFICIARY', id, beneficiaryPayload);
      logActivity(user.uid, 'إضافة مستفيد', `تم إضافة المستفيد المؤسسي: ${normalizedData.fullName}`).catch(console.error);
      toast.success('تم تسجيل استمارة المستفيد ونقلها لقنوات المزامنة والربط الميداني!');
      onClose();
    } catch (err: any) {
      toast.error(`خطأ أثناء الحفظ المؤسسي: ${err.message}`);
      throw err;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto" dir="rtl">
      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] w-full max-w-5xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-850">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              مستفيد جديد
            </h2>
            <p className="text-[10px] text-slate-400 mt-1">تعبئة بيانات المستفيد والتقرير الاجتماعي والمستندات الثبوتية</p>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center font-bold text-slate-600 dark:text-slate-350 cursor-pointer active:scale-95 transition-all"
          >
            ✕
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <GovernmentBeneficiaryForm 
            user={user} 
            activeOrgId={organizationId}
            onSave={handleSaveData} 
            onCancel={onClose} 
          />
        </div>
      </div>
    </div>
  );
}
