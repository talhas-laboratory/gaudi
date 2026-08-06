import type {
  NotificationPreference,
  NotificationPreferenceStore,
} from '../model/notification-preference.js';

export async function getWorkspaceNotificationSettings(
  store: NotificationPreferenceStore,
  workspaceId: string,
): Promise<NotificationPreference | undefined> {
  return store.findByWorkspace(workspaceId);
}

export async function updateWorkspaceNotificationSettings(
  store: NotificationPreferenceStore,
  preference: NotificationPreference,
): Promise<void> {
  await store.save(preference);
}
