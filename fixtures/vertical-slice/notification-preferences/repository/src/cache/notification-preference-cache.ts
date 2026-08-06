import type { NotificationPreference } from '../model/notification-preference.js';

export class NotificationPreferenceCache {
  private readonly values = new Map<string, NotificationPreference>();

  get(workspaceId: string): NotificationPreference | undefined {
    return this.values.get(workspaceId);
  }

  set(preference: NotificationPreference): void {
    this.values.set(preference.workspaceId, preference);
  }

  invalidate(workspaceId: string): void {
    this.values.delete(workspaceId);
  }
}
