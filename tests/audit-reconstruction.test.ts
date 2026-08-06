import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import type {
  ActorId,
  CommandId,
  CorrelationId,
  EventEnvelope,
  GaudiId,
  TenantId,
  UtcTimestamp,
  WorkspaceId,
} from '@gaudi/contracts';
import { AuditNotFoundError, AuditReconstructor, type CommandReceipt } from '@gaudi/kernel';
import {
  SqliteApprovalRepository,
  SqliteAuditRepository,
  SqliteCommandTransactionManager,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
  SqlitePolicyRepository,
  createSqliteConnection,
  loadSqliteMigrations,
} from '@gaudi/persistence-sqlite';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const tenantId = 'ten_00000001' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const actorId = 'act_00000001' as ActorId;
const timestamp = '2026-08-05T00:00:00.000Z' as UtcTimestamp;
const aggregateType = 'mission';
const aggregateId = 'mis_00000001' as GaudiId;

function event(overrides: Partial<EventEnvelope<unknown>> = {}): EventEnvelope<unknown> {
  return {
    eventId: 'evt_00000001',
    eventType: 'MissionRevisionRecorded',
    schemaVersion: 1,
    tenantId,
    workspaceId,
    aggregateType,
    aggregateId,
    aggregateRevision: 1,
    occurredAt: timestamp,
    actorId,
    correlationId: 'cor_00000001' as CorrelationId,
    causationId: null,
    payload: { revision: 1 },
    ...overrides,
  } as EventEnvelope<unknown>;
}

function receipt(
  overrides: Partial<CommandReceipt> & {
    readonly id: CommandId;
    readonly revision: number;
    readonly policySnapshotId?: GaudiId | null;
    readonly causationId?: GaudiId | null;
  },
): CommandReceipt {
  const { id, revision, policySnapshotId, causationId = null, ...rest } = overrides;
  return {
    id,
    tenantId,
    workspaceId,
    idempotencyKey: `${id}-key`,
    commandType: 'RecordMissionRevision',
    payloadHash: `hash-${id}`,
    result: {
      status: 'committed',
      commandId: id,
      commandType: 'RecordMissionRevision',
      tenantId,
      workspaceId,
      actorId,
      correlationId: 'cor_00000001' as CorrelationId,
      causationId,
      ...(policySnapshotId === undefined ? {} : { policySnapshotId }),
      target: { aggregateType, aggregateId, revision },
      committedAt: timestamp,
      data: { revision },
    },
    status: 'committed',
    createdAt: timestamp,
    ...rest,
  };
}

async function createFixture(): Promise<{
  close(): Promise<void>;
  db: ReturnType<typeof createSqliteConnection>['db'];
  audit: AuditReconstructor;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-audit-'));
  temporaryDirectories.push(directory);
  const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
  const migrations = await loadSqliteMigrations(migrationsPath);
  await new SqliteMigrationRunner(connection.db, migrations).migrateToLatest();
  const identity = new SqliteIdentityRepository(connection.db);
  await identity.createTenant({
    id: tenantId,
    name: 'Tenant',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createWorkspace(tenantId, {
    id: workspaceId,
    name: 'Workspace',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createActor(tenantId, {
    id: actorId,
    kind: 'human',
    externalRef: null,
    status: 'active',
    createdAt: timestamp,
  });
  const policies = new SqlitePolicyRepository(connection.db);
  await policies.createDefinition(tenantId, {
    id: 'pde_00000001' as GaudiId,
    scopeType: 'tenant',
    scopeId: tenantId,
    policyType: 'execution',
    version: 1,
    body: { constraints: ['base'] },
    status: 'active',
    createdAt: timestamp,
  });
  await policies.createSnapshot({
    id: 'pol_00000001' as GaudiId,
    tenantId,
    workspaceId,
    assembledAt: timestamp,
    contentHash: 'hash-policy-1',
    items: [
      {
        policyDefinitionId: 'pde_00000001' as GaudiId,
        policyType: 'execution',
        precedence: 0,
        overrideId: null,
      },
    ],
    overrides: [],
  });
  const approvals = new SqliteApprovalRepository(connection.db);
  await approvals.createPending(tenantId, {
    id: 'apr_00000001' as GaudiId,
    workspaceId,
    targetType: aggregateType,
    targetId: aggregateId,
    targetRevision: 1,
    approverActorId: actorId,
    expiresAt: null,
    evidenceArtifactId: null,
    createdAt: timestamp,
  });
  await approvals.transitionPending(
    tenantId,
    'apr_00000001' as GaudiId,
    'approved',
    actorId,
    null,
    timestamp,
  );
  await approvals.createPending(tenantId, {
    id: 'apr_00000002' as GaudiId,
    workspaceId,
    targetType: aggregateType,
    targetId: aggregateId,
    targetRevision: 2,
    approverActorId: actorId,
    expiresAt: null,
    evidenceArtifactId: null,
    createdAt: timestamp,
  });
  const manager = new SqliteCommandTransactionManager(connection.db, {
    clock: { now: () => timestamp },
  });
  await manager.run(
    async (transaction) => {
      await transaction.appendEvent(event());
      await transaction.recordReceipt(
        receipt({
          id: 'cmd_00000001' as CommandId,
          revision: 1,
          policySnapshotId: 'pol_00000001' as GaudiId,
        }),
      );
    },
    { tenantId, workspaceId },
  );
  await manager.run(
    async (transaction) => {
      await transaction.appendEvent(
        event({
          eventId: 'evt_00000002',
          aggregateRevision: 2,
          causationId: 'evt_00000001',
          payload: { revision: 2 },
        }),
      );
      await transaction.recordReceipt(
        receipt({
          id: 'cmd_00000002' as CommandId,
          revision: 2,
          causationId: 'evt_00000002',
          policySnapshotId: null,
        }),
      );
    },
    { tenantId, workspaceId },
  );
  return {
    close: connection.close,
    db: connection.db,
    audit: new AuditReconstructor(new SqliteAuditRepository(connection.db)),
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('M1 audit reconstruction', () => {
  it('reconstructs deterministic target history, exact approvals, snapshots, and causal chains', async () => {
    const fixture = await createFixture();
    try {
      const reconstruction = await fixture.audit.reconstruct(
        { tenantId, workspaceId },
        { aggregateType, aggregateId },
      );
      expect(reconstruction.commandReceipts.map((item) => item.id)).toEqual([
        'cmd_00000001',
        'cmd_00000002',
      ]);
      expect(reconstruction.events.map((item) => item.eventId)).toEqual([
        'evt_00000001',
        'evt_00000002',
      ]);
      expect(reconstruction.revisions).toEqual([
        { revision: 1, commandIds: ['cmd_00000001'], eventIds: ['evt_00000001'] },
        { revision: 2, commandIds: ['cmd_00000002'], eventIds: ['evt_00000002'] },
      ]);
      expect(reconstruction.policySnapshots.map((item) => item.id)).toEqual(['pol_00000001']);
      expect(reconstruction.approvals.map((item) => [item.id, item.targetRevision])).toEqual([
        ['apr_00000001', 1],
        ['apr_00000002', 2],
      ]);
      expect(reconstruction.causationChain).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            seedId: 'cmd_00000002',
            complete: true,
            nodes: [
              expect.objectContaining({ id: 'evt_00000001' }),
              expect.objectContaining({ id: 'evt_00000002' }),
              expect.objectContaining({ id: 'cmd_00000002' }),
            ],
          }),
        ]),
      );
      expect(reconstruction.findings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'POLICY_SNAPSHOT_NOT_BOUND', subjectId: 'cmd_00000002' }),
        ]),
      );
    } finally {
      await fixture.close();
    }
  });

  it('reports missing policy and causal evidence without synthesizing it', async () => {
    const fixture = await createFixture();
    try {
      await fixture.db
        .insertInto('command_receipts')
        .values({
          id: 'cmd_00000003',
          tenant_id: tenantId,
          workspace_id: workspaceId,
          idempotency_key: 'legacy-key',
          command_type: 'RecordMissionRevision',
          payload_hash: 'legacy-hash',
          result_json: JSON.stringify(
            receipt({ id: 'cmd_00000003' as CommandId, revision: 3, causationId: 'evt_99999999' })
              .result,
          ).replace('"policySnapshotId":null,', ''),
          status: 'committed',
          created_at: timestamp,
        })
        .execute();
      const reconstruction = await fixture.audit.reconstruct(
        { tenantId, workspaceId },
        { aggregateType, aggregateId },
      );
      expect(reconstruction.policySnapshots).toHaveLength(1);
      expect(reconstruction.findings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'POLICY_SNAPSHOT_NOT_RECORDED',
            subjectId: 'cmd_00000003',
          }),
          expect.objectContaining({ code: 'CAUSATION_MISSING', relatedId: 'evt_99999999' }),
          expect.objectContaining({ code: 'REVISION_WITHOUT_EVENT', revision: 3 }),
        ]),
      );
    } finally {
      await fixture.close();
    }
  });

  it('is scoped, read-only, and fails closed for an unknown aggregate', async () => {
    const fixture = await createFixture();
    try {
      const before = await Promise.all([
        fixture.db.selectFrom('command_receipts').selectAll().execute(),
        fixture.db.selectFrom('domain_events').selectAll().execute(),
        fixture.db.selectFrom('approvals').selectAll().execute(),
        fixture.db.selectFrom('policy_snapshots').selectAll().execute(),
      ]);
      await expect(
        fixture.audit.reconstruct(
          { tenantId, workspaceId },
          { aggregateType, aggregateId: 'mis_99999999' as GaudiId },
        ),
      ).rejects.toBeInstanceOf(AuditNotFoundError);
      const after = await Promise.all([
        fixture.db.selectFrom('command_receipts').selectAll().execute(),
        fixture.db.selectFrom('domain_events').selectAll().execute(),
        fixture.db.selectFrom('approvals').selectAll().execute(),
        fixture.db.selectFrom('policy_snapshots').selectAll().execute(),
      ]);
      expect(after).toEqual(before);
    } finally {
      await fixture.close();
    }
  });

  it('terminates causal cycles and reports parents that exist outside the scope', async () => {
    const fixture = await createFixture();
    try {
      const manager = new SqliteCommandTransactionManager(fixture.db, {
        clock: { now: () => timestamp },
      });
      await manager.run(
        async (transaction) => {
          await transaction.appendEvent(
            event({
              eventId: 'evt_00000003',
              aggregateRevision: 3,
              causationId: 'evt_00000004',
            }),
          );
          await transaction.appendEvent(
            event({
              eventId: 'evt_00000004',
              aggregateRevision: 4,
              causationId: 'evt_00000003',
            }),
          );
          await transaction.recordReceipt(
            receipt({
              id: 'cmd_00000003' as CommandId,
              revision: 3,
              causationId: 'evt_00000004',
              policySnapshotId: null,
            }),
          );
          await transaction.recordReceipt(
            receipt({
              id: 'cmd_00000004' as CommandId,
              revision: 4,
              causationId: 'evt_00000003',
              policySnapshotId: null,
            }),
          );
        },
        { tenantId, workspaceId },
      );
      const reconstruction = await fixture.audit.reconstruct(
        { tenantId, workspaceId },
        { aggregateType, aggregateId },
      );
      expect(reconstruction.findings).toEqual(
        expect.arrayContaining([expect.objectContaining({ code: 'CAUSATION_CYCLE' })]),
      );

      const otherTenantId = 'ten_00000002' as TenantId;
      const otherWorkspaceId = 'wsp_00000002' as WorkspaceId;
      const otherActorId = 'act_00000002' as ActorId;
      const otherIdentity = new SqliteIdentityRepository(fixture.db);
      await otherIdentity.createTenant({
        id: otherTenantId,
        name: 'Other tenant',
        status: 'active',
        createdAt: timestamp,
      });
      await otherIdentity.createWorkspace(otherTenantId, {
        id: otherWorkspaceId,
        name: 'Other workspace',
        status: 'active',
        createdAt: timestamp,
      });
      await otherIdentity.createActor(otherTenantId, {
        id: otherActorId,
        kind: 'human',
        externalRef: null,
        status: 'active',
        createdAt: timestamp,
      });
      await manager.run(
        async (transaction) => {
          await transaction.appendEvent({
            ...event({ eventId: 'evt_00000099', causationId: null }),
            tenantId: otherTenantId,
            workspaceId: otherWorkspaceId,
            actorId: otherActorId,
          } as EventEnvelope<unknown>);
        },
        { tenantId: otherTenantId, workspaceId: otherWorkspaceId },
      );
      await manager.run(
        async (transaction) => {
          await transaction.appendEvent(
            event({
              eventId: 'evt_00000005',
              aggregateRevision: 5,
              causationId: 'evt_00000099',
            }),
          );
          await transaction.recordReceipt(
            receipt({
              id: 'cmd_00000005' as CommandId,
              revision: 5,
              causationId: 'evt_00000099',
              policySnapshotId: null,
            }),
          );
        },
        { tenantId, workspaceId },
      );
      const scoped = await fixture.audit.reconstruct(
        { tenantId, workspaceId },
        { aggregateType, aggregateId },
      );
      expect(scoped.findings).toEqual(
        expect.arrayContaining([expect.objectContaining({ code: 'CAUSATION_OUT_OF_SCOPE' })]),
      );
      expect(scoped.causationChain.flatMap((chain) => chain.nodes)).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: 'evt_00000099' })]),
      );
    } finally {
      await fixture.close();
    }
  });
});
