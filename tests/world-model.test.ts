import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ActorId, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
  SqliteSourceRegistry,
  SqliteWorldModelRepository,
} from '@gaudi/persistence-sqlite';
import {
  ARTIFACT_HASH_ALGORITHM,
  type ArtifactRecord,
  artifactIdFor,
  WorldModelConflictError,
  type WorldModelScope,
  WorldModelScopeError,
} from '@gaudi/workspace';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const timestamp = '2026-08-05T00:00:00.000Z' as UtcTimestamp;
const observedAt = '2026-08-05T00:01:00.000Z' as UtcTimestamp;
const updatedAt = '2026-08-05T00:02:00.000Z' as UtcTimestamp;
const tenantA = 'ten_00000001' as TenantId;
const tenantB = 'ten_00000002' as TenantId;
const workspaceA = 'wsp_00000001' as WorkspaceId;
const workspaceB = 'wsp_00000002' as WorkspaceId;
const actorA = 'act_00000001' as ActorId;
const actorB = 'act_00000002' as ActorId;
const scopeA: WorldModelScope = { tenantId: tenantA, workspaceId: workspaceA };
const scopeB: WorldModelScope = { tenantId: tenantB, workspaceId: workspaceB };

function contentHash(content: string): string {
  return createHash(ARTIFACT_HASH_ALGORITHM).update(content).digest('hex');
}

function artifact(content: string): ArtifactRecord {
  const hash = contentHash(content);
  return {
    id: artifactIdFor(scopeA, hash),
    tenantId: tenantA,
    workspaceId: workspaceA,
    hashAlgorithm: ARTIFACT_HASH_ALGORITHM,
    contentHash: hash,
    byteLength: Buffer.byteLength(content),
    mediaType: 'text/plain',
    schemaId: null,
    schemaVersion: null,
    classification: 'workspace-internal',
    createdByActorId: actorA,
    sourceRunId: null,
    createdAt: timestamp,
    storageLocator: `${tenantA}/${workspaceA}/sha256/${hash}/payload`,
  };
}

async function createFixture(): Promise<{
  readonly close: () => Promise<void>;
  readonly db: ReturnType<typeof createSqliteConnection>['db'];
  readonly world: SqliteWorldModelRepository;
  readonly source: SqliteSourceRegistry;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-world-model-'));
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
  return {
    close: connection.close,
    db: connection.db,
    world: new SqliteWorldModelRepository(connection.db),
    source: new SqliteSourceRegistry(connection.db),
  };
}

async function createSourceRevision(
  fixture: Awaited<ReturnType<typeof createFixture>>,
): Promise<{ readonly id: GaudiId; readonly contentHash: string }> {
  await fixture.source.registerSource(scopeA, {
    id: 'src_00000001',
    kind: 'document',
    externalRef: 'fixture://source/one',
    authorityClass: 'first_party_report',
    permissionPolicyId: null,
    createdByActorId: actorA,
    createdAt: timestamp,
    correlationId: 'cor_00000001',
    causationId: null,
    eventId: 'evt_00000001',
    outboxMessageId: 'out_00000001',
  });
  const storedArtifact = artifact('source evidence one');
  const revision = await fixture.source.recordSourceRevision(scopeA, 'src_00000001', {
    id: 'srev_00000001',
    expectedSourceRevision: 1,
    externalVersion: 'v1',
    observedAt,
    contentHash: storedArtifact.contentHash,
    artifact: storedArtifact,
    metadata: { fixture: true },
    createdByActorId: actorA,
    createdAt: updatedAt,
    correlationId: 'cor_00000001',
    causationId: null,
    eventId: 'evt_00000002',
    outboxMessageId: 'out_00000002',
  });
  return { id: revision.revision.id, contentHash: revision.revision.contentHash };
}

async function registerEntity(
  world: SqliteWorldModelRepository,
  id: string,
  revisionId: string,
  canonicalKey = id,
) {
  return world.registerEntity(scopeA, {
    id,
    entityRevisionId: revisionId,
    entityType: 'component',
    canonicalKey,
    status: 'active',
    displayName: canonicalKey,
    attributes: { source: 'fixture', order: 1 },
    validFrom: timestamp,
    validTo: null,
    createdByActorId: actorA,
    createdAt: timestamp,
    correlationId: 'cor_00000002',
    causationId: null,
  });
}

function claimInput(
  id: string,
  subjectEntityId: string,
  sourceRevisionId: GaudiId,
  sourceHash: string,
  overrides: Partial<{
    objectEntityId: GaudiId | null;
    scalarValue: unknown;
    epistemicStatus:
      | 'observed'
      | 'reported'
      | 'inferred'
      | 'assumed'
      | 'generated'
      | 'validated'
      | 'disputed'
      | 'superseded';
    determination:
      | 'determined'
      | 'bounded'
      | 'underdetermined'
      | 'suggestive'
      | 'unsupported'
      | 'contradicted';
    provenance: readonly Record<string, unknown>[];
  }> = {},
) {
  return {
    id,
    subjectEntityId,
    predicate: 'has-owner',
    objectEntityId: null,
    scalarValue: 'platform',
    epistemicStatus: 'inferred' as const,
    determination: 'bounded' as const,
    confidence: 0.8,
    applicabilityScope: { branch: 'main', environment: 'production' },
    validFrom: timestamp,
    validTo: null,
    observedAt,
    status: 'proposed' as const,
    createdByActorId: actorA,
    createdAt: updatedAt,
    correlationId: 'cor_00000003',
    causationId: null,
    provenance: [
      {
        id: `${id.replace('clm_', 'prov_')}`,
        sourceRevisionId,
        locator: 'README.md:1',
        relation: 'supports' as const,
        contentHash: sourceHash,
        createdByActorId: actorA,
        createdAt: updatedAt,
        correlationId: 'cor_00000003',
        causationId: null,
      },
    ],
    ...overrides,
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('SQLite world-model records', () => {
  it('creates typed entities with immutable revisions and compare-and-increment updates', async () => {
    const fixture = await createFixture();
    try {
      const first = await registerEntity(
        fixture.world,
        'ent_00000001',
        'erev_00000001',
        'notification',
      );
      expect(first.entity).toMatchObject({
        id: 'ent_00000001',
        entityType: 'component',
        canonicalKey: 'notification',
        revision: 1,
      });
      expect(first.revision).toMatchObject({
        entityId: first.entity.id,
        revisionNumber: 1,
        attributes: { order: 1, source: 'fixture' },
        validFrom: timestamp,
      });
      const second = await fixture.world.recordEntityRevision(scopeA, first.entity.id, {
        id: 'erev_00000002',
        expectedEntityRevision: 1,
        displayName: 'notification preferences',
        attributes: { order: 2, source: 'fixture' },
        validFrom: timestamp,
        validTo: null,
        createdByActorId: actorA,
        createdAt: updatedAt,
        correlationId: 'cor_00000004',
        causationId: null,
      });
      expect(second.entity.revision).toBe(2);
      await expect(fixture.world.listEntityRevisions(scopeA, first.entity.id)).resolves.toEqual([
        expect.objectContaining({ revisionNumber: 1, displayName: 'notification' }),
        expect.objectContaining({ revisionNumber: 2, displayName: 'notification preferences' }),
      ]);
      await expect(
        fixture.world.recordEntityRevision(scopeA, first.entity.id, {
          id: 'erev_00000003',
          expectedEntityRevision: 1,
          displayName: 'stale write',
          attributes: {},
          validFrom: null,
          validTo: null,
          createdByActorId: actorA,
          createdAt: updatedAt,
          correlationId: 'cor_00000005',
          causationId: null,
        }),
      ).rejects.toMatchObject({ code: 'STALE_REVISION' });
      await expect(
        fixture.db
          .updateTable('entity_revisions')
          .set({ display_name: 'tampered' })
          .where('id', '=', first.revision.id)
          .execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db.deleteFrom('entities').where('id', '=', first.entity.id).execute(),
      ).rejects.toThrow(/immutable/);
    } finally {
      await fixture.close();
    }
  });

  it('stores epistemic claims with exact provenance, temporal scope, and explicit value shape', async () => {
    const fixture = await createFixture();
    try {
      const evidence = await createSourceRevision(fixture);
      const entity = await registerEntity(fixture.world, 'ent_00000001', 'erev_00000001');
      const claim = await fixture.world.registerClaim(
        scopeA,
        claimInput('clm_00000001', entity.entity.id, evidence.id, evidence.contentHash),
      );
      expect(claim).toMatchObject({
        id: 'clm_00000001',
        epistemicStatus: 'inferred',
        determination: 'bounded',
        confidence: 0.8,
        scalarValue: 'platform',
        applicabilityScope: { branch: 'main', environment: 'production' },
      });
      await expect(fixture.world.listClaimProvenance(scopeA, claim.id)).resolves.toEqual([
        expect.objectContaining({
          claimId: claim.id,
          sourceRevisionId: evidence.id,
          contentHash: evidence.contentHash,
          relation: 'supports',
        }),
      ]);
      await expect(
        fixture.world.registerClaim(
          scopeA,
          claimInput('clm_00000002', entity.entity.id, evidence.id, evidence.contentHash, {
            provenance: [],
          }),
        ),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      const assumed = await fixture.world.registerClaim(
        scopeA,
        claimInput('clm_00000003', entity.entity.id, evidence.id, evidence.contentHash, {
          epistemicStatus: 'assumed',
          determination: 'suggestive',
          provenance: [],
        }),
      );
      expect(assumed.epistemicStatus).toBe('assumed');
      await expect(
        fixture.world.registerClaim(
          scopeA,
          claimInput('clm_00000004', entity.entity.id, evidence.id, evidence.contentHash, {
            objectEntityId: entity.entity.id,
          }),
        ),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(
        fixture.world.registerClaim(
          scopeA,
          claimInput('clm_00000005', entity.entity.id, evidence.id, '0'.repeat(64)),
        ),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });
      await expect(fixture.world.listClaims(scopeA)).resolves.toHaveLength(2);
    } finally {
      await fixture.close();
    }
  });

  it('preserves contradictory, disputed, and superseding claims as visible immutable relations', async () => {
    const fixture = await createFixture();
    try {
      const evidence = await createSourceRevision(fixture);
      const entity = await registerEntity(fixture.world, 'ent_00000001', 'erev_00000001');
      const first = await fixture.world.registerClaim(
        scopeA,
        claimInput('clm_00000001', entity.entity.id, evidence.id, evidence.contentHash),
      );
      const second = await fixture.world.registerClaim(
        scopeA,
        claimInput('clm_00000002', entity.entity.id, evidence.id, evidence.contentHash, {
          scalarValue: 'service',
        }),
      );
      const third = await fixture.world.registerClaim(
        scopeA,
        claimInput('clm_00000003', entity.entity.id, evidence.id, evidence.contentHash, {
          scalarValue: 'legacy',
        }),
      );
      await fixture.world.addClaimRelation(scopeA, {
        id: 'crel_00000001',
        fromClaimId: first.id,
        toClaimId: second.id,
        relationType: 'contradicts',
        createdByActorId: actorA,
        createdAt: updatedAt,
        correlationId: 'cor_00000006',
        causationId: null,
      });
      await fixture.world.addClaimRelation(scopeA, {
        id: 'crel_00000002',
        fromClaimId: second.id,
        toClaimId: third.id,
        relationType: 'disputes',
        createdByActorId: actorA,
        createdAt: updatedAt,
        correlationId: 'cor_00000006',
        causationId: null,
      });
      await fixture.world.addClaimRelation(scopeA, {
        id: 'crel_00000003',
        fromClaimId: third.id,
        toClaimId: first.id,
        relationType: 'supersedes',
        createdByActorId: actorA,
        createdAt: updatedAt,
        correlationId: 'cor_00000006',
        causationId: null,
      });
      const relations = await fixture.world.listClaimRelations(scopeA, first.id);
      expect(relations.map((relation) => relation.relationType)).toEqual([
        'contradicts',
        'supersedes',
      ]);
      await expect(
        fixture.world.addClaimRelation(scopeA, {
          id: 'crel_00000004',
          fromClaimId: first.id,
          toClaimId: second.id,
          relationType: 'contradicts',
          createdByActorId: actorA,
          createdAt: updatedAt,
          correlationId: 'cor_00000006',
          causationId: null,
        }),
      ).rejects.toBeInstanceOf(WorldModelConflictError);
      await expect(
        fixture.db
          .updateTable('claim_relations')
          .set({ relation_type: 'disputes' })
          .where('id', '=', 'crel_00000001')
          .execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db.deleteFrom('claims').where('id', '=', first.id).execute(),
      ).rejects.toThrow(/immutable/);
    } finally {
      await fixture.close();
    }
  });

  it('enforces typed-edge endpoints, temporal bounds, and tenant isolation', async () => {
    const fixture = await createFixture();
    try {
      const evidence = await createSourceRevision(fixture);
      const entity = await registerEntity(fixture.world, 'ent_00000001', 'erev_00000001');
      const otherEntity = await registerEntity(
        fixture.world,
        'ent_00000002',
        'erev_00000002',
        'service',
      );
      await fixture.world.registerEntity(scopeB, {
        id: 'ent_00000003',
        entityRevisionId: 'erev_00000003',
        entityType: 'component',
        canonicalKey: 'foreign-service',
        status: 'active',
        displayName: 'foreign service',
        attributes: {},
        validFrom: null,
        validTo: null,
        createdByActorId: actorB,
        createdAt: timestamp,
        correlationId: 'cor_00000008',
        causationId: null,
      });
      const claim = await fixture.world.registerClaim(
        scopeA,
        claimInput('clm_00000001', entity.entity.id, evidence.id, evidence.contentHash),
      );
      const edge = await fixture.world.registerTypedEdge(scopeA, {
        id: 'edge_00000001',
        fromType: 'entity',
        fromId: entity.entity.id,
        edgeType: 'depends_on',
        toType: 'entity',
        toId: otherEntity.entity.id,
        validFrom: timestamp,
        validTo: null,
        status: 'active',
        createdByActorId: actorA,
        createdAt: updatedAt,
        correlationId: 'cor_00000007',
        causationId: null,
      });
      await fixture.world.registerTypedEdge(scopeA, {
        id: 'edge_00000002',
        fromType: 'claim',
        fromId: claim.id,
        edgeType: 'documents',
        toType: 'source_revision',
        toId: evidence.id,
        validFrom: null,
        validTo: null,
        status: 'active',
        createdByActorId: actorA,
        createdAt: updatedAt,
        correlationId: 'cor_00000007',
        causationId: null,
      });
      await expect(fixture.world.listTypedEdges(scopeA)).resolves.toEqual([
        expect.objectContaining({ id: 'edge_00000002', fromType: 'claim' }),
        expect.objectContaining({ id: edge.id, edgeType: 'depends_on' }),
      ]);
      await expect(
        fixture.world.registerTypedEdge(scopeA, {
          id: 'edge_00000003',
          fromType: 'entity',
          fromId: 'ent_00000003',
          edgeType: 'depends_on',
          toType: 'entity',
          toId: otherEntity.entity.id,
          validFrom: timestamp,
          validTo: timestamp,
          status: 'active',
          createdByActorId: actorA,
          createdAt: updatedAt,
          correlationId: 'cor_00000007',
          causationId: null,
        }),
      ).rejects.toBeInstanceOf(WorldModelScopeError);
      await expect(
        fixture.world.registerTypedEdge(scopeA, {
          id: 'edge_00000004',
          fromType: 'entity',
          fromId: entity.entity.id,
          edgeType: 'depends_on',
          toType: 'entity',
          toId: otherEntity.entity.id,
          validFrom: updatedAt,
          validTo: timestamp,
          status: 'active',
          createdByActorId: actorA,
          createdAt: updatedAt,
          correlationId: 'cor_00000007',
          causationId: null,
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(fixture.world.listClaims(scopeB)).resolves.toEqual([]);
      await expect(fixture.world.getEntity(scopeB, entity.entity.id)).resolves.toBeNull();
      await expect(
        fixture.db.deleteFrom('typed_edges').where('id', '=', edge.id).execute(),
      ).rejects.toThrow(/immutable/);
    } finally {
      await fixture.close();
    }
  });

  it('upgrades and rolls back the world-model migration cleanly', async () => {
    const fixture = await createFixture();
    try {
      const migrations = await loadSqliteMigrations(migrationsPath);
      const runner = new SqliteMigrationRunner(fixture.db, migrations);
      const rolledBack = await runner.migrateDown();
      expect(rolledBack.pending.map((migration) => migration.id)).toEqual([
        '0009_world-model-records',
      ]);
      const tables = await fixture.db.introspection.getTables({ withInternalKyselyTables: false });
      expect(tables.some((table) => table.name === 'entities')).toBe(false);
      expect(tables.some((table) => table.name === 'claims')).toBe(false);
      expect(tables.some((table) => table.name === 'typed_edges')).toBe(false);
    } finally {
      await fixture.close();
    }
  });
});
