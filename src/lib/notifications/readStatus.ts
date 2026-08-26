import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '../../firebase';
import { isSystemAdminRole } from '../../constants/roles';
import { Notification, User } from '../../types';

type NotificationDoc = Notification & { organizationId?: string };

export const getNotificationReadBy = (notification: Notification): string[] =>
  notification.readBy ?? [];

const isDirectNotificationRecipient = (notification: Notification, userId: string): boolean =>
  notification.recipientId === userId || notification.targetUserId === userId;

export const isNotificationUnread = (notification: Notification, userId: string): boolean => {
  if (getNotificationReadBy(notification).includes(userId)) return false;
  if (isDirectNotificationRecipient(notification, userId) && notification.isRead === true) {
    return false;
  }
  return true;
};

/** Mirrors org-scoped Firestore notification update rules. */
export const canUserMarkNotificationAsRead = (
  notification: Notification,
  user: User
): boolean => {
  if (notification.recipientId === user.uid || notification.targetUserId === user.uid) {
    return true;
  }
  if (notification.recipientRole === user.role || notification.targetRole === user.role) {
    return true;
  }
  if (
    isSystemAdminRole(user.role) &&
    !notification.recipientId &&
    !notification.recipientRole &&
    !notification.targetUserId &&
    !notification.targetRole
  ) {
    return true;
  }
  return false;
};

export const isNotificationForUser = (notification: Notification, user: User): boolean =>
  canUserMarkNotificationAsRead(notification, user);

export const buildNotificationReadUpdate = (
  notification: Notification,
  userId: string,
  organizationId: string
): Record<string, unknown> => {
  const update: Record<string, unknown> = {
    readBy: arrayUnion(userId),
  };

  const docOrgId = (notification as NotificationDoc).organizationId?.trim();
  if (docOrgId !== organizationId) {
    update.organizationId = organizationId;
  }

  // Role/broadcast notifications are shared — only track per-user readBy.
  const isDirectRecipient =
    notification.recipientId === userId || notification.targetUserId === userId;
  if (isDirectRecipient) {
    update.isRead = true;
  }

  return update;
};

export async function persistNotificationRead(
  organizationId: string,
  notification: Notification,
  userId: string
): Promise<void> {
  if (!organizationId?.trim()) {
    throw new Error('organizationId is required to persist notification read state.');
  }
  const ref = doc(db, 'organizations', organizationId, 'notifications', notification.id);
  const update = buildNotificationReadUpdate(notification, userId, organizationId);
  try {
    await updateDoc(ref, update);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to mark notification ${notification.id} as read for org ${organizationId}: ${message}`
    );
  }
}

export async function persistNotificationsRead(
  organizationId: string,
  notifications: Notification[],
  userId: string,
  user?: User
): Promise<void> {
  const unread = notifications.filter((n) => isNotificationUnread(n, userId));
  const persistable = user ? unread.filter((n) => canUserMarkNotificationAsRead(n, user)) : unread;

  if (persistable.length === 0) {
    if (unread.length > 0) {
      throw new Error('No persistable unread notifications for this user.');
    }
    return;
  }

  const results = await Promise.allSettled(
    persistable.map((notification) => persistNotificationRead(organizationId, notification, userId))
  );

  const failures = results.filter(
    (result): result is PromiseRejectedResult => result.status === 'rejected'
  );

  if (failures.length > 0 && failures.length === persistable.length) {
    throw failures[0].reason;
  }

  if (failures.length > 0) {
    console.warn(
      `Marked ${persistable.length - failures.length}/${persistable.length} notifications as read.`,
      failures.map((failure) => failure.reason)
    );
  }
}
