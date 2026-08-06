import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import type { ActorId, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';
import { LocalArtifactStore, type ArtifactWritePhase } from '@gaudi/artifact-local';
import {
  ARTIFACT_HASH_ALGORITHM,
  ArtifactStoreError,
  artifactIdFor,
  type ArtifactReadAuthorizer,
  type ArtifactReadAuthorizationRequest,
  type ArtifactRecord,
  type ArtifactScope,
  type ArtifactWriteInput,
} from '@gaudi/workspace';

const temporaryDirectories: string[] = [];
const timestamp = '2026-08-05T00:00:00.000Z' as UtcTimestamp;
const tenantId = 'ten_00000001' as TenantId;
const otherTenantId = 'ten_00000002' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const otherWorkspaceId = 'wsp_00000002' as WorkspaceId;
const actorId = 'act_00000001' as ActorId;
const otherActorId = 'act_00000002' as ActorId;
const deniedActorId = 'act_00000004' as ActorId;
const sourceRunId = 'run_00000001' as GaudiId;

function contentHash(content: Uint8Array): string {
  return createHash(ARTIFACT_HASH_ALGORITHM).update(content).digest('hex');
}

class AllowListAuthorizer implements ArtifactReadAuthorizer {
  readonly allowedActors = new Set<ActorId>([actorId]);
  readonly requests: ArtifactReadAuthorizationRequest[] = [];

  authorize(request: ArtifactReadAuthorizationRequest) {
    this.requests.push(request);
    return {
      decision: this.allowedActors.has(request.actorId) ? ('ALLOW' as const) : ('DENY' as const),
      reasons: this.allowedActors.has(request.actorId)
        ? ['fixture actor is allowed']
        : ['fixture actor is not allowed'],
    };
  }
}

function scope(overrides: Partial<ArtifactScope> = {}): ArtifactScope {
  return { tenantId, workspaceId, ...overrides };
}

function input(
  content: Uint8Array,
  overrides: Partial<ArtifactWriteInput> = {},
): ArtifactWriteInput {
  return {
    ...scope(),
    content,
    mediaType: 'text/plain',
    schemaId: null,
    schemaVersion: null,
    classification: 'workspace-internal',
    createdByActorId: actorId,
    sourceRunId,
    createdAt: timestamp,
    ...overrides,
  };
}

async function createFixture(
  options: {
    readonly onWritePhase?: (
      phase: ArtifactWritePhase,
      artifact: ArtifactRecord,
    ) => void | Promise<void>;
  } = {},
): Promise<{
  readonly rootDirectory: string;
  readonly authorizer: AllowListAuthorizer;
  readonly store: LocalArtifactStore;
  close(): Promise<void>;
}> {
  const rootDirectory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-artifacts-m2-'));
  temporaryDirectories.push(rootDirectory);
  const authorizer = new AllowListAuthorizer();
  return {
    rootDirectory,
    authorizer,
    store: new LocalArtifactStore({
      rootDirectory,
      authorizer,
      onWritePhase: options.onWritePhase,
    }),
    async close() {
      await rm(rootDirectory, { force: true, recursive: true });
    },
  };
}

async function collectFiles(directoryPath: string): Promise<string[]> {
  const entries = await readdir(directoryPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const entryPath = path.join(directoryPath, entry.name);
    if (entry.isDirectory()) files.push(...(await collectFiles(entryPath)));
    else files.push(entryPath);
  }
  return files;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('local content-addressed artifact store', () => {
  it('round-trips immutable bytes and deduplicates identical scoped metadata', async () => {
    const fixture = await createFixture();
    try {
      const bytes = new TextEncoder().encode('immutable artifact\n');
      const hash = contentHash(bytes);
      const first = await fixture.store.put(input(bytes, { expectedContentHash: hash }));
      expect(first).toMatchObject({
        id: artifactIdFor(scope(), hash),
        hashAlgorithm: 'sha256',
        contentHash: hash,
        byteLength: bytes.byteLength,
        mediaType: 'text/plain',
        schemaId: null,
        schemaVersion: null,
        classification: 'workspace-internal',
        sourceRunId,
      });
      expect(first.storageLocator).toMatch(
        /^ten_00000001\/wsp_00000001\/sha256\/[0-9a-f]{64}\/payload$/,
      );

      const duplicate = await fixture.store.put(
        input(new Uint8Array(bytes), { expectedContentHash: hash }),
      );
      expect(duplicate).toEqual(first);
      await expect(fixture.store.read(scope(), first.id, actorId)).resolves.toEqual(bytes);
      await expect(fixture.store.get(scope(), first.id, actorId)).resolves.toEqual(first);
      expect(fixture.authorizer.requests).toHaveLength(2);
    } finally {
      await fixture.close();
    }
  });

  it('rejects a caller-supplied hash mismatch before publishing an artifact', async () => {
    const fixture = await createFixture();
    try {
      const bytes = new TextEncoder().encode('hash me');
      await expect(
        fixture.store.put(input(bytes, { expectedContentHash: '0'.repeat(64) })),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });
      await expect(readdir(fixture.rootDirectory)).resolves.toEqual([]);
    } finally {
      await fixture.close();
    }
  });

  it('requires read authorization and keeps identical content in separate tenant namespaces', async () => {
    const fixture = await createFixture();
    try {
      fixture.authorizer.allowedActors.add(otherActorId);
      const bytes = new TextEncoder().encode('same bytes, different owner');
      const first = await fixture.store.put(input(bytes));
      const otherScope = scope({ tenantId: otherTenantId, workspaceId: otherWorkspaceId });
      const other = await fixture.store.put(
        input(bytes, {
          ...otherScope,
          createdByActorId: otherActorId,
        }),
      );
      expect(other.id).not.toBe(first.id);
      expect(other.storageLocator).toMatch(/^ten_00000002\/wsp_00000002\//);
      await expect(fixture.store.read(scope(), first.id, deniedActorId)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      await expect(fixture.store.get(scope(), other.id, actorId)).resolves.toBeNull();
      await expect(fixture.store.read(scope(), other.id, actorId)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      await expect(fixture.store.read(otherScope, other.id, otherActorId)).resolves.toEqual(bytes);
    } finally {
      await fixture.close();
    }
  });

  it('does not expose a final object when payload publication fails', async () => {
    const bytes = new TextEncoder().encode('failure must leave no artifact');
    const hash = contentHash(bytes);
    const failure = new ArtifactStoreError(
      'EVALUATION_FAILED',
      'injected payload publication failure',
    );
    const fixture = await createFixture({
      onWritePhase: (phase) => {
        if (phase === 'payload-staged') throw failure;
      },
    });
    try {
      await expect(fixture.store.put(input(bytes, { expectedContentHash: hash }))).rejects.toBe(
        failure,
      );
      await expect(
        fixture.store.get(scope(), artifactIdFor(scope(), hash), actorId),
      ).resolves.toBeNull();
      const files = await collectFiles(fixture.rootDirectory);
      expect(
        files.filter((file) => file.endsWith('/payload') || file.endsWith('/metadata.json')),
      ).toEqual([]);

      const retry = new LocalArtifactStore({
        rootDirectory: fixture.rootDirectory,
        authorizer: fixture.authorizer,
      });
      await expect(retry.put(input(bytes, { expectedContentHash: hash }))).resolves.toMatchObject({
        contentHash: hash,
      });
    } finally {
      await fixture.close();
    }
  });

  it('keeps published metadata immutable and detects payload corruption', async () => {
    const fixture = await createFixture();
    try {
      const bytes = new TextEncoder().encode('{"stable":true}\n');
      const record = await fixture.store.put(
        input(bytes, {
          mediaType: 'application/json',
          schemaId: 'gaudi://schemas/example',
          schemaVersion: 1,
        }),
      );
      await expect(
        fixture.store.put(
          input(bytes, {
            mediaType: 'application/json',
            schemaId: 'gaudi://schemas/example',
            schemaVersion: 2,
          }),
        ),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });
      await expect(fixture.store.get(scope(), record.id, actorId)).resolves.toEqual(record);

      await writeFile(path.join(fixture.rootDirectory, record.storageLocator), 'tampered');
      await expect(fixture.store.read(scope(), record.id, actorId)).rejects.toMatchObject({
        code: 'CONFLICTED',
      });
      await expect(
        readFile(path.join(fixture.rootDirectory, record.storageLocator), 'utf8'),
      ).resolves.toBe('tampered');
    } finally {
      await fixture.close();
    }
  });
});
