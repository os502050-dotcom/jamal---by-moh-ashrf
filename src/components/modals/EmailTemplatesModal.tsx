import { useEffect, useMemo, useState } from 'react';
import { X, Save, Mail, KeyRound, Eye, EyeOff, RotateCcw, Send, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import type { EmailTemplatesConfig } from '../../../shared/api-types/emailTemplates';
import { BRANDING } from '../../config/branding';
import { ROLE_LABELS_AR } from '../../constants/roles';
import { formatPermissionLabelsAr } from '../../../shared/rbac/permissionLabelsAr';
import { User } from '../../types';
import { cn } from '../../lib/utils';
import {
  buildPasswordResetPreviewVariables,
  buildWelcomePreviewVariables,
  fetchEmailTemplates,
  prepareEmailPreviewHtml,
  saveEmailTemplates,
  sendWelcomeEmail,
  substituteTemplateVariables
} from '../../lib/admin/emailTemplates';

type EmailTemplateTab = 'welcome' | 'passwordReset';

const WELCOME_PLACEHOLDERS = [
  '{{personName}}',
  '{{email}}',
  '{{jobTitle}}',
  '{{role}}',
  '{{accountType}}',
  '{{programName}}',
  '{{actionLine}}',
  '{{permissions}}',
  '{{entitlementAmount}}',
  '{{passwordResetLink}}',
  '{{logoUrl}}'
];

const PASSWORD_RESET_PLACEHOLDERS = ['{{programName}}', '{{resetLink}}', '{{supportEmail}}', '{{logoUrl}}'];

function getRoleLabel(role?: string) {
  if (!role) return '—';
  return ROLE_LABELS_AR[role as keyof typeof ROLE_LABELS_AR] || role;
}

export function EmailTemplatesModal({
  onClose,
  previewUser
}: {
  onClose: () => void;
  previewUser?: User | null;
}) {
  const composeMode = Boolean(previewUser);
  const [activeTab, setActiveTab] = useState<EmailTemplateTab>('welcome');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [templates, setTemplates] = useState<EmailTemplatesConfig | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchEmailTemplates();
        if (!cancelled) setTemplates(data);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'تعذر تحميل قوالب البريد');
        onClose();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onClose]);

  const permissionLabels = useMemo(
    () => formatPermissionLabelsAr(previewUser?.permissions),
    [previewUser?.permissions]
  );

  const welcomePreviewVariables = useMemo(
    () =>
      buildWelcomePreviewVariables({
        personName: previewUser?.name,
        email: previewUser?.email,
        role: getRoleLabel(previewUser?.role),
        permissions: permissionLabels,
        programName: BRANDING.organizationNameAr,
        existingUserActivation: previewUser?.status === 'Approved'
      }),
    [previewUser, permissionLabels]
  );

  const passwordResetPreviewVariables = useMemo(
    () => buildPasswordResetPreviewVariables(BRANDING.organizationNameAr),
    []
  );

  const activeSection = activeTab === 'welcome' ? templates?.welcome : templates?.passwordReset;
  const previewVariables =
    activeTab === 'welcome' ? welcomePreviewVariables : passwordResetPreviewVariables;

  const previewHtml = useMemo(() => {
    if (!activeSection?.bodyHtml) return '';
    return prepareEmailPreviewHtml(substituteTemplateVariables(activeSection.bodyHtml, previewVariables));
  }, [activeSection?.bodyHtml, previewVariables]);

  const previewSubject = useMemo(() => {
    if (!activeSection?.subject) return '';
    return substituteTemplateVariables(activeSection.subject, previewVariables);
  }, [activeSection?.subject, previewVariables]);

  const updateSectionField = (
    tab: EmailTemplateTab,
    field: 'subject' | 'bodyHtml' | 'bodyText',
    value: string
  ) => {
    setTemplates(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        [tab]: {
          ...prev[tab],
          [field]: value
        }
      };
    });
  };

  const handleSave = async () => {
    if (!templates) return;
    setSaving(true);
    try {
      const saved = await saveEmailTemplates(templates);
      setTemplates(saved);
      toast.success('تم حفظ قالب البريد في إعدادات النظام');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'فشل حفظ القالب');
    } finally {
      setSaving(false);
    }
  };

  const handleSendWelcome = async () => {
    if (!templates || !previewUser?.email || !previewUser.name) {
      toast.error('لا يمكن الإرسال: بيانات المستلم غير مكتملة');
      return;
    }

    setSending(true);
    try {
      const result = await sendWelcomeEmail({
        email: previewUser.email,
        personName: previewUser.name,
        jobTitle: getRoleLabel(previewUser.role),
        role: previewUser.role,
        accountType: 'حساب إداري',
        permissions: previewUser.permissions || [],
        existingUserActivation: previewUser.status === 'Approved',
        programName: BRANDING.organizationNameAr,
        fromName: templates.fromName,
        fromEmail: templates.fromEmail,
        subject: templates.welcome.subject,
        bodyHtml: templates.welcome.bodyHtml,
        bodyText: templates.welcome.bodyText
      });

      if (result.preview) {
        toast.warning(result.message || 'خادم البريد غير مهيأ — لم تُرسل الرسالة فعلياً');
        return;
      }

      if (result.sent) {
        toast.success(`تم إرسال رسالة الترحيب إلى ${previewUser.email}`);
        onClose();
        return;
      }

      toast.error('تعذر إرسال رسالة الترحيب');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'فشل إرسال رسالة الترحيب');
    } finally {
      setSending(false);
    }
  };

  const handleReloadDefaults = async () => {
    setLoading(true);
    try {
      const data = await fetchEmailTemplates();
      setTemplates(data);
      toast.message('تمت إعادة تحميل القوالب من النظام');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'تعذر إعادة التحميل');
    } finally {
      setLoading(false);
    }
  };

  if (loading || !templates) {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
        <div className="rounded-3xl bg-white px-8 py-10 text-center font-bold text-slate-600 shadow-2xl">
          جاري تحميل محرر البريد...
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto">
      <div className="my-auto flex max-h-[98vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 p-6">
          <div>
            <h3 className="text-2xl font-black text-slate-900">
              {composeMode ? 'إرسال رسالة ترحيب يدوياً' : 'محرر قوالب البريد الإلكتروني'}
            </h3>
            <p className="mt-1 text-sm font-bold text-slate-500">
              {composeMode
                ? 'عدّل محتوى الرسالة ثم اضغط «إرسال رسالة الترحيب» — الإرسال لا يتم تلقائياً عند إنشاء أو اعتماد المستخدم.'
                : 'تخصيص رسائل الترحيب وإعادة تعيين كلمة المرور'}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 transition-colors hover:text-slate-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        {composeMode && previewUser && (
          <div className="border-b border-sky-100 bg-sky-50 px-6 py-4">
            <div className="flex flex-wrap items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-sky-600 shadow-sm">
                <UserRound className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-black text-sky-900">المستلم (معاينة — غير قابل للتعديل)</p>
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-xl bg-white px-4 py-3">
                    <p className="text-[11px] font-bold text-slate-400">الاسم</p>
                    <p className="mt-1 text-sm font-black text-slate-900">{previewUser.name}</p>
                  </div>
                  <div className="rounded-xl bg-white px-4 py-3">
                    <p className="text-[11px] font-bold text-slate-400">البريد الإلكتروني</p>
                    <p className="mt-1 text-sm font-black text-slate-900 lowercase" dir="ltr">
                      {previewUser.email}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white px-4 py-3">
                    <p className="text-[11px] font-bold text-slate-400">الدور</p>
                    <p className="mt-1 text-sm font-black text-slate-900">{getRoleLabel(previewUser.role)}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid flex-1 gap-0 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="overflow-y-auto border-l border-slate-100 p-6">
            <div className="mb-4 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
              <p className="text-xs font-black text-emerald-900">كيفية الاستخدام</p>
              <ol className="mt-2 list-decimal space-y-1 pr-5 text-xs font-bold leading-6 text-emerald-800">
                <li>عدّل حقول المرسل والعنوان والمحتوى أدناه.</li>
                <li>استخدم «حفظ القالب» لحفظ التعديلات للاستخدام لاحقاً.</li>
                {composeMode ? (
                  <li>اضغط «إرسال رسالة الترحيب» لإرسال الرسالة الحالية للمستخدم دون الحاجة للحفظ أولاً.</li>
                ) : (
                  <li>افتح أيقونة البريد من جدول المستخدمين لإرسال رسالة ترحيب لمستخدم محدد.</li>
                )}
              </ol>
            </div>

            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700">اسم المرسل (From Name)</label>
                <p className="text-[11px] font-bold text-slate-400">يظهر للمستلم كاسم الجهة المرسلة</p>
                <input
                  type="text"
                  className="w-full rounded-xl border-none bg-slate-50 px-4 py-3 focus:ring-2 focus:ring-emerald-500"
                  value={templates.fromName}
                  onChange={event => setTemplates({ ...templates, fromName: event.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700">بريد المرسل (From Email)</label>
                <p className="text-[11px] font-bold text-slate-400">عنوان البريد الذي تُرسل منه الرسالة</p>
                <input
                  type="email"
                  dir="ltr"
                  className="w-full rounded-xl border-none bg-slate-50 px-4 py-3 text-left focus:ring-2 focus:ring-emerald-500"
                  value={templates.fromEmail}
                  onChange={event => setTemplates({ ...templates, fromEmail: event.target.value })}
                />
              </div>
            </div>

            {!composeMode && (
              <div className="mb-6 flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('welcome')}
                  className={cn(
                    'flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-black transition-all',
                    activeTab === 'welcome'
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-100'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  )}
                >
                  <Mail className="h-4 w-4" />
                  رسالة الترحيب
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('passwordReset')}
                  className={cn(
                    'flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-black transition-all',
                    activeTab === 'passwordReset'
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-100'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  )}
                >
                  <KeyRound className="h-4 w-4" />
                  إعادة تعيين كلمة المرور
                </button>
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700">عنوان الرسالة (Subject)</label>
                <p className="text-[11px] font-bold text-slate-400">سطر الموضوع الذي يراه المستلم في صندوق الوارد</p>
                <input
                  type="text"
                  className="w-full rounded-xl border-none bg-slate-50 px-4 py-3 focus:ring-2 focus:ring-emerald-500"
                  value={activeSection?.subject || ''}
                  onChange={event => updateSectionField(activeTab, 'subject', event.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700">محتوى الرسالة (HTML)</label>
                <p className="text-[11px] font-bold text-slate-400">نص الرسالة بتنسيق HTML — يمكنك تعديله مباشرة</p>
                <textarea
                  dir="ltr"
                  className="min-h-[320px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-xs leading-6 focus:ring-2 focus:ring-emerald-500"
                  value={activeSection?.bodyHtml || ''}
                  onChange={event => updateSectionField(activeTab, 'bodyHtml', event.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700">نسخة نصية (اختياري)</label>
                <p className="text-[11px] font-bold text-slate-400">نسخة Plain Text للبريد — تُستخدم إن وُجدت</p>
                <textarea
                  className="min-h-[120px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-7 focus:ring-2 focus:ring-emerald-500"
                  value={activeSection?.bodyText || ''}
                  onChange={event => updateSectionField(activeTab, 'bodyText', event.target.value)}
                />
              </div>

              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4">
                <p className="text-xs font-black text-amber-800">المتغيرات المتاحة للاستبدال التلقائي</p>
                <p className="mt-1 text-[11px] font-bold text-amber-700">
                  ضع هذه الرموز في العنوان أو المحتوى ليتم استبدالها ببيانات المستخدم عند الإرسال
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(activeTab === 'welcome' ? WELCOME_PLACEHOLDERS : PASSWORD_RESET_PLACEHOLDERS).map(token => (
                    <code
                      key={token}
                      className="rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-amber-900"
                    >
                      {token}
                    </code>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex min-h-[420px] flex-col overflow-hidden bg-slate-50">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <p className="text-sm font-black text-slate-800">معاينة الرسالة قبل الإرسال</p>
                <p className="text-xs font-bold text-slate-500">{previewSubject || '—'}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(prev => !prev)}
                className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-black text-slate-600 shadow-sm"
              >
                {showPreview ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {showPreview ? 'إخفاء المعاينة' : 'إظهار المعاينة'}
              </button>
            </div>

            {showPreview ? (
              <div className="flex-1 overflow-auto p-4">
                <div className="mx-auto max-w-[680px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <iframe
                    title="email-preview"
                    sandbox=""
                    className="min-h-[520px] w-full border-0 bg-white"
                    srcDoc={previewHtml}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center text-sm font-bold text-slate-400">
                المعاينة مخفية
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white p-6">
          <button
            type="button"
            onClick={handleReloadDefaults}
            className="flex items-center gap-2 rounded-2xl bg-slate-100 px-5 py-3 text-sm font-black text-slate-600 transition-all hover:bg-slate-200"
          >
            <RotateCcw className="h-4 w-4" />
            إعادة تحميل من النظام
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl px-5 py-3 text-sm font-black text-slate-500 transition-all hover:bg-slate-100"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-white px-6 py-3 text-sm font-black text-emerald-700 transition-all hover:bg-emerald-50 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'جاري الحفظ...' : 'حفظ القالب'}
            </button>
            {composeMode && (
              <button
                type="button"
                disabled={sending || !previewUser?.email}
                onClick={handleSendWelcome}
                className="flex items-center gap-2 rounded-2xl bg-sky-600 px-6 py-3 text-sm font-black text-white shadow-lg shadow-sky-100 transition-all hover:bg-sky-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {sending ? 'جاري الإرسال...' : 'إرسال رسالة الترحيب'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
