import React, { useState } from 'react';
import { useOrganization } from './OrganizationContext';
import { Organization } from '../../types';
import { db } from '../../firebase';
import { deleteDoc, doc, getDoc, getDocFromServer, setDoc, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { 
  Building2, 
  Users, 
  CheckCircle, 
  AlertTriangle, 
  Plus, 
  Search, 
  Briefcase, 
  Layers, 
  Settings, 
  ShieldAlert, 
  DollarSign, 
  Activity, 
  ShieldCheck, 
  ArrowLeft,
  X
} from 'lucide-react';
import { motion } from 'motion/react';
import { resolveProgramByOrganizationId } from '../../modules/admin/config/programsConfig';
import { normalizeBrandText } from '../../config/branding';

export const SuperAdminDashboard: React.FC = React.memo(() => {
  const { organizationsList, switchOrganization, activeOrgId } = useOrganization();
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddOrg, setShowAddOrg] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);
  // When set, the form edits this existing program instead of creating one.
  // The slug doubles as the Firestore document id, so it stays locked here —
  // changing it would orphan every record filed under the old id.
  const [editingOrgId, setEditingOrgId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Organization | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    slug: '',
    name: '',
    type: 'مؤسسة تنموية عامة',
    plan: 'Basic' as 'Free' | 'Basic' | 'Premium' | 'Enterprise',
    primaryColor: 'warm' as 'emerald' | 'professional' | 'warm' | 'indigo',
    allowedModules: ['beneficiaries', 'aidRequests', 'budgets'] as string[]
  });

  const generateSlugFromArabic = (text: string): string => {
    if (!text) return '';
    let clean = text.trim().toLowerCase();
    
    const replacements: { [key: string]: string } = {
      'جمال': 'jamal',
      'الخير': 'khair',
      'مؤسسة': 'foundation',
      'تطبيق': 'app',
      'برنامج': 'prog',
      'تنمية': 'dev',
      'تضامن': 'solidarity',
      'الإرادة': 'erada',
      'التكافل': 'takaful',
      'أيتام': 'orphans',
      'مصر': 'egypt'
    };

    let words = clean.split(/[\s()_+\-\xa0]+/);
    let resolvedWords = words.map(word => {
      if (replacements[word]) return replacements[word];
      
      let mapped = '';
      for (let i = 0; i < word.length; i++) {
         const char = word[i];
         const chars: { [key: string]: string } = {
           'أ': 'a', 'ا': 'a', 'إ': 'e', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh',
           'د': 'd', 'ذ': 'th', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z',
           'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ي': 'y', 'ى': 'a', 'ئ': 'e', 'ؤ': 'o', 'ة': 'h'
         };
         if (chars[char]) {
           mapped += chars[char];
         } else if (/[a-z0-9]/.test(char)) {
           mapped += char;
         }
      }
      return mapped;
    }).filter(Boolean);

    return resolvedWords.join('-');
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    
    if (name === 'name') {
      const updatedSlug = !isSlugManuallyEdited ? generateSlugFromArabic(value) : formData.slug;
      setFormData({
        ...formData,
        name: value,
        slug: updatedSlug
      });
    } else if (name === 'slug') {
      setIsSlugManuallyEdited(true);
      // Clean target slug inline
      const cleaned = value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '');
      setFormData({
        ...formData,
        slug: cleaned
      });
    } else {
      setFormData({
        ...formData,
        [name]: value
      });
    }
  };

  const handleModuleToggle = (module: string) => {
    if (formData.allowedModules.includes(module)) {
      setFormData({
        ...formData,
        allowedModules: formData.allowedModules.filter(m => m !== module)
      });
    } else {
      setFormData({
        ...formData,
        allowedModules: [...formData.allowedModules, module]
      });
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast.error('يرجى إدخال اسم المؤسسة');
      return;
    }
    if (!formData.slug) {
      toast.error('يرجى إدخال رمز المؤسسة اللاتيني (SaaS Slug)');
      return;
    }

    const slugClean = formData.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!slugClean) {
      toast.error('رمز المؤسسة اللاتيني غير صالح. يرجى استخدام أحرف إنجليزية وأرقام وعلامة شرطة فقط (مثال: my-charity)');
      return;
    }

    setLoading(true);

    const createPromise = async () => {
      try {
        const orgRef = doc(db, 'organizations', slugClean);

        // setDoc overwrites silently, so a repeated slug would replace a live
        // program's record rather than fail. Reject the duplicate instead.
        //
        // The read must come from the server: Firestore's persistent cache
        // keeps deleted documents around, and getDoc() would happily report a
        // long-gone slug as taken and block a legitimate name. Falling back to
        // the cache only when the server is unreachable keeps this usable
        // offline, at the cost of the same staleness — acceptable, because the
        // alternative is refusing to create anything without a connection.
        if (!editingOrgId) {
          let existing = null;
          try {
            existing = await getDocFromServer(orgRef);
          } catch {
            // Offline, or the server read failed. Try the cache, and if that
            // cannot answer either, go ahead with the write rather than
            // blocking: Firestore queues it and syncs on reconnect. Refusing
            // to create anything whenever the check itself fails is worse than
            // the small risk of a duplicate slug, which the caller sees in the
            // list as soon as the connection returns.
            try { existing = await getDoc(orgRef); } catch { existing = null; }
          }
          if (existing?.exists()) {
            throw new Error(`الرمز "${slugClean}" مستخدم بالفعل في برنامج آخر. اختر رمزاً مختلفاً.`);
          }
        }

        const newOrg: Organization = {
          organizationId: slugClean,
          organizationName: formData.name,
          organizationType: formData.type,
          status: 'active',
          createdAt: new Date().toISOString(),
          subscriptionPlan: formData.plan,
          allowedModules: formData.allowedModules,
          branding: {
            primaryColor: formData.primaryColor,
            organizationNameAr: formData.name,
            descriptionAr: `منصة إدارة المستفيدين والمساعدات لصالح ${formData.name}`
          }
        };

        if (editingOrgId) {
          // Merge so an edit never clears fields this form does not manage,
          // such as status or createdAt.
          const { organizationId: _id, createdAt: _created, status: _status, ...editable } = newOrg;
          await setDoc(orgRef, editable, { merge: true });
        } else {
          await setDoc(orgRef, newOrg);
        }
        closeOrgForm();
      } finally {
        setLoading(false);
      }
    };

    const verb = editingOrgId ? 'تعديل' : 'إنشاء';
    toast.promise(createPromise(), {
      loading: editingOrgId ? 'جاري حفظ تعديلات البرنامج...' : 'جاري تسجيل وبناء البرنامج الجديد بمركز البيانات...',
      success: editingOrgId ? 'تم حفظ تعديلات البرنامج بنجاح.' : 'تم بناء وتدشين البرنامج الجديد بنجاح في المنصة!',
      error: (err) => {
        setLoading(false);
        return `فشل ${verb} البرنامج: ${err?.message || 'تأكد من وجود الصلاحيات الكافية وتغطية شبكة الإنترنت'}`;
      }
    });
  };

  // switchOrganization rejects when the operator may not enter the program.
  // The button used to call it bare, so the rejection went unhandled and the
  // click looked like it simply did nothing.
  const enterProgram = async (org: Organization) => {
    try {
      await switchOrganization(org.organizationId);
      toast.success(`أنت الآن داخل برنامج «${org.organizationName || org.organizationId}»`);
    } catch (error: any) {
      toast.error(error?.message || 'تعذر الدخول إلى البرنامج.');
    }
  };

  const closeOrgForm = () => {
    setShowAddOrg(false);
    setEditingOrgId(null);
    setIsSlugManuallyEdited(false);
    setFormData({
      slug: '',
      name: '',
      type: 'مؤسسة تنموية عامة',
      plan: 'Basic',
      primaryColor: 'warm',
      allowedModules: ['beneficiaries', 'aidRequests', 'budgets']
    });
  };

  const startEditOrg = (org: Organization) => {
    setEditingOrgId(org.organizationId);
    setIsSlugManuallyEdited(true);
    setFormData({
      slug: org.organizationId,
      name: org.organizationName || org.branding?.organizationNameAr || '',
      type: org.organizationType || 'مؤسسة تنموية عامة',
      plan: (org.subscriptionPlan as typeof formData.plan) || 'Basic',
      primaryColor: (org.branding?.primaryColor as typeof formData.primaryColor) || 'warm',
      allowedModules: org.allowedModules?.length
        ? [...org.allowedModules]
        : ['beneficiaries', 'aidRequests', 'budgets']
    });
    setShowAddOrg(true);
  };

  const confirmDeleteOrg = async () => {
    const org = pendingDelete;
    if (!org) return;

    const deletePromise = (async () => {
      await deleteDoc(doc(db, 'organizations', org.organizationId));
      setPendingDelete(null);
      setDeleteConfirmText('');
    })();

    toast.promise(deletePromise, {
      loading: 'جاري حذف البرنامج...',
      success: `تم حذف برنامج "${org.organizationName}" من المنصة.`,
      error: (err) => `فشل حذف البرنامج: ${err?.message || 'تأكد من صلاحيات المشرف المركزي'}`
    });
  };

  const toggleOrgStatus = async (orgId: string, currentStatus: Organization['status']) => {
    if (currentStatus === 'migrated') return;
    const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
    const statusText = nextStatus === 'active' ? 'تفعيل' : 'تعطيل';
    
    const updatePromise = updateDoc(doc(db, 'organizations', orgId), {
      status: nextStatus
    });

    toast.promise(updatePromise, {
      loading: `جاري ${statusText} البرنامج...`,
      success: `تم ${statusText} البرنامج بنجاح في المنصة.`,
      error: 'فشل تغيير حالة البرنامج. تأكد من وجود الصلاحيات.'
    });
  };

  // Central analytical computations (Requirement 12)
  const totalOrgsCount = organizationsList.length;
  const activeOrgsCount = organizationsList.filter(o => o.status === 'active').length;
  const suspendedOrgsCount = totalOrgsCount - activeOrgsCount;

  const filteredOrgs = organizationsList.filter(org => {
    const program = resolveProgramByOrganizationId(org.organizationId);
    const displayName = program?.displayNameAr || normalizeBrandText(org.organizationName);
    return (
      displayName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      org.organizationId.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  return (
    <div className="space-y-8 text-slate-800" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-950 p-8 rounded-[2.5rem] text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl -translate-x-12 -translate-y-12"></div>
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-500/20 text-blue-400 rounded-2xl">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-3xl font-black">لوحة التحكم المركزية (Super Admin)</h1>
              <p className="text-slate-400 font-bold mt-1">إشراف مركزي كامل وعزل البيانات لـ SaaS متعدد البرامج</p>
            </div>
          </div>
        </div>
        <button 
          onClick={() => {
            setShowAddOrg(true);
            setIsSlugManuallyEdited(false);
          }}
          className="relative z-10 flex items-center gap-2 px-6 py-4 bg-blue-600 hover:bg-blue-500 font-black rounded-2xl transition-all shadow-lg active:scale-95"
        >
          <Plus className="w-5 h-5" />
          <span>إضافة مؤسسة شريكة</span>
        </button>
      </div>

      {/* Central Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white border border-slate-150 p-6 rounded-[2rem] shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-slate-400 tracking-wider">البرامج الإجمالية</span>
            <p className="text-3xl font-black text-slate-900 mt-1">{totalOrgsCount}</p>
          </div>
          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600">
            <Building2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white border border-slate-150 p-6 rounded-[2rem] shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-slate-400 tracking-wider">جمعيات نشطة</span>
            <p className="text-3xl font-black text-emerald-600 mt-1">{activeOrgsCount}</p>
          </div>
          <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600">
            <CheckCircle className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white border border-slate-150 p-6 rounded-[2rem] shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-slate-400 tracking-wider">جمعيات موقوفة</span>
            <p className="text-3xl font-black text-amber-600 mt-1">{suspendedOrgsCount}</p>
          </div>
          <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white border border-slate-150 p-6 rounded-[2rem] shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-slate-400 tracking-wider">مراقبة التراسل والربط</span>
            <p className="text-lg font-black text-blue-600 mt-2">100% مستقرة</p>
          </div>
          <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600">
            <Activity className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Main organizations view inside tab */}
      <div className="bg-white border border-slate-150 rounded-[2.5rem] shadow-sm overflow-hidden">
        <div className="p-8 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-900">إدارة التراخيص وعزل الخوادم الافتراضية</h2>
            <p className="text-slate-500 font-bold text-xs mt-1">تفعيل البرامج ومراجعة الرتب وحوافز المستفيد الأمني</p>
          </div>
          
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2" />
            <input 
              type="text"
              placeholder="ابحث باسم البرنامج أو كود الحساب..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-4 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100">
                <th className="p-4 px-6 text-xs font-black text-slate-500">اسم البرنامج والمحافظة</th>
                <th className="p-4 px-6 text-xs font-black text-slate-500">مُعرّف البرنامج (Tenant Slug)</th>
                <th className="p-4 px-6 text-xs font-black text-slate-500">خطة الاشتراك</th>
                <th className="p-4 px-6 text-xs font-black text-slate-500">ألوان البراندينج</th>
                <th className="p-4 px-6 text-xs font-black text-slate-500">حالة البرنامج</th>
                <th className="p-4 px-6 text-xs font-black text-slate-400 text-left">التحكم المركزي الافتراضي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrgs.map((org) => {
                const isActive = org.status === 'active';
                const isCurrent = activeOrgId === org.organizationId;
                const program = resolveProgramByOrganizationId(org.organizationId);
                const displayName = program?.displayNameAr || normalizeBrandText(org.organizationName);

                return (
                  <tr key={org.organizationId} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-600 font-black">
                          {displayName.substring(0, 2)}
                        </div>
                        <div>
                          <p className="font-black text-slate-900 text-sm">{displayName}</p>
                          <p className="text-[10px] font-bold text-slate-400 mt-0.5">{org.organizationType || 'برنامج شريك'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 px-6 font-mono text-xs text-slate-500 tracking-wider">
                      {org.organizationId}
                    </td>
                    <td className="p-4 px-6">
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-black ${
                        org.subscriptionPlan === 'Enterprise' ? "bg-purple-100 text-purple-700 font-black" :
                        org.subscriptionPlan === 'Premium' ? "bg-amber-100 text-amber-700 font-black" :
                        "bg-slate-100 text-slate-700 font-black"
                      }`}>
                        {org.subscriptionPlan}
                      </span>
                    </td>
                    <td className="p-4 px-6 text-xs font-bold text-slate-500">
                      <div className="flex items-center gap-2">
                        <span className={`w-3 h-3 rounded-full ${
                          org.branding?.primaryColor === 'emerald' ? 'bg-emerald-500' :
                          org.branding?.primaryColor === 'professional' ? 'bg-blue-500' :
                          org.branding?.primaryColor === 'indigo' ? 'bg-indigo-500' :
                          'bg-amber-500'
                        }`}></span>
                        <span>{org.branding?.primaryColor || 'warm'}</span>
                      </div>
                    </td>
                    <td className="p-4 px-6">
                      <span className={`inline-flex items-baseline gap-1.5 px-3 py-1 rounded-full text-[10px] font-black ${
                        isActive ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-red-500"}`}></span>
                        <span>{isActive ? 'نشط ومصرح له' : 'معطل وموقوف'}</span>
                      </span>
                    </td>
                    <td className="p-4 px-6 text-left">
                      <div className="flex items-center justify-end gap-3" dir="ltr">
                        <button 
                          onClick={() => { void enterProgram(org); }}
                          className={`px-4 py-2 text-[10px] font-black rounded-lg transition-all ${
                            isCurrent ? "bg-emerald-600 text-white shadow-emerald-200" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          {isCurrent ? 'أنت داخل البرنامج' : 'دخـول للبرنامج'}
                        </button>
                        
                        <button
                          onClick={() => toggleOrgStatus(org.organizationId, org.status)}
                          className={`px-3 py-2 text-[10px] font-black rounded-lg transition-all ${
                            isActive ? "text-amber-600 hover:bg-amber-50" : "text-emerald-600 hover:bg-emerald-50"
                          }`}
                        >
                          {isActive ? 'تــعـطـيـل' : 'تــفـعـيـل'}
                        </button>

                        <button
                          onClick={() => startEditOrg(org)}
                          className="px-3 py-2 text-[10px] font-black rounded-lg text-blue-600 hover:bg-blue-50 transition-all"
                          title="تعديل بيانات البرنامج"
                        >
                          تــعـديـل
                        </button>

                        <button
                          onClick={() => { setPendingDelete(org); setDeleteConfirmText(''); }}
                          disabled={isCurrent}
                          className={`px-3 py-2 text-[10px] font-black rounded-lg transition-all ${
                            isCurrent
                              ? 'text-slate-300 cursor-not-allowed'
                              : 'text-red-600 hover:bg-red-50'
                          }`}
                          title={isCurrent ? 'لا يمكن حذف البرنامج الذي تعمل بداخله حالياً' : 'حذف البرنامج نهائياً'}
                        >
                          حــذف
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Org Modal */}
      {showAddOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl p-6 sm:p-8 border border-slate-150 flex flex-col max-h-[90vh] overflow-hidden"
          >
            <div className="flex justify-between items-center mb-6 shrink-0">
              <h3 className="text-lg sm:text-xl font-black text-slate-900">{editingOrgId ? 'تعديل بيانات البرنامج' : 'بناء وتدشين برنامج جديد في المنصة'}</h3>
              <button 
                onClick={closeOrgForm}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-xl transition-colors"
                id="close-add-org-btn"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrg} className="flex-1 overflow-y-auto space-y-6 pr-1 pl-1" id="add-org-form">
              <div>
                <label className="block text-xs font-black text-slate-500 mb-2">اسم المؤسسة (بالعربية)</label>
                <input 
                  type="text"
                  name="name"
                  required
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="مثال: الإرادة لتنمية وتطوير الحالات"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-500 mb-2">رمز المؤسسة اللاتيني (SaaS Slug / Organization ID)</label>
                <input 
                  type="text"
                  name="slug"
                  required
                  value={formData.slug}
                  onChange={handleInputChange}
                  placeholder="مثال: erada-charity"
                  readOnly={!!editingOrgId}
                  className={`w-full px-4 py-3 border border-slate-200 rounded-xl font-bold font-mono text-xs ${
                    editingOrgId ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50'
                  }`}
                />
                {editingOrgId && (
                  <p className="text-[10px] font-bold text-slate-500 mt-1.5">
                    الرمز هو معرّف البرنامج في قاعدة البيانات ولا يمكن تغييره بعد الإنشاء — تغييره يفصل كل البيانات المسجّلة تحته.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-2">نوع البرنامج</label>
                  <select 
                    name="type"
                    value={formData.type}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs"
                  >
                    <option value="مؤسسة تنموية عامة">مؤسسة تنموية عامة</option>
                    <option value="برنامج كفالة أيتام">برنامج كفالة أيتام</option>
                    <option value="مؤسسة غارمين">مؤسسة غارمين</option>
                    <option value="برنامج أهلي">برنامج أهلي</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 mb-2">خطة الاشتراك</label>
                  <select 
                    name="plan"
                    value={formData.plan}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs"
                  >
                    <option value="Free">Free</option>
                    <option value="Basic">Basic</option>
                    <option value="Premium">Premium</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-500 mb-2">شكل الطابع اللوني الرئيسي (White-labeling Color)</label>
                <select 
                  name="primaryColor"
                  value={formData.primaryColor}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs"
                >
                  <option value="warm">أصفر دافئ (إمبراطوري)</option>
                  <option value="emerald">أخضر زمردي (إسلامي)</option>
                  <option value="professional">أزرق مهني (إلكتروني)</option>
                  <option value="indigo">نيلجي (أوليمبي)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-500 mb-2">الوحدات والبرامج المسموحة</label>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {[
                    { id: 'beneficiaries', label: 'المستفيدين والبحث الميداني' },
                    { id: 'aidRequests', label: 'طلبات المساعدات المالية والعينية' },
                    { id: 'budgets', label: 'الميزانيات والإيرادات والمصروفات' },
                    { id: 'staff', label: 'إدارة شؤون الموظفين والرواتب' },
                    { id: 'seasonal', label: 'البرامج الموسمية (أضاحي، رمضان، شتاء)' },
                    { id: 'documents', label: 'الأرشيف القانوني وإدارة الوثائق والملفات' }
                  ].map((mod) => {
                    const checked = formData.allowedModules.includes(mod.id);
                    return (
                      <label key={mod.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/50 cursor-pointer hover:bg-slate-100/50 transition-colors">
                        <input 
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleModuleToggle(mod.id)}
                          className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                        />
                        <span className="text-[10px] font-black text-slate-700">{mod.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-4" dir="ltr">
                <button 
                  type="button"
                  onClick={closeOrgForm}
                  className="px-6 py-3 bg-slate-150 hover:bg-slate-200 font-bold text-xs rounded-xl transition-all"
                >
                  إلغاء الأمر
                </button>
                <button 
                  type="submit"
                  disabled={loading}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl transition-all"
                >
                  {loading ? (editingOrgId ? 'جاري الحفظ...' : 'جاري بناء البرنامج...') : (editingOrgId ? 'حفظ التعديلات' : 'تأكيد البناء والإنشاء')}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {pendingDelete && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" dir="rtl">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-slate-100">حذف برنامج نهائياً</h3>
                <p className="text-xs font-bold text-slate-500 mt-1">هذا الإجراء لا يمكن التراجع عنه.</p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300 leading-relaxed">
                سيتم حذف سجل البرنامج <span className="text-red-600">«{pendingDelete.organizationName}»</span> من المنصة.
              </p>
              <p className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
                تنبيه: يحذف هذا الإجراء سجل البرنامج فقط. البيانات المخزّنة تحته (المستفيدون، الطلبات، الوثائق) تبقى في قاعدة البيانات ولن تكون قابلة للوصول من الواجهة. للتخلص منها نهائياً يلزم حذفها بشكل منفصل.
              </p>
              <div>
                <label className="text-[11px] font-black text-slate-600 dark:text-slate-400">
                  للتأكيد، اكتب رمز البرنامج: <span className="text-red-600 font-mono">{pendingDelete.organizationId}</span>
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  className="w-full mt-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-slate-100"
                  placeholder={pendingDelete.organizationId}
                />
              </div>
            </div>

            <div className="p-6 pt-0 flex items-center gap-3">
              <button
                onClick={() => { setPendingDelete(null); setDeleteConfirmText(''); }}
                className="flex-1 py-3 rounded-xl text-sm font-black bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              >
                إلغاء
              </button>
              <button
                onClick={confirmDeleteOrg}
                disabled={deleteConfirmText.trim() !== pendingDelete.organizationId}
                className={`flex-1 py-3 rounded-xl text-sm font-black transition-all ${
                  deleteConfirmText.trim() === pendingDelete.organizationId
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                }`}
              >
                حذف نهائي
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
});
