import * as React from 'react';
import { useState } from 'react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { Save, X } from 'lucide-react';
import {
  db,
  collection as firestoreCollection,
  doc as firestoreDoc,
  setDoc,
  OperationType,
  handleFirestoreError,
  logActivity
} from '../../../../firebase';
import { BoardMember, PERMISSIONS } from '../../../../types';
import { requireOrganizationId } from '../../../../lib/security/organizationScope';
import { hasPermission } from '../../../../lib/rbac/uiPermissions';
import { ProfilePhotoField } from '../../../../components/shared/ProfilePhotoField';
import { deleteProfilePhoto, uploadProfilePhoto } from '../../../../lib/storage/profilePhotoUpload';
import type { BoardMemberModalProps } from './board.types';

export function BoardMemberModal({ onClose, member, user, activeOrgId, nextOrder, defaultPosition }: BoardMemberModalProps) {
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: member?.name || '',
    position: member?.position || defaultPosition || '',
    order: member?.order || nextOrder,
    bio: member?.bio || '',
    joinedAt: member?.joinedAt || '',
    committees: member?.committees?.join(', ') || '',
    contact: member?.contact || '',
    membershipStatus: member?.membershipStatus || 'active'
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPermission(user, PERMISSIONS.MANAGE_USERS)) {
      toast.error('ليس لديك صلاحية إدارة تشكيل مجلس الإدارة');
      return;
    }

    setSubmitting(true);
    try {
      const organizationId = requireOrganizationId(activeOrgId);
      const id = member?.id || firestoreDoc(firestoreCollection(db, 'organizations', organizationId, 'boardMembers')).id;

      let photoUrl = member?.photoUrl || '';
      let photoStoragePath = member?.photoStoragePath || '';

      if (photoFile) {
        if (member?.photoStoragePath) {
          await deleteProfilePhoto(member.photoStoragePath);
        }
        const uploaded = await uploadProfilePhoto({
          organizationId,
          collection: 'boardMembers',
          recordId: id,
          file: photoFile
        });
        photoUrl = uploaded.photoUrl;
        photoStoragePath = uploaded.photoStoragePath;
      }

      await setDoc(firestoreDoc(db, 'organizations', organizationId, 'boardMembers', id), {
        ...formData,
        committees: formData.committees.split(',').map(item => item.trim()).filter(Boolean),
        membershipStatus: formData.membershipStatus as BoardMember['membershipStatus'],
        photoUrl,
        photoStoragePath,
        id,
        organizationId,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
        updatedByName: user.name,
        ...(member ? {} : {
          createdAt: new Date().toISOString(),
          createdBy: user.uid,
          createdByName: user.name
        })
      });
      await logActivity(user.uid, member ? 'تعديل عضو مجلس إدارة' : 'إضافة عضو مجلس إدارة', `تم ${member ? 'تعديل' : 'إضافة'} العضو: ${formData.name}`);
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'boardMembers');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white w-full max-w-2xl max-h-[92vh] rounded-[32px] shadow-2xl relative overflow-hidden flex flex-col"
      >
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-50 rounded-full -translate-y-1/2 translate-x-1/2 -z-0"></div>
        
        <div className="relative z-10 p-8 pb-0">
          <button onClick={onClose} className="absolute left-0 top-0 p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400">
            <X className="w-6 h-6" />
          </button>
          
          <h3 className="text-2xl font-black text-slate-900 mb-8 pt-2">{member ? 'تعديل بيانات عضو' : 'إضافة عضو جديد'}</h3>
        </div>

        <form onSubmit={handleSubmit} className="relative z-10 flex min-h-0 flex-1 flex-col">
          <div className="space-y-6 overflow-y-auto px-8 pb-6">
            <ProfilePhotoField
              name={formData.name}
              photoUrl={member?.photoUrl}
              onFileSelect={setPhotoFile}
            />
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none mr-2">الاسم بالكامل</label>
              <input 
                required 
                type="text" 
                className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 focus:bg-white outline-none transition-all font-bold text-slate-900"
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none mr-2">الصفة / المنصب</label>
              <input 
                required 
                type="text" 
                className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 focus:bg-white outline-none transition-all font-bold text-slate-900"
                value={formData.position}
                onChange={e => setFormData({...formData, position: e.target.value})}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none mr-2">تاريخ الانضمام</label>
                <input 
                  type="date" 
                  className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 focus:bg-white outline-none transition-all font-bold text-slate-900"
                  value={formData.joinedAt}
                  onChange={e => setFormData({...formData, joinedAt: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none mr-2">حالة العضوية</label>
                <select
                  className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 focus:bg-white outline-none transition-all font-bold text-slate-900"
                  value={formData.membershipStatus}
                  onChange={e => setFormData({...formData, membershipStatus: e.target.value as BoardMember['membershipStatus']})}
                >
                  <option value="active">نشط</option>
                  <option value="suspended">موقوف مؤقتاً</option>
                  <option value="inactive">غير نشط</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none mr-2">اللجان المشترك بها</label>
              <input 
                type="text" 
                placeholder="مثال: المالية، المتابعة، المشروعات"
                className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 focus:bg-white outline-none transition-all font-bold text-slate-900 placeholder:text-slate-300"
                value={formData.committees}
                onChange={e => setFormData({...formData, committees: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none mr-2">بيانات التواصل</label>
              <input 
                type="text" 
                placeholder="هاتف أو بريد إداري"
                className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 focus:bg-white outline-none transition-all font-bold text-slate-900 placeholder:text-slate-300"
                value={formData.contact}
                onChange={e => setFormData({...formData, contact: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none mr-2">السيرة الذاتية المختصرة</label>
              <textarea
                rows={4}
                className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 focus:bg-white outline-none transition-all font-bold text-slate-900 resize-none"
                value={formData.bio}
                onChange={e => setFormData({...formData, bio: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none mr-2">الترتيب في القائمة</label>
              <input 
                required 
                type="number" 
                className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-emerald-500 focus:bg-white outline-none transition-all font-bold text-slate-900"
                value={formData.order}
                onChange={e => setFormData({...formData, order: parseInt(e.target.value)})}
              />
            </div>
          </div>
            <div className="sticky bottom-0 flex gap-4 border-t border-slate-100 bg-white/95 p-6 backdrop-blur">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-5 rounded-2xl font-black bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors"
              >
                إلغاء
              </button>
              <button 
                type="submit"
                disabled={submitting}
                className="flex-1 bg-emerald-600 text-white py-5 rounded-2xl font-black shadow-xl shadow-emerald-100 hover:bg-emerald-700 transition-all transform hover:-translate-y-1 active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Save className="w-5 h-5" />
                <span>{submitting ? 'جاري الحفظ...' : member ? 'حفظ التعديلات' : 'إضافة الآن'}</span>
              </button>
            </div>
          </form>
      </motion.div>
    </div>
  );
}
