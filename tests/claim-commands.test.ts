import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  ActorId,
  CommandId,
  CorrelationId,
  GaudiId,
  IdempotencyKey,
  TenantId,
  UtcTimestamp,
  WorkspaceId,
} from '@gaudi/contracts';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteClaimCommandService,
  SqliteCommandReceiptStore,
  SqliteEventOutboxRepository,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
  SqliteSourceRegistry,
  SqliteWorldModelRepository,
} from '@gaudi/persistence-sqlite';
import type {
  ClaimAuthorizationContext,
  ClaimAuthorizationDecision,
  ClaimCommand,
  ClaimCommandAuthorizer,
  ClaimCommandMetadata,
  ProposeClaimCommand,
  RegisterClaimInput,
  WorldModelScope,
} from '@gaudi/workspace';
import { afterEach, describe, expect, it } from 'vitest';

const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const temporaryDirectories: string[] = [];
const tenantA = 'ten_00000001' as TenantId;
const tenantB = 'ten_00000002' as TenantId;
const workspaceA = 'wsp_00000001' as WorkspaceId;
const workspaceB = 'wsp_00000002' as WorkspaceId;
const actorA = 'act_00000001' as ActorId;
const actorB = 'act_00000002' as ActorId;
const scopeA: WorldModelScope = { tenantId: tenantA, workspaceId: workspaceA };
const scopeB: WorldModelScope = { tenantId: tenantB, workspaceId: workspaceB };
const sourceHash = 'a'.repeat(64);
const baseTime = '2026-08-05T01:00:00.000Z' as UtcTimestamp;
const sourceObservedAt = '2026-08-05T01:01:00.000Z' as UtcTimestamp;

function metadata(sequence: number, issuedAt = baseTime): ClaimCommandMetadata {
  const suffix = String(sequence).padStart(8, '0');
  return {
    commandId: `cmd_${suffix}` as CommandId,
    idempotencyKey: `claim-command-${sequence}` as IdempotencyKey,
    actorId: actorA,
    issuedAt,
    correlationId: `cor_${suffix}` as CorrelationId,
    causationId: null,
    eventId: `evt_${suffix}` as GaudiId,
    outboxMessageId: `out_${suffix}` as GaudiId,
  };
}

function allowAll(): ClaimCommandAuthorizer {
  return {
    authorize: async (
      _context: ClaimAuthorizationContext,
    ): Promise<ClaimAuthorizationDecision> => ({
      decision: 'ALLOW',
      ruleIds: ['test.allow'],
      reasons: ['test authorizer allowed the command'],
      evaluatorVersion: 'test-authorizer-1',
      policySnapshotId: null,
    }),
  };
}

function claimInput(
  id: string,
  provenanceId: string,
  commandMetadata: ClaimCommandMetadata,
  overrides: Partial<RegisterClaimInput> = {},
): RegisterClaimInput {
  return {
    id,
    subjectEntityId: 'ent_00000001',
    predicate: 'has-owner',
    objectEntityId: null,
    scalarValue: 'platform',
    epistemicStatus: 'inferred',
    determination: 'bounded',
    confidence: 0.8,
    applicabilityScope: { branch: 'main', environment: 'production' },
    validFrom: baseTime,
    validTo: null,
    observedAt: sourceObservedAt,
    status: 'proposed',
    createdByActorId: commandMetadata.actorId,
    createdAt: commandMetadata.issuedAt,
    correlationId: commandMetadata.correlationId,
    causationId: commandMetadata.causationId,
    provenance: [
      {
        id: provenanceId,
        sourceRevisionId: 'srev_00000001',
        locator: 'README.md:1',
        relation: 'supports',
        contentHash: sourceHash,
        createdByActorId: commandMetadata.actorId,
        createdAt: commandMetadata.issuedAt,
        correlationId: commandMetadata.correlationId,
        causationId: commandMetadata.causationId,
      },
    ],
    ...overrides,
  };
}

async function createFixture(authorizer: ClaimCommandAuthorizer = allowAll()) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-claim-commands-'));
  temporaryDirectories.push(directory);
  const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
  const migrations = await loadSqliteMigrations(migrationsPath);
  await new SqliteMigrationRunner(connection.db, migrations).migrateToLatest();
  const identity = new SqliteIdentityRepository(connection.db);
  await identity.createTenant({
    id: tenantA,
    name: 'Tenant A',
    status: 'active',
    createdAt: baseTime,
  });
  await identity.createTenant({
    id: tenantB,
    name: 'Tenant B',
    status: 'active',
    createdAt: baseTime,
  });
  await identity.createWorkspace(tenantA, {
    id: workspaceA,
    name: 'Workspace A',
    status: 'active',
    createdAt: baseTime,
  });
  await identity.createWorkspace(tenantB, {
    id: workspaceB,
    name: 'Workspace B',
    status: 'active',
    createdAt: baseTime,
  });
  await identity.createActor(tenantA, {
    id: actorA,
    kind: 'human',
    externalRef: null,
    status: 'active',
    createdAt: baseTime,
  });
  await identity.createActor(tenantB, {
    id: actorB,
    kind: 'service',
    externalRef: null,
    status: 'active',
    createdAt: baseTime,
  });
  const source = new SqliteSourceRegistry(connection.db);
  await source.registerSource(scopeA, {
    id: 'src_00000001',
    kind: 'document',
    externalRef: 'fixture://claims',
    authorityClass: 'first_party_report',
    permissionPolicyId: null,
    createdByActorId: actorA,
    createdAt: baseTime,
    correlationId: 'cor_00000001',
    causationId: null,
    eventId: 'evt_10000001',
    outboxMessageId: 'out_10000001',
  });
  const artifact = {
    id: 'art_00000001' as GaudiId,
    tenantId: tenantA,
    workspaceId: workspaceA,
    hashAlgorithm: 'sha256' as const,
    contentHash: sourceHash,
    byteLength: 1,
    mediaType: 'text/plain',
    schemaId: null,
    schemaVersion: null,
    classification: 'workspace-internal',
    createdByActorId: actorA,
    sourceRunId: null,
    createdAt: baseTime,
    storageLocator: `${tenantA}/${workspaceA}/sha256/${sourceHash}/payload`,
  };
  await source.recordSourceRevision(scopeA, 'src_00000001', {
    id: 'srev_00000001',
    expectedSourceRevision: 1,
    externalVersion: 'v1',
    observedAt: sourceObservedAt,
    contentHash: sourceHash,
    artifact,
    metadata: { fixture: true },
    createdByActorId: actorA,
    createdAt: baseTime,
    correlationId: 'cor_00000001',
    causationId: null,
    eventId: 'evt_10000002',
    outboxMessageId: 'out_10000002',
  });
  const world = new SqliteWorldModelRepository(connection.db);
  await world.registerEntity(scopeA, {
    id: 'ent_00000001',
    entityRevisionId: 'erev_00000001',
    entityType: 'component',
    canonicalKey: 'notification',
    status: 'active',
    displayName: 'notification',
    attributes: {},
    validFrom: null,
    validTo: null,
    createdByActorId: actorA,
    createdAt: baseTime,
    correlationId: 'cor_00000002',
    causationId: null,
  });
  await world.registerEntity(scopeB, {
    id: 'ent_00000002',
    entityRevisionId: 'erev_00000002',
    entityType: 'component',
    canonicalKey: 'foreign',
    status: 'active',
    displayName: 'foreign',
    attributes: {},
    validFrom: null,
    validTo: null,
    createdByActorId: actorB,
    createdAt: baseTime,
    correlationId: 'cor_00000003',
    causationId: null,
  });
  const foreignClaim = await world.registerClaim(scopeB, {
    ...claimInput('clm_00000090', 'prov_00000090', {
      ...metadata(90),
      actorId: actorB,
      correlationId: 'cor_00000090' as CorrelationId,
      commandId: 'cmd_00000090' as CommandId,
      eventId: 'evt_00000090',
      outboxMessageId: 'out_00000090',
      idempotencyKey: 'claim-command-90' as IdempotencyKey,
    }),
    subjectEntityId: 'ent_00000002',
    epistemicStatus: 'assumed',
    provenance: [],
    createdByActorId: actorB,
    correlationId: 'cor_00000090' as CorrelationId,
  });
  return {
    close: connection.close,
    db: connection.db,
    world,
    foreignClaim,
    commands: new SqliteClaimCommandService(connection.db, { authorizer }),
    events: new SqliteEventOutboxRepository(connection.db),
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

function proposalCommand(
  sequence: number,
  overrides: Partial<RegisterClaimInput> = {},
): ProposeClaimCommand {
  const commandMetadata = metadata(sequence);
  return {
    commandType: 'ProposeClaim',
    scope: scopeA,
    metadata: commandMetadata,
    claim: claimInput(
      `clm_${String(sequence).padStart(8, '0')}`,
      `prov_${String(sequence).padStart(8, '0')}`,
      commandMetadata,
      overrides,
    ),
  };
}

describe('SQLite claim commands', () => {
  it('proposes an evidence-backed claim and is idempotent with an atomic receipt', async () => {
    const fixture = await createFixture();
    try {
      const command = proposalCommand(1);
      const result = await fixture.commands.execute(command);
      expect(result.claim).toMatchObject({ id: 'clm_00000001', revision: 1, status: 'proposed' });
      expect(result.previousClaim).toBeNull();
      expect(result.relations).toEqual([]);
      expect(
        (await fixture.events.listEvents(tenantA, workspaceA)).find(
          (event) => event.eventType === 'ClaimProposed',
        ),
      ).toMatchObject({
        eventType: 'ClaimProposed',
        aggregateId: 'clm_00000001',
        aggregateRevision: 1,
      });
      await expect(
        fixture.db.selectFrom('outbox_messages').selectAll().execute(),
      ).resolves.toHaveLength(3);
      await expect(new SqliteCommandReceiptStore(fixture.db).list(scopeA)).resolves.toHaveLength(1);
      await expect(fixture.commands.execute(command)).resolves.toEqual(result);

      const conflicting = {
        ...command,
        metadata: { ...command.metadata, commandId: 'cmd_00000099' as CommandId },
        claim: { ...command.claim, id: 'clm_00000099', provenance: [] },
      } as ClaimCommand;
      await expect(fixture.commands.execute(conflicting)).rejects.toMatchObject({
        code: 'IDEMPOTENCY_CONFLICT',
      });
      await expect(fixture.world.listClaims(scopeA)).resolves.toHaveLength(1);
    } finally {
      await fixture.close();
    }
  });

  it('validates with authorization, continuity, a new revision, and a visible supersession relation', async () => {
    const fixture = await createFixture();
    try {
      await fixture.commands.execute(proposalCommand(1));
      const commandMetadata = metadata(2);
      const command: ClaimCommand = {
        commandType: 'ValidateClaim',
        scope: scopeA,
        metadata: commandMetadata,
        targetClaimId: 'clm_00000001',
        expectedRevision: 1,
        successor: claimInput('clm_00000002', 'prov_00000002', commandMetadata, {
          status: 'validated',
          epistemicStatus: 'validated',
        }),
        supersedesRelationId: 'crel_00000001',
      };
      const result = await fixture.commands.execute(command);
      expect(result.claim).toMatchObject({ id: 'clm_00000002', revision: 2, status: 'validated' });
      expect(result.previousClaim).toMatchObject({ id: 'clm_00000001', revision: 1 });
      expect(result.relations).toEqual([
        expect.objectContaining({
          fromClaimId: 'clm_00000002',
          toClaimId: 'clm_00000001',
          relationType: 'supersedes',
        }),
      ]);
      await expect(fixture.world.getClaim(scopeA, 'clm_00000001')).resolves.toMatchObject({
        status: 'proposed',
        revision: 1,
      });
      await expect(fixture.events.listEvents(tenantA, workspaceA)).resolves.toEqual(
        expect.arrayContaining([expect.objectContaining({ eventType: 'ClaimValidated' })]),
      );

      const stale = {
        ...command,
        metadata: metadata(3),
        targetClaimId: 'clm_00000002',
        successor: claimInput('clm_00000003', 'prov_00000003', metadata(3), {
          status: 'validated',
          epistemicStatus: 'validated',
        }),
        supersedesRelationId: 'crel_00000002',
      } as ClaimCommand;
      await expect(fixture.commands.execute(stale)).rejects.toMatchObject({
        code: 'STALE_REVISION',
      });
      await expect(fixture.world.getClaim(scopeA, 'clm_00000003')).resolves.toBeNull();
    } finally {
      await fixture.close();
    }
  });

  it('disputes a comparison claim and supersedes content without rewriting prior claims', async () => {
    const fixture = await createFixture();
    try {
      await fixture.commands.execute(proposalCommand(1));
      await fixture.commands.execute(
        proposalCommand(2, {
          id: 'clm_00000002',
          subjectEntityId: 'ent_00000001',
          scalarValue: 'service',
        }),
      );
      const disputeMetadata = metadata(3);
      const dispute: ClaimCommand = {
        commandType: 'DisputeClaim',
        scope: scopeA,
        metadata: disputeMetadata,
        targetClaimId: 'clm_00000001',
        expectedRevision: 1,
        againstClaimId: 'clm_00000002',
        successor: claimInput('clm_00000003', 'prov_00000003', disputeMetadata, {
          status: 'disputed',
          epistemicStatus: 'disputed',
        }),
        supersedesRelationId: 'crel_00000003',
        disputesRelationId: 'crel_00000004',
      };
      const disputed = await fixture.commands.execute(dispute);
      expect(disputed.relations.map((relation) => relation.relationType)).toEqual([
        'supersedes',
        'disputes',
      ]);

      const supersedeMetadata = metadata(4);
      const supersede: ClaimCommand = {
        commandType: 'SupersedeClaim',
        scope: scopeA,
        metadata: supersedeMetadata,
        targetClaimId: 'clm_00000001',
        expectedRevision: 1,
        successor: claimInput('clm_00000004', 'prov_00000004', supersedeMetadata, {
          scalarValue: 'service',
          status: 'validated',
          epistemicStatus: 'validated',
        }),
        supersedesRelationId: 'crel_00000005',
      };
      const superseded = await fixture.commands.execute(supersede);
      expect(superseded.claim).toMatchObject({ id: 'clm_00000004', revision: 2 });
      await expect(fixture.world.listClaimRelations(scopeA, 'clm_00000001')).resolves.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ fromClaimId: 'clm_00000003', relationType: 'supersedes' }),
          expect.objectContaining({ fromClaimId: 'clm_00000004', relationType: 'supersedes' }),
        ]),
      );
      await expect(
        fixture.db.deleteFrom('claims').where('id', '=', 'clm_00000003').execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db
          .updateTable('claims')
          .set({ status: 'proposed' })
          .where('id', '=', 'clm_00000004')
          .execute(),
      ).rejects.toThrow(/immutable/);
    } finally {
      await fixture.close();
    }
  });

  it('fails closed on denied or approval-required authorization and foreign targets', async () => {
    const decisions = new Map<string, ClaimAuthorizationDecision>();
    const authorizer: ClaimCommandAuthorizer = {
      authorize: async (context) =>
        decisions.get(context.action) ?? {
          decision: 'ALLOW',
          ruleIds: ['test.allow'],
          reasons: [],
          evaluatorVersion: 'test-authorizer-1',
          policySnapshotId: null,
        },
    };
    const fixture = await createFixture(authorizer);
    try {
      await fixture.commands.execute(proposalCommand(1));
      decisions.set('ValidateClaim', {
        decision: 'DENY',
        ruleIds: ['test.deny'],
        reasons: ['not authorized'],
        evaluatorVersion: 'test-authorizer-1',
        policySnapshotId: null,
      });
      const validateMetadata = metadata(2);
      const denied: ClaimCommand = {
        commandType: 'ValidateClaim',
        scope: scopeA,
        metadata: validateMetadata,
        targetClaimId: 'clm_00000001',
        expectedRevision: 1,
        successor: claimInput('clm_00000002', 'prov_00000002', validateMetadata, {
          status: 'validated',
          epistemicStatus: 'validated',
        }),
        supersedesRelationId: 'crel_00000002',
      };
      await expect(fixture.commands.execute(denied)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      decisions.set('ValidateClaim', {
        decision: 'REQUIRE_APPROVAL',
        ruleIds: ['test.approval'],
        reasons: ['high impact'],
        evaluatorVersion: 'test-authorizer-1',
        policySnapshotId: null,
      });
      const approvalMetadata = metadata(3);
      await expect(
        fixture.commands.execute({
          ...denied,
          metadata: approvalMetadata,
          successor: claimInput('clm_00000003', 'prov_00000003', approvalMetadata, {
            status: 'validated',
            epistemicStatus: 'validated',
          }),
          supersedesRelationId: 'crel_00000003',
        }),
      ).rejects.toMatchObject({
        code: 'APPROVAL_REQUIRED',
      });
      await expect(fixture.world.listClaims(scopeA)).resolves.toHaveLength(1);
      await expect(new SqliteCommandReceiptStore(fixture.db).list(scopeA)).resolves.toHaveLength(1);

      decisions.set('ValidateClaim', {
        decision: 'ALLOW',
        ruleIds: ['test.allow'],
        reasons: [],
        evaluatorVersion: 'test-authorizer-1',
        policySnapshotId: null,
      });
      const foreignTarget = {
        ...denied,
        metadata: metadata(4),
        targetClaimId: fixture.foreignClaim.id,
        successor: claimInput('clm_00000004', 'prov_00000004', metadata(4), {
          status: 'validated',
          epistemicStatus: 'validated',
        }),
        supersedesRelationId: 'crel_00000004',
      } as ClaimCommand;
      await expect(fixture.commands.execute(foreignTarget)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    } finally {
      await fixture.close();
    }
  });

  it('rolls back successor state when event or outbox publication conflicts', async () => {
    const fixture = await createFixture();
    try {
      await fixture.commands.execute(proposalCommand(1));
      const eventConflictBase = proposalCommand(2);
      const eventConflict: ProposeClaimCommand = {
        ...eventConflictBase,
        metadata: { ...eventConflictBase.metadata, eventId: 'evt_00000001' },
      };
      await expect(fixture.commands.execute(eventConflict)).rejects.toThrow();
      await expect(fixture.world.getClaim(scopeA, 'clm_00000002')).resolves.toBeNull();

      const outboxConflictBase = proposalCommand(3);
      const outboxConflict: ProposeClaimCommand = {
        ...outboxConflictBase,
        metadata: { ...outboxConflictBase.metadata, outboxMessageId: 'out_00000001' },
      };
      await expect(fixture.commands.execute(outboxConflict)).rejects.toThrow();
      await expect(fixture.world.getClaim(scopeA, 'clm_00000003')).resolves.toBeNull();
      await expect(new SqliteCommandReceiptStore(fixture.db).list(scopeA)).resolves.toHaveLength(1);
    } finally {
      await fixture.close();
    }
  });
});
