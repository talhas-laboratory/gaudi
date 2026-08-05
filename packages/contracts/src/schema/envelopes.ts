import { Type } from '@sinclair/typebox';
import type { Static, TSchema } from '@sinclair/typebox';

import {
  ActorIdSchema,
  CommandIdSchema,
  CorrelationIdSchema,
  EventIdSchema,
  GAUDI_SCHEMA_DRAFT,
  GaudiIdSchema,
  IdempotencyKeySchema,
  NonEmptyNameSchema,
  PositiveRevisionSchema,
  TenantIdSchema,
  WorkspaceIdSchema,
} from './common.js';
import { UtcTimestampSchema } from './timestamp.js';

const CausationIdSchema = Type.Union([GaudiIdSchema, Type.Null()]);
const OptionalCausationIdSchema = Type.Optional(GaudiIdSchema);

export const RecordMetaSchema = Type.Object(
  {
    id: GaudiIdSchema,
    tenantId: TenantIdSchema,
    workspaceId: WorkspaceIdSchema,
    revision: PositiveRevisionSchema,
    createdAt: UtcTimestampSchema,
    createdByActorId: ActorIdSchema,
    correlationId: CorrelationIdSchema,
    causationId: CausationIdSchema,
  },
  {
    $id: 'gaudi://contracts/envelopes/record-meta',
    $schema: GAUDI_SCHEMA_DRAFT,
    title: 'Record metadata',
    additionalProperties: false,
    'x-gaudi-schema-version': 1,
  },
);

export type RecordMeta = Static<typeof RecordMetaSchema>;

export function CommandEnvelopeSchema<TPayload extends TSchema>(payload: TPayload) {
  return Type.Object(
    {
      commandId: CommandIdSchema,
      commandType: NonEmptyNameSchema,
      idempotencyKey: IdempotencyKeySchema,
      tenantId: TenantIdSchema,
      workspaceId: WorkspaceIdSchema,
      actorId: ActorIdSchema,
      expectedRevision: Type.Optional(PositiveRevisionSchema),
      correlationId: CorrelationIdSchema,
      causationId: OptionalCausationIdSchema,
      issuedAt: UtcTimestampSchema,
      payload,
    },
    {
      $id: 'gaudi://contracts/envelopes/command',
      $schema: GAUDI_SCHEMA_DRAFT,
      title: 'Command envelope',
      additionalProperties: false,
      'x-gaudi-schema-version': 1,
    },
  );
}

export type CommandEnvelope<TPayload> = {
  commandId: Static<typeof CommandIdSchema>;
  commandType: string;
  idempotencyKey: Static<typeof IdempotencyKeySchema>;
  tenantId: Static<typeof TenantIdSchema>;
  workspaceId: Static<typeof WorkspaceIdSchema>;
  actorId: Static<typeof ActorIdSchema>;
  expectedRevision?: number;
  correlationId: Static<typeof CorrelationIdSchema>;
  causationId?: Static<typeof GaudiIdSchema>;
  issuedAt: Static<typeof UtcTimestampSchema>;
  payload: TPayload;
};

export function EventEnvelopeSchema<TPayload extends TSchema>(payload: TPayload) {
  return Type.Object(
    {
      eventId: EventIdSchema,
      eventType: NonEmptyNameSchema,
      schemaVersion: Type.Integer({ minimum: 1 }),
      tenantId: TenantIdSchema,
      workspaceId: WorkspaceIdSchema,
      aggregateType: NonEmptyNameSchema,
      aggregateId: GaudiIdSchema,
      aggregateRevision: PositiveRevisionSchema,
      occurredAt: UtcTimestampSchema,
      actorId: ActorIdSchema,
      correlationId: CorrelationIdSchema,
      causationId: CausationIdSchema,
      payload,
    },
    {
      $id: 'gaudi://contracts/envelopes/event',
      $schema: GAUDI_SCHEMA_DRAFT,
      title: 'Event envelope',
      additionalProperties: false,
      'x-gaudi-schema-version': 1,
    },
  );
}

export type EventEnvelope<TPayload> = {
  eventId: Static<typeof EventIdSchema>;
  eventType: string;
  schemaVersion: number;
  tenantId: Static<typeof TenantIdSchema>;
  workspaceId: Static<typeof WorkspaceIdSchema>;
  aggregateType: string;
  aggregateId: Static<typeof GaudiIdSchema>;
  aggregateRevision: number;
  occurredAt: Static<typeof UtcTimestampSchema>;
  actorId: Static<typeof ActorIdSchema>;
  correlationId: Static<typeof CorrelationIdSchema>;
  causationId: Static<typeof CausationIdSchema>;
  payload: TPayload;
};

export const ErrorCodeSchema = Type.Union(
  [
    Type.Literal('VALIDATION_FAILED'),
    Type.Literal('UNAUTHENTICATED'),
    Type.Literal('UNAUTHORIZED'),
    Type.Literal('NOT_FOUND'),
    Type.Literal('TENANT_SCOPE_VIOLATION'),
    Type.Literal('STALE_REVISION'),
    Type.Literal('IDEMPOTENCY_CONFLICT'),
    Type.Literal('ILLEGAL_TRANSITION'),
    Type.Literal('MISSING_PREREQUISITE'),
    Type.Literal('POLICY_BLOCKED'),
    Type.Literal('APPROVAL_REQUIRED'),
    Type.Literal('CAPABILITY_UNAVAILABLE'),
    Type.Literal('SOURCE_STALE'),
    Type.Literal('CONTEXT_INSUFFICIENT'),
    Type.Literal('DERIVATION_UNSUPPORTED'),
    Type.Literal('EVALUATION_FAILED'),
    Type.Literal('RUN_INTERRUPTED'),
    Type.Literal('CONFLICTED'),
  ],
  {
    $id: 'gaudi://contracts/errors/code',
    $schema: GAUDI_SCHEMA_DRAFT,
    title: 'GAUDI error code',
    'x-gaudi-schema-version': 1,
  },
);

export type ErrorCode = Static<typeof ErrorCodeSchema>;

export const ErrorEnvelopeSchema = Type.Object(
  {
    code: ErrorCodeSchema,
    message: Type.String({ minLength: 1, maxLength: 1024 }),
    retryable: Type.Boolean(),
    correlationId: CorrelationIdSchema,
    details: Type.Optional(Type.Record(Type.String({ minLength: 1 }), Type.Unknown())),
  },
  {
    $id: 'gaudi://contracts/envelopes/error',
    $schema: GAUDI_SCHEMA_DRAFT,
    title: 'Error envelope',
    additionalProperties: false,
    'x-gaudi-schema-version': 1,
  },
);

export type ErrorEnvelope = Static<typeof ErrorEnvelopeSchema>;
