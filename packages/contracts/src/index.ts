import { Value } from '@sinclair/typebox/value';
import type { Static, TSchema } from '@sinclair/typebox';

export function checkSchema<TSchemaType extends TSchema>(
  schema: TSchemaType,
  value: unknown,
): value is Static<TSchemaType> {
  return Value.Check(schema, value);
}

export {
  ActorIdSchema,
  CommandIdSchema,
  CorrelationIdSchema,
  GAUDI_SCHEMA_DRAFT,
  GAUDI_SCHEMA_VERSION,
  GaudiIdSchema,
  IdempotencyKeySchema,
  TenantIdSchema,
  WorkspaceIdSchema,
  type ActorId,
  type CommandId,
  type CorrelationId,
  type GaudiId,
  type IdempotencyKey,
  type TenantId,
  type WorkspaceId,
} from './schema/common.js';
export {
  CommandEnvelopeSchema,
  ErrorCodeSchema,
  ErrorEnvelopeSchema,
  EventEnvelopeSchema,
  RecordMetaSchema,
  type CommandEnvelope,
  type ErrorCode,
  type ErrorEnvelope,
  type EventEnvelope,
  type RecordMeta,
} from './schema/envelopes.js';
export {
  DeterminationSchema,
  EpistemicStatusSchema,
  type Determination,
  type EpistemicStatus,
} from './schema/epistemic.js';
export {
  EvaluationDecisionSchema,
  EvaluationResultSchema,
  type EvaluationDecision,
  type EvaluationResultContract,
} from './schema/evaluation.js';
export {
  CANONICALIZATION_VERSION,
  hashCanonicalJson,
  SCHEMA_HASH_ALGORITHM,
  serializeCanonicalJson,
  hashSchema,
  serializeSchema,
} from './schema/serialization.js';
export type { TSchema } from '@sinclair/typebox';
export { CoreSchemas } from './schema/registry.js';
export { UtcTimestampSchema, type UtcTimestamp } from './schema/timestamp.js';
