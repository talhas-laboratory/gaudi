import {
  CorrelationIdSchema,
  checkSchema,
  type EventEnvelope,
  type GaudiId,
  GaudiIdSchema,
  serializeCanonicalJson,
  type TenantId,
  TenantIdSchema,
  type UtcTimestamp,
  UtcTimestampSchema,
  type WorkspaceId,
  WorkspaceIdSchema,
} from '@gaudi/contracts';
import {
  type RecordSourceRevisionInput,
  type RegisterSourceInput,
  SOURCE_AUTHORITY_CLASSES,
  SOURCE_REVISION_STATUSES,
  SOURCE_STATUSES,
  type SourceAuthorityClass,
  SourceConflictError,
  SourceIntegrityError,
  SourceNotFoundError,
  type SourceRecord,
  type SourceRegistry,
  type SourceRevisionRecord,
  type SourceRevisionStatus,
  type SourceScope,
  SourceScopeError,
  SourceStaleRevisionError,
  type SourceStatus,
  SourceValidationError,
} from '@gaudi/workspace';
import { type Kysely, sql, type Transaction } from 'kysely';

import { SqliteArtifactMetadataRepository } from './artifact-repository.js';
import type { SourceRevisionTable, SourceTable, SqliteDatabase } from './database.js';
import { appendDomainEvent, enqueueOutboxMessage } from './event-outbox-repository.js';

function isConstraint(error: unknown, kind: 'UNIQUE' | 'FOREIGN KEY'): boolean {
  return (
    error instanceof Error && error.message.toUpperCase().includes(`${kind} CONSTRAINT FAILED`)
  );
}

function parseMetadata(value: string): Readonly<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    throw new SourceIntegrityError(
      `Source revision metadata is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new SourceIntegrityError('Source revision metadata must be a JSON object');
  }
  return parsed as Readonly<Record<string, unknown>>;
}

function mapSourceStatus(value: string): SourceStatus {
  if (!SOURCE_STATUSES.includes(value as SourceStatus)) {
    throw new Error(`Unknown source status in database: ${value}`);
  }
  return value as SourceStatus;
}

function mapRevisionStatus(value: string): SourceRevisionStatus {
  if (!SOURCE_REVISION_STATUSES.includes(value as SourceRevisionStatus)) {
    throw new Error(`Unknown source revision status in database: ${value}`);
  }
  return value as SourceRevisionStatus;
}

function mapAuthorityClass(value: string): SourceAuthorityClass {
  if (!SOURCE_AUTHORITY_CLASSES.includes(value as SourceAuthorityClass)) {
    throw new Error(`Unknown source authority class in database: ${value}`);
  }
  return value as SourceAuthorityClass;
}

function mapSource(row: SourceTable): SourceRecord {
  return {
    id: row.id as SourceRecord['id'],
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    kind: row.kind,
    externalRef: row.external_ref,
    authorityClass: mapAuthorityClass(row.authority_class),
    permissionPolicyId: row.permission_policy_id as SourceRecord['permissionPolicyId'],
    status: mapSourceStatus(row.status),
    revision: row.revision,
    createdByActorId: row.created_by_actor_id as SourceRecord['createdByActorId'],
    createdAt: row.created_at as UtcTimestamp,
    updatedAt: row.updated_at as UtcTimestamp,
    correlationId: row.correlation_id as SourceRecord['correlationId'],
    causationId: row.causation_id as SourceRecord['causationId'],
  };
}

function mapRevision(row: SourceRevisionTable): SourceRevisionRecord {
  return {
    id: row.id as SourceRevisionRecord['id'],
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    sourceId: row.source_id as SourceRevisionRecord['sourceId'],
    revisionNumber: row.revision_number,
    observedAt: row.observed_at as UtcTimestamp,
    externalVersion: row.external_version,
    contentHash: row.content_hash,
    artifactId: row.artifact_id as SourceRevisionRecord['artifactId'],
    metadata: parseMetadata(row.metadata_json),
    status: mapRevisionStatus(row.status),
    createdByActorId: row.created_by_actor_id as SourceRevisionRecord['createdByActorId'],
    createdAt: row.created_at as UtcTimestamp,
    correlationId: row.correlation_id as SourceRevisionRecord['correlationId'],
    causationId: row.causation_id as SourceRevisionRecord['causationId'],
  };
}

function requireText(value: string, field: string, allowEmpty = false): void {
  if (
    typeof value !== 'string' ||
    (!allowEmpty && value.trim().length === 0) ||
    value.length > 512
  ) {
    throw new SourceValidationError(`${field} must be a string of at most 512 characters`);
  }
}

function requireId(value: string, field: string): void {
  if (!checkSchema(GaudiIdSchema, value))
    throw new SourceValidationError(`${field} is not a valid GAUDI ID`);
}

function requireScope(scope: SourceScope): void {
  if (!checkSchema(TenantIdSchema, scope.tenantId))
    throw new SourceValidationError('Tenant ID is invalid');
  if (!checkSchema(WorkspaceIdSchema, scope.workspaceId))
    throw new SourceValidationError('Workspace ID is invalid');
}

function requireTimestamp(value: UtcTimestamp, field: string): void {
  if (!checkSchema(UtcTimestampSchema, value))
    throw new SourceValidationError(`${field} must be a UTC timestamp`);
}

function requireCorrelation(value: string, field: string): void {
  if (!checkSchema(CorrelationIdSchema, value))
    throw new SourceValidationError(`${field} is not a valid correlation ID`);
}

function requireAuthority(value: string): asserts value is SourceAuthorityClass {
  if (!SOURCE_AUTHORITY_CLASSES.includes(value as SourceAuthorityClass)) {
    throw new SourceValidationError(`Unsupported source authority class: ${value}`);
  }
}

function validateMetadata(metadata: Readonly<Record<string, unknown>>): string {
  if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new SourceValidationError('Source revision metadata must be a JSON object');
  }
  try {
    return serializeCanonicalJson(metadata);
  } catch (error) {
    throw new SourceValidationError(
      `Source revision metadata must be canonical JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function validateRegisterInput(input: RegisterSourceInput): void {
  requireId(input.id, 'Source ID');
  requireText(input.kind, 'Source kind');
  if (input.externalRef !== null) requireText(input.externalRef, 'Source external reference');
  requireAuthority(input.authorityClass);
  if (input.permissionPolicyId !== null)
    requireId(input.permissionPolicyId, 'Permission policy ID');
  requireId(input.createdByActorId, 'Source creator');
  requireTimestamp(input.createdAt, 'Source creation time');
  requireCorrelation(input.correlationId, 'Source correlation ID');
  if (input.causationId !== null) requireId(input.causationId, 'Source causation ID');
  requireId(input.eventId, 'Source event ID');
  requireId(input.outboxMessageId, 'Source outbox message ID');
}

function validateRevisionInput(input: RecordSourceRevisionInput): string {
  requireId(input.id, 'Source revision ID');
  if (!Number.isSafeInteger(input.expectedSourceRevision) || input.expectedSourceRevision < 1) {
    throw new SourceValidationError('Expected source revision must be a positive safe integer');
  }
  requireText(input.externalVersion, 'External source version');
  requireTimestamp(input.observedAt, 'Source observation time');
  if (!/^[0-9a-f]{64}$/.test(input.contentHash)) {
    throw new SourceValidationError('Source content hash must be lowercase SHA-256');
  }
  if (input.artifact.contentHash !== input.contentHash) {
    throw new SourceIntegrityError(
      'Source revision artifact metadata does not match its content hash',
    );
  }
  const metadataJson = validateMetadata(input.metadata);
  requireId(input.createdByActorId, 'Source revision creator');
  requireTimestamp(input.createdAt, 'Source revision creation time');
  requireCorrelation(input.correlationId, 'Source revision correlation ID');
  if (input.causationId !== null) requireId(input.causationId, 'Source revision causation ID');
  requireId(input.eventId, 'Source revision event ID');
  requireId(input.outboxMessageId, 'Source revision outbox message ID');
  if (input.staleEventId !== undefined) requireId(input.staleEventId, 'Stale source event ID');
  if (input.staleOutboxMessageId !== undefined)
    requireId(input.staleOutboxMessageId, 'Stale source outbox message ID');
  return metadataJson;
}

function sourceEvent(
  eventId: GaudiId,
  eventType: string,
  source: SourceRecord,
  actorId: SourceRecord['createdByActorId'],
  correlationId: SourceRecord['correlationId'],
  causationId: GaudiId | null,
  payload: unknown,
): EventEnvelope<unknown> {
  return {
    eventId: eventId as unknown as EventEnvelope<unknown>['eventId'],
    eventType,
    schemaVersion: 1,
    tenantId: source.tenantId,
    workspaceId: source.workspaceId,
    aggregateType: 'source',
    aggregateId: source.id,
    aggregateRevision: source.revision,
    occurredAt: source.updatedAt,
    actorId,
    correlationId,
    causationId,
    payload,
  };
}

async function appendAndEnqueue(
  transaction: Transaction<SqliteDatabase>,
  event: EventEnvelope<unknown>,
  messageId: GaudiId,
  topic: string,
  dedupeKey: string,
  scope: SourceScope,
): Promise<void> {
  await appendDomainEvent(transaction, event, scope);
  await enqueueOutboxMessage(
    transaction,
    {
      id: messageId,
      tenantId: scope.tenantId,
      workspaceId: scope.workspaceId,
      eventId: event.eventId as unknown as GaudiId,
      topic,
      payload: event.payload,
      dedupeKey,
    },
    event.occurredAt,
    scope,
  );
}

export class SqliteSourceRegistry implements SourceRegistry {
  readonly #db: Kysely<SqliteDatabase>;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
  }

  async registerSource(scope: SourceScope, input: RegisterSourceInput): Promise<SourceRecord> {
    requireScope(scope);
    validateRegisterInput(input);
    return this.#db.transaction().execute(async (transaction) => {
      if (input.permissionPolicyId !== null) {
        const policy = await transaction
          .selectFrom('policy_definitions')
          .select('id')
          .where('tenant_id', '=', scope.tenantId)
          .where('id', '=', input.permissionPolicyId)
          .executeTakeFirst();
        if (!policy) throw new SourceScopeError('Source permission policy is outside tenant scope');
      }
      let row: SourceTable;
      try {
        row = await transaction
          .insertInto('sources')
          .values({
            id: input.id,
            tenant_id: scope.tenantId,
            workspace_id: scope.workspaceId,
            kind: input.kind,
            external_ref: input.externalRef,
            authority_class: input.authorityClass,
            permission_policy_id: input.permissionPolicyId,
            status: 'active',
            revision: 1,
            created_by_actor_id: input.createdByActorId,
            created_at: input.createdAt,
            updated_at: input.createdAt,
            correlation_id: input.correlationId,
            causation_id: input.causationId,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
      } catch (error) {
        throw this.#mapWriteError(error, 'Source registration violated tenant scope');
      }
      const source = mapSource(row);
      const event = sourceEvent(
        input.eventId,
        'SourceRegistered',
        source,
        input.createdByActorId,
        input.correlationId,
        input.causationId,
        {
          sourceId: source.id,
          kind: source.kind,
          authorityClass: source.authorityClass,
          externalRef: source.externalRef,
          permissionPolicyId: source.permissionPolicyId,
        },
      );
      await appendAndEnqueue(
        transaction,
        event,
        input.outboxMessageId,
        'source.registered',
        `source-registered:${source.id}`,
        scope,
      );
      return source;
    });
  }

  async recordSourceRevision(
    scope: SourceScope,
    sourceId: SourceRecord['id'],
    input: RecordSourceRevisionInput,
  ): Promise<{
    readonly source: SourceRecord;
    readonly revision: SourceRevisionRecord;
    readonly staledRevision: SourceRevisionRecord | null;
  }> {
    requireScope(scope);
    requireId(sourceId, 'Source ID');
    const metadataJson = validateRevisionInput(input);
    if (
      input.artifact.tenantId !== scope.tenantId ||
      input.artifact.workspaceId !== scope.workspaceId
    ) {
      throw new SourceScopeError('Source revision artifact does not match the requested scope');
    }
    return this.#db.transaction().execute(async (transaction) => {
      const sourceRow = await transaction
        .selectFrom('sources')
        .selectAll()
        .where('tenant_id', '=', scope.tenantId)
        .where('workspace_id', '=', scope.workspaceId)
        .where('id', '=', sourceId)
        .executeTakeFirst();
      if (!sourceRow) throw new SourceNotFoundError(sourceId);
      const source = mapSource(sourceRow);
      if (source.status !== 'active') {
        throw new SourceConflictError(`Source ${sourceId} is not active`, {
          status: source.status,
        });
      }
      if (source.revision !== input.expectedSourceRevision) {
        throw new SourceStaleRevisionError(input.expectedSourceRevision, source.revision, sourceId);
      }
      const currentRow = await transaction
        .selectFrom('source_revisions')
        .selectAll()
        .where('tenant_id', '=', scope.tenantId)
        .where('workspace_id', '=', scope.workspaceId)
        .where('source_id', '=', sourceId)
        .where('status', '=', 'current')
        .executeTakeFirst();
      const latestRow = await transaction
        .selectFrom('source_revisions')
        .select('revision_number')
        .where('tenant_id', '=', scope.tenantId)
        .where('workspace_id', '=', scope.workspaceId)
        .where('source_id', '=', sourceId)
        .orderBy('revision_number', 'desc')
        .executeTakeFirst();
      const revisionNumber = (latestRow?.revision_number ?? 0) + 1;
      if (
        currentRow &&
        (input.staleEventId === undefined || input.staleOutboxMessageId === undefined)
      ) {
        throw new SourceValidationError(
          'Stale event and outbox IDs are required for a replacement revision',
        );
      }

      const artifactRepository = new SqliteArtifactMetadataRepository(transaction);
      await artifactRepository.register(input.artifact);
      let updatedSourceRow: SourceTable | undefined;
      try {
        updatedSourceRow = await transaction
          .updateTable('sources')
          .set({
            revision: sql<number>`revision + 1`,
            updated_at: input.createdAt,
          })
          .where('tenant_id', '=', scope.tenantId)
          .where('workspace_id', '=', scope.workspaceId)
          .where('id', '=', sourceId)
          .where('revision', '=', input.expectedSourceRevision)
          .returningAll()
          .executeTakeFirst();
      } catch (error) {
        throw this.#mapWriteError(error, 'Source revision update violated tenant scope');
      }
      if (!updatedSourceRow) {
        const current = await transaction
          .selectFrom('sources')
          .select('revision')
          .where('tenant_id', '=', scope.tenantId)
          .where('workspace_id', '=', scope.workspaceId)
          .where('id', '=', sourceId)
          .executeTakeFirstOrThrow();
        throw new SourceStaleRevisionError(
          input.expectedSourceRevision,
          current.revision,
          sourceId,
        );
      }
      let staledRevision: SourceRevisionRecord | null = null;
      if (currentRow) {
        const staled = await transaction
          .updateTable('source_revisions')
          .set({ status: 'stale' })
          .where('tenant_id', '=', scope.tenantId)
          .where('workspace_id', '=', scope.workspaceId)
          .where('id', '=', currentRow.id)
          .where('status', '=', 'current')
          .returningAll()
          .executeTakeFirstOrThrow();
        staledRevision = mapRevision(staled);
      }
      let revisionRow: SourceRevisionTable;
      try {
        revisionRow = await transaction
          .insertInto('source_revisions')
          .values({
            id: input.id,
            tenant_id: scope.tenantId,
            workspace_id: scope.workspaceId,
            source_id: sourceId,
            revision_number: revisionNumber,
            observed_at: input.observedAt,
            external_version: input.externalVersion,
            content_hash: input.contentHash,
            artifact_id: input.artifact.id,
            metadata_json: metadataJson,
            status: 'current',
            created_by_actor_id: input.createdByActorId,
            created_at: input.createdAt,
            correlation_id: input.correlationId,
            causation_id: input.causationId,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
      } catch (error) {
        throw this.#mapWriteError(error, 'Source revision violated tenant scope');
      }
      const updatedSource = mapSource(updatedSourceRow);
      const revision = mapRevision(revisionRow);
      const recordedEvent = sourceEvent(
        input.eventId,
        'SourceRevisionRecorded',
        updatedSource,
        input.createdByActorId,
        input.correlationId,
        input.causationId,
        {
          sourceId,
          sourceRevisionId: revision.id,
          revisionNumber: revision.revisionNumber,
          externalVersion: revision.externalVersion,
          contentHash: revision.contentHash,
          artifactId: revision.artifactId,
        },
      );
      await appendAndEnqueue(
        transaction,
        recordedEvent,
        input.outboxMessageId,
        'source.revision.recorded',
        `source-revision-recorded:${sourceId}:${revision.revisionNumber}`,
        scope,
      );
      if (staledRevision) {
        const staleEvent = sourceEvent(
          input.staleEventId as GaudiId,
          'SourceRevisionStaled',
          updatedSource,
          input.createdByActorId,
          input.correlationId,
          input.eventId,
          {
            sourceId,
            staleSourceRevisionId: staledRevision.id,
            replacedBySourceRevisionId: revision.id,
            staleRevisionNumber: staledRevision.revisionNumber,
          },
        );
        await appendAndEnqueue(
          transaction,
          staleEvent,
          input.staleOutboxMessageId as GaudiId,
          'source.revision.stale',
          `source-revision-stale:${staledRevision.id}`,
          scope,
        );
      }
      return { source: updatedSource, revision, staledRevision };
    });
  }

  async getSource(scope: SourceScope, sourceId: SourceRecord['id']): Promise<SourceRecord | null> {
    requireScope(scope);
    requireId(sourceId, 'Source ID');
    const row = await this.#db
      .selectFrom('sources')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('id', '=', sourceId)
      .executeTakeFirst();
    return row ? mapSource(row) : null;
  }

  async listSourceRevisions(
    scope: SourceScope,
    sourceId: SourceRecord['id'],
  ): Promise<readonly SourceRevisionRecord[]> {
    requireScope(scope);
    requireId(sourceId, 'Source ID');
    const rows = await this.#db
      .selectFrom('source_revisions')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('source_id', '=', sourceId)
      .orderBy('revision_number', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapRevision);
  }

  #mapWriteError(error: unknown, scopeMessage: string): Error {
    if (isConstraint(error, 'UNIQUE')) {
      return new SourceConflictError('Source identity or revision already exists');
    }
    if (
      isConstraint(error, 'FOREIGN KEY') ||
      (error instanceof Error && /scope violation/.test(error.message))
    ) {
      return new SourceScopeError(scopeMessage);
    }
    return error instanceof Error ? error : new Error(String(error));
  }
}
