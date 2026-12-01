import { AppNotification, StaffUser } from '../types/retail';

export function getVisibleNotificationsForUser(
  notifications: AppNotification[],
  activeUser: StaffUser | null,
  canApproveExpenses: boolean
): AppNotification[] {
  if (!activeUser) return [];
  const isApprover = activeUser.role === 'ADMIN' || canApproveExpenses;
  return notifications.filter((n) => {
    if (n.targetUserIds && n.targetUserIds.length > 0) {
      if (n.targetUserIds.includes(activeUser.id)) return true;
      return Boolean(n.forApprovers && isApprover);
    }
    return Boolean(n.forApprovers && isApprover);
  });
}

export function isNotificationReadByUser(
  notification: AppNotification,
  userId: string | undefined
): boolean {
  if (!userId) return true;
  return Array.isArray(notification.readByUserIds) && notification.readByUserIds.includes(userId);
}

export function getUnreadNotificationsForUser(
  notifications: AppNotification[],
  activeUser: StaffUser | null,
  canApproveExpenses: boolean
): AppNotification[] {
  if (!activeUser) return [];
  return getVisibleNotificationsForUser(notifications, activeUser, canApproveExpenses).filter(
    (n) => !isNotificationReadByUser(n, activeUser.id)
  );
}
