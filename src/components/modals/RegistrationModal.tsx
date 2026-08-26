import * as React from 'react';
import { useState } from 'react';
import { UserPlus, X, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  auth,
  db,
  createUserWithEmailAndPassword,
  setDoc,
  logActivity
} from '../../firebase';
import { User, UserRole } from '../../types';
import { useOrganization } from '../dashboard/OrganizationContext';
import { doc } from '../../lib/tenant/firestoreScope';
import { requireOrganizationId } from '../../lib/security/organizationScope';

export function RegistrationModal({ onClose }: { onClose: () => void }) {
  const { activeOrgId } = useOrganization();
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    email: '',
    password: '',
    role: 'DataEntry' as UserRole
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const roles: { value: UserRole, label: string }[] = [
    { value: UserRole.Admin, label: 'مدير النظام' },
    { value: UserRole.ExecutiveDirector, label: 'المدير التنفيذي' },
    { value: UserRole.AdministrativeDirector, label: 'المدير الإداري' },
    { value: UserRole.FinancialDirector, label: 'المدير المالي' },
    { value: UserRole.DataEntry, label: 'مدخل البيانات' },
    { value: UserRole.FieldResearcher, label: 'باحث ميداني' }
  ];
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      if (!formData.name || !formData.username || !formData.password || !formData.email) {
        throw new Error('يرجى ملء جميع الحقول المطلوبة');
      }
      // Check if username/email already exists is handled by Firebase Auth primarily
      // Create user in Firebase Auth
      const cleanEmail = (formData.email || `${formData.username.trim()}@charity.local`).toLowerCase().trim();
      const { user } = await createUserWithEmailAndPassword(auth, cleanEmail, formData.password);
      // Create profile in Firestore with status 'Pending'
      const newUser: User = {
        uid: user.uid,
        name: formData.name.trim(),
        username: formData.username.trim(),
        email: cleanEmail,
        role: formData.role,
        permissions: [],
        status: 'Pending',
        createdAt: new Date().toISOString(),
        organizationId: requireOrganizationId(activeOrgId),
        branchId: 'main_branch'
      };
      await setDoc(doc(db, 'users', user.uid), newUser);
      await logActivity(user.uid, 'طلب تسجيل جديد', `تم إرسال طلب انضمام باسم ${formData.name} ودور ${formData.role}`);
      
      onClose();
    } catch (err: any) {
      console.error("Registration error:", err);
      if (err.code === 'auth/email-already-in-use') {
        setError('هذا البريد الإلكتروني مسجّل مسبقاً في النظام. حاول تسجيل الدخول باستخدام هذا البريد وكلمة المرور، أو استخدم استعادة كلمة المرور.');
      } else if (err.code === 'auth/invalid-email') {
        setError('البريد الإلكتروني المدخل غير صالح.');
      } else if (err.code === 'auth/weak-password') {
        setError('كلمة المرور ضعيفة جداً. يرجى استخدام 8 أحرف على الأقل.');
      } else if (err.code === 'auth/network-request-failed') {
        setError('فشل في الاتصال بالشبكة. يرجى التحقق من اتصالك بالإنترنت.');
      } else if (err.code === 'auth/operation-not-allowed') {
        setError('خاصية إنشاء الحسابات غير مفعلة حالياً في إعدادات النظام (Firebase). يرجى التواصل مع مدير النظام لتفعيل Email/Password Authentication.');
      } else {
        setError(err.message || 'فشل في إرسال طلب التسجيل. يرجى المحاولة لاحقاً.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };
  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col my-auto max-h-[98vh]"
        dir="rtl"
      >
        <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
              <UserPlus className="w-8 h-8" />
            </div>
            <h2 className="text-3xl font-black text-slate-900">طلب تسجيل حساب جديد</h2>
          </div>
          <button onClick={onClose} className="p-3 hover:bg-white rounded-xl transition-colors"><X className="w-8 h-8 text-slate-400" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-10 space-y-8 overflow-y-auto">
          <AnimatePresence>
            {error && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl text-sm font-bold flex items-center gap-3"
              >
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p>{error}</p>
              </motion.div>
            )}
          </AnimatePresence>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 mr-1">الاسم بالكامل</label>
              <input 
                type="text" 
                required
                className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500"
                placeholder="أدخل الاسم الثلاثي"
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 mr-1">اسم المستخدم</label>
              <input 
                type="text" 
                required
                className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500"
                placeholder="للصلاحيات والدخول"
                value={formData.username}
                onChange={e => setFormData({...formData, username: e.target.value})}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 mr-1">البريد الإلكتروني</label>
            <input 
              type="email" 
              required
              className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500"
              placeholder="example@email.com"
              value={formData.email}
              onChange={e => setFormData({...formData, email: e.target.value})}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 mr-1">الدور الوظيفي / دورك في البرنامج</label>
            <select 
              className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500"
              value={formData.role}
              onChange={e => setFormData({...formData, role: e.target.value as UserRole})}
            >
              {roles.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between items-center mr-1">
              <label className="text-xs font-bold text-slate-500">كلمة المرور</label>
              <button 
                type="button"
                onClick={() => setFormData({...formData, password: Math.random().toString(36).slice(-10).toUpperCase()})}
                className="text-[10px] text-emerald-600 font-bold hover:underline"
              >
                توليد تلقائي
              </button>
            </div>
            <input 
              type="text" 
              required
              className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:ring-2 focus:ring-emerald-500 font-mono"
              placeholder="8 أحرف على الأقل"
              value={formData.password}
              onChange={e => setFormData({...formData, password: e.target.value})}
            />
          </div>
          <div className="pt-4">
            <button 
              type="submit"
              disabled={isSubmitting}
              className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-black hover:bg-emerald-700 transition-all shadow-lg active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-3"
            >
              {isSubmitting ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : null}
              {isSubmitting ? 'جاري إرسال الطلب...' : 'إرسال طلب الانضمام'}
            </button>
            <p className="mt-4 text-[10px] text-center text-slate-400 font-bold leading-relaxed">
              * طلبك سيخضع للمراجعة من قبل مدير النظام. لن تتمكن من الدخول إلا بعد الموافقة النهائية.
            </p>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
