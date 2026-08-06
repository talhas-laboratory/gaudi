import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ActorId, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteArtifactMetadataRepository,
  SqliteEventOutboxRepository,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
  SqlitePolicyRepository,
  SqliteSourceRegistry,
} from '@gaudi/persistence-sqlite';
import {
  ARTIFACT_HASH_ALGORITHM,
  type ArtifactRecord,
  type ArtifactScope,
  artifactIdFor,
  type RecordSourceRevisionInput,
  type RegisterSourceInput,
  SourceScopeError,
} from '@gaudi/workspace';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const timestamp = '2026-08-05T00:00:00.000Z' as UtcTimestamp;
const observedAt = '2026-08-05T00:01:00.000Z' as UtcTimestamp;
const revisedAt = '2026-08-05T00:02:00.000Z' as UtcTimestamp;
const tenantA = 'ten_00000001' as TenantId;
const tenantB = 'ten_00000002' as TenantId;
const workspaceA = 'wsp_00000001' as WorkspaceId;
const workspaceB = 'wsp_00000002' as WorkspaceId;
const actorA = 'act_00000001' as ActorId;
const actorB = 'act_00000002' as ActorId;
const sourceId = 'src_00000001' as GaudiId;
const permissionPolicyId = 'pol_00000001' as GaudiId;
const otherPermissionPolicyId = 'pol_00000002' as GaudiId;
const correlationId = 'cor_00000001';

function scope(overrides: Partial<ArtifactScope> = {}): ArtifactScope {
  return { tenantId: tenantA, workspaceId: workspaceA, ...overrides };
}

function digest(content: string): string {
  return createHash(ARTIFACT_HASH_ALGORITHM).update(content).digest('hex');
}

function artifact(content: string, overrides: Partial<ArtifactRecord> = {}): ArtifactRecord {
  const artifactScope = scope(overrides);
  const contentHash = overrides.contentHash ?? digest(content);
  return {
    id: overrides.id ?? artifactIdFor(artifactScope, contentHash),
    tenantId: artifactScope.tenantId,
    workspaceId: artifactScope.workspaceId,
    hashAlgorithm: ARTIFACT_HASH_ALGORITHM,
    contentHash,
    byteLength: overrides.byteLength ?? Buffer.byteLength(content),
    mediaType: overrides.mediaType ?? 'text/plain',
    schemaId: overrides.schemaId ?? null,
    schemaVersion: overrides.schemaVersion ?? null,
    classification: overrides.classification ?? 'workspace-internal',
    createdByActorId: overrides.createdByActorId ?? actorA,
    sourceRunId: overrides.sourceRunId ?? null,
    createdAt: overrides.createdAt ?? timestamp,
    storageLocator:
      overrides.storageLocator ??
      `${artifactScope.tenantId}/${artifactScope.workspaceId}/sha256/${contentHash}/payload`,
  };
}

function registration(overrides: Partial<RegisterSourceInput> = {}): RegisterSourceInput {
  return {
    id: sourceId,
    kind: 'repository',
    externalRef: 'https://github.com/example/gaudi',
    authorityClass: 'repository_state',
    permissionPolicyId,
    createdByActorId: actorA,
    createdAt: timestamp,
    correlationId,
    causationId: null,
    eventId: 'evt_00000001' as GaudiId,
    outboxMessageId: 'out_00000001' as GaudiId,
    ...overrides,
  };
}

function revisionInput(
  content: string,
  overrides: Partial<RecordSourceRevisionInput> = {},
): RecordSourceRevisionInput {
  return {
    id: 'srev_00000001' as GaudiId,
    expectedSourceRevision: 1,
    externalVersion: 'commit-1',
    observedAt,
    contentHash: digest(content),
    artifact: artifact(content),
    metadata: { z: 1, a: { b: 2 } },
    createdByActorId: actorA,
    createdAt: revisedAt,
    correlationId,
    causationId: null,
    eventId: 'evt_00000002' as GaudiId,
    outboxMessageId: 'out_00000002' as GaudiId,
    ...overrides,
  };
}

async function createFixture(): Promise<{
  readonly close: () => Promise<void>;
  readonly db: ReturnType<typeof createSqliteConnection>['db'];
  readonly registry: SqliteSourceRegistry;
  readonly artifacts: SqliteArtifactMetadataRepository;
  readonly outbox: SqliteEventOutboxRepository;
  readonly policy: SqlitePolicyRepository;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-source-registry-'));
  temporaryDirectories.push(directory);
  const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
  const migrations = await loadSqliteMigrations(migrationsPath);
  await new SqliteMigrationRunner(connection.db, migrations).migrateToLatest();
  const identity = new SqliteIdentityRepository(connection.db);
  await identity.createTenant({
    id: tenantA,
    name: 'Tenant A',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createTenant({
    id: tenantB,
    name: 'Tenant B',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createWorkspace(tenantA, {
    id: workspaceA,
    name: 'Workspace A',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createWorkspace(tenantB, {
    id: workspaceB,
    name: 'Workspace B',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createActor(tenantA, {
    id: actorA,
    kind: 'human',
    externalRef: null,
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createActor(tenantB, {
    id: actorB,
    kind: 'service',
    externalRef: null,
    status: 'active',
    createdAt: timestamp,
  });
  const policy = new SqlitePolicyRepository(connection.db);
  await policy.createDefinition(tenantA, {
    id: permissionPolicyId,
    scopeType: 'tenant',
    scopeId: tenantA,
    policyType: 'source.read',
    version: 1,
    body: { classification: 'workspace-internal' },
    status: 'active',
    createdAt: timestamp,
  });
  await policy.createDefinition(tenantB, {
    id: otherPermissionPolicyId,
    scopeType: 'tenant',
    scopeId: tenantB,
    policyType: 'source.read',
    version: 1,
    body: { classification: 'tenant-b-only' },
    status: 'active',
    createdAt: timestamp,
  });
  return {
    close: connection.close,
    db: connection.db,
    registry: new SqliteSourceRegistry(connection.db),
    artifacts: new SqliteArtifactMetadataRepository(connection.db),
    outbox: new SqliteEventOutboxRepository(connection.db),
    policy,
  };
}

async function eventTypes(db: ReturnType<typeof createSqliteConnection>['db']): Promise<string[]> {
  const rows = await db
    .selectFrom('domain_events')
    .select(['id', 'event_type'])
    .where('tenant_id', '=', tenantA)
    .where('workspace_id', '=', workspaceA)
    .orderBy('id', 'asc')
    .execute();
  return rows.map((row) => `${row.id}:${row.event_type}`);
}

async function outboxTopics(
  db: ReturnType<typeof createSqliteConnection>['db'],
): Promise<string[]> {
  const rows = await db
    .selectFrom('outbox_messages')
    .select(['id', 'topic'])
    .where('tenant_id', '=', tenantA)
    .where('workspace_id', '=', workspaceA)
    .orderBy('id', 'asc')
    .execute();
  return rows.map((row) => `${row.id}:${row.topic}`);
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('SQLite source registry', () => {
  it('registers an explicitly scoped source and records its first immutable revision', async () => {
    const fixture = await createFixture();
    try {
      const source = await fixture.registry.registerSource(scope(), registration());
      expect(source).toMatchObject({
        id: sourceId,
        tenantId: tenantA,
        workspaceId: workspaceA,
        authorityClass: 'repository_state',
        permissionPolicyId,
        status: 'active',
        revision: 1,
      });
      const result = await fixture.registry.recordSourceRevision(
        scope(),
        sourceId,
        revisionInput('source revision one'),
      );
      expect(result.source.revision).toBe(2);
      expect(result.revision).toMatchObject({
        id: 'srev_00000001',
        sourceId,
        revisionNumber: 1,
        externalVersion: 'commit-1',
        contentHash: digest('source revision one'),
        status: 'current',
        artifactId: artifact('source revision one').id,
      });
      expect(result.revision.metadata).toEqual({ a: { b: 2 }, z: 1 });
      expect(result.staledRevision).toBeNull();
      await expect(fixture.registry.listSourceRevisions(scope(), sourceId)).resolves.toHaveLength(
        1,
      );
      await expect(
        fixture.artifacts.get(scope(), result.revision.artifactId),
      ).resolves.toMatchObject({
        contentHash: result.revision.contentHash,
        byteLength: Buffer.byteLength('source revision one'),
      });
      await expect(eventTypes(fixture.db)).resolves.toEqual([
        'evt_00000001:SourceRegistered',
        'evt_00000002:SourceRevisionRecorded',
      ]);
      await expect(outboxTopics(fixture.db)).resolves.toEqual([
        'out_00000001:source.registered',
        'out_00000002:source.revision.recorded',
      ]);
      const rawMetadata = await fixture.db
        .selectFrom('source_revisions')
        .select('metadata_json')
        .where('id', '=', 'srev_00000001')
        .executeTakeFirstOrThrow();
      expect(rawMetadata.metadata_json).toBe('{"a":{"b":2},"z":1}');
    } finally {
      await fixture.close();
    }
  });

  it('requires the expected source revision and atomically marks the prior revision stale', async () => {
    const fixture = await createFixture();
    try {
      await fixture.registry.registerSource(scope(), registration());
      const first = await fixture.registry.recordSourceRevision(
        scope(),
        sourceId,
        revisionInput('source revision one'),
      );
      const secondArtifact = artifact('source revision two');
      const second = await fixture.registry.recordSourceRevision(
        scope(),
        sourceId,
        revisionInput('source revision two', {
          id: 'srev_00000002' as GaudiId,
          expectedSourceRevision: 2,
          externalVersion: 'commit-2',
          artifact: secondArtifact,
          contentHash: secondArtifact.contentHash,
          metadata: { refreshed: true },
          eventId: 'evt_00000003' as GaudiId,
          outboxMessageId: 'out_00000003' as GaudiId,
          staleEventId: 'evt_00000004' as GaudiId,
          staleOutboxMessageId: 'out_00000004' as GaudiId,
        }),
      );
      expect(second.source.revision).toBe(3);
      expect(second.revision.revisionNumber).toBe(2);
      expect(second.staledRevision).toMatchObject({
        id: first.revision.id,
        revisionNumber: 1,
        status: 'stale',
        contentHash: first.revision.contentHash,
      });
      await expect(fixture.registry.listSourceRevisions(scope(), sourceId)).resolves.toEqual([
        expect.objectContaining({ revisionNumber: 1, status: 'stale' }),
        expect.objectContaining({ revisionNumber: 2, status: 'current' }),
      ]);
      await expect(eventTypes(fixture.db)).resolves.toEqual([
        'evt_00000001:SourceRegistered',
        'evt_00000002:SourceRevisionRecorded',
        'evt_00000003:SourceRevisionRecorded',
        'evt_00000004:SourceRevisionStaled',
      ]);
      await expect(outboxTopics(fixture.db)).resolves.toEqual([
        'out_00000001:source.registered',
        'out_00000002:source.revision.recorded',
        'out_00000003:source.revision.recorded',
        'out_00000004:source.revision.stale',
      ]);
      await expect(
        fixture.registry.recordSourceRevision(
          scope(),
          sourceId,
          revisionInput('rejected stale write', {
            id: 'srev_00000003' as GaudiId,
            expectedSourceRevision: 2,
            contentHash: digest('rejected stale write'),
            artifact: artifact('rejected stale write'),
            eventId: 'evt_00000005' as GaudiId,
            outboxMessageId: 'out_00000005' as GaudiId,
          }),
        ),
      ).rejects.toMatchObject({ code: 'STALE_REVISION' });
      expect(await fixture.db.selectFrom('source_revisions').selectAll().execute()).toHaveLength(2);
      expect(await fixture.db.selectFrom('domain_events').selectAll().execute()).toHaveLength(4);
      expect(await fixture.db.selectFrom('outbox_messages').selectAll().execute()).toHaveLength(4);
    } finally {
      await fixture.close();
    }
  });

  it('rejects a source revision whose declared hash disagrees with its artifact metadata', async () => {
    const fixture = await createFixture();
    try {
      await fixture.registry.registerSource(scope(), registration());
      const storedArtifact = artifact('artifact hash');
      await expect(
        fixture.registry.recordSourceRevision(
          scope(),
          sourceId,
          revisionInput('declared hash', {
            artifact: storedArtifact,
            contentHash: digest('different declared hash'),
          }),
        ),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });
      await expect(fixture.registry.listSourceRevisions(scope(), sourceId)).resolves.toEqual([]);
      await expect(fixture.artifacts.get(scope(), storedArtifact.id)).resolves.toBeNull();
      expect(await fixture.db.selectFrom('domain_events').selectAll().execute()).toHaveLength(1);
      expect(await fixture.db.selectFrom('outbox_messages').selectAll().execute()).toHaveLength(1);
    } finally {
      await fixture.close();
    }
  });

  it('rejects duplicate identities and rolls back artifact, source, stale, event, and outbox writes', async () => {
    const fixture = await createFixture();
    try {
      await fixture.registry.registerSource(scope(), registration());
      await fixture.registry.recordSourceRevision(
        scope(),
        sourceId,
        revisionInput('source revision one'),
      );
      await expect(
        fixture.registry.registerSource(
          scope(),
          registration({ eventId: 'evt_00000005' as GaudiId }),
        ),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });

      const conflictingArtifact = artifact('conflicting source revision');
      await expect(
        fixture.registry.recordSourceRevision(
          scope(),
          sourceId,
          revisionInput('conflicting source revision', {
            id: 'srev_00000001' as GaudiId,
            expectedSourceRevision: 2,
            artifact: conflictingArtifact,
            contentHash: conflictingArtifact.contentHash,
            eventId: 'evt_00000006' as GaudiId,
            outboxMessageId: 'out_00000006' as GaudiId,
            staleEventId: 'evt_00000007' as GaudiId,
            staleOutboxMessageId: 'out_00000007' as GaudiId,
          }),
        ),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });

      const failedArtifact = artifact('event conflict must roll back');
      await expect(
        fixture.registry.recordSourceRevision(
          scope(),
          sourceId,
          revisionInput('event conflict must roll back', {
            id: 'srev_00000002' as GaudiId,
            expectedSourceRevision: 2,
            artifact: failedArtifact,
            contentHash: failedArtifact.contentHash,
            eventId: 'evt_00000002' as GaudiId,
            outboxMessageId: 'out_00000008' as GaudiId,
            staleEventId: 'evt_00000009' as GaudiId,
            staleOutboxMessageId: 'out_00000009' as GaudiId,
          }),
        ),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });
      await expect(fixture.artifacts.get(scope(), conflictingArtifact.id)).resolves.toBeNull();
      await expect(fixture.artifacts.get(scope(), failedArtifact.id)).resolves.toBeNull();
      await expect(fixture.registry.getSource(scope(), sourceId)).resolves.toMatchObject({
        revision: 2,
      });
      await expect(fixture.registry.listSourceRevisions(scope(), sourceId)).resolves.toHaveLength(
        1,
      );
      expect(await fixture.db.selectFrom('domain_events').selectAll().execute()).toHaveLength(2);
      expect(await fixture.db.selectFrom('outbox_messages').selectAll().execute()).toHaveLength(2);
    } finally {
      await fixture.close();
    }
  });

  it('fails closed for foreign scopes and permission references', async () => {
    const fixture = await createFixture();
    try {
      await expect(
        fixture.registry.registerSource(
          scope(),
          registration({ permissionPolicyId: otherPermissionPolicyId }),
        ),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      await fixture.registry.registerSource(scope(), registration());
      await expect(
        fixture.registry.getSource({ tenantId: tenantB, workspaceId: workspaceB }, sourceId),
      ).resolves.toBeNull();
      await expect(
        fixture.registry.listSourceRevisions(
          { tenantId: tenantB, workspaceId: workspaceB },
          sourceId,
        ),
      ).resolves.toEqual([]);

      const foreignArtifact = artifact('foreign tenant bytes', {
        tenantId: tenantB,
        workspaceId: workspaceB,
        createdByActorId: actorB,
      });
      await fixture.artifacts.register(foreignArtifact);
      await expect(
        fixture.registry.recordSourceRevision(
          scope(),
          sourceId,
          revisionInput('foreign tenant bytes', {
            artifact: foreignArtifact,
            contentHash: foreignArtifact.contentHash,
          }),
        ),
      ).rejects.toBeInstanceOf(SourceScopeError);
      await expect(
        fixture.db
          .insertInto('source_revisions')
          .values({
            id: 'srev_00000009',
            tenant_id: tenantA,
            workspace_id: workspaceB,
            source_id: sourceId,
            revision_number: 1,
            observed_at: observedAt,
            external_version: 'cross-scope',
            content_hash: foreignArtifact.contentHash,
            artifact_id: foreignArtifact.id,
            metadata_json: '{}',
            status: 'current',
            created_by_actor_id: actorA,
            created_at: timestamp,
            correlation_id: correlationId,
            causation_id: null,
          })
          .execute(),
      ).rejects.toThrow(/scope or artifact hash violation|FOREIGN KEY constraint failed/);
    } finally {
      await fixture.close();
    }
  });

  it('protects source and artifact history at the SQLite boundary', async () => {
    const fixture = await createFixture();
    try {
      await fixture.registry.registerSource(scope(), registration());
      const recorded = await fixture.registry.recordSourceRevision(
        scope(),
        sourceId,
        revisionInput('immutable source bytes'),
      );
      await expect(
        fixture.db
          .updateTable('artifacts')
          .set({ classification: 'changed' })
          .where('id', '=', recorded.revision.artifactId)
          .execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db.deleteFrom('artifacts').where('id', '=', recorded.revision.artifactId).execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db
          .updateTable('sources')
          .set({ kind: 'tampered' })
          .where('id', '=', sourceId)
          .execute(),
      ).rejects.toThrow(/identity and provenance are immutable/);
      await expect(
        fixture.db
          .updateTable('source_revisions')
          .set({ external_version: 'tampered' })
          .where('id', '=', recorded.revision.id)
          .execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db.deleteFrom('source_revisions').where('id', '=', recorded.revision.id).execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db.deleteFrom('sources').where('id', '=', sourceId).execute(),
      ).rejects.toThrow(/immutable/);
    } finally {
      await fixture.close();
    }
  });

  it('rolls the source migration back without leaving registry tables', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-source-migration-'));
    temporaryDirectories.push(directory);
    const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
    try {
      const migrations = await loadSqliteMigrations(migrationsPath);
      const runner = new SqliteMigrationRunner(connection.db, migrations);
      await runner.migrateToLatest();
      await runner.migrateDown();
      const rolledBack = await runner.migrateDown();
      expect(rolledBack.pending.map((migration) => migration.id)).toEqual([
        '0008_artifact-source-registry',
        '0009_world-model-records',
      ]);
      const tables = await connection.db.introspection.getTables({
        withInternalKyselyTables: false,
      });
      expect(tables.some((table) => table.name === 'artifacts')).toBe(false);
      expect(tables.some((table) => table.name === 'sources')).toBe(false);
      expect(tables.some((table) => table.name === 'source_revisions')).toBe(false);
    } finally {
      await connection.close();
    }
  });
});
