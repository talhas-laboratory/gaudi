import {
  ActorIdSchema,
  CorrelationIdSchema,
  checkSchema,
  type Determination,
  DeterminationSchema,
  type EpistemicStatus,
  EpistemicStatusSchema,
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
  CLAIM_RELATION_TYPES,
  CLAIM_STATUSES,
  type ClaimProvenanceRecord,
  type ClaimRecord,
  type ClaimRelationRecord,
  type ClaimRelationType,
  EDGE_ENDPOINT_TYPES,
  EDGE_STATUSES,
  EDGE_TYPES,
  type EdgeEndpointType,
  type EdgeStatus,
  type EdgeType,
  ENTITY_STATUSES,
  type EntityRecord,
  type EntityRevisionRecord,
  type EntityStatus,
  type JsonObject,
  PROVENANCE_RELATIONS,
  type RecordEntityRevisionInput,
  type RegisterClaimInput,
  type RegisterClaimProvenanceInput,
  type RegisterClaimRelationInput,
  type RegisterEntityInput,
  type RegisterTypedEdgeInput,
  type TypedEdgeRecord,
  WorldModelConflictError,
  type WorldModelId,
  WorldModelIntegrityError,
  WorldModelNotFoundError,
  type WorldModelRegistry,
  type WorldModelScope,
  WorldModelScopeError,
  WorldModelStaleRevisionError,
  WorldModelValidationError,
} from '@gaudi/workspace';
import { type Kysely, sql, type Transaction } from 'kysely';

import type {
  ClaimProvenanceTable,
  ClaimRelationTable,
  ClaimTable,
  EntityRevisionTable,
  EntityTable,
  SqliteDatabase,
  TypedEdgeTable,
} from './database.js';

export type SqliteWorldModelExecutor = Kysely<SqliteDatabase> | Transaction<SqliteDatabase>;
type SqliteExecutor = SqliteWorldModelExecutor;

const HASH_PATTERN = /^[0-9a-f]{64}$/;

function isConstraint(error: unknown, kind: 'UNIQUE' | 'FOREIGN KEY'): boolean {
  return (
    error instanceof Error && error.message.toUpperCase().includes(`${kind} CONSTRAINT FAILED`)
  );
}

function parseJson(value: string, field: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch (error) {
    throw new WorldModelIntegrityError(
      `Stored ${field} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function parseJsonObject(value: string, field: string): JsonObject {
  const parsed = parseJson(value, field);
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new WorldModelIntegrityError(`Stored ${field} must be a JSON object`);
  }
  return parsed as JsonObject;
}

function canonicalJsonObject(value: JsonObject, field: string): string {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new WorldModelValidationError(`${field} must be a JSON object`);
  }
  try {
    return serializeCanonicalJson(value);
  } catch (error) {
    throw new WorldModelValidationError(
      `${field} must be canonical JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function canonicalJsonValue(value: unknown, field: string): string {
  try {
    return serializeCanonicalJson(value);
  } catch (error) {
    throw new WorldModelValidationError(
      `${field} must be canonical JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function mapEntity(row: EntityTable): EntityRecord {
  if (!ENTITY_STATUSES.includes(row.status as EntityStatus)) {
    throw new WorldModelIntegrityError(`Unknown entity status in database: ${row.status}`);
  }
  return {
    id: row.id as WorldModelId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    entityType: row.entity_type,
    canonicalKey: row.canonical_key,
    status: row.status as EntityStatus,
    revision: row.revision,
    createdByActorId: row.created_by_actor_id as EntityRecord['createdByActorId'],
    createdAt: row.created_at as UtcTimestamp,
    updatedAt: row.updated_at as UtcTimestamp,
    correlationId: row.correlation_id as EntityRecord['correlationId'],
    causationId: row.causation_id as EntityRecord['causationId'],
  };
}

function mapEntityRevision(row: EntityRevisionTable): EntityRevisionRecord {
  return {
    id: row.id as WorldModelId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    entityId: row.entity_id as WorldModelId,
    revisionNumber: row.revision_number,
    displayName: row.display_name,
    attributes: parseJsonObject(row.attributes_json, 'entity attributes'),
    validFrom: row.valid_from as UtcTimestamp | null,
    validTo: row.valid_to as UtcTimestamp | null,
    createdByActorId: row.created_by_actor_id as EntityRevisionRecord['createdByActorId'],
    createdAt: row.created_at as UtcTimestamp,
    correlationId: row.correlation_id as EntityRevisionRecord['correlationId'],
    causationId: row.causation_id as EntityRevisionRecord['causationId'],
  };
}

function mapClaim(row: ClaimTable): ClaimRecord {
  if (!CLAIM_STATUSES.includes(row.status as ClaimRecord['status'])) {
    throw new WorldModelIntegrityError(`Unknown claim status in database: ${row.status}`);
  }
  const scalarValue =
    row.scalar_value_json === null
      ? undefined
      : parseJson(row.scalar_value_json, 'claim scalar value');
  return {
    id: row.id as WorldModelId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    subjectEntityId: row.subject_entity_id as WorldModelId,
    predicate: row.predicate,
    objectEntityId: row.object_entity_id as WorldModelId | null,
    scalarValue,
    epistemicStatus: row.epistemic_status as EpistemicStatus,
    determination: row.determination as Determination,
    confidence: row.confidence,
    applicabilityScope: parseJsonObject(row.applicability_scope_json, 'claim applicability scope'),
    validFrom: row.valid_from as UtcTimestamp | null,
    validTo: row.valid_to as UtcTimestamp | null,
    observedAt: row.observed_at as UtcTimestamp,
    status: row.status as ClaimRecord['status'],
    revision: row.revision,
    createdByActorId: row.created_by_actor_id as ClaimRecord['createdByActorId'],
    createdAt: row.created_at as UtcTimestamp,
    correlationId: row.correlation_id as ClaimRecord['correlationId'],
    causationId: row.causation_id as ClaimRecord['causationId'],
  };
}

function mapProvenance(row: ClaimProvenanceTable): ClaimProvenanceRecord {
  if (!PROVENANCE_RELATIONS.includes(row.relation as ClaimProvenanceRecord['relation'])) {
    throw new WorldModelIntegrityError(`Unknown provenance relation in database: ${row.relation}`);
  }
  return {
    id: row.id as WorldModelId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    claimId: row.claim_id as WorldModelId,
    sourceRevisionId: row.source_revision_id as WorldModelId,
    locator: row.locator,
    relation: row.relation as ClaimProvenanceRecord['relation'],
    contentHash: row.content_hash,
    createdByActorId: row.created_by_actor_id as ClaimProvenanceRecord['createdByActorId'],
    createdAt: row.created_at as UtcTimestamp,
    correlationId: row.correlation_id as ClaimProvenanceRecord['correlationId'],
    causationId: row.causation_id as ClaimProvenanceRecord['causationId'],
  };
}

function mapClaimRelation(row: ClaimRelationTable): ClaimRelationRecord {
  if (!CLAIM_RELATION_TYPES.includes(row.relation_type as ClaimRelationType)) {
    throw new WorldModelIntegrityError(`Unknown claim relation in database: ${row.relation_type}`);
  }
  return {
    id: row.id as WorldModelId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    fromClaimId: row.from_claim_id as WorldModelId,
    toClaimId: row.to_claim_id as WorldModelId,
    relationType: row.relation_type as ClaimRelationType,
    createdByActorId: row.created_by_actor_id as ClaimRelationRecord['createdByActorId'],
    createdAt: row.created_at as UtcTimestamp,
    correlationId: row.correlation_id as ClaimRelationRecord['correlationId'],
    causationId: row.causation_id as ClaimRelationRecord['causationId'],
  };
}

function mapTypedEdge(row: TypedEdgeTable): TypedEdgeRecord {
  if (!EDGE_ENDPOINT_TYPES.includes(row.from_type as EdgeEndpointType)) {
    throw new WorldModelIntegrityError(`Unknown typed-edge source in database: ${row.from_type}`);
  }
  if (!EDGE_ENDPOINT_TYPES.includes(row.to_type as EdgeEndpointType)) {
    throw new WorldModelIntegrityError(`Unknown typed-edge target in database: ${row.to_type}`);
  }
  if (!EDGE_TYPES.includes(row.edge_type as EdgeType)) {
    throw new WorldModelIntegrityError(`Unknown typed-edge relation in database: ${row.edge_type}`);
  }
  if (!EDGE_STATUSES.includes(row.status as EdgeStatus)) {
    throw new WorldModelIntegrityError(`Unknown typed-edge status in database: ${row.status}`);
  }
  return {
    id: row.id as WorldModelId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    fromType: row.from_type as EdgeEndpointType,
    fromId: row.from_id as WorldModelId,
    edgeType: row.edge_type as EdgeType,
    toType: row.to_type as EdgeEndpointType,
    toId: row.to_id as WorldModelId,
    validFrom: row.valid_from as UtcTimestamp | null,
    validTo: row.valid_to as UtcTimestamp | null,
    status: row.status as EdgeStatus,
    revision: row.revision,
    createdByActorId: row.created_by_actor_id as TypedEdgeRecord['createdByActorId'],
    createdAt: row.created_at as UtcTimestamp,
    correlationId: row.correlation_id as TypedEdgeRecord['correlationId'],
    causationId: row.causation_id as TypedEdgeRecord['causationId'],
  };
}

function requireScope(scope: WorldModelScope): void {
  if (!checkSchema(TenantIdSchema, scope.tenantId))
    throw new WorldModelValidationError('Tenant ID is invalid');
  if (!checkSchema(WorkspaceIdSchema, scope.workspaceId))
    throw new WorldModelValidationError('Workspace ID is invalid');
}

function requireId(value: string, field: string): void {
  if (!checkSchema(GaudiIdSchema, value))
    throw new WorldModelValidationError(`${field} is not a valid GAUDI ID`);
}

function requireText(value: string, field: string, maxLength = 512): void {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength) {
    throw new WorldModelValidationError(
      `${field} must be a non-empty string of at most ${maxLength} characters`,
    );
  }
}

function requireTimestamp(value: UtcTimestamp, field: string): void {
  if (!checkSchema(UtcTimestampSchema, value))
    throw new WorldModelValidationError(`${field} must be a UTC timestamp`);
}

function requireOptionalTimestamp(value: UtcTimestamp | null, field: string): void {
  if (value !== null) requireTimestamp(value, field);
}

function requireTimeBounds(validFrom: UtcTimestamp | null, validTo: UtcTimestamp | null): void {
  requireOptionalTimestamp(validFrom, 'Valid-from timestamp');
  requireOptionalTimestamp(validTo, 'Valid-to timestamp');
  if (validFrom !== null && validTo !== null && validTo < validFrom) {
    throw new WorldModelValidationError('Valid-to timestamp must not precede valid-from timestamp');
  }
}

function requireActor(value: string, field: string): void {
  if (!checkSchema(ActorIdSchema, value))
    throw new WorldModelValidationError(`${field} is not a valid actor ID`);
}

function requireCorrelation(value: string, field: string): void {
  if (!checkSchema(CorrelationIdSchema, value))
    throw new WorldModelValidationError(`${field} is not a valid correlation ID`);
}

function requireCausation(value: GaudiId | null, field: string): void {
  if (value !== null) requireId(value, field);
}

function validateRecordMeta(
  createdByActorId: string,
  createdAt: UtcTimestamp,
  correlationId: string,
  causationId: GaudiId | null,
  fieldPrefix: string,
): void {
  requireActor(createdByActorId, `${fieldPrefix} creator`);
  requireTimestamp(createdAt, `${fieldPrefix} creation time`);
  requireCorrelation(correlationId, `${fieldPrefix} correlation ID`);
  requireCausation(causationId, `${fieldPrefix} causation ID`);
}

function validateEntityRevisionFields(
  displayName: string,
  attributes: JsonObject,
  validFrom: UtcTimestamp | null,
  validTo: UtcTimestamp | null,
  fieldPrefix: string,
): string {
  requireText(displayName, `${fieldPrefix} display name`);
  const attributesJson = canonicalJsonObject(attributes, `${fieldPrefix} attributes`);
  requireTimeBounds(validFrom, validTo);
  return attributesJson;
}

function validateEntityInput(input: RegisterEntityInput): string {
  requireId(input.id, 'Entity ID');
  requireId(input.entityRevisionId, 'Entity revision ID');
  requireText(input.entityType, 'Entity type');
  requireText(input.canonicalKey, 'Entity canonical key');
  if (!ENTITY_STATUSES.includes(input.status))
    throw new WorldModelValidationError(`Unsupported entity status: ${input.status}`);
  const attributesJson = validateEntityRevisionFields(
    input.displayName,
    input.attributes,
    input.validFrom,
    input.validTo,
    'Entity',
  );
  validateRecordMeta(
    input.createdByActorId,
    input.createdAt,
    input.correlationId,
    input.causationId,
    'Entity',
  );
  return attributesJson;
}

function validateEntityRevisionInput(input: RecordEntityRevisionInput): string {
  requireId(input.id, 'Entity revision ID');
  if (!Number.isSafeInteger(input.expectedEntityRevision) || input.expectedEntityRevision < 1) {
    throw new WorldModelValidationError('Expected entity revision must be a positive safe integer');
  }
  const attributesJson = validateEntityRevisionFields(
    input.displayName,
    input.attributes,
    input.validFrom,
    input.validTo,
    'Entity revision',
  );
  validateRecordMeta(
    input.createdByActorId,
    input.createdAt,
    input.correlationId,
    input.causationId,
    'Entity revision',
  );
  return attributesJson;
}

function validateClaimInput(input: RegisterClaimInput): {
  readonly scalarValueJson: string | null;
  readonly applicabilityScopeJson: string;
} {
  requireId(input.id, 'Claim ID');
  requireId(input.subjectEntityId, 'Claim subject entity ID');
  requireText(input.predicate, 'Claim predicate');
  if (input.objectEntityId !== null) requireId(input.objectEntityId, 'Claim object entity ID');
  const hasScalarValue = input.scalarValue !== undefined;
  if (
    (input.objectEntityId === null && !hasScalarValue) ||
    (input.objectEntityId !== null && hasScalarValue)
  ) {
    throw new WorldModelValidationError(
      'A claim must have exactly one object entity or scalar value',
    );
  }
  const scalarValueJson = hasScalarValue
    ? canonicalJsonValue(input.scalarValue, 'Claim scalar value')
    : null;
  if (!checkSchema(EpistemicStatusSchema, input.epistemicStatus)) {
    throw new WorldModelValidationError(`Unsupported epistemic status: ${input.epistemicStatus}`);
  }
  if (!checkSchema(DeterminationSchema, input.determination)) {
    throw new WorldModelValidationError(`Unsupported determination: ${input.determination}`);
  }
  if (
    input.confidence !== null &&
    (!Number.isFinite(input.confidence) || input.confidence < 0 || input.confidence > 1)
  ) {
    throw new WorldModelValidationError(
      'Claim confidence must be null or a number from 0 through 1',
    );
  }
  const applicabilityScopeJson = canonicalJsonObject(
    input.applicabilityScope,
    'Claim applicability scope',
  );
  requireTimeBounds(input.validFrom, input.validTo);
  requireTimestamp(input.observedAt, 'Claim observation time');
  if (!CLAIM_STATUSES.includes(input.status))
    throw new WorldModelValidationError(`Unsupported claim status: ${input.status}`);
  validateRecordMeta(
    input.createdByActorId,
    input.createdAt,
    input.correlationId,
    input.causationId,
    'Claim',
  );
  if (input.epistemicStatus !== 'assumed' && (input.provenance?.length ?? 0) === 0) {
    throw new WorldModelValidationError('Non-assumed claims require source provenance');
  }
  return { scalarValueJson, applicabilityScopeJson };
}

function validateProvenanceInput(input: RegisterClaimProvenanceInput): void {
  requireId(input.id, 'Claim provenance ID');
  requireId(input.sourceRevisionId, 'Source revision ID');
  if (input.locator !== null) requireText(input.locator, 'Provenance locator', 2048);
  if (!PROVENANCE_RELATIONS.includes(input.relation)) {
    throw new WorldModelValidationError(`Unsupported provenance relation: ${input.relation}`);
  }
  if (!HASH_PATTERN.test(input.contentHash)) {
    throw new WorldModelValidationError('Provenance content hash must be lowercase SHA-256');
  }
  validateRecordMeta(
    input.createdByActorId,
    input.createdAt,
    input.correlationId,
    input.causationId,
    'Claim provenance',
  );
}

function validateClaimRelationInput(input: RegisterClaimRelationInput): void {
  requireId(input.id, 'Claim relation ID');
  requireId(input.fromClaimId, 'From claim ID');
  requireId(input.toClaimId, 'To claim ID');
  if (input.fromClaimId === input.toClaimId) {
    throw new WorldModelValidationError('A claim relation must connect two different claims');
  }
  if (!CLAIM_RELATION_TYPES.includes(input.relationType)) {
    throw new WorldModelValidationError(`Unsupported claim relation: ${input.relationType}`);
  }
  validateRecordMeta(
    input.createdByActorId,
    input.createdAt,
    input.correlationId,
    input.causationId,
    'Claim relation',
  );
}

function validateTypedEdgeInput(input: RegisterTypedEdgeInput): void {
  requireId(input.id, 'Typed edge ID');
  if (!EDGE_ENDPOINT_TYPES.includes(input.fromType))
    throw new WorldModelValidationError(`Unsupported typed-edge source: ${input.fromType}`);
  requireId(input.fromId, 'Typed edge source ID');
  if (!EDGE_TYPES.includes(input.edgeType))
    throw new WorldModelValidationError(`Unsupported typed-edge relation: ${input.edgeType}`);
  if (!EDGE_ENDPOINT_TYPES.includes(input.toType))
    throw new WorldModelValidationError(`Unsupported typed-edge target: ${input.toType}`);
  requireId(input.toId, 'Typed edge target ID');
  if (!EDGE_STATUSES.includes(input.status))
    throw new WorldModelValidationError(`Unsupported typed-edge status: ${input.status}`);
  requireTimeBounds(input.validFrom, input.validTo);
  validateRecordMeta(
    input.createdByActorId,
    input.createdAt,
    input.correlationId,
    input.causationId,
    'Typed edge',
  );
}

export class SqliteWorldModelRepository implements WorldModelRegistry {
  readonly #db: Kysely<SqliteDatabase>;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
  }

  async registerEntity(
    scope: WorldModelScope,
    input: RegisterEntityInput,
  ): Promise<{ readonly entity: EntityRecord; readonly revision: EntityRevisionRecord }> {
    requireScope(scope);
    const attributesJson = validateEntityInput(input);
    return this.#db.transaction().execute(async (transaction) => {
      let entityRow: EntityTable;
      try {
        entityRow = await transaction
          .insertInto('entities')
          .values({
            id: input.id,
            tenant_id: scope.tenantId,
            workspace_id: scope.workspaceId,
            entity_type: input.entityType,
            canonical_key: input.canonicalKey,
            status: input.status,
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
        throw this.#mapWriteError(error, 'Entity registration violated tenant scope');
      }
      let revisionRow: EntityRevisionTable;
      try {
        revisionRow = await transaction
          .insertInto('entity_revisions')
          .values({
            id: input.entityRevisionId,
            tenant_id: scope.tenantId,
            workspace_id: scope.workspaceId,
            entity_id: input.id,
            revision_number: 1,
            display_name: input.displayName,
            attributes_json: attributesJson,
            valid_from: input.validFrom,
            valid_to: input.validTo,
            created_by_actor_id: input.createdByActorId,
            created_at: input.createdAt,
            correlation_id: input.correlationId,
            causation_id: input.causationId,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
      } catch (error) {
        throw this.#mapWriteError(error, 'Entity revision violated tenant scope');
      }
      return { entity: mapEntity(entityRow), revision: mapEntityRevision(revisionRow) };
    });
  }

  async recordEntityRevision(
    scope: WorldModelScope,
    entityId: WorldModelId,
    input: RecordEntityRevisionInput,
  ): Promise<{ readonly entity: EntityRecord; readonly revision: EntityRevisionRecord }> {
    requireScope(scope);
    requireId(entityId, 'Entity ID');
    const attributesJson = validateEntityRevisionInput(input);
    return this.#db.transaction().execute(async (transaction) => {
      const currentRow = await this.#selectEntity(transaction, scope, entityId);
      if (!currentRow) throw new WorldModelNotFoundError('Entity', entityId);
      const current = mapEntity(currentRow);
      if (current.revision !== input.expectedEntityRevision) {
        throw new WorldModelStaleRevisionError(
          entityId,
          input.expectedEntityRevision,
          current.revision,
        );
      }
      let updatedEntityRow: EntityTable | undefined;
      try {
        updatedEntityRow = await transaction
          .updateTable('entities')
          .set({
            revision: sql<number>`revision + 1`,
            updated_at: input.createdAt,
          })
          .where('tenant_id', '=', scope.tenantId)
          .where('workspace_id', '=', scope.workspaceId)
          .where('id', '=', entityId)
          .where('revision', '=', input.expectedEntityRevision)
          .returningAll()
          .executeTakeFirst();
      } catch (error) {
        throw this.#mapWriteError(error, 'Entity revision update violated tenant scope');
      }
      if (!updatedEntityRow) {
        const latest = await this.#selectEntity(transaction, scope, entityId);
        if (!latest) throw new WorldModelNotFoundError('Entity', entityId);
        throw new WorldModelStaleRevisionError(
          entityId,
          input.expectedEntityRevision,
          latest.revision,
        );
      }
      let revisionRow: EntityRevisionTable;
      try {
        revisionRow = await transaction
          .insertInto('entity_revisions')
          .values({
            id: input.id,
            tenant_id: scope.tenantId,
            workspace_id: scope.workspaceId,
            entity_id: entityId,
            revision_number: input.expectedEntityRevision + 1,
            display_name: input.displayName,
            attributes_json: attributesJson,
            valid_from: input.validFrom,
            valid_to: input.validTo,
            created_by_actor_id: input.createdByActorId,
            created_at: input.createdAt,
            correlation_id: input.correlationId,
            causation_id: input.causationId,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
      } catch (error) {
        throw this.#mapWriteError(error, 'Entity revision violated tenant scope');
      }
      return { entity: mapEntity(updatedEntityRow), revision: mapEntityRevision(revisionRow) };
    });
  }

  async getEntity(scope: WorldModelScope, entityId: WorldModelId): Promise<EntityRecord | null> {
    requireScope(scope);
    requireId(entityId, 'Entity ID');
    const row = await this.#selectEntity(this.#db, scope, entityId);
    return row ? mapEntity(row) : null;
  }

  async listEntityRevisions(
    scope: WorldModelScope,
    entityId: WorldModelId,
  ): Promise<readonly EntityRevisionRecord[]> {
    requireScope(scope);
    requireId(entityId, 'Entity ID');
    const rows = await this.#db
      .selectFrom('entity_revisions')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('entity_id', '=', entityId)
      .orderBy('revision_number', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapEntityRevision);
  }

  async registerClaim(scope: WorldModelScope, input: RegisterClaimInput): Promise<ClaimRecord> {
    return this.#db
      .transaction()
      .execute((transaction) => this.registerClaimInExecutor(transaction, scope, input));
  }

  /**
   * Adapter-internal mutation seam used by command services that must share one
   * SQLite transaction with events, outbox messages, and command receipts.
   */
  async registerClaimInExecutor(
    executor: SqliteWorldModelExecutor,
    scope: WorldModelScope,
    input: RegisterClaimInput,
    revision = 1,
  ): Promise<ClaimRecord> {
    requireScope(scope);
    if (!Number.isSafeInteger(revision) || revision < 1) {
      throw new WorldModelValidationError('Claim revision must be a positive safe integer');
    }
    const { scalarValueJson, applicabilityScopeJson } = validateClaimInput(input);
    await this.#requireEntity(executor, scope, input.subjectEntityId, 'Claim subject entity');
    if (input.objectEntityId !== null) {
      await this.#requireEntity(executor, scope, input.objectEntityId, 'Claim object entity');
    }
    let claimRow: ClaimTable;
    try {
      claimRow = await executor
        .insertInto('claims')
        .values({
          id: input.id,
          tenant_id: scope.tenantId,
          workspace_id: scope.workspaceId,
          subject_entity_id: input.subjectEntityId,
          predicate: input.predicate,
          object_entity_id: input.objectEntityId,
          scalar_value_json: scalarValueJson,
          epistemic_status: input.epistemicStatus,
          determination: input.determination,
          confidence: input.confidence,
          applicability_scope_json: applicabilityScopeJson,
          valid_from: input.validFrom,
          valid_to: input.validTo,
          observed_at: input.observedAt,
          status: input.status,
          revision,
          created_by_actor_id: input.createdByActorId,
          created_at: input.createdAt,
          correlation_id: input.correlationId,
          causation_id: input.causationId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    } catch (error) {
      throw this.#mapWriteError(error, 'Claim registration violated tenant scope');
    }
    for (const provenance of input.provenance ?? []) {
      await this.#insertProvenance(executor, scope, input.id, provenance);
    }
    return mapClaim(claimRow);
  }

  async getClaim(scope: WorldModelScope, claimId: WorldModelId): Promise<ClaimRecord | null> {
    return this.getClaimInExecutor(this.#db, scope, claimId);
  }

  async getClaimInExecutor(
    executor: SqliteWorldModelExecutor,
    scope: WorldModelScope,
    claimId: WorldModelId,
  ): Promise<ClaimRecord | null> {
    requireScope(scope);
    requireId(claimId, 'Claim ID');
    const row = await executor
      .selectFrom('claims')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('id', '=', claimId)
      .executeTakeFirst();
    return row ? mapClaim(row) : null;
  }

  async listClaims(scope: WorldModelScope): Promise<readonly ClaimRecord[]> {
    requireScope(scope);
    const rows = await this.#db
      .selectFrom('claims')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapClaim);
  }

  async addClaimProvenance(
    scope: WorldModelScope,
    claimId: WorldModelId,
    input: RegisterClaimProvenanceInput,
  ): Promise<ClaimProvenanceRecord> {
    return this.#db
      .transaction()
      .execute((transaction) =>
        this.addClaimProvenanceInExecutor(transaction, scope, claimId, input),
      );
  }

  async addClaimProvenanceInExecutor(
    executor: SqliteWorldModelExecutor,
    scope: WorldModelScope,
    claimId: WorldModelId,
    input: RegisterClaimProvenanceInput,
  ): Promise<ClaimProvenanceRecord> {
    requireScope(scope);
    requireId(claimId, 'Claim ID');
    await this.#requireEntityLikeClaim(executor, scope, claimId);
    return this.#insertProvenance(executor, scope, claimId, input);
  }

  async listClaimProvenance(
    scope: WorldModelScope,
    claimId: WorldModelId,
  ): Promise<readonly ClaimProvenanceRecord[]> {
    return this.listClaimProvenanceInExecutor(this.#db, scope, claimId);
  }

  async listClaimProvenanceInExecutor(
    executor: SqliteWorldModelExecutor,
    scope: WorldModelScope,
    claimId: WorldModelId,
  ): Promise<readonly ClaimProvenanceRecord[]> {
    requireScope(scope);
    requireId(claimId, 'Claim ID');
    const rows = await executor
      .selectFrom('claim_provenance')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('claim_id', '=', claimId)
      .orderBy('created_at', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapProvenance);
  }

  async addClaimRelation(
    scope: WorldModelScope,
    input: RegisterClaimRelationInput,
  ): Promise<ClaimRelationRecord> {
    return this.#db
      .transaction()
      .execute((transaction) => this.addClaimRelationInExecutor(transaction, scope, input));
  }

  async addClaimRelationInExecutor(
    executor: SqliteWorldModelExecutor,
    scope: WorldModelScope,
    input: RegisterClaimRelationInput,
  ): Promise<ClaimRelationRecord> {
    requireScope(scope);
    validateClaimRelationInput(input);
    await this.#requireEntityLikeClaim(executor, scope, input.fromClaimId);
    await this.#requireEntityLikeClaim(executor, scope, input.toClaimId);
    try {
      const row = await executor
        .insertInto('claim_relations')
        .values({
          id: input.id,
          tenant_id: scope.tenantId,
          workspace_id: scope.workspaceId,
          from_claim_id: input.fromClaimId,
          to_claim_id: input.toClaimId,
          relation_type: input.relationType,
          created_by_actor_id: input.createdByActorId,
          created_at: input.createdAt,
          correlation_id: input.correlationId,
          causation_id: input.causationId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return mapClaimRelation(row);
    } catch (error) {
      throw this.#mapWriteError(error, 'Claim relation violated tenant scope');
    }
  }

  async listClaimRelations(
    scope: WorldModelScope,
    claimId: WorldModelId,
  ): Promise<readonly ClaimRelationRecord[]> {
    requireScope(scope);
    requireId(claimId, 'Claim ID');
    const rows = await this.#db
      .selectFrom('claim_relations')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where((expression) =>
        expression.or([
          expression('from_claim_id', '=', claimId),
          expression('to_claim_id', '=', claimId),
        ]),
      )
      .orderBy('created_at', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapClaimRelation);
  }

  async registerTypedEdge(
    scope: WorldModelScope,
    input: RegisterTypedEdgeInput,
  ): Promise<TypedEdgeRecord> {
    requireScope(scope);
    validateTypedEdgeInput(input);
    return this.#db.transaction().execute(async (transaction) => {
      await this.#requireEndpoint(transaction, scope, input.fromType, input.fromId);
      await this.#requireEndpoint(transaction, scope, input.toType, input.toId);
      try {
        const row = await transaction
          .insertInto('typed_edges')
          .values({
            id: input.id,
            tenant_id: scope.tenantId,
            workspace_id: scope.workspaceId,
            from_type: input.fromType,
            from_id: input.fromId,
            edge_type: input.edgeType,
            to_type: input.toType,
            to_id: input.toId,
            valid_from: input.validFrom,
            valid_to: input.validTo,
            status: input.status,
            revision: 1,
            created_by_actor_id: input.createdByActorId,
            created_at: input.createdAt,
            correlation_id: input.correlationId,
            causation_id: input.causationId,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        return mapTypedEdge(row);
      } catch (error) {
        throw this.#mapWriteError(error, 'Typed edge violated tenant scope');
      }
    });
  }

  async listTypedEdges(scope: WorldModelScope): Promise<readonly TypedEdgeRecord[]> {
    requireScope(scope);
    const rows = await this.#db
      .selectFrom('typed_edges')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .orderBy('from_type', 'asc')
      .orderBy('from_id', 'asc')
      .orderBy('edge_type', 'asc')
      .orderBy('to_type', 'asc')
      .orderBy('to_id', 'asc')
      .orderBy('revision', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapTypedEdge);
  }

  async #insertProvenance(
    executor: SqliteExecutor,
    scope: WorldModelScope,
    claimId: WorldModelId,
    input: RegisterClaimProvenanceInput,
  ): Promise<ClaimProvenanceRecord> {
    validateProvenanceInput(input);
    const sourceRevision = await executor
      .selectFrom('source_revisions')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('id', '=', input.sourceRevisionId)
      .executeTakeFirst();
    if (!sourceRevision)
      throw new WorldModelNotFoundError('Source revision', input.sourceRevisionId);
    if (sourceRevision.workspace_id !== scope.workspaceId) {
      throw new WorldModelScopeError('Claim provenance source revision is outside workspace scope');
    }
    if (sourceRevision.content_hash !== input.contentHash) {
      throw new WorldModelIntegrityError(
        'Claim provenance content hash does not match source revision',
        {
          sourceRevisionId: input.sourceRevisionId,
        },
      );
    }
    try {
      const row = await executor
        .insertInto('claim_provenance')
        .values({
          id: input.id,
          tenant_id: scope.tenantId,
          workspace_id: scope.workspaceId,
          claim_id: claimId,
          source_revision_id: input.sourceRevisionId,
          locator: input.locator,
          relation: input.relation,
          content_hash: input.contentHash,
          created_by_actor_id: input.createdByActorId,
          created_at: input.createdAt,
          correlation_id: input.correlationId,
          causation_id: input.causationId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return mapProvenance(row);
    } catch (error) {
      throw this.#mapWriteError(error, 'Claim provenance violated tenant scope');
    }
  }

  async #requireEntity(
    executor: SqliteExecutor,
    scope: WorldModelScope,
    entityId: WorldModelId,
    kind: string,
  ): Promise<void> {
    requireId(entityId, `${kind} ID`);
    const row = await this.#selectEntity(executor, scope, entityId);
    if (row) return;
    const foreign = await executor
      .selectFrom('entities')
      .select(['tenant_id', 'workspace_id'])
      .where('id', '=', entityId)
      .executeTakeFirst();
    if (
      foreign &&
      (foreign.tenant_id !== scope.tenantId || foreign.workspace_id !== scope.workspaceId)
    ) {
      throw new WorldModelScopeError(`${kind} is outside tenant/workspace scope`);
    }
    throw new WorldModelNotFoundError(kind, entityId);
  }

  async #requireEntityLikeClaim(
    executor: SqliteExecutor,
    scope: WorldModelScope,
    claimId: WorldModelId,
  ): Promise<void> {
    requireId(claimId, 'Claim ID');
    const row = await executor
      .selectFrom('claims')
      .select(['tenant_id', 'workspace_id'])
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('id', '=', claimId)
      .executeTakeFirst();
    if (row) return;
    const foreign = await executor
      .selectFrom('claims')
      .select(['tenant_id', 'workspace_id'])
      .where('id', '=', claimId)
      .executeTakeFirst();
    if (
      foreign &&
      (foreign.tenant_id !== scope.tenantId || foreign.workspace_id !== scope.workspaceId)
    ) {
      throw new WorldModelScopeError('Claim is outside tenant/workspace scope');
    }
    throw new WorldModelNotFoundError('Claim', claimId);
  }

  async #requireEndpoint(
    executor: SqliteExecutor,
    scope: WorldModelScope,
    endpointType: EdgeEndpointType,
    endpointId: WorldModelId,
  ): Promise<void> {
    requireId(endpointId, `Typed edge ${endpointType} endpoint ID`);
    let exact = false;
    switch (endpointType) {
      case 'entity':
        exact = Boolean(
          await executor
            .selectFrom('entities')
            .select('id')
            .where('tenant_id', '=', scope.tenantId)
            .where('workspace_id', '=', scope.workspaceId)
            .where('id', '=', endpointId)
            .executeTakeFirst(),
        );
        break;
      case 'claim':
        exact = Boolean(
          await executor
            .selectFrom('claims')
            .select('id')
            .where('tenant_id', '=', scope.tenantId)
            .where('workspace_id', '=', scope.workspaceId)
            .where('id', '=', endpointId)
            .executeTakeFirst(),
        );
        break;
      case 'source':
        exact = Boolean(
          await executor
            .selectFrom('sources')
            .select('id')
            .where('tenant_id', '=', scope.tenantId)
            .where('workspace_id', '=', scope.workspaceId)
            .where('id', '=', endpointId)
            .executeTakeFirst(),
        );
        break;
      case 'source_revision':
        exact = Boolean(
          await executor
            .selectFrom('source_revisions')
            .select('id')
            .where('tenant_id', '=', scope.tenantId)
            .where('workspace_id', '=', scope.workspaceId)
            .where('id', '=', endpointId)
            .executeTakeFirst(),
        );
        break;
      case 'artifact':
        exact = Boolean(
          await executor
            .selectFrom('artifacts')
            .select('id')
            .where('tenant_id', '=', scope.tenantId)
            .where('workspace_id', '=', scope.workspaceId)
            .where('id', '=', endpointId)
            .executeTakeFirst(),
        );
        break;
    }
    if (exact) return;
    let foreign: { readonly tenant_id: string; readonly workspace_id: string } | undefined;
    switch (endpointType) {
      case 'entity':
        foreign = await executor
          .selectFrom('entities')
          .select(['tenant_id', 'workspace_id'])
          .where('id', '=', endpointId)
          .executeTakeFirst();
        break;
      case 'claim':
        foreign = await executor
          .selectFrom('claims')
          .select(['tenant_id', 'workspace_id'])
          .where('id', '=', endpointId)
          .executeTakeFirst();
        break;
      case 'source':
        foreign = await executor
          .selectFrom('sources')
          .select(['tenant_id', 'workspace_id'])
          .where('id', '=', endpointId)
          .executeTakeFirst();
        break;
      case 'source_revision':
        foreign = await executor
          .selectFrom('source_revisions')
          .select(['tenant_id', 'workspace_id'])
          .where('id', '=', endpointId)
          .executeTakeFirst();
        break;
      case 'artifact':
        foreign = await executor
          .selectFrom('artifacts')
          .select(['tenant_id', 'workspace_id'])
          .where('id', '=', endpointId)
          .executeTakeFirst();
        break;
    }
    if (foreign) {
      throw new WorldModelScopeError('Typed edge endpoint is outside tenant/workspace scope', {
        endpointType,
        endpointId,
      });
    }
    throw new WorldModelNotFoundError(`Typed edge ${endpointType} endpoint`, endpointId);
  }

  async #selectEntity(
    executor: SqliteExecutor,
    scope: WorldModelScope,
    entityId: WorldModelId,
  ): Promise<EntityTable | undefined> {
    return executor
      .selectFrom('entities')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('id', '=', entityId)
      .executeTakeFirst();
  }

  #mapWriteError(error: unknown, scopeMessage: string): Error {
    if (isConstraint(error, 'UNIQUE')) {
      return new WorldModelConflictError('World-model record identity or relation already exists');
    }
    if (isConstraint(error, 'FOREIGN KEY')) return new WorldModelScopeError(scopeMessage);
    if (
      error instanceof Error &&
      /scope violation|endpoint scope|hash violation/.test(error.message)
    ) {
      return new WorldModelScopeError(scopeMessage);
    }
    return error instanceof Error ? error : new Error(String(error));
  }
}
