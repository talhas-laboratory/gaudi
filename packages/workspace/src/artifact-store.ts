import { hashCanonicalJson } from '@gaudi/contracts';
import type {
  ActorId,
  ErrorCode,
  GaudiId,
  TenantId,
  UtcTimestamp,
  WorkspaceId,
} from '@gaudi/contracts';

export const ARTIFACT_HASH_ALGORITHM = 'sha256' as const;
export type ArtifactHashAlgorithm = typeof ARTIFACT_HASH_ALGORITHM;
export type ArtifactId = GaudiId;
export type ContentHash = string;

export interface ArtifactScope {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
}

export interface ArtifactRecord extends ArtifactScope {
  readonly id: ArtifactId;
  readonly hashAlgorithm: ArtifactHashAlgorithm;
  readonly contentHash: ContentHash;
  readonly byteLength: number;
  readonly mediaType: string;
  readonly schemaId: string | null;
  readonly schemaVersion: number | null;
  readonly classification: string;
  readonly createdByActorId: ActorId;
  readonly sourceRunId: GaudiId | null;
  readonly createdAt: UtcTimestamp;
  /** A relative adapter-owned locator; it is not a source of authorization. */
  readonly storageLocator: string;
}

export interface ArtifactWriteInput extends ArtifactScope {
  readonly content: Uint8Array;
  /** When provided, the adapter must verify this caller-supplied digest. */
  readonly expectedContentHash?: ContentHash;
  readonly mediaType: string;
  readonly schemaId: string | null;
  readonly schemaVersion: number | null;
  readonly classification: string;
  readonly createdByActorId: ActorId;
  readonly sourceRunId: GaudiId | null;
  readonly createdAt: UtcTimestamp;
}

export interface ArtifactReadAuthorizationRequest {
  readonly actorId: ActorId;
  readonly artifact: ArtifactRecord;
  readonly action: 'read';
}

export interface ArtifactAuthorizationDecision {
  readonly decision: 'ALLOW' | 'DENY';
  readonly reasons: readonly string[];
}

export interface ArtifactReadAuthorizer {
  authorize(
    request: ArtifactReadAuthorizationRequest,
  ): ArtifactAuthorizationDecision | Promise<ArtifactAuthorizationDecision>;
}

export interface ArtifactStore {
  /** Publishes bytes and immutable metadata, or returns the existing same reference. */
  put(input: ArtifactWriteInput): Promise<ArtifactRecord>;
  /** Metadata is returned only after exact scope and read authorization succeed. */
  get(
    scope: ArtifactScope,
    artifactId: ArtifactId,
    actorId: ActorId,
  ): Promise<ArtifactRecord | null>;
  /** Reads and re-verifies the immutable bytes after exact scope and authorization. */
  read(scope: ArtifactScope, artifactId: ArtifactId, actorId: ActorId): Promise<Uint8Array>;
}

export class ArtifactStoreError extends Error {
  readonly code: ErrorCode;
  readonly details?: Readonly<Record<string, unknown>>;

  constructor(code: ErrorCode, message: string, details?: Readonly<Record<string, unknown>>) {
    super(message);
    this.name = 'ArtifactStoreError';
    this.code = code;
    if (details) this.details = details;
  }
}

export class ArtifactValidationError extends ArtifactStoreError {
  constructor(message: string) {
    super('VALIDATION_FAILED', message);
    this.name = 'ArtifactValidationError';
  }
}

export class ArtifactConflictError extends ArtifactStoreError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('CONFLICTED', message, details);
    this.name = 'ArtifactConflictError';
  }
}

export class ArtifactIntegrityError extends ArtifactStoreError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('CONFLICTED', message, details);
    this.name = 'ArtifactIntegrityError';
  }
}

export class ArtifactNotFoundError extends ArtifactStoreError {
  constructor(artifactId: ArtifactId) {
    super('NOT_FOUND', `Artifact not found: ${artifactId}`, { artifactId });
    this.name = 'ArtifactNotFoundError';
  }
}

export class ArtifactScopeError extends ArtifactStoreError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('TENANT_SCOPE_VIOLATION', message, details);
    this.name = 'ArtifactScopeError';
  }
}

export class ArtifactAccessDeniedError extends ArtifactStoreError {
  constructor(artifactId: ArtifactId, reasons: readonly string[] = []) {
    super('UNAUTHORIZED', `Artifact read denied: ${artifactId}`, {
      artifactId,
      reasons,
    });
    this.name = 'ArtifactAccessDeniedError';
  }
}

/**
 * Artifact references include the explicit namespace so identical bytes in two
 * workspaces cannot accidentally become a cross-tenant reference.
 */
export function artifactIdFor(scope: ArtifactScope, contentHash: ContentHash): ArtifactId {
  const namespace = hashCanonicalJson({
    tenantId: scope.tenantId,
    workspaceId: scope.workspaceId,
  }).slice(0, 16);
  return `art_${namespace}-${contentHash}` as ArtifactId;
}
