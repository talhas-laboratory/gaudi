export const notificationPreferenceMigration = {
  id: '001-notification-preferences',
  up: `
    create table notification_preferences (
      workspace_id text primary key,
      enabled integer not null,
      revision integer not null
    );
  `,
  down: 'drop table notification_preferences;',
} as const;
