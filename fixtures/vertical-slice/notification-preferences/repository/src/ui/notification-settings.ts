import type { NotificationPreference } from '../model/notification-preference.js';

export function renderNotificationSettings(preference: NotificationPreference): string {
  const checked = preference.enabled ? ' checked' : '';
  return `<input name="optional-notifications" type="checkbox"${checked}>`;
}
