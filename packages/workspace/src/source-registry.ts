import type {
  ActorId,
  CorrelationId,
  ErrorCode,
  GaudiId,
  TenantId,
  UtcTimestamp,
  WorkspaceId,
} from '@gaudi/contracts';

import type { ArtifactId, ArtifactRecord, ArtifactScope, ContentHash } from './artifact-store.js';

export const SOURCE_AUTHORITY_CLASSES = [
  'authoritative_policy',
  'approved_decision',
  'system_of_record',
  'repository_state',
  'first_party_report',
  'secondary_report',
  'generated_analysis',
] as const;
export type SourceAuthorityClass = (typeof SOURCE_AUTHORITY_CLASSES)[number];

export const SOURCE_STATUSES = ['active', 'suspended', 'archived'] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];

export const SOURCE_REVISION_STATUSES = ['current', 'stale'] as const;
export type SourceRevisionStatus = (typeof SOURCE_REVISION_STATUSES)[number];

export type SourceId = GaudiId;
export type SourceRevisionId = GaudiId;

export interface SourceRecord extends ArtifactScope {
  readonly id: SourceId;
  readonly kind: string;
  readonly externalRef: string | null;
  readonly authorityClass: SourceAuthorityClass;
  readonly permissionPolicyId: GaudiId | null;
  readonly status: SourceStatus;
  readonly revision: number;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly updatedAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface SourceRevisionRecord extends ArtifactScope {
  readonly id: SourceRevisionId;
  readonly sourceId: SourceId;
  readonly revisionNumber: number;
  readonly observedAt: UtcTimestamp;
  readonly externalVersion: string;
  readonly contentHash: ContentHash;
  readonly artifactId: ArtifactId;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly status: SourceRevisionStatus;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
}

export interface RegisterSourceInput {
  readonly id: SourceId;
  readonly kind: string;
  readonly externalRef: string | null;
  readonly authorityClass: SourceAuthorityClass;
  readonly permissionPolicyId: GaudiId | null;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
  readonly eventId: GaudiId;
  readonly outboxMessageId: GaudiId;
}

export interface RecordSourceRevisionInput {
  readonly id: SourceRevisionId;
  readonly expectedSourceRevision: number;
  readonly externalVersion: string;
  readonly observedAt: UtcTimestamp;
  readonly contentHash: ContentHash;
  readonly artifact: ArtifactRecord;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly createdByActorId: ActorId;
  readonly createdAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
  readonly eventId: GaudiId;
  readonly outboxMessageId: GaudiId;
  readonly staleEventId?: GaudiId;
  readonly staleOutboxMessageId?: GaudiId;
}

export interface ArtifactMetadataStore {
  register(record: ArtifactRecord): Promise<ArtifactRecord>;
  get(scope: ArtifactScope, artifactId: ArtifactId): Promise<ArtifactRecord | null>;
}

export interface SourceRegistry {
  registerSource(scope: ArtifactScope, input: RegisterSourceInput): Promise<SourceRecord>;
  recordSourceRevision(
    scope: ArtifactScope,
    sourceId: SourceId,
    input: RecordSourceRevisionInput,
  ): Promise<{
    readonly source: SourceRecord;
    readonly revision: SourceRevisionRecord;
    readonly staledRevision: SourceRevisionRecord | null;
  }>;
  getSource(scope: ArtifactScope, sourceId: SourceId): Promise<SourceRecord | null>;
  listSourceRevisions(
    scope: ArtifactScope,
    sourceId: SourceId,
  ): Promise<readonly SourceRevisionRecord[]>;
}

export class SourceRegistryError extends Error {
  readonly code: ErrorCode;
  readonly details?: Readonly<Record<string, unknown>>;

  constructor(code: ErrorCode, message: string, details?: Readonly<Record<string, unknown>>) {
    super(message);
    this.name = 'SourceRegistryError';
    this.code = code;
    if (details) this.details = details;
  }
}

export class SourceValidationError extends SourceRegistryError {
  constructor(message: string) {
    super('VALIDATION_FAILED', message);
    this.name = 'SourceValidationError';
  }
}

export class SourceConflictError extends SourceRegistryError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('CONFLICTED', message, details);
    this.name = 'SourceConflictError';
  }
}

export class SourceNotFoundError extends SourceRegistryError {
  constructor(sourceId: SourceId) {
    super('NOT_FOUND', `Source not found: ${sourceId}`, { sourceId });
    this.name = 'SourceNotFoundError';
  }
}

export class SourceScopeError extends SourceRegistryError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('TENANT_SCOPE_VIOLATION', message, details);
    this.name = 'SourceScopeError';
  }
}

export class SourceStaleRevisionError extends SourceRegistryError {
  readonly expectedRevision: number;
  readonly actualRevision: number;

  constructor(expectedRevision: number, actualRevision: number, sourceId: SourceId) {
    super('STALE_REVISION', `Source ${sourceId} is at revision ${actualRevision}`, {
      sourceId,
      expectedRevision,
      actualRevision,
    });
    this.name = 'SourceStaleRevisionError';
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}

export class SourceIntegrityError extends SourceRegistryError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('CONFLICTED', message, details);
    this.name = 'SourceIntegrityError';
  }
}

export type SourceScope = {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
};
