import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';

import { GaudiIdSchema, GAUDI_SCHEMA_DRAFT, GAUDI_SCHEMA_VERSION } from './common.js';
import { UtcTimestampSchema } from './timestamp.js';

export const EvaluationDecisionSchema = Type.Union([
  Type.Literal('PASS'),
  Type.Literal('FAIL'),
  Type.Literal('UNKNOWN'),
  Type.Literal('BLOCKED'),
]);

export const EvaluationResultSchema = Type.Object(
  {
    schemaVersion: Type.Literal(1),
    decision: EvaluationDecisionSchema,
    ruleIds: Type.Array(Type.String({ minLength: 1, maxLength: 256 }), { minItems: 1 }),
    reasons: Type.Array(Type.String({ minLength: 1, maxLength: 2_000 }), { minItems: 1 }),
    evidenceRefs: Type.Array(Type.String({ minLength: 1, maxLength: 512 })),
    evaluatorVersion: Type.String({ minLength: 1, maxLength: 128 }),
    policySnapshotId: Type.Union([GaudiIdSchema, Type.Null()]),
    evaluatedAt: UtcTimestampSchema,
  },
  {
    $id: 'gaudi://contracts/evaluation/evaluation-result',
    $schema: GAUDI_SCHEMA_DRAFT,
    title: 'Versioned evaluator result',
    additionalProperties: false,
    'x-gaudi-schema-version': GAUDI_SCHEMA_VERSION,
  },
);

export type EvaluationDecision = Static<typeof EvaluationDecisionSchema>;
export type EvaluationResultContract = Static<typeof EvaluationResultSchema>;
