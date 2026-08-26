import * as React from 'react';
import { useState, useMemo } from 'react';
import { Bell, ShieldAlert, Check, AlertTriangle, Info, Clock, ExternalLink } from 'lucide-react';
import { Notification, User } from '../../types';
import { toast } from 'sonner';
import { useOrganization } from '../dashboard/OrganizationContext';
import { useEnterpriseStore } from '../../modules/store/useEnterpriseStore';
import {
  isNotificationForUser,
  isNotificationUnread,
  persistNotificationRead,
  persistNotificationsRead,
} from '../../lib/notifications/readStatus';

interface NotificationCenterProps {
  notifications: Notification[];
  user: User;
  onNavigate?: (tab: string) => void;
}

const requireNotificationOrgId = (activeOrgId: string | null) => {
  if (!activeOrgId) {
    throw new Error('activeOrgId is required to update notifications.');
  }
  return activeOrgId;
};


export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  user,
  onNavigate
}) => {
  const { activeOrgId } = useOrganization();
  const markNotificationsReadLocally = useEnterpriseStore((state) => state.markNotificationsReadLocally);
  const [filter, setFilter] = useState<'all' | 'unread' | 'system' | 'risk'>('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');

  const processedNotifications = useMemo(() => {
    return notifications
      .filter((n) => isNotificationForUser(n, user))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [notifications, user]);

  const filteredNotifications = useMemo(() => {
    return processedNotifications.filter(n => {
      if (filter === 'unread') return isNotificationUnread(n, user.uid);
      if (filter === 'system') return n.title.includes('نظام') || n.title.includes('صيانة');
      if (filter === 'risk') return n.title.includes('خطورة') || n.title.includes('مخاطر') || n.title.includes('اشتباه') || n.title.includes('احتيال');
      if (typeFilter !== 'all' && n.type !== typeFilter) return false;
      if (severityFilter !== 'all' && n.severity !== severityFilter) return false;
      return true;
    });
  }, [processedNotifications, filter, user.uid, typeFilter, severityFilter]);

  const handleMarkAsRead = async (notification: Notification) => {
    if (!isNotificationUnread(notification, user.uid)) return;

    try {
      const organizationId = requireNotificationOrgId(activeOrgId);
      markNotificationsReadLocally([notification.id], user.uid);
      await persistNotificationRead(organizationId, notification, user.uid);
      toast.success('تم تحديد التنبيه كمقروء');
    } catch (error) {
      console.error('Error marking notification as read:', error);
      toast.error('تعذر تحديد التنبيه كمقروء. حاول مرة أخرى.');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const unreadNotifs = processedNotifications.filter((n) => isNotificationUnread(n, user.uid));
      if (unreadNotifs.length === 0) return;
      const organizationId = requireNotificationOrgId(activeOrgId);

      markNotificationsReadLocally(
        unreadNotifs.map((n) => n.id),
        user.uid
      );
      await persistNotificationsRead(organizationId, unreadNotifs, user.uid, user);
      toast.success('تم تحديد جميع التنبيهات كمقروءة');
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      toast.error('تعذر تحديد جميع التنبيهات كمقروءة. حاول مرة أخرى.');
    }
  };

  const unreadCount = useMemo(() => {
    return processedNotifications.filter((n) => isNotificationUnread(n, user.uid)).length;
  }, [processedNotifications, user.uid]);

  const stats = useMemo(() => {
    const riskCount = processedNotifications.filter(n => n.title.includes('خطورة') || n.title.includes('مخاطر') || n.title.includes('اشتباه') || n.title.includes('احتيال')).length;
    const systemCount = processedNotifications.filter(n => n.title.includes('نظام') || n.title.includes('صيانة')).length;
    return { riskCount, systemCount };
  }, [processedNotifications]);

  const getNotificationIcon = (title: string, message: string) => {
    const text = (title + ' ' + message).toLowerCase();
    if (text.includes('خطورة') || text.includes('احتيال') || text.includes('تلاعب') || text.includes('مخاطر')) {
      return (
        <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center border border-red-100 shrink-0">
          <ShieldAlert className="w-5 h-5 animate-pulse" />
        </div>
      );
    }
    if (text.includes('ميزانية') || text.includes('أموال') || text.includes('صرف') || text.includes('مالي')) {
      return (
        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100 shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
      );
    }
    return (
      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shrink-0">
        <Info className="w-5 h-5" />
      </div>
    );
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 max-h-[700px] flex flex-col" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-5 mb-5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center relative">
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -left-1 w-5 h-5 bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-md animate-bounce">
                {unreadCount}
              </span>
            )}
          </div>
          <div>
            <h3 className="font-sans font-black text-slate-900 text-lg">مركز التنبيهات والتحذيرات</h3>
            <p className="text-xs text-slate-400 font-sans font-medium mt-0.5">متابعة الأنشطة التشغيلية لحظة بلحظة</p>
          </div>
        </div>

        {unreadCount > 0 && (
          <button 
            onClick={handleMarkAllAsRead}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-sans font-bold text-emerald-600 hover:bg-emerald-50 transition-all border border-emerald-100/30"
          >
            <Check className="w-4 h-4" />
            تحديد الكل كمقروء
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-4 shrink-0">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-2 rounded-xl text-xs font-sans font-black transition-all ${
            filter === 'all'
              ? 'bg-slate-950 text-white'
              : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
          }`}
        >
          الكل ({processedNotifications.length})
        </button>
        <button
          onClick={() => setFilter('unread')}
          className={`px-4 py-2 rounded-xl text-xs font-sans font-black transition-all relative ${
            filter === 'unread'
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
          }`}
        >
          غير المقروءة 
          {unreadCount > 0 && (
            <span className="mr-1 inline-block w-2 h-2 bg-red-400 rounded-full" />
          )}
        </button>
        <button
          onClick={() => setFilter('risk')}
          className={`px-4 py-2 rounded-xl text-xs font-sans font-black transition-all ${
            filter === 'risk'
              ? 'bg-red-500 text-white'
              : 'bg-red-50/50 text-red-600 border border-red-100/20 hover:bg-red-50'
          }`}
        >
          أمن المخاطر والاحتيال ({stats.riskCount})
        </button>
        <button
          onClick={() => setFilter('system')}
          className={`px-4 py-2 rounded-xl text-xs font-sans font-black transition-all ${
            filter === 'system'
              ? 'bg-blue-500 text-white'
              : 'bg-blue-50/50 text-blue-600 border border-blue-100/20 hover:bg-blue-50'
          }`}
        >
          تحديثات النظام ({stats.systemCount})
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4 shrink-0">
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs font-bold text-slate-600">
          <option value="all">كل الأنواع</option>
          <option value="decision_due_soon">قرار يقترب موعده</option>
          <option value="decision_overdue">قرار متأخر</option>
          <option value="action_overdue">تكليف متأخر</option>
          <option value="request_needs_approval">طلب يحتاج اعتماد</option>
          <option value="budget_near_limit">ميزانية 80%</option>
          <option value="budget_exceeded">ميزانية 100%</option>
          <option value="ocr_failed">فشل OCR</option>
          <option value="sensitive_operation">عملية حساسة</option>
        </select>
        <select value={severityFilter} onChange={e => setSeverityFilter(e.target.value)} className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs font-bold text-slate-600">
          <option value="all">كل درجات الخطورة</option>
          <option value="low">منخفضة</option>
          <option value="medium">متوسطة</option>
          <option value="high">عالية</option>
          <option value="critical">حرجة</option>
        </select>
      </div>

      {/* Notification List */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-1 divide-y divide-slate-50">
        {filteredNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-50 text-slate-300 flex items-center justify-center mb-4 border border-slate-100">
              <Check className="w-8 h-8" />
            </div>
            <p className="text-sm font-sans font-black text-slate-700">لا توجد تنبيهات نشطة</p>
            <p className="text-xs font-sans font-bold text-slate-400 mt-1">لقد قرأت جميع التنبيهات في هذا الفلتر</p>
          </div>
        ) : (
          filteredNotifications.map((notif) => {
            const isRead = !isNotificationUnread(notif, user.uid);
            const isEscalation = notif.title.includes('تصعيد') || notif.title.includes('حرج') || notif.title.includes('مخاطر عالية');

            return (
              <div 
                key={notif.id}
                className={`pt-3 pb-2 transition-all flex items-start gap-3.5 group rounded-2xl p-2 ${
                  !isRead ? 'bg-slate-50/70 border-r-4 border-emerald-500' : ''
                }`}
              >
                {getNotificationIcon(notif.title, notif.message)}
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className={`font-sans text-sm tracking-tight leading-tight ${!isRead ? 'font-black text-slate-900' : 'font-bold text-slate-700'}`}>
                      {notif.title}
                    </h4>
                    
                    {isEscalation && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[9px] font-sans font-black bg-red-100 text-red-700 uppercase tracking-wider shrink-0">
                        سجل تصعيد
                      </span>
                    )}
                    {notif.severity && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-lg text-[9px] font-sans font-black bg-slate-100 text-slate-600 shrink-0">
                        {notif.severity}
                      </span>
                    )}
                  </div>

                  <p className="text-slate-500 font-sans text-xs font-medium mt-1 leading-relaxed">
                    {notif.message}
                  </p>

                  <div className="flex items-center justify-between mt-2 pt-1">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-sans font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(notif.createdAt).toLocaleString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}
                    </div>

                    <div className="flex items-center gap-2">
                      {!isRead && (
                        <button 
                          onClick={() => handleMarkAsRead(notif)}
                          className="text-[10px] font-sans font-black text-slate-500 hover:text-slate-900 transition-all flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200"
                        >
                          <Check className="w-3 h-3" />
                          قرأت هذا التنبيه
                        </button>
                      )}
                      
                      {notif.data?.actionLink && onNavigate && (
                        <button
                          onClick={() => {
                            if (!isRead) handleMarkAsRead(notif);
                            onNavigate(notif.data.actionLink);
                          }}
                          className="text-[10px] font-sans font-black text-emerald-600 hover:text-emerald-800 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          استعراض الطلب
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
