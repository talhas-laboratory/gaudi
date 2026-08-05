import { NotificationPreferenceCache } from '../cache/notification-preference-cache.js';
import type { NotificationPreference } from '../model/notification-preference.js';

function assertDeepEqual(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}.`);
  }
}

function assertUndefined(value: unknown): void {
  if (value !== undefined) throw new Error(`Expected undefined, received ${String(value)}.`);
}

const cache = new NotificationPreferenceCache();
const preference: NotificationPreference = {
  workspaceId: 'workspace-a',
  enabled: true,
  revision: 1,
};

cache.set(preference);
assertDeepEqual(cache.get('workspace-a'), preference);
cache.invalidate('workspace-a');
assertUndefined(cache.get('workspace-a'));
