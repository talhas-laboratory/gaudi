export type NotificationCategory = 'security_alert' | 'product_updates' | 'mentions';

export interface NotificationPreference {
  workspaceId: string;
  enabled: boolean;
  revision: number;
}

export interface NotificationPreferenceStore {
  findByWorkspace(workspaceId: string): Promise<NotificationPreference | undefined>;
  save(preference: NotificationPreference): Promise<void>;
}
