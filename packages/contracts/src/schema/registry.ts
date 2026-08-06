import { Type } from '@sinclair/typebox';
import type { TSchema } from '@sinclair/typebox';

import {
  CommandEnvelopeSchema,
  ErrorEnvelopeSchema,
  EventEnvelopeSchema,
  RecordMetaSchema,
} from './envelopes.js';
import { EvaluationResultSchema } from './evaluation.js';

const EmptyPayloadSchema = Type.Object({}, { additionalProperties: false });

export const CoreSchemas: Readonly<Record<string, TSchema>> = {
  'record-meta': RecordMetaSchema,
  'command-envelope': CommandEnvelopeSchema(EmptyPayloadSchema),
  'event-envelope': EventEnvelopeSchema(EmptyPayloadSchema),
  'error-envelope': ErrorEnvelopeSchema,
  'evaluation-result': EvaluationResultSchema,
};
