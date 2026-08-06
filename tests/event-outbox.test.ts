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
import { OutboxWorker } from '@gaudi/kernel';
import {
  SqliteCommandTransactionManager,
  SqliteEventOutboxRepository,
  appendDomainEvent,
  createSqliteConnection,
  enqueueOutboxMessage,
  loadSqliteMigrations,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
} from '@gaudi/persistence-sqlite';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const tenantId = 'ten_00000001' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const actorId = 'act_00000001' as ActorId;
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
    causationId: 'evt_00000002',
    payload: { revision: 1 },
    ...overrides,
  } as EventEnvelope<unknown>;
}

function message(
  overrides: Partial<{
    id: GaudiId;
    eventId: GaudiId;
    payload: unknown;
    topic: string;
    dedupeKey: string;
  }> = {},
) {
  return {
    id: overrides.id ?? ('out_00000001' as GaudiId),
    tenantId,
    workspaceId,
    eventId: overrides.eventId ?? ('evt_00000001' as GaudiId),
    topic: overrides.topic ?? 'workspace.observed',
    payload: overrides.payload ?? { revision: 1 },
    dedupeKey: overrides.dedupeKey ?? 'workspace-observed-1',
  };
}

async function createFixture(): Promise<{
  close(): Promise<void>;
  db: ReturnType<typeof createSqliteConnection>['db'];
  outbox: SqliteEventOutboxRepository;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-outbox-'));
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
  return {
    close: connection.close,
    db: connection.db,
    outbox: new SqliteEventOutboxRepository(connection.db),
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('SQLite domain events and outbox', () => {
  it('rolls back event, outbox, and receipt together when a later write fails', async () => {
    const fixture = await createFixture();
    try {
      const manager = new SqliteCommandTransactionManager(fixture.db, {
        clock: { now: () => timestamp },
      });
      await expect(
        manager.run(
          async (transaction) => {
            await transaction.appendEvent(event());
            await transaction.enqueueOutbox(message({ eventId: 'evt_99999999' as GaudiId }));
            await transaction.recordReceipt({
              id: 'cmd_00000001' as CommandId,
              tenantId,
              workspaceId,
              idempotencyKey: 'rollback-1',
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
                target: null,
                committedAt: timestamp,
                data: {},
              },
              status: 'committed',
              createdAt: timestamp,
            });
          },
          { tenantId, workspaceId },
        ),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        fixture.db.selectFrom('domain_events').selectAll().execute(),
      ).resolves.toHaveLength(0);
      await expect(
        fixture.db.selectFrom('outbox_messages').selectAll().execute(),
      ).resolves.toHaveLength(0);
      await expect(
        fixture.db.selectFrom('command_receipts').selectAll().execute(),
      ).resolves.toHaveLength(0);
    } finally {
      await fixture.close();
    }
  });

  it('persists an event and deduplicates an identical scoped outbox enqueue', async () => {
    const fixture = await createFixture();
    try {
      const manager = new SqliteCommandTransactionManager(fixture.db, {
        clock: { now: () => timestamp },
      });
      await manager.run(
        async (transaction) => {
          await transaction.appendEvent(event());
          await transaction.enqueueOutbox(message());
          await transaction.enqueueOutbox(message({ id: 'out_00000002' as GaudiId }));
        },
        { tenantId, workspaceId },
      );
      expect(await fixture.db.selectFrom('domain_events').selectAll().execute()).toHaveLength(1);
      expect(await fixture.db.selectFrom('outbox_messages').selectAll().execute()).toHaveLength(1);
      await expect(
        enqueueOutboxMessage(fixture.db, message({ payload: { revision: 2 } }), timestamp, {
          tenantId,
          workspaceId,
        }),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });
    } finally {
      await fixture.close();
    }
  });

  it('recovers expired leases and rejects a different owner before expiry', async () => {
    const fixture = await createFixture();
    try {
      await appendDomainEvent(fixture.db, event());
      await fixture.outbox.enqueue(message(), timestamp);
      const first = await fixture.outbox.leaseNext('worker-a', timestamp, 1_000);
      expect(first).toMatchObject({ status: 'leased', attempts: 1, leaseOwner: 'worker-a' });
      await expect(fixture.outbox.leaseNext('worker-b', timeAfter(500), 1_000)).resolves.toBeNull();
      await expect(
        fixture.outbox.heartbeat('out_00000001' as GaudiId, 'worker-b', timeAfter(500), 1_000),
      ).rejects.toMatchObject({ code: 'ILLEGAL_TRANSITION' });
      await expect(
        fixture.outbox.heartbeat('out_00000001' as GaudiId, 'worker-a', timeAfter(500), 1_000),
      ).resolves.toMatchObject({ leaseExpiresAt: timeAfter(1_500) });
      await expect(
        fixture.outbox.leaseNext('worker-b', timeAfter(1_001), 1_000),
      ).resolves.toBeNull();
      const recovered = await fixture.outbox.leaseNext('worker-b', timeAfter(1_501), 1_000);
      expect(recovered).toMatchObject({
        status: 'leased',
        attempts: 2,
        leaseOwner: 'worker-b',
      });
    } finally {
      await fixture.close();
    }
  });

  it('delivers a message once and applies deterministic retry/dead-letter behavior', async () => {
    const fixture = await createFixture();
    try {
      await appendDomainEvent(fixture.db, event());
      await fixture.outbox.enqueue(message(), timestamp);
      let now = timestamp;
      const worker = new OutboxWorker(fixture.outbox, {
        owner: 'worker-a',
        clock: { now: () => now },
        leaseDurationMs: 1_000,
        retryPolicy: { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 1_000 },
      });
      let calls = 0;
      const first = await worker.deliverNext(async () => {
        calls += 1;
        throw new Error('poison');
      });
      expect(first).toMatchObject({ status: 'retry_scheduled' });
      expect(
        (await fixture.outbox.getOutboxMessage(tenantId, 'out_00000001' as GaudiId))?.availableAt,
      ).toBe(timeAfter(100));
      now = timeAfter(99);
      await expect(worker.deliverNext(() => undefined)).resolves.toBeNull();
      now = timeAfter(100);
      const dead = await worker.deliverNext(async () => {
        calls += 1;
        throw new Error('poison-final');
      });
      expect(dead?.status).toBe('dead_letter');
      expect(calls).toBe(2);
      if (dead?.status !== 'dead_letter' || !dead.deadLetter)
        throw new Error('dead letter missing');
      expect(dead.deadLetter).toMatchObject({
        outboxMessageId: 'out_00000001',
        finalError: 'poison-final',
        createdAt: timeAfter(100),
      });
      expect(dead.deadLetter.message.event).toMatchObject({
        correlationId: 'cor_00000001',
        causationId: 'evt_00000002',
      });
      await expect(worker.deliverNext(() => undefined)).resolves.toBeNull();
    } finally {
      await fixture.close();
    }
  });

  it('does not invoke a consumer again after the message is marked delivered', async () => {
    const fixture = await createFixture();
    try {
      await appendDomainEvent(fixture.db, event());
      await fixture.outbox.enqueue(message(), timestamp);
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

  it('fails closed on a command scope mismatch before writing an event or outbox row', async () => {
    const fixture = await createFixture();
    try {
      const manager = new SqliteCommandTransactionManager(fixture.db, {
        clock: { now: () => timestamp },
      });
      await expect(
        manager.run(
          async (transaction) => {
            await transaction.appendEvent(event({ tenantId: 'ten_99999999' as TenantId }));
          },
          { tenantId, workspaceId },
        ),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      expect(await fixture.db.selectFrom('domain_events').selectAll().execute()).toHaveLength(0);
      expect(await fixture.db.selectFrom('outbox_messages').selectAll().execute()).toHaveLength(0);
    } finally {
      await fixture.close();
    }
  });

  it('does not allow event or dead-letter history to be mutated', async () => {
    const fixture = await createFixture();
    try {
      await appendDomainEvent(fixture.db, event());
      await fixture.outbox.enqueue(message(), timestamp);
      await fixture.outbox.leaseNext('worker-a', timestamp, 1_000);
      const dead = await fixture.outbox.recordFailure(
        'out_00000001' as GaudiId,
        'worker-a',
        timestamp,
        'poison',
        { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
      );
      if (!dead.deadLetter) throw new Error('dead letter missing');
      await expect(
        fixture.db
          .updateTable('domain_events')
          .set({ event_type: 'Tampered' })
          .where('id', '=', 'evt_00000001')
          .execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.db.deleteFrom('dead_letters').where('id', '=', dead.deadLetter.id).execute(),
      ).rejects.toThrow(/immutable/);
    } finally {
      await fixture.close();
    }
  });
});
