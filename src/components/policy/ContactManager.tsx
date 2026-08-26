import { useState, useEffect } from 'react';
import { Edit2, Save, MapPin, Phone, Mail, Clock, Navigation } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  db,
  doc as firestoreDoc,
  setDoc,
  OperationType,
  handleFirestoreError,
  logActivity
} from '../../firebase';
import { User, ContactInfo, PERMISSIONS } from '../../types';
import { useOrganization } from '../dashboard/OrganizationContext';
import { useEnterpriseStore } from '../../modules/store/useEnterpriseStore';
import { hasPermission } from '../../lib/rbac/uiPermissions';
import { requireOrganizationId } from '../../lib/security/organizationScope';

export function ContactManager({ user }: { user: User }) {
  const { activeOrgId } = useOrganization();
  const info = useEnterpriseStore(state => state.contactInfo);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<ContactInfo>({
    address: '',
    phone: '',
    email: '',
    workingHours: '',
    locationLink: ''
  });
  useEffect(() => {
    if (info) {
      setFormData(info);
    }
  }, [info]);
  const cleanContactValue = (value?: string) => {
    const normalized = String(value || '').trim();
    if (!normalized) return '';
    const fakeValues = [
      ['[', '\u0623\u062f\u062e\u0644 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0647\u0646\u0627', ']'].join(''),
      ['[', '\u0623\u062f\u062e\u0644 \u0631\u0642\u0645 \u0627\u0644\u0647\u0627\u062a\u0641', ']'].join(''),
      ['contact', 'example.com'].join('@')
    ];
    return fakeValues.includes(normalized) ? '' : normalized;
  };
  const displayAddress = cleanContactValue(info?.address);
  const displayPhone = cleanContactValue(info?.phone);
  const displayEmail = cleanContactValue(info?.email);
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPermission(user, PERMISSIONS.MANAGE_USERS)) {
      toast.error('ليس لديك صلاحية تعديل إعدادات التواصل');
      return;
    }
    try {
      const organizationId = requireOrganizationId(activeOrgId);
      await setDoc(firestoreDoc(db, 'organizations', organizationId, 'settings', 'contactInfo'), {
        ...formData,
        organizationId
      });
      await logActivity(user.uid, 'تعديل معلومات التواصل', 'تم تحديث معلومات المقر والتواصل');
      setIsEditing(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/contactInfo');
    }
  };
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <h4 className="text-xl font-bold text-slate-800">بيانات التواصل المعتمدة</h4>
        {user.role === 'Admin' && !isEditing && (
          <button 
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-2 bg-emerald-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
          >
            <Edit2 className="w-5 h-5" />
            تعديل البيانات
          </button>
        )}
      </div>
      {isEditing ? (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-slate-50 p-8 rounded-[30px] border border-slate-200"
        >
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2 col-span-full">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest mr-2">العنوان بالتفصيل</label>
              <textarea 
                required 
                className="w-full px-6 py-4 bg-white rounded-2xl border-2 border-transparent focus:border-emerald-500 outline-none transition-all font-bold text-slate-900"
                rows={3}
                value={formData.address}
                onChange={e => setFormData({...formData, address: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest mr-2">رقم الهاتف</label>
              <input 
                required 
                type="text" 
                className="w-full px-6 py-4 bg-white rounded-2xl border-2 border-transparent focus:border-emerald-500 outline-none transition-all font-bold text-slate-900 text-left"
                dir="ltr"
                value={formData.phone}
                onChange={e => setFormData({...formData, phone: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest mr-2">البريد الإلكتروني</label>
              <input 
                required 
                type="email" 
                className="w-full px-6 py-4 bg-white rounded-2xl border-2 border-transparent focus:border-emerald-500 outline-none transition-all font-bold text-slate-900 text-left"
                dir="ltr"
                value={formData.email}
                onChange={e => setFormData({...formData, email: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest mr-2">مواعيد العمل</label>
              <input 
                type="text" 
                placeholder="مثال: من السبت للخميس 9 ص - 5 م"
                className="w-full px-6 py-4 bg-white rounded-2xl border-2 border-transparent focus:border-emerald-500 outline-none transition-all font-bold text-slate-900"
                value={formData.workingHours}
                onChange={e => setFormData({...formData, workingHours: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest mr-2">رابط الموقع على الخريطة (Google Maps)</label>
              <input 
                type="url" 
                placeholder="https://goo.gl/maps/..."
                className="w-full px-6 py-4 bg-white rounded-2xl border-2 border-transparent focus:border-emerald-500 outline-none transition-all font-bold text-slate-900 text-left"
                dir="ltr"
                value={formData.locationLink}
                onChange={e => setFormData({...formData, locationLink: e.target.value})}
              />
            </div>
            <div className="col-span-full flex gap-4 pt-4">
              <button 
                type="submit" 
                className="flex-1 bg-emerald-600 text-white py-5 rounded-2xl font-black shadow-xl shadow-emerald-100 hover:bg-emerald-700 transition-all flex items-center justify-center gap-2"
              >
                <Save className="w-5 h-5" />
                <span>حفظ التغييرات</span>
              </button>
              <button 
                type="button" 
                onClick={() => { setIsEditing(false); setFormData(info || formData); }}
                className="flex-1 bg-white text-slate-400 py-5 rounded-2xl font-black border-2 border-slate-200 hover:bg-slate-50 transition-all"
              >
                إلغاء
              </button>
            </div>
          </form>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-slate-50 p-8 rounded-[40px] border border-slate-100 flex items-start gap-6">
            <div className="w-14 h-14 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-600 shrink-0">
              <MapPin className="w-7 h-7" />
            </div>
            <div>
              <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">العنوان</h5>
              <p className="text-xl font-bold text-slate-900 leading-relaxed">{displayAddress || 'لم يتم إدخال بيانات التواصل بعد'}</p>
              {info?.locationLink && (
                <a 
                  href={info.locationLink} 
                  target="_blank" 
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 text-emerald-600 font-bold mt-4 hover:underline"
                >
                  <Navigation className="w-4 h-4" />
                  <span>فتح في خرائط جوجل</span>
                </a>
              )}
            </div>
          </div>
          <div className="space-y-6">
            <div className="bg-slate-50 p-8 rounded-[35px] border border-slate-100 flex items-center gap-6">
              <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600">
                <Phone className="w-6 h-6" />
              </div>
              <div>
                <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">الهاتف</h5>
                <p className="text-lg font-bold text-slate-900" dir="ltr">{displayPhone || 'لم يتم إدخال رقم الهاتف بعد'}</p>
              </div>
            </div>
            <div className="bg-slate-50 p-8 rounded-[35px] border border-slate-100 flex items-center gap-6">
              <div className="w-12 h-12 bg-purple-50 rounded-2xl flex items-center justify-center text-purple-600">
                <Mail className="w-6 h-6" />
              </div>
              <div>
                <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">البريد الإلكتروني</h5>
                <p className="text-lg font-bold text-slate-900" dir="ltr">{displayEmail || 'لم يتم إدخال البريد الإلكتروني بعد'}</p>
              </div>
            </div>
            <div className="bg-slate-50 p-8 rounded-[35px] border border-slate-100 flex items-center gap-6">
              <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h5 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">مواعيد العمل</h5>
                <p className="text-lg font-bold text-slate-900">{info?.workingHours || 'غير محددة'}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
