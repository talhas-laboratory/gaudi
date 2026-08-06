import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import {
  CommandEnvelopeSchema,
  CoreSchemas,
  DeterminationSchema,
  EpistemicStatusSchema,
  ErrorEnvelopeSchema,
  EvaluationResultSchema,
  GaudiIdSchema,
  RecordMetaSchema,
  UtcTimestampSchema,
  hashSchema,
  serializeSchema,
} from '../dist/index.js';

const packageDirectory = path.dirname(fileURLToPath(import.meta.url));
const schemaDirectory = path.resolve(packageDirectory, '../schemas');
const validIds = {
  actorId: 'act_12345678',
  commandId: 'cmd_12345678',
  correlationId: 'cor_12345678',
  eventId: 'evt_12345678',
  id: 'rec_12345678',
  tenantId: 'ten_12345678',
  workspaceId: 'wsp_12345678',
};
const timestamp = '2026-08-05T16:00:00.000Z';

test('accepts canonical IDs and rejects malformed IDs', () => {
  assert.equal(Value.Check(GaudiIdSchema, validIds.id), true);
  assert.equal(Value.Check(GaudiIdSchema, 'not-an-id'), false);
  assert.equal(Value.Check(GaudiIdSchema, 'rec_short'), false);
  assert.equal(Value.Check(GaudiIdSchema, 'REC_12345678'), false);
});

test('accepts canonical UTC instants and rejects invalid timestamps', () => {
  assert.equal(Value.Check(UtcTimestampSchema, timestamp), true);
  assert.equal(Value.Check(UtcTimestampSchema, '2026-08-05T16:00:00+00:00'), false);
  assert.equal(Value.Check(UtcTimestampSchema, '2026-02-30T16:00:00.000Z'), false);
  assert.equal(Value.Check(UtcTimestampSchema, 'not-a-timestamp'), false);
});

test('rejects unknown fields and invalid enum values at contract boundaries', () => {
  const recordMeta = {
    id: validIds.id,
    tenantId: validIds.tenantId,
    workspaceId: validIds.workspaceId,
    revision: 1,
    createdAt: timestamp,
    createdByActorId: validIds.actorId,
    correlationId: validIds.correlationId,
    causationId: null,
  };
  assert.equal(Value.Check(RecordMetaSchema, recordMeta), true);
  assert.equal(Value.Check(RecordMetaSchema, { ...recordMeta, unexpected: true }), false);
  assert.equal(Value.Check(EpistemicStatusSchema, 'possible'), false);
  assert.equal(Value.Check(DeterminationSchema, 'certain'), false);
  assert.equal(
    Value.Check(ErrorEnvelopeSchema, {
      code: 'NOT_A_GAUDI_ERROR',
      message: 'bad',
      retryable: false,
      correlationId: validIds.correlationId,
    }),
    false,
  );
  assert.equal(
    Value.Check(EvaluationResultSchema, {
      schemaVersion: 1,
      decision: 'PASS',
      ruleIds: ['workspace.active'],
      reasons: ['workspace is active'],
      evidenceRefs: [],
      evaluatorVersion: 'seed-v1',
      policySnapshotId: null,
      evaluatedAt: timestamp,
    }),
    true,
  );
  assert.equal(
    Value.Check(EvaluationResultSchema, {
      schemaVersion: 1,
      decision: 'PASS',
      ruleIds: [],
      reasons: ['workspace is active'],
      evidenceRefs: [],
      evaluatorVersion: 'seed-v1',
      policySnapshotId: null,
      evaluatedAt: timestamp,
    }),
    false,
  );
});

test('validates a typed command envelope and rejects missing required fields', () => {
  const payload = {
    action: 'ping',
  };
  const schema = CommandEnvelopeSchema(
    Type.Object({ action: Type.Literal('ping') }, { additionalProperties: false }),
  );
  const command = {
    commandId: validIds.commandId,
    commandType: 'CreateWorkspace',
    idempotencyKey: 'create-workspace-1',
    tenantId: validIds.tenantId,
    workspaceId: validIds.workspaceId,
    actorId: validIds.actorId,
    correlationId: validIds.correlationId,
    issuedAt: timestamp,
    payload,
  };
  assert.equal(Value.Check(schema, command), true);
  assert.equal(Value.Check(schema, { ...command, payload: {} }), false);
  assert.equal(Value.Check(schema, { ...command, workspaceId: undefined }), false);
});

test('serializes and hashes the checked-in schema fixture deterministically', async () => {
  const fixtureText = await readFile(
    path.join(schemaDirectory, 'schema-hash-fixture.json'),
    'utf8',
  );
  const fixture = JSON.parse(fixtureText);
  assert.equal(fixture.hashAlgorithm, 'sha256');
  assert.equal(fixture.canonicalizationVersion, 'gaudi-json-c14n-v1');

  for (const entry of fixture.schemas) {
    const schema = CoreSchemas[entry.name];
    assert.ok(schema, `missing registered schema ${entry.name}`);
    assert.equal(hashSchema(schema), entry.hash);
    assert.equal(
      serializeSchema(schema),
      await readFile(path.join(schemaDirectory, entry.filename), 'utf8').then((text) =>
        text.trim(),
      ),
    );
  }
});
