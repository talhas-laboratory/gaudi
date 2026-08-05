import type {
  NotificationCategory,
  NotificationPreference,
} from '../model/notification-preference.js';

export function shouldDeliver(
  category: NotificationCategory,
  preference: NotificationPreference,
): boolean {
  if (category === 'security_alert') return true;
  return preference.enabled;
}
