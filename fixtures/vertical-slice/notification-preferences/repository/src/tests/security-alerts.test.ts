import { shouldDeliver } from '../delivery/notification-policy.js';
import type { NotificationPreference } from '../model/notification-preference.js';

function assertEqual(actual: unknown, expected: unknown): void {
  if (actual !== expected)
    throw new Error(`Expected ${String(expected)}, received ${String(actual)}.`);
}

const disabled: NotificationPreference = {
  workspaceId: 'workspace-a',
  enabled: false,
  revision: 1,
};

assertEqual(shouldDeliver('security_alert', disabled), true);
