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
import {
  ApprovalService,
  CommandBusError,
  OutboxWorker,
  RoleDelegationEvaluator,
  type ApprovalAuthorizationRequest,
  type ApprovalClock,
  type AuthorizationDecision,
  type AuthorizationRequest,
  type CommandReceipt,
  type DelegationGrantRecord,
  type OutboxMessageDraft,
  type RoleGrantEvidence,
} from '@gaudi/kernel';
import {
  SqliteApprovalRepository,
  SqliteCommandTransactionManager,
  SqliteDelegationGrantRepository,
  SqliteEventOutboxRepository,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
  SqliteWorkspaceRevisionRepository,
  appendDomainEvent,
  createSqliteConnection,
  enqueueOutboxMessage,
  loadSqliteMigrations,
} from '@gaudi/persistence-sqlite';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');

const tenantId = 'ten_00000001' as TenantId;
const otherTenantId = 'ten_00000002' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const otherWorkspaceId = 'wsp_00000002' as WorkspaceId;
const actorId = 'act_00000001' as ActorId;
const secondActorId = 'act_00000002' as ActorId;
const otherTenantActorId = 'act_00000003' as ActorId;
const timestamp = '2026-08-05T00:00:00.000Z' as UtcTimestamp;

function timeAfter(milliseconds: number): UtcTimestamp {
  return new Date(Date.parse(timestamp) + milliseconds).toISOString() as UtcTimestamp;
}

function event(overrides: Partial<EventEnvelope<unknown>> = {}): EventEnvelope<unknown> {
  return {
    eventId: 'evt_00000001',
    eventType: 'WorkspaceObserved',
    schemaVersion: 1,
    tenantId,
    workspaceId,
    aggregateType: 'workspace',
    aggregateId: workspaceId,
    aggregateRevision: 1,
    occurredAt: timestamp,
    actorId,
    correlationId: 'cor_00000001',
    causationId: null,
    payload: { revision: 1 },
    ...overrides,
  } as EventEnvelope<unknown>;
}

function message(overrides: Partial<OutboxMessageDraft> = {}): OutboxMessageDraft {
  return {
    id: 'out_00000001' as GaudiId,
    tenantId,
    workspaceId,
    eventId: 'evt_00000001' as GaudiId,
    topic: 'workspace.observed',
    payload: { revision: 1 },
    dedupeKey: 'workspace-observed-1',
    ...overrides,
  };
}

function receipt(overrides: Partial<CommandReceipt> = {}): CommandReceipt {
  return {
    id: 'cmd_00000001' as CommandId,
    tenantId,
    workspaceId,
    idempotencyKey: 'adversarial-command-1',
    commandType: 'RecordWorkspace',
    payloadHash: 'hash',
    result: {
      status: 'committed',
      commandId: 'cmd_00000001' as CommandId,
      commandType: 'RecordWorkspace',
      tenantId,
      workspaceId,
      actorId,
      correlationId: 'cor_00000001' as CorrelationId,
      causationId: null,
      policySnapshotId: null,
      target: null,
      committedAt: timestamp,
      data: {},
    },
    status: 'committed',
    createdAt: timestamp,
    ...overrides,
  };
}

class MutableApprovalClock implements ApprovalClock {
  current = timestamp;

  now(): UtcTimestamp {
    return this.current;
  }
}

class AllowApprovalAuthorizer {
  readonly requests: ApprovalAuthorizationRequest[] = [];

  async authorize(request: ApprovalAuthorizationRequest): Promise<AuthorizationDecision> {
    this.requests.push(request);
    return {
      decision: 'ALLOW',
      ruleIds: ['adversarial.allow'],
      reasons: ['deterministic adversarial fixture'],
      evaluatorVersion: 'adversarial-v1',
      policySnapshotId: null,
    };
  }
}

async function createFixture(): Promise<{
  close(): Promise<void>;
  db: ReturnType<typeof createSqliteConnection>['db'];
  identity: SqliteIdentityRepository;
  outbox: SqliteEventOutboxRepository;
  approvals: SqliteApprovalRepository;
  approvalService: ApprovalService;
  approvalClock: MutableApprovalClock;
  delegation: SqliteDelegationGrantRepository;
  revision: SqliteWorkspaceRevisionRepository;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-adversarial-m1-'));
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
  await identity.createTenant({
    id: otherTenantId,
    name: 'Other tenant',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createWorkspace(tenantId, {
    id: workspaceId,
    name: 'Workspace',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createWorkspace(otherTenantId, {
    id: otherWorkspaceId,
    name: 'Other workspace',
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
  await identity.createActor(tenantId, {
    id: secondActorId,
    kind: 'human',
    externalRef: null,
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createActor(otherTenantId, {
    id: otherTenantActorId,
    kind: 'human',
    externalRef: null,
    status: 'active',
    createdAt: timestamp,
  });

  const approvals = new SqliteApprovalRepository(connection.db);
  const approvalClock = new MutableApprovalClock();
  return {
    close: connection.close,
    db: connection.db,
    identity,
    outbox: new SqliteEventOutboxRepository(connection.db),
    approvals,
    approvalService: new ApprovalService({
      repository: approvals,
      authorizer: new AllowApprovalAuthorizer(),
      clock: approvalClock,
    }),
    approvalClock,
    delegation: new SqliteDelegationGrantRepository(connection.db),
    revision: new SqliteWorkspaceRevisionRepository(connection.db),
  };
}

async function durableCounts(db: ReturnType<typeof createSqliteConnection>['db']) {
  const [receipts, events, outbox, deadLetters] = await Promise.all([
    db.selectFrom('command_receipts').selectAll().execute(),
    db.selectFrom('domain_events').selectAll().execute(),
    db.selectFrom('outbox_messages').selectAll().execute(),
    db.selectFrom('dead_letters').selectAll().execute(),
  ]);
  return {
    receipts: receipts.length,
    events: events.length,
    outbox: outbox.length,
    deadLetters: deadLetters.length,
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('M1 recovery and adversarial guarantees', () => {
  it('rolls back every write after an injected failure at each transaction boundary', async () => {
    const fixture = await createFixture();
    try {
      const manager = new SqliteCommandTransactionManager(fixture.db, {
        clock: { now: () => timestamp },
      });

      await expect(
        manager.run(
          async (transaction) => {
            await transaction.appendEvent(event());
            throw new CommandBusError('EVALUATION_FAILED', 'injected after domain event');
          },
          { tenantId, workspaceId },
        ),
      ).rejects.toMatchObject({ code: 'EVALUATION_FAILED' });
      await expect(durableCounts(fixture.db)).resolves.toEqual({
        receipts: 0,
        events: 0,
        outbox: 0,
        deadLetters: 0,
      });

      await expect(
        manager.run(
          async (transaction) => {
            await transaction.appendEvent(event());
            await transaction.enqueueOutbox(message());
            throw new CommandBusError('EVALUATION_FAILED', 'injected after outbox');
          },
          { tenantId, workspaceId },
        ),
      ).rejects.toMatchObject({ code: 'EVALUATION_FAILED' });
      await expect(durableCounts(fixture.db)).resolves.toEqual({
        receipts: 0,
        events: 0,
        outbox: 0,
        deadLetters: 0,
      });

      await expect(
        manager.run(
          async (transaction) => {
            await transaction.appendEvent(event());
            await transaction.enqueueOutbox(message());
            await transaction.recordReceipt(receipt());
            throw new CommandBusError('EVALUATION_FAILED', 'injected after receipt');
          },
          { tenantId, workspaceId },
        ),
      ).rejects.toMatchObject({ code: 'EVALUATION_FAILED' });
      await expect(durableCounts(fixture.db)).resolves.toEqual({
        receipts: 0,
        events: 0,
        outbox: 0,
        deadLetters: 0,
      });

      await expect(
        manager.run(
          async (transaction) => {
            await transaction.appendEvent(event());
            await transaction.enqueueOutbox(message());
            await transaction.recordReceipt(receipt());
          },
          { tenantId, workspaceId },
        ),
      ).resolves.toBeUndefined();
      await expect(durableCounts(fixture.db)).resolves.toMatchObject({
        receipts: 1,
        events: 1,
        outbox: 1,
      });
    } finally {
      await fixture.close();
    }
  });

  it('recovers an abandoned lease only after expiry and preserves ownership checks', async () => {
    const fixture = await createFixture();
    try {
      await appendDomainEvent(fixture.db, event());
      await fixture.outbox.enqueue(message(), timestamp);

      const first = await fixture.outbox.leaseNext('worker-a', timestamp, 1_000);
      expect(first).toMatchObject({
        status: 'leased',
        attempts: 1,
        leaseOwner: 'worker-a',
        leaseExpiresAt: timeAfter(1_000),
      });
      await expect(fixture.outbox.leaseNext('worker-b', timeAfter(999), 1_000)).resolves.toBeNull();
      await expect(
        fixture.outbox.heartbeat('out_00000001' as GaudiId, 'worker-b', timeAfter(999), 1_000),
      ).rejects.toMatchObject({ code: 'ILLEGAL_TRANSITION' });

      await expect(fixture.outbox.recoverExpiredLeases(timeAfter(1_000))).resolves.toBe(1);
      const recovered = await fixture.outbox.leaseNext('worker-b', timeAfter(1_000), 1_000);
      expect(recovered).toMatchObject({
        status: 'leased',
        attempts: 2,
        leaseOwner: 'worker-b',
        leaseExpiresAt: timeAfter(2_000),
        event: { correlationId: 'cor_00000001' },
      });
      await expect(
        fixture.outbox.markDelivered('out_00000001' as GaudiId, 'worker-a', timeAfter(1_001)),
      ).rejects.toMatchObject({ code: 'ILLEGAL_TRANSITION' });
      await expect(
        fixture.outbox.markDelivered('out_00000001' as GaudiId, 'worker-b', timeAfter(1_001)),
      ).resolves.toMatchObject({ status: 'delivered', attempts: 2 });
    } finally {
      await fixture.close();
    }
  });

  it('deduplicates enqueue and invokes a delivered consumer exactly once', async () => {
    const fixture = await createFixture();
    try {
      await appendDomainEvent(fixture.db, event());
      await fixture.outbox.enqueue(message(), timestamp);
      await expect(
        fixture.outbox.enqueue(
          message({ id: 'out_00000002' as GaudiId, payload: { revision: 1 } }),
          timestamp,
        ),
      ).resolves.toBeUndefined();
      await expect(
        fixture.db.selectFrom('outbox_messages').selectAll().execute(),
      ).resolves.toHaveLength(1);

      const worker = new OutboxWorker(fixture.outbox, {
        owner: 'worker-once',
        clock: { now: () => timestamp },
        leaseDurationMs: 1_000,
      });
      let calls = 0;
      await expect(
        worker.deliverNext(() => {
          calls += 1;
        }),
      ).resolves.toMatchObject({ status: 'delivered' });
      await expect(worker.deliverNext(() => undefined)).resolves.toBeNull();
      expect(calls).toBe(1);
    } finally {
      await fixture.close();
    }
  });

  it('fails closed for expired and revoked approvals and bounded authority', async () => {
    const fixture = await createFixture();
    try {
      const pending = await fixture.approvalService.createPending(tenantId, {
        id: 'apr_00000001' as GaudiId,
        workspaceId,
        targetType: 'mission-proposal',
        targetId: 'mis_00000001' as GaudiId,
        targetRevision: 1,
        approverActorId: actorId,
        expiresAt: timeAfter(100),
        evidenceArtifactId: null,
        createdAt: timestamp,
      });
      await fixture.approvalService.decide(tenantId, pending.id, actorId, 'approved');
      fixture.approvalClock.current = timeAfter(100);
      await expect(
        fixture.approvalService.getApproval(tenantId, pending.id),
      ).resolves.toMatchObject({ decision: 'expired' });
      await expect(
        fixture.approvalService.findApplicable({
          tenantId,
          workspaceId,
          targetType: 'mission-proposal',
          targetId: 'mis_00000001' as GaudiId,
          targetRevision: 1,
        }),
      ).resolves.toBeNull();

      fixture.approvalClock.current = timestamp;
      const revocable = await fixture.approvalService.createPending(tenantId, {
        id: 'apr_00000002' as GaudiId,
        workspaceId,
        targetType: 'mission-proposal',
        targetId: 'mis_00000002' as GaudiId,
        targetRevision: 1,
        approverActorId: actorId,
        expiresAt: null,
        evidenceArtifactId: null,
        createdAt: timestamp,
      });
      await fixture.approvalService.decide(tenantId, revocable.id, actorId, 'approved');
      await expect(
        fixture.approvalService.revoke(tenantId, revocable.id, secondActorId),
      ).resolves.toMatchObject({ decision: 'revoked' });
      await expect(
        fixture.approvalService.findApplicable({
          tenantId,
          workspaceId,
          targetType: 'mission-proposal',
          targetId: 'mis_00000002' as GaudiId,
          targetRevision: 1,
        }),
      ).resolves.toBeNull();

      const evaluator = new RoleDelegationEvaluator();
      const request: AuthorizationRequest = {
        tenantId,
        workspaceId,
        actorId: secondActorId,
        action: 'workspace.rename',
        object: workspaceId,
        risk: 2,
        at: timestamp,
      };
      const roleEvidence: RoleGrantEvidence = {
        role: {
          id: 'rol_00000001',
          tenantId,
          name: 'operator',
          version: 1,
          status: 'active',
        },
        assignment: {
          id: 'asn_00000001',
          tenantId,
          workspaceId,
          actorId,
          roleId: 'rol_00000001',
          validFrom: timestamp,
          expiresAt: null,
          revokedAt: null,
        },
        capability: {
          roleId: 'rol_00000001',
          actionScopes: ['workspace.rename'],
          objectScopes: [workspaceId],
          riskLimit: 3,
        },
      };
      const grant = (overrides: Partial<DelegationGrantRecord> = {}): DelegationGrantRecord => ({
        id: 'dlg_00000001',
        tenantId,
        workspaceId,
        grantorActorId: actorId,
        granteeActorId: secondActorId,
        actionScope: 'workspace.rename',
        objectScope: workspaceId,
        riskLimit: 2,
        expiresAt: timeAfter(1_000),
        revokedAt: null,
        revision: 1,
        ...overrides,
      });
      expect(evaluator.evaluate(request, [roleEvidence], [grant()]).decision).toBe('ALLOW');
      expect(
        evaluator.evaluate(request, [roleEvidence], [grant({ expiresAt: timestamp })]).decision,
      ).toBe('DENY');
      expect(
        evaluator.evaluate(request, [roleEvidence], [grant({ revokedAt: timestamp })]).decision,
      ).toBe('DENY');
      expect(
        evaluator.evaluate(request, [roleEvidence], [grant({ objectScope: otherWorkspaceId })])
          .decision,
      ).toBe('DENY');
      expect(evaluator.evaluate(request, [roleEvidence], [grant({ riskLimit: 1 })]).decision).toBe(
        'DENY',
      );
      expect(
        evaluator.evaluate(
          { ...request, actorId: 'act_00000004' as ActorId },
          [roleEvidence],
          [grant({ granteeActorId: 'act_00000004' as ActorId, grantorActorId: secondActorId })],
        ).decision,
      ).toBe('DENY');
    } finally {
      await fixture.close();
    }
  });

  it('lets exactly one concurrent stale-revision writer win', async () => {
    const fixture = await createFixture();
    try {
      const results = await Promise.allSettled([
        fixture.revision.update({ tenantId, workspaceId }, 1, {
          name: 'First winner',
          updatedAt: timestamp,
        }),
        fixture.revision.update({ tenantId, workspaceId }, 1, {
          name: 'Second winner',
          updatedAt: timestamp,
        }),
      ]);
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((result) => result.status === 'rejected');
      expect(rejected).toMatchObject({
        status: 'rejected',
        reason: { code: 'STALE_REVISION', expectedRevision: 1, actualRevision: 2 },
      });
      await expect(fixture.identity.getWorkspace(tenantId, workspaceId)).resolves.toMatchObject({
        revision: 2,
      });
      const current = await fixture.identity.getWorkspace(tenantId, workspaceId);
      expect(['First winner', 'Second winner']).toContain(current?.name);
    } finally {
      await fixture.close();
    }
  });

  it('rejects cross-tenant writes and scoped reads through repositories and constraints', async () => {
    const fixture = await createFixture();
    try {
      await appendDomainEvent(fixture.db, event());
      await fixture.outbox.enqueue(message(), timestamp);

      await expect(fixture.identity.getWorkspace(tenantId, otherWorkspaceId)).resolves.toBeNull();
      await expect(
        fixture.outbox.getEvent(otherTenantId, 'evt_00000001' as GaudiId),
      ).resolves.toBeNull();
      await expect(
        fixture.outbox.getOutboxMessage(otherTenantId, 'out_00000001' as GaudiId),
      ).resolves.toBeNull();
      await expect(fixture.outbox.listEvents(otherTenantId, otherWorkspaceId)).resolves.toEqual([]);

      await expect(
        fixture.db
          .insertInto('command_receipts')
          .values({
            id: 'cmd_00000002',
            tenant_id: tenantId,
            workspace_id: otherWorkspaceId,
            idempotency_key: 'cross-tenant',
            command_type: 'RecordWorkspace',
            payload_hash: 'hash',
            result_json: '{}',
            status: 'committed',
            created_at: timestamp,
          })
          .execute(),
      ).rejects.toThrow(/FOREIGN KEY constraint failed/);
      await expect(
        appendDomainEvent(
          fixture.db,
          event({ eventId: 'evt_00000002', workspaceId: otherWorkspaceId }),
        ),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      await expect(
        fixture.approvals.createPending(tenantId, {
          id: 'apr_00000003' as GaudiId,
          workspaceId: otherWorkspaceId,
          targetType: 'mission-proposal',
          targetId: 'mis_00000003' as GaudiId,
          targetRevision: 1,
          approverActorId: actorId,
          expiresAt: null,
          evidenceArtifactId: null,
          createdAt: timestamp,
        }),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      await expect(
        fixture.delegation.createGrant(tenantId, {
          id: 'dlg_00000002' as GaudiId,
          workspaceId,
          grantorActorId: actorId,
          granteeActorId: otherTenantActorId,
          actionScope: 'workspace.rename',
          objectScope: workspaceId,
          riskLimit: 1,
          expiresAt: null,
          revokedAt: null,
        }),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      await expect(durableCounts(fixture.db)).resolves.toMatchObject({
        receipts: 0,
        events: 1,
        outbox: 1,
      });
    } finally {
      await fixture.close();
    }
  });

  it('preserves immutable event and dead-letter history after terminal failure', async () => {
    const fixture = await createFixture();
    try {
      await appendDomainEvent(fixture.db, event());
      await enqueueOutboxMessage(fixture.db, message(), timestamp);
      await fixture.outbox.leaseNext('worker-a', timestamp, 1_000);
      const dead = await fixture.outbox.recordFailure(
        'out_00000001' as GaudiId,
        'worker-a',
        timestamp,
        'terminal adversarial failure',
        { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
      );
      expect(dead.status).toBe('dead_letter');
      expect(dead.deadLetter?.finalError).toBe('terminal adversarial failure');

      await expect(
        fixture.db
          .updateTable('domain_events')
          .set({ event_type: 'Tampered' })
          .where('id', '=', 'evt_00000001')
          .execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db.deleteFrom('domain_events').where('id', '=', 'evt_00000001').execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db
          .updateTable('dead_letters')
          .set({ final_error: 'Tampered' })
          .where('id', '=', 'dlq_00000001')
          .execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db.deleteFrom('dead_letters').where('id', '=', 'dlq_00000001').execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db
          .updateTable('outbox_messages')
          .set({ topic: 'tampered.topic' })
          .where('id', '=', 'out_00000001')
          .execute(),
      ).rejects.toThrow(/immutable/);
    } finally {
      await fixture.close();
    }
  });
});
