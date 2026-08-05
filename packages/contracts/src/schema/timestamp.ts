import { FormatRegistry } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import type { TUnsafe } from '@sinclair/typebox';

import { GAUDI_SCHEMA_DRAFT } from './common.js';

export type UtcTimestamp = string & { readonly __gaudiBrand: 'UtcTimestamp' };

const UTC_TIMESTAMP_PATTERN = '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$';

function isUtcTimestamp(value: string): boolean {
  if (!new RegExp(UTC_TIMESTAMP_PATTERN).test(value)) return false;
  const parsed = Date.parse(value);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString() === value;
}

FormatRegistry.Set('gaudi-utc-timestamp', isUtcTimestamp);

export const UtcTimestampSchema = Type.String({
  $id: 'gaudi://contracts/time/utc-timestamp',
  $schema: GAUDI_SCHEMA_DRAFT,
  title: 'UTC timestamp',
  type: 'string',
  format: 'gaudi-utc-timestamp',
  pattern: UTC_TIMESTAMP_PATTERN,
  description: 'Canonical UTC ISO 8601 instant with millisecond precision.',
  'x-gaudi-schema-version': 1,
}) as unknown as TUnsafe<UtcTimestamp>;
