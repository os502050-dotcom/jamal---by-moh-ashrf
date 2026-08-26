import * as React from 'react';
import { useState } from 'react';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '../../lib/utils';
import { User, Notification } from '../../types';
import { useOrganization } from '../dashboard/OrganizationContext';
import { useEnterpriseStore } from '../../modules/store/useEnterpriseStore';
import {
  getNotificationReadBy,
  isNotificationForUser,
  isNotificationUnread,
  persistNotificationRead,
  persistNotificationsRead,
} from '../../lib/notifications/readStatus';

interface NotificationBellProps {
  notifications: Notification[];
  user: User | null;
  onNavigate: (tab: string) => void;
}

const toArabicDigits = (str: string | number) => str.toString();

const formatTime = (dateInput: string | number | Date | undefined | null) => {
  if (!dateInput) return '';
  try {
    const date = (typeof dateInput === 'string' || typeof dateInput === 'number') ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return dateInput.toString();
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return "\u200E" + toArabicDigits(`${hours}:${minutes}`);
  } catch (e) {
    return dateInput.toString();
  }
};

const requireNotificationOrgId = (activeOrgId: string | null) => {
  if (!activeOrgId) {
    throw new Error('activeOrgId is required to update notifications.');
  }
  return activeOrgId;
};

export function NotificationBell({ notifications, user, onNavigate }: NotificationBellProps) {
  const { activeOrgId } = useOrganization();
  const markNotificationsReadLocally = useEnterpriseStore((state) => state.markNotificationsReadLocally);
  const [isOpen, setIsOpen] = useState(false);

  if (!user) return null;

  const filteredNotifications = notifications
    .filter((n) => isNotificationForUser(n, user))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const unreadCount = filteredNotifications.filter((n) => isNotificationUnread(n, user.uid)).length;

  const markAsRead = async (notification: Notification) => {
    if (!isNotificationUnread(notification, user.uid)) return;

    try {
      const organizationId = requireNotificationOrgId(activeOrgId);
      markNotificationsReadLocally([notification.id], user.uid);
      await persistNotificationRead(organizationId, notification, user.uid);
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
      toast.error('تعذر تحديد الإشعار كمقروء. حاول مرة أخرى.');
    }
  };

  const handleNotificationClick = async (n: Notification) => {
    await markAsRead(n);
    setIsOpen(false);

    if (n.data?.type === 'message') {
      onNavigate('correspondence');
    } else if (n.data?.type === 'request' || n.data?.requestId) {
      onNavigate('requests');
    } else if (n.data?.actionLink) {
      onNavigate(n.data.actionLink);
    } else if (n.relatedModule === 'board' || n.relatedModule === 'meetings') {
      onNavigate('admin-board');
    } else if (n.relatedModule === 'documents') {
      onNavigate('policy-minutes');
    }
  };

  const markAllAsRead = async () => {
    const unread = filteredNotifications.filter((n) => isNotificationUnread(n, user.uid));
    if (unread.length === 0) return;

    try {
      const organizationId = requireNotificationOrgId(activeOrgId);
      markNotificationsReadLocally(
        unread.map((n) => n.id),
        user.uid
      );
      await persistNotificationsRead(organizationId, unread, user.uid, user);
    } catch (err) {
      console.error('Failed to mark all notifications as read:', err);
      toast.error('تعذر تحديد جميع الإشعارات كمقروءة. حاول مرة أخرى.');
    }
  };

  return (
    <div className="relative">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 text-white text-[9px] font-black flex items-center justify-center rounded-full border-2 border-white">
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)}></div>
          <div className="absolute left-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-100 z-50 overflow-hidden text-right" dir="rtl">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <span className="font-black text-slate-900 text-xs">الإشعارات</span>
              {unreadCount > 0 && (
                <button 
                  onClick={markAllAsRead}
                  className="text-xs text-emerald-600 hover:text-emerald-700 font-extrabold cursor-pointer"
                >
                  تحديد الكل كمقروء
                </button>
              )}
            </div>
            <div className="max-h-96 overflow-y-auto">
              {filteredNotifications.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <Bell className="w-10 h-10 mx-auto mb-2 opacity-20" />
                  <p className="text-xs font-bold">لا توجد إشعارات حالياً</p>
                </div>
              ) : (
                filteredNotifications.map(n => (
                  <div 
                    key={n.id} 
                    onClick={() => handleNotificationClick(n)}
                    className={cn(
                      "p-4 border-b border-slate-50 cursor-pointer hover:bg-slate-50 transition-colors",
                      isNotificationUnread(n, user.uid) && "bg-emerald-50/50"
                    )}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <h5 className="font-extrabold text-slate-900 text-xs">{n.title}</h5>
                      <span className="text-[9px] text-slate-400">{formatTime(n.createdAt)}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed mb-2 font-medium">{n.message}</p>
                    {n.data && (
                      <div className="bg-white/50 p-2 rounded-lg text-[10px] text-slate-500 space-y-1">
                        {n.data.beneficiaryName && <p>المستفيد: {n.data.beneficiaryName}</p>}
                        {n.data.requestId && <p>رقم الطلب: {n.data.requestId}</p>}
                        {n.data.amount && <p>المبلغ: {n.data.amount} ج.م</p>}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
