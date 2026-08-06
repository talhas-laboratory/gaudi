import {
  ActorIdSchema,
  checkSchema,
  GaudiIdSchema,
  type TenantId,
  TenantIdSchema,
  UtcTimestampSchema,
  type WorkspaceId,
  WorkspaceIdSchema,
} from '@gaudi/contracts';
import {
  ARTIFACT_HASH_ALGORITHM,
  ArtifactConflictError,
  type ArtifactId,
  type ArtifactMetadataStore,
  type ArtifactRecord,
  type ArtifactScope,
  SourceScopeError,
  SourceValidationError,
} from '@gaudi/workspace';
import type { Kysely, Transaction } from 'kysely';

import type { ArtifactTable, SqliteDatabase } from './database.js';

type SqliteExecutor = Kysely<SqliteDatabase> | Transaction<SqliteDatabase>;

const HASH_PATTERN = /^[0-9a-f]{64}$/;

function mapArtifact(row: ArtifactTable): ArtifactRecord {
  return {
    id: row.id as ArtifactId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    hashAlgorithm: row.hash_algorithm as typeof ARTIFACT_HASH_ALGORITHM,
    contentHash: row.content_hash,
    byteLength: row.byte_length,
    mediaType: row.media_type,
    schemaId: row.schema_id,
    schemaVersion: row.schema_version,
    storageLocator: row.storage_locator,
    classification: row.classification,
    createdByActorId: row.created_by_actor_id as ArtifactRecord['createdByActorId'],
    sourceRunId: row.source_run_id as ArtifactRecord['sourceRunId'],
    createdAt: row.created_at as ArtifactRecord['createdAt'],
  };
}

function validateArtifact(record: ArtifactRecord): void {
  if (!checkSchema(GaudiIdSchema, record.id))
    throw new SourceValidationError('Artifact ID is invalid');
  if (!checkSchema(TenantIdSchema, record.tenantId))
    throw new SourceValidationError('Artifact tenant ID is invalid');
  if (!checkSchema(WorkspaceIdSchema, record.workspaceId))
    throw new SourceValidationError('Artifact workspace ID is invalid');
  if (record.hashAlgorithm !== ARTIFACT_HASH_ALGORITHM) {
    throw new SourceValidationError('Only SHA-256 artifact metadata is supported');
  }
  if (!HASH_PATTERN.test(record.contentHash)) {
    throw new SourceValidationError('Artifact content hash is not lowercase SHA-256');
  }
  if (!Number.isSafeInteger(record.byteLength) || record.byteLength < 0) {
    throw new SourceValidationError('Artifact byte length must be non-negative and safe');
  }
  if (record.mediaType.trim().length === 0 || record.classification.trim().length === 0) {
    throw new SourceValidationError('Artifact media type and classification are required');
  }
  if (
    record.schemaVersion !== null &&
    (!Number.isSafeInteger(record.schemaVersion) || record.schemaVersion < 1)
  ) {
    throw new SourceValidationError('Artifact schema version must be null or positive');
  }
  if (!checkSchema(ActorIdSchema, record.createdByActorId)) {
    throw new SourceValidationError('Artifact creator ID is invalid');
  }
  if (record.sourceRunId !== null && !checkSchema(GaudiIdSchema, record.sourceRunId)) {
    throw new SourceValidationError('Artifact source-run ID is invalid');
  }
  if (!checkSchema(UtcTimestampSchema, record.createdAt)) {
    throw new SourceValidationError('Artifact creation timestamp is invalid');
  }
  if (
    record.storageLocator.length === 0 ||
    record.storageLocator.startsWith('/') ||
    record.storageLocator.split('/').includes('..')
  ) {
    throw new SourceValidationError('Artifact storage locator must be a relative safe path');
  }
}

function sameArtifact(left: ArtifactRecord, right: ArtifactRecord): boolean {
  return (
    left.id === right.id &&
    left.tenantId === right.tenantId &&
    left.workspaceId === right.workspaceId &&
    left.hashAlgorithm === right.hashAlgorithm &&
    left.contentHash === right.contentHash &&
    left.byteLength === right.byteLength &&
    left.mediaType === right.mediaType &&
    left.schemaId === right.schemaId &&
    left.schemaVersion === right.schemaVersion &&
    left.storageLocator === right.storageLocator &&
    left.classification === right.classification &&
    left.createdByActorId === right.createdByActorId &&
    left.sourceRunId === right.sourceRunId &&
    left.createdAt === right.createdAt
  );
}

function isConstraint(error: unknown, kind: 'UNIQUE' | 'FOREIGN KEY'): boolean {
  return (
    error instanceof Error && error.message.toUpperCase().includes(`${kind} CONSTRAINT FAILED`)
  );
}

export class SqliteArtifactMetadataRepository implements ArtifactMetadataStore {
  readonly #executor: SqliteExecutor;

  constructor(executor: SqliteExecutor) {
    this.#executor = executor;
  }

  async register(record: ArtifactRecord): Promise<ArtifactRecord> {
    validateArtifact(record);
    const existing = await this.#executor
      .selectFrom('artifacts')
      .selectAll()
      .where('tenant_id', '=', record.tenantId)
      .where('workspace_id', '=', record.workspaceId)
      .where('id', '=', record.id)
      .executeTakeFirst();
    if (existing) {
      const current = mapArtifact(existing);
      if (sameArtifact(current, record)) return current;
      throw new ArtifactConflictError(
        'Artifact metadata reference already exists with different content',
        {
          artifactId: record.id,
        },
      );
    }
    try {
      const row = await this.#executor
        .insertInto('artifacts')
        .values({
          id: record.id,
          tenant_id: record.tenantId,
          workspace_id: record.workspaceId,
          hash_algorithm: record.hashAlgorithm,
          content_hash: record.contentHash,
          byte_length: record.byteLength,
          media_type: record.mediaType,
          schema_id: record.schemaId,
          schema_version: record.schemaVersion,
          storage_locator: record.storageLocator,
          classification: record.classification,
          created_by_actor_id: record.createdByActorId,
          source_run_id: record.sourceRunId,
          created_at: record.createdAt,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return mapArtifact(row);
    } catch (error) {
      if (isConstraint(error, 'UNIQUE')) {
        throw new ArtifactConflictError('Artifact metadata reference already exists', {
          artifactId: record.id,
        });
      }
      if (isConstraint(error, 'FOREIGN KEY')) {
        throw new SourceScopeError('Artifact metadata references a record outside tenant scope', {
          artifactId: record.id,
        });
      }
      throw error;
    }
  }

  async get(scope: ArtifactScope, artifactId: ArtifactId): Promise<ArtifactRecord | null> {
    if (!checkSchema(TenantIdSchema, scope.tenantId))
      throw new SourceValidationError('Artifact tenant ID is invalid');
    if (!checkSchema(WorkspaceIdSchema, scope.workspaceId))
      throw new SourceValidationError('Artifact workspace ID is invalid');
    if (!checkSchema(GaudiIdSchema, artifactId))
      throw new SourceValidationError('Artifact ID is invalid');
    const row = await this.#executor
      .selectFrom('artifacts')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('id', '=', artifactId)
      .executeTakeFirst();
    return row ? mapArtifact(row) : null;
  }
}
