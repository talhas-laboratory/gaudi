import { createHash } from 'node:crypto';

import type { TSchema } from '@sinclair/typebox';

export const CANONICALIZATION_VERSION = 'gaudi-json-c14n-v1';
export const SCHEMA_HASH_ALGORITHM = 'sha256';

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([key, nested]) => [key, sortValue(nested)]),
    );
  }
  return value;
}

export function serializeSchema(schema: TSchema): string {
  return JSON.stringify(sortValue(schema));
}

export function hashSchema(schema: TSchema): string {
  return createHash(SCHEMA_HASH_ALGORITHM).update(serializeSchema(schema)).digest('hex');
}
