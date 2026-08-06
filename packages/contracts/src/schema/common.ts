import { Type } from '@sinclair/typebox';
import type { TSchema, TUnsafe } from '@sinclair/typebox';

export const GAUDI_SCHEMA_DRAFT = 'https://json-schema.org/draft/2020-12/schema';
export const GAUDI_SCHEMA_VERSION = 1;

type Brand<Value extends string, Name extends string> = Value & {
  readonly __gaudiBrand: Name;
};

export type GaudiId = Brand<string, 'GaudiId'>;
export type TenantId = Brand<string, 'TenantId'>;
export type WorkspaceId = Brand<string, 'WorkspaceId'>;
export type ActorId = Brand<string, 'ActorId'>;
export type CommandId = Brand<string, 'CommandId'>;
export type EventId = Brand<string, 'EventId'>;
export type CorrelationId = Brand<string, 'CorrelationId'>;
export type IdempotencyKey = Brand<string, 'IdempotencyKey'>;

const ID_PAYLOAD = '[A-Za-z0-9][A-Za-z0-9-]{7,127}';

function idSchema<T extends string>(id: string, prefix: string, title: string): TUnsafe<T> {
  return Type.String({
    $id: id,
    $schema: GAUDI_SCHEMA_DRAFT,
    title,
    type: 'string',
    pattern: `^${prefix}_${ID_PAYLOAD}$`,
    minLength: prefix.length + 1 + 8,
    maxLength: prefix.length + 1 + 128,
    'x-gaudi-schema-version': GAUDI_SCHEMA_VERSION,
  }) as unknown as TUnsafe<T>;
}

export const GaudiIdSchema = Type.String({
  $id: 'gaudi://contracts/ids/gaudi-id',
  $schema: GAUDI_SCHEMA_DRAFT,
  title: 'GAUDI identifier',
  type: 'string',
  pattern: `^[a-z][a-z0-9]{1,31}_${ID_PAYLOAD}$`,
  minLength: 10,
  maxLength: 161,
  'x-gaudi-schema-version': GAUDI_SCHEMA_VERSION,
}) as unknown as TUnsafe<GaudiId>;

export const TenantIdSchema = idSchema<TenantId>(
  'gaudi://contracts/ids/tenant-id',
  'ten',
  'Tenant identifier',
);

export const WorkspaceIdSchema = idSchema<WorkspaceId>(
  'gaudi://contracts/ids/workspace-id',
  'wsp',
  'Workspace identifier',
);

export const ActorIdSchema = idSchema<ActorId>(
  'gaudi://contracts/ids/actor-id',
  'act',
  'Actor identifier',
);

export const CommandIdSchema = idSchema<CommandId>(
  'gaudi://contracts/ids/command-id',
  'cmd',
  'Command identifier',
);

export const EventIdSchema = idSchema<EventId>(
  'gaudi://contracts/ids/event-id',
  'evt',
  'Event identifier',
);

export const CorrelationIdSchema = idSchema<CorrelationId>(
  'gaudi://contracts/ids/correlation-id',
  'cor',
  'Correlation identifier',
);

export const IdempotencyKeySchema = Type.String({
  $id: 'gaudi://contracts/ids/idempotency-key',
  $schema: GAUDI_SCHEMA_DRAFT,
  title: 'Idempotency key',
  type: 'string',
  minLength: 1,
  maxLength: 256,
  pattern: '^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$',
  'x-gaudi-schema-version': GAUDI_SCHEMA_VERSION,
}) as unknown as TUnsafe<IdempotencyKey>;

export const NonEmptyNameSchema = Type.String({
  minLength: 1,
  maxLength: 128,
  pattern: '^[A-Za-z][A-Za-z0-9._:-]*$',
});

export const PositiveRevisionSchema = Type.Integer({
  minimum: 1,
  maximum: Number.MAX_SAFE_INTEGER,
});

export type SchemaWithMetadata = TSchema & {
  $id: string;
  'x-gaudi-schema-version': number;
};

export function schemaMetadata(
  id: string,
  title: string,
): {
  $id: string;
  title: string;
  $schema: string;
  'x-gaudi-schema-version': number;
} {
  return {
    $id: id,
    title,
    $schema: GAUDI_SCHEMA_DRAFT,
    'x-gaudi-schema-version': GAUDI_SCHEMA_VERSION,
  };
}
