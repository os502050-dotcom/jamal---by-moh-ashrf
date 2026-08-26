import * as React from 'react';
import { useState, useMemo } from 'react';
import { Plus, Edit2, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  db,
  doc as firestoreDoc,
  collection as firestoreCollection,
  setDoc,
  updateDoc,
  deleteDoc,
  logActivity
} from '../../firebase';
import { User, AID_CATEGORIES, EligibilityCriterion, PERMISSIONS } from '../../types';
import { useOrganization } from '../dashboard/OrganizationContext';
import { useEnterpriseStore } from '../../modules/store/useEnterpriseStore';
import { hasPermission } from '../../lib/rbac/uiPermissions';
import { requireOrganizationId } from '../../lib/security/organizationScope';
import { getMappedAxis } from '../../lib/utils';

export function EligibilityManager({ user }: { user: User }) {
  const { activeOrgId } = useOrganization();
  const stateCriteria = useEnterpriseStore(state => state.eligibilityCriteria);
  const criteria = useMemo(() => {
    return [...stateCriteria].sort((a,b) => a.order - b.order);
  }, [stateCriteria]);
  const [showAddCriterion, setShowAddCriterion] = useState<{axisId: string, editingCriterion?: EligibilityCriterion} | null>(null);
  const handleDeleteCriterion = async (id: string) => {
    if (!hasPermission(user, PERMISSIONS.MANAGE_USERS)) {
      toast.error('ليس لديك صلاحية إدارة معايير الاستحقاق');
      return;
    }
    if (confirm('هل أنت متأكد من حذف هذا الشرط؟')) {
      const organizationId = requireOrganizationId(activeOrgId);
      await deleteDoc(firestoreDoc(db, 'organizations', organizationId, 'eligibilityCriteria', id));
      await logActivity(user.uid, 'حذف شرط استحقاق', 'تم حذف أحد معايير الاستحقاق');
    }
  };
  return (
    <div className="space-y-10">
      <div className="flex justify-between items-center mb-6">
        <h4 className="text-xl font-bold text-slate-800">قواعد ومعايير الاستحقاق</h4>
        <p className="text-sm text-slate-500 font-bold">يتم تحديث هذه القواعد دورياً بناءً على سياسات المنصة</p>
      </div>
      <div className="space-y-12">
        {AID_CATEGORIES.map((axis, index) => (
          <motion.div 
            key={axis}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-slate-50/50 rounded-[40px] p-8 border border-slate-100 relative group"
          >
            <div className="flex justify-between items-center mb-8">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-md">
                  <span className="font-black text-sm">{index + 1}</span>
                </div>
                <h5 className="text-2xl font-black text-slate-900">{axis}</h5>
              </div>
              {user.role === 'Admin' && (
                <button 
                  onClick={() => setShowAddCriterion({ axisId: axis })}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 font-bold text-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة شرط</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {criteria.filter(c => getMappedAxis(c.axisId) === getMappedAxis(axis)).map(criterion => (
                <div key={criterion.id} className="bg-white p-5 rounded-2xl border border-slate-200 flex justify-between items-start group/item">
                  <p className="font-bold text-slate-700 pr-4 leading-relaxed">{criterion.text}</p>
                  {user.role === 'Admin' && (
                    <div className="flex gap-1">
                      <button 
                        onClick={() => setShowAddCriterion({ axisId: axis, editingCriterion: criterion })}
                        className="p-2 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded-xl transition-all shadow-sm border border-blue-100"
                        title="تعديل"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteCriterion(criterion.id)}
                        className="p-2 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white rounded-xl transition-all shadow-sm border border-red-100"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {criteria.filter(c => getMappedAxis(c.axisId) === getMappedAxis(axis)).length === 0 && (
                <p className="col-span-full text-slate-400 font-medium text-center py-6 bg-white/50 rounded-2xl border border-dashed border-slate-200">
                  لا توجد قواعد مضافة لهذا البرنامج بعد
                </p>
              )}
            </div>
          </motion.div>
        ))}
      </div>
      {showAddCriterion && (
        <CriterionModal 
          axisId={showAddCriterion.axisId}
          editingCriterion={showAddCriterion.editingCriterion}
          onClose={() => setShowAddCriterion(null)} 
          user={user} 
          activeOrgId={activeOrgId}
          nextOrder={showAddCriterion.editingCriterion ? showAddCriterion.editingCriterion.order : (criteria.filter(c => getMappedAxis(c.axisId) === getMappedAxis(showAddCriterion.axisId)).length > 0 ? Math.max(...criteria.filter(c => getMappedAxis(c.axisId) === getMappedAxis(showAddCriterion.axisId)).map(c => c.order)) + 1 : 1)}
        />
      )}
    </div>
  );
}
function CriterionModal({ axisId, editingCriterion, onClose, user, activeOrgId, nextOrder }: { axisId: string, editingCriterion?: EligibilityCriterion, onClose: () => void, user: User, activeOrgId?: string | null, nextOrder: number }) {
  const [text, setText] = useState(editingCriterion?.text || '');
  const [order, setOrder] = useState(editingCriterion?.order || nextOrder);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPermission(user, PERMISSIONS.MANAGE_USERS)) {
      toast.error('ليس لديك صلاحية إدارة معايير الاستحقاق');
      return;
    }
    const organizationId = requireOrganizationId(activeOrgId);
    if (editingCriterion) {
      await updateDoc(firestoreDoc(db, 'organizations', organizationId, 'eligibilityCriteria', editingCriterion.id), { text, order, organizationId });
      await logActivity(user.uid, 'تعديل شرط استحقاق', `تم تعديل معيار في محور ${axisId}`);
    } else {
      const id = firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'eligibilityCriteria')).id;
      await setDoc(firestoreDoc(db, 'organizations', organizationId, 'eligibilityCriteria', id), { id, organizationId, axisId, text, order });
      await logActivity(user.uid, 'إضافة شرط استحقاق', `تم إضافة معيار جديد في محور ${axisId}`);
    }
    onClose();
  };
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white w-full max-w-md rounded-[40px] p-10 relative">
        <button onClick={onClose} className="absolute left-6 top-6 p-2 text-slate-400 hover:bg-slate-50 rounded-full"><X /></button>
        <h3 className="text-2xl font-black text-slate-900 mb-8">{editingCriterion ? 'تعديل شرط الاستحقاق' : 'إضافة شرط استحقاق'}</h3>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest mr-2">نص الشرط / القاعدة</label>
            <textarea required className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 outline-none font-bold" rows={3} value={text} onChange={e => setText(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest mr-2">الترتيب</label>
            <input required type="number" className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 outline-none font-bold" value={order} onChange={e => setOrder(parseInt(e.target.value))} />
          </div>
          <button type="submit" className="w-full bg-emerald-600 text-white py-5 rounded-2xl font-black shadow-xl shadow-emerald-100 hover:bg-emerald-700 transition-all">
            {editingCriterion ? 'حفظ التعديلات' : 'إضافة الآن'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
