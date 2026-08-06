import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';

import {
  ActorIdSchema,
  GaudiIdSchema,
  TenantIdSchema,
  UtcTimestampSchema,
  WorkspaceIdSchema,
  checkSchema,
  type ActorId,
  type UtcTimestamp,
} from '@gaudi/contracts';
import {
  ARTIFACT_HASH_ALGORITHM,
  ArtifactAccessDeniedError,
  ArtifactConflictError,
  ArtifactIntegrityError,
  ArtifactNotFoundError,
  artifactIdFor,
  ArtifactValidationError,
  type ArtifactId,
  type ArtifactReadAuthorizer,
  type ArtifactRecord,
  type ArtifactScope,
  type ArtifactStore,
  type ArtifactWriteInput,
} from '@gaudi/workspace';

const CONTENT_HASH_PATTERN = /^[0-9a-f]{64}$/;
const NON_EMPTY_TEXT_MAX = 512;
const namespaceLocks = new Map<string, Promise<void>>();

export type ArtifactWritePhase = 'payload-staged' | 'metadata-staged';

export interface LocalArtifactStoreOptions {
  readonly rootDirectory: string;
  readonly authorizer: ArtifactReadAuthorizer;
  /** Optional operational/failure seam called after a temporary file is durable. */
  readonly onWritePhase?: (
    phase: ArtifactWritePhase,
    artifact: ArtifactRecord,
  ) => void | Promise<void>;
}

interface ArtifactPaths {
  readonly namespaceDirectory: string;
  readonly payloadPath: string;
  readonly metadataPath: string;
  readonly storageLocator: string;
  readonly artifactId: ArtifactId;
}

function requireText(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > NON_EMPTY_TEXT_MAX) {
    throw new ArtifactValidationError(
      `${field} must be a non-empty string of at most 512 characters`,
    );
  }
}

function requireId(value: string, schema: Parameters<typeof checkSchema>[0], field: string): void {
  if (!checkSchema(schema, value))
    throw new ArtifactValidationError(`${field} is not a valid GAUDI ID`);
}

function requireHash(value: string, field: string): void {
  if (!CONTENT_HASH_PATTERN.test(value)) {
    throw new ArtifactValidationError(`${field} must be a lowercase SHA-256 hex digest`);
  }
}

function requireTimestamp(value: UtcTimestamp, field: string): void {
  if (!checkSchema(UtcTimestampSchema, value)) {
    throw new ArtifactValidationError(`${field} must be a UTC timestamp`);
  }
}

function sha256(content: Uint8Array): string {
  return createHash(ARTIFACT_HASH_ALGORITHM).update(content).digest('hex');
}

function hashFromArtifactId(scope: ArtifactScope, artifactId: ArtifactId): string | null {
  requireId(artifactId, GaudiIdSchema, 'Artifact ID');
  const match = artifactId.match(/-([0-9a-f]{64})$/);
  if (!match) throw new ArtifactValidationError('Artifact ID does not contain a SHA-256 digest');
  const contentHash = match[1];
  if (!contentHash) throw new ArtifactValidationError('Artifact ID digest is empty');
  if (artifactIdFor(scope, contentHash) !== artifactId) return null;
  return contentHash;
}

function scopedPath(
  rootDirectory: string,
  scope: ArtifactScope,
  contentHash: string,
): ArtifactPaths {
  const namespaceDirectory = path.join(
    rootDirectory,
    scope.tenantId,
    scope.workspaceId,
    ARTIFACT_HASH_ALGORITHM,
    contentHash,
  );
  const payloadPath = path.join(namespaceDirectory, 'payload');
  const metadataPath = path.join(namespaceDirectory, 'metadata.json');
  const storageLocator = path.relative(rootDirectory, payloadPath).split(path.sep).join('/');
  return {
    namespaceDirectory,
    payloadPath,
    metadataPath,
    storageLocator,
    artifactId: artifactIdFor(scope, contentHash),
  };
}

function validateScope(scope: ArtifactScope): void {
  requireId(scope.tenantId, TenantIdSchema, 'Tenant ID');
  requireId(scope.workspaceId, WorkspaceIdSchema, 'Workspace ID');
}

function validateWriteInput(input: ArtifactWriteInput): void {
  validateScope(input);
  if (!(input.content instanceof Uint8Array)) {
    throw new ArtifactValidationError('Artifact content must be a Uint8Array');
  }
  if (!Number.isSafeInteger(input.content.byteLength) || input.content.byteLength < 0) {
    throw new ArtifactValidationError('Artifact byte length must be a safe non-negative integer');
  }
  if (input.expectedContentHash !== undefined)
    requireHash(input.expectedContentHash, 'Expected content hash');
  requireText(input.mediaType, 'Artifact media type');
  if (input.schemaId !== null) requireText(input.schemaId, 'Artifact schema ID');
  if (
    input.schemaVersion !== null &&
    (!Number.isSafeInteger(input.schemaVersion) || input.schemaVersion < 1)
  ) {
    throw new ArtifactValidationError('Artifact schema version must be null or a positive integer');
  }
  requireText(input.classification, 'Artifact classification');
  requireId(input.createdByActorId, ActorIdSchema, 'Artifact creator');
  if (input.sourceRunId !== null)
    requireId(input.sourceRunId, GaudiIdSchema, 'Artifact source run');
  requireTimestamp(input.createdAt, 'Artifact creation time');
}

function validateRecord(record: ArtifactRecord, paths: ArtifactPaths): void {
  validateScope(record);
  requireId(record.id, GaudiIdSchema, 'Artifact ID');
  requireHash(record.contentHash, 'Artifact content hash');
  if (record.hashAlgorithm !== ARTIFACT_HASH_ALGORITHM) {
    throw new ArtifactIntegrityError(
      `Unsupported artifact hash algorithm: ${record.hashAlgorithm}`,
    );
  }
  if (!Number.isSafeInteger(record.byteLength) || record.byteLength < 0) {
    throw new ArtifactIntegrityError('Artifact metadata has an invalid byte length');
  }
  requireText(record.mediaType, 'Artifact media type');
  if (record.schemaId !== null) requireText(record.schemaId, 'Artifact schema ID');
  if (
    record.schemaVersion !== null &&
    (!Number.isSafeInteger(record.schemaVersion) || record.schemaVersion < 1)
  ) {
    throw new ArtifactIntegrityError('Artifact metadata has an invalid schema version');
  }
  requireText(record.classification, 'Artifact classification');
  requireId(record.createdByActorId, ActorIdSchema, 'Artifact creator');
  if (record.sourceRunId !== null)
    requireId(record.sourceRunId, GaudiIdSchema, 'Artifact source run');
  requireTimestamp(record.createdAt, 'Artifact creation time');
  if (record.storageLocator !== paths.storageLocator || record.id !== paths.artifactId) {
    throw new ArtifactIntegrityError(
      'Artifact metadata locator or ID does not match its namespace',
    );
  }
}

function immutableMetadataMatches(record: ArtifactRecord, input: ArtifactWriteInput): boolean {
  return (
    record.tenantId === input.tenantId &&
    record.workspaceId === input.workspaceId &&
    record.hashAlgorithm === ARTIFACT_HASH_ALGORITHM &&
    record.byteLength === input.content.byteLength &&
    record.mediaType === input.mediaType &&
    record.schemaId === input.schemaId &&
    record.schemaVersion === input.schemaVersion &&
    record.classification === input.classification &&
    record.createdByActorId === input.createdByActorId &&
    record.sourceRunId === input.sourceRunId &&
    record.createdAt === input.createdAt
  );
}

async function writeTemporary(filePath: string, content: Uint8Array): Promise<string> {
  const temporaryPath = `${filePath}.tmp-${randomUUID()}`;
  let handle: Awaited<ReturnType<typeof open>> | null = null;
  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    await handle.writeFile(content);
    await handle.sync();
    return temporaryPath;
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  } finally {
    await handle?.close();
  }
}

async function withNamespaceLock<TResult>(
  namespaceKey: string,
  work: () => Promise<TResult>,
): Promise<TResult> {
  const previous = namespaceLocks.get(namespaceKey) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  namespaceLocks.set(namespaceKey, current);
  await previous;
  try {
    return await work();
  } finally {
    release();
    if (namespaceLocks.get(namespaceKey) === current) namespaceLocks.delete(namespaceKey);
  }
}

export class LocalArtifactStore implements ArtifactStore {
  readonly #rootDirectory: string;
  readonly #authorizer: ArtifactReadAuthorizer;
  readonly #onWritePhase: LocalArtifactStoreOptions['onWritePhase'];

  constructor(options: LocalArtifactStoreOptions) {
    requireText(options.rootDirectory, 'Artifact root directory');
    if (!options.authorizer)
      throw new ArtifactValidationError('Artifact read authorizer is required');
    this.#rootDirectory = path.resolve(options.rootDirectory);
    this.#authorizer = options.authorizer;
    this.#onWritePhase = options.onWritePhase;
  }

  async put(input: ArtifactWriteInput): Promise<ArtifactRecord> {
    validateWriteInput(input);
    const content = new Uint8Array(input.content);
    const contentHash = sha256(content);
    if (input.expectedContentHash !== undefined && input.expectedContentHash !== contentHash) {
      throw new ArtifactConflictError('Artifact content hash does not match the supplied digest', {
        expectedContentHash: input.expectedContentHash,
        actualContentHash: contentHash,
      });
    }
    const paths = scopedPath(this.#rootDirectory, input, contentHash);
    const record: ArtifactRecord = {
      id: paths.artifactId,
      tenantId: input.tenantId,
      workspaceId: input.workspaceId,
      hashAlgorithm: ARTIFACT_HASH_ALGORITHM,
      contentHash,
      byteLength: content.byteLength,
      mediaType: input.mediaType,
      schemaId: input.schemaId,
      schemaVersion: input.schemaVersion,
      classification: input.classification,
      createdByActorId: input.createdByActorId,
      sourceRunId: input.sourceRunId,
      createdAt: input.createdAt,
      storageLocator: paths.storageLocator,
    };
    validateRecord(record, paths);

    return withNamespaceLock(paths.namespaceDirectory, async () => {
      const existing = await this.#loadRecord(paths);
      if (existing) {
        await this.#verifyPayload(existing, paths);
        if (!immutableMetadataMatches(existing, input)) {
          throw new ArtifactConflictError('Content-addressed artifact metadata is immutable', {
            artifactId: existing.id,
          });
        }
        return existing;
      }

      await mkdir(paths.namespaceDirectory, { recursive: true });
      let payloadPublished = false;
      let metadataPublished = false;
      let payloadTemporaryPath: string | null = null;
      let metadataTemporaryPath: string | null = null;
      try {
        payloadTemporaryPath = await writeTemporary(paths.payloadPath, content);
        await this.#onWritePhase?.('payload-staged', record);
        await rename(payloadTemporaryPath, paths.payloadPath);
        payloadPublished = true;

        const metadataJson = JSON.stringify(record);
        metadataTemporaryPath = await writeTemporary(
          paths.metadataPath,
          new TextEncoder().encode(metadataJson),
        );
        await this.#onWritePhase?.('metadata-staged', record);
        await rename(metadataTemporaryPath, paths.metadataPath);
        metadataPublished = true;
        return record;
      } catch (error) {
        if (payloadTemporaryPath) await rm(payloadTemporaryPath, { force: true });
        if (metadataTemporaryPath) await rm(metadataTemporaryPath, { force: true });
        if (payloadPublished && !metadataPublished) await rm(paths.payloadPath, { force: true });
        throw error;
      }
    });
  }

  async get(
    scope: ArtifactScope,
    artifactId: ArtifactId,
    actorId: ActorId,
  ): Promise<ArtifactRecord | null> {
    validateScope(scope);
    requireId(actorId, ActorIdSchema, 'Artifact reader');
    const contentHash = hashFromArtifactId(scope, artifactId);
    if (contentHash === null) return null;
    const paths = scopedPath(this.#rootDirectory, scope, contentHash);
    const record = await this.#loadRecord(paths);
    if (!record) return null;
    const decision = await this.#authorizer.authorize({
      actorId,
      artifact: record,
      action: 'read',
    });
    if (decision.decision !== 'ALLOW') {
      throw new ArtifactAccessDeniedError(record.id, decision.reasons);
    }
    return record;
  }

  async read(scope: ArtifactScope, artifactId: ArtifactId, actorId: ActorId): Promise<Uint8Array> {
    const record = await this.get(scope, artifactId, actorId);
    if (!record) throw new ArtifactNotFoundError(artifactId);
    const contentHash = hashFromArtifactId(scope, artifactId);
    if (contentHash === null) throw new ArtifactNotFoundError(artifactId);
    const paths = scopedPath(this.#rootDirectory, scope, contentHash);
    return this.#verifyPayload(record, paths);
  }

  async #loadRecord(paths: ArtifactPaths): Promise<ArtifactRecord | null> {
    let metadataJson: string;
    try {
      metadataJson = await readFile(paths.metadataPath, 'utf8');
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
    let record: ArtifactRecord;
    try {
      record = JSON.parse(metadataJson) as ArtifactRecord;
    } catch (error) {
      throw new ArtifactIntegrityError(
        `Artifact metadata is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    try {
      validateRecord(record, paths);
    } catch (error) {
      if (error instanceof ArtifactIntegrityError) throw error;
      throw new ArtifactIntegrityError(
        `Artifact metadata failed integrity validation: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    try {
      const payloadStats = await stat(paths.payloadPath);
      if (!payloadStats.isFile()) throw new Error('payload is not a regular file');
    } catch (error) {
      throw new ArtifactIntegrityError(
        `Artifact payload is missing or not a regular file: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return record;
  }

  async #verifyPayload(record: ArtifactRecord, paths: ArtifactPaths): Promise<Uint8Array> {
    let content: Buffer;
    try {
      content = await readFile(paths.payloadPath);
    } catch (error) {
      throw new ArtifactIntegrityError(
        `Artifact payload could not be read: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    const actualHash = sha256(content);
    if (actualHash !== record.contentHash || content.byteLength !== record.byteLength) {
      throw new ArtifactIntegrityError(
        'Artifact payload hash or byte length does not match metadata',
        {
          artifactId: record.id,
          expectedContentHash: record.contentHash,
          actualContentHash: actualHash,
          expectedByteLength: record.byteLength,
          actualByteLength: content.byteLength,
        },
      );
    }
    return new Uint8Array(content);
  }
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
