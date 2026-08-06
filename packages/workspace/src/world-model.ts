import type {
  ActorId,
  CorrelationId,
  Determination,
  EpistemicStatus,
  ErrorCode,
  GaudiId,
  TenantId,
  UtcTimestamp,
  WorkspaceId,
} from '@gaudi/contracts';

export type WorldModelId = GaudiId;

export const ENTITY_STATUSES = ['active', 'retired', 'disputed', 'superseded'] as const;
export type EntityStatus = (typeof ENTITY_STATUSES)[number];

export const CLAIM_STATUSES = ['proposed', 'validated', 'disputed', 'superseded'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_RELATION_TYPES = ['contradicts', 'disputes', 'supersedes'] as const;
export type ClaimRelationType = (typeof CLAIM_RELATION_TYPES)[number];

export const PROVENANCE_RELATIONS = [
  'quotes',
  'supports',
  'contradicts',
  'interprets',
  'constrains',
  'implements',
  'validates',
  'supersedes',
] as const;
export type ProvenanceRelation = (typeof PROVENANCE_RELATIONS)[number];

export const EDGE_ENDPOINT_TYPES = [
  'entity',
  'claim',
  'source',
  'source_revision',
  'artifact',
] as const;
export type EdgeEndpointType = (typeof EDGE_ENDPOINT_TYPES)[number];

export const EDGE_TYPES = [
  'contains',
  'defines',
  'imports',
  'invokes',
  'implements',
  'extends',
  'reads',
  'writes',
  'exposes',
  'configures',
  'tests',
  'documents',
  'owned_by',
  'depends_on',
] as const;
export type EdgeType = (typeof EDGE_TYPES)[number];

export const EDGE_STATUSES = ['active', 'stale', 'disputed', 'superseded'] as const;
export type EdgeStatus = (typeof EDGE_STATUSES)[number];

export type JsonObject = Readonly<Record<string, unknown>>;

export interface WorldModelScope {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
}

export interface EntityRecord extends WorldModelScope {
  readonly id: WorldModelId;
  readonly entityType: string;
  readonly canonicalKey: string;
  readonly status: EntityStatus;
  readonly revision: number;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly updatedAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface EntityRevisionRecord extends WorldModelScope {
  readonly id: WorldModelId;
  readonly entityId: WorldModelId;
  readonly revisionNumber: number;
  readonly displayName: string;
  readonly attributes: JsonObject;
  readonly validFrom: UtcTimestamp | null;
  readonly validTo: UtcTimestamp | null;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface RegisterEntityInput {
  readonly id: WorldModelId;
  readonly entityRevisionId: WorldModelId;
  readonly entityType: string;
  readonly canonicalKey: string;
  readonly status: EntityStatus;
  readonly displayName: string;
  readonly attributes: JsonObject;
  readonly validFrom: UtcTimestamp | null;
  readonly validTo: UtcTimestamp | null;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface RecordEntityRevisionInput {
  readonly id: WorldModelId;
  readonly expectedEntityRevision: number;
  readonly displayName: string;
  readonly attributes: JsonObject;
  readonly validFrom: UtcTimestamp | null;
  readonly validTo: UtcTimestamp | null;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface ClaimRecord extends WorldModelScope {
  readonly id: WorldModelId;
  readonly subjectEntityId: WorldModelId;
  readonly predicate: string;
  readonly objectEntityId: WorldModelId | null;
  /** `undefined` means the claim is object-valued rather than scalar-valued. */
  readonly scalarValue: unknown | undefined;
  readonly epistemicStatus: EpistemicStatus;
  readonly determination: Determination;
  readonly confidence: number | null;
  readonly applicabilityScope: JsonObject;
  readonly validFrom: UtcTimestamp | null;
  readonly validTo: UtcTimestamp | null;
  readonly observedAt: UtcTimestamp;
  readonly status: ClaimStatus;
  readonly revision: number;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface RegisterClaimInput {
  readonly id: WorldModelId;
  readonly subjectEntityId: WorldModelId;
  readonly predicate: string;
  readonly objectEntityId: WorldModelId | null;
  readonly scalarValue?: unknown;
  readonly epistemicStatus: EpistemicStatus;
  readonly determination: Determination;
  readonly confidence: number | null;
  readonly applicabilityScope: JsonObject;
  readonly validFrom: UtcTimestamp | null;
  readonly validTo: UtcTimestamp | null;
  readonly observedAt: UtcTimestamp;
  readonly status: ClaimStatus;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
  readonly provenance?: readonly RegisterClaimProvenanceInput[];
}

export interface ClaimProvenanceRecord extends WorldModelScope {
  readonly id: WorldModelId;
  readonly claimId: WorldModelId;
  readonly sourceRevisionId: WorldModelId;
  readonly locator: string | null;
  readonly relation: ProvenanceRelation;
  readonly contentHash: string;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface RegisterClaimProvenanceInput {
  readonly id: WorldModelId;
  readonly sourceRevisionId: WorldModelId;
  readonly locator: string | null;
  readonly relation: ProvenanceRelation;
  readonly contentHash: string;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface ClaimRelationRecord extends WorldModelScope {
  readonly id: WorldModelId;
  readonly fromClaimId: WorldModelId;
  readonly toClaimId: WorldModelId;
  readonly relationType: ClaimRelationType;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface RegisterClaimRelationInput {
  readonly id: WorldModelId;
  readonly fromClaimId: WorldModelId;
  readonly toClaimId: WorldModelId;
  readonly relationType: ClaimRelationType;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface TypedEdgeRecord extends WorldModelScope {
  readonly id: WorldModelId;
  readonly fromType: EdgeEndpointType;
  readonly fromId: WorldModelId;
  readonly edgeType: EdgeType;
  readonly toType: EdgeEndpointType;
  readonly toId: WorldModelId;
  readonly validFrom: UtcTimestamp | null;
  readonly validTo: UtcTimestamp | null;
  readonly status: EdgeStatus;
  readonly revision: number;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface RegisterTypedEdgeInput {
  readonly id: WorldModelId;
  readonly fromType: EdgeEndpointType;
  readonly fromId: WorldModelId;
  readonly edgeType: EdgeType;
  readonly toType: EdgeEndpointType;
  readonly toId: WorldModelId;
  readonly validFrom: UtcTimestamp | null;
  readonly validTo: UtcTimestamp | null;
  readonly status: EdgeStatus;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface WorldModelRegistry {
  registerEntity(
    scope: WorldModelScope,
    input: RegisterEntityInput,
  ): Promise<{ readonly entity: EntityRecord; readonly revision: EntityRevisionRecord }>;
  recordEntityRevision(
    scope: WorldModelScope,
    entityId: WorldModelId,
    input: RecordEntityRevisionInput,
  ): Promise<{ readonly entity: EntityRecord; readonly revision: EntityRevisionRecord }>;
  getEntity(scope: WorldModelScope, entityId: WorldModelId): Promise<EntityRecord | null>;
  listEntityRevisions(
    scope: WorldModelScope,
    entityId: WorldModelId,
  ): Promise<readonly EntityRevisionRecord[]>;
  registerClaim(scope: WorldModelScope, input: RegisterClaimInput): Promise<ClaimRecord>;
  getClaim(scope: WorldModelScope, claimId: WorldModelId): Promise<ClaimRecord | null>;
  listClaims(scope: WorldModelScope): Promise<readonly ClaimRecord[]>;
  addClaimProvenance(
    scope: WorldModelScope,
    claimId: WorldModelId,
    input: RegisterClaimProvenanceInput,
  ): Promise<ClaimProvenanceRecord>;
  listClaimProvenance(
    scope: WorldModelScope,
    claimId: WorldModelId,
  ): Promise<readonly ClaimProvenanceRecord[]>;
  addClaimRelation(
    scope: WorldModelScope,
    input: RegisterClaimRelationInput,
  ): Promise<ClaimRelationRecord>;
  listClaimRelations(
    scope: WorldModelScope,
    claimId: WorldModelId,
  ): Promise<readonly ClaimRelationRecord[]>;
  registerTypedEdge(
    scope: WorldModelScope,
    input: RegisterTypedEdgeInput,
  ): Promise<TypedEdgeRecord>;
  listTypedEdges(scope: WorldModelScope): Promise<readonly TypedEdgeRecord[]>;
}

export class WorldModelError extends Error {
  readonly code: ErrorCode;
  readonly details?: Readonly<Record<string, unknown>>;

  constructor(code: ErrorCode, message: string, details?: Readonly<Record<string, unknown>>) {
    super(message);
    this.name = 'WorldModelError';
    this.code = code;
    if (details) this.details = details;
  }
}

export class WorldModelValidationError extends WorldModelError {
  constructor(message: string) {
    super('VALIDATION_FAILED', message);
    this.name = 'WorldModelValidationError';
  }
}

export class WorldModelConflictError extends WorldModelError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('CONFLICTED', message, details);
    this.name = 'WorldModelConflictError';
  }
}

export class WorldModelNotFoundError extends WorldModelError {
  constructor(kind: string, id: WorldModelId) {
    super('NOT_FOUND', `${kind} not found: ${id}`, { kind, id });
    this.name = 'WorldModelNotFoundError';
  }
}

export class WorldModelScopeError extends WorldModelError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('TENANT_SCOPE_VIOLATION', message, details);
    this.name = 'WorldModelScopeError';
  }
}

export class WorldModelIntegrityError extends WorldModelError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('CONFLICTED', message, details);
    this.name = 'WorldModelIntegrityError';
  }
}

export class WorldModelStaleRevisionError extends WorldModelError {
  readonly expectedRevision: number;
  readonly actualRevision: number;

  constructor(entityId: WorldModelId, expectedRevision: number, actualRevision: number) {
    super('STALE_REVISION', `Entity ${entityId} is at revision ${actualRevision}`, {
      entityId,
      expectedRevision,
      actualRevision,
    });
    this.name = 'WorldModelStaleRevisionError';
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}
