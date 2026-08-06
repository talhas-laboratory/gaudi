import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Type } from '@sinclair/typebox';
import { afterEach, describe, expect, it } from 'vitest';

import {
  CommandBus,
  CommandRegistry,
  COMMAND_MIDDLEWARE_ORDER,
  type AuthorizationDecision,
} from '@gaudi/kernel';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteCommandReceiptStore,
  SqliteCommandTransactionManager,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
} from '@gaudi/persistence-sqlite';
import type {
  ActorId,
  CommandId,
  CorrelationId,
  EventEnvelope,
  TenantId,
  UtcTimestamp,
  WorkspaceId,
} from '@gaudi/contracts';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const tenantId = 'ten_00000001' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const actorId = 'act_00000001' as ActorId;
const timestamp = '2026-08-05T00:00:00.000Z' as UtcTimestamp;

type PingPayload = { action: 'ping'; value: number };
type PingResult = { accepted: boolean; value: number };

async function createCommandFixture(): Promise<{
  close(): Promise<void>;
  bus(options?: {
    readonly allow?: boolean;
    readonly withEvent?: boolean;
    readonly policySnapshotId?: string | null;
  }): CommandBus;
  receipts: SqliteCommandReceiptStore;
  db: ReturnType<typeof createSqliteConnection>['db'];
  handlerCalls(): number;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-command-'));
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

  const receipts = new SqliteCommandReceiptStore(connection.db);
  let handlerCalls = 0;
  return {
    close: connection.close,
    receipts,
    db: connection.db,
    handlerCalls: () => handlerCalls,
    bus({ allow = true, withEvent = false, policySnapshotId = null } = {}): CommandBus {
      const registry = new CommandRegistry().register<PingPayload, PingResult>({
        commandType: 'Ping',
        payloadSchema: Type.Object(
          {
            action: Type.Literal('ping'),
            value: Type.Integer(),
          },
          { additionalProperties: false },
        ),
        handle: async ({ command }) => {
          handlerCalls += 1;
          const event = {
            eventId: 'evt_00000001',
            eventType: 'PingRecorded',
            schemaVersion: 1,
            tenantId,
            workspaceId,
            aggregateType: 'ping',
            aggregateId: 'rec_00000001',
            aggregateRevision: 1,
            occurredAt: timestamp,
            actorId,
            correlationId: command.correlationId,
            causationId: null,
            payload: { value: command.payload.value },
          } as EventEnvelope<unknown>;
          return {
            data: { accepted: true, value: command.payload.value },
            events: withEvent ? [event] : [],
          };
        },
      });
      const authorization: AuthorizationDecision = {
        decision: allow ? 'ALLOW' : 'DENY',
        ruleIds: ['rule-test'],
        reasons: [allow ? 'test allow' : 'test deny'],
        evaluatorVersion: 'test-1',
        policySnapshotId,
      };
      return new CommandBus({
        registry,
        authenticator: {
          authenticate: async () => ({ actorId, tenantId, authenticatedAt: timestamp }),
        },
        scopeValidator: { validate: async () => undefined },
        authorizer: { authorize: async () => authorization },
        receiptReader: receipts,
        revisionChecker: { check: async () => undefined },
        transactionManager: new SqliteCommandTransactionManager(connection.db),
        clock: { now: () => timestamp },
        observeStage: (stage) => {
          if (stage === 'result') expect(handlerCalls).toBeGreaterThan(0);
        },
      });
    },
  };
}

function command(
  overrides: Partial<{ commandId: CommandId; value: number; idempotencyKey: string }> = {},
) {
  return {
    commandId: overrides.commandId ?? ('cmd_00000001' as CommandId),
    commandType: 'Ping',
    idempotencyKey: overrides.idempotencyKey ?? 'ping-1',
    tenantId,
    workspaceId,
    actorId,
    correlationId: 'cor_00000001' as CorrelationId,
    issuedAt: timestamp,
    payload: { action: 'ping' as const, value: overrides.value ?? 7 },
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('command bus', () => {
  it('runs the fixed middleware order and returns a typed committed result', async () => {
    const fixture = await createCommandFixture();
    const stages: string[] = [];
    try {
      const registry = new CommandRegistry().register<PingPayload, PingResult>({
        commandType: 'Ping',
        payloadSchema: Type.Object(
          { action: Type.Literal('ping'), value: Type.Integer() },
          { additionalProperties: false },
        ),
        handle: async ({ command }) => ({
          data: { accepted: true, value: command.payload.value },
        }),
      });
      const bus = new CommandBus({
        registry,
        authenticator: {
          authenticate: async () => ({ actorId, tenantId, authenticatedAt: timestamp }),
        },
        scopeValidator: { validate: async () => undefined },
        authorizer: {
          authorize: async () => ({
            decision: 'ALLOW',
            ruleIds: [],
            reasons: [],
            evaluatorVersion: 'test-1',
            policySnapshotId: null,
          }),
        },
        receiptReader: fixture.receipts,
        revisionChecker: { check: async () => undefined },
        transactionManager: new SqliteCommandTransactionManager(fixture.db),
        clock: { now: () => timestamp },
        observeStage: (stage) => stages.push(stage),
      });
      await expect(bus.execute<PingResult>(command())).resolves.toMatchObject({
        status: 'committed',
        data: { accepted: true, value: 7 },
      });
      expect(stages).toEqual([...COMMAND_MIDDLEWARE_ORDER]);
    } finally {
      await fixture.close();
    }
  });

  it('validates before authentication and rejects duplicate registry entries', async () => {
    const fixture = await createCommandFixture();
    try {
      const registry = new CommandRegistry();
      registry.register<PingPayload, PingResult>({
        commandType: 'Ping',
        payloadSchema: Type.Object({ action: Type.Literal('ping'), value: Type.Integer() }),
        handle: async () => ({ data: { accepted: true, value: 1 } }),
      });
      expect(() =>
        registry.register<PingPayload, PingResult>({
          commandType: 'Ping',
          payloadSchema: Type.Object({ action: Type.Literal('ping'), value: Type.Integer() }),
          handle: async () => ({ data: { accepted: true, value: 1 } }),
        }),
      ).toThrow(/already registered/);
      const stages: string[] = [];
      const bus = new CommandBus({
        registry,
        authenticator: {
          authenticate: async () => {
            throw new Error('authentication should not run');
          },
        },
        scopeValidator: { validate: async () => undefined },
        authorizer: {
          authorize: async () => ({
            decision: 'ALLOW',
            ruleIds: [],
            reasons: [],
            evaluatorVersion: 'test-1',
            policySnapshotId: null,
          }),
        },
        receiptReader: fixture.receipts,
        revisionChecker: { check: async () => undefined },
        transactionManager: new SqliteCommandTransactionManager(fixture.db),
        clock: { now: () => timestamp },
        observeStage: (stage) => stages.push(stage),
      });
      await expect(
        bus.execute({ ...command(), payload: { action: 'wrong' } }),
      ).rejects.toMatchObject({
        code: 'VALIDATION_FAILED',
      });
      expect(stages).toEqual(['parse']);
    } finally {
      await fixture.close();
    }
  });

  it('replays an identical scoped idempotency key and rejects a changed payload', async () => {
    const fixture = await createCommandFixture();
    try {
      const bus = fixture.bus();
      const first = await bus.execute<PingResult>(command());
      const replayCommand = command({ commandId: 'cmd_00000002' as CommandId });
      const replay = await bus.execute<PingResult>({
        ...replayCommand,
        payload: { value: 7, action: 'ping' },
      });
      expect(replay).toEqual(first);
      expect(fixture.handlerCalls()).toBe(1);
      await expect(bus.execute<PingResult>(command({ value: 8 }))).rejects.toMatchObject({
        code: 'IDEMPOTENCY_CONFLICT',
      });
      await expect(
        fixture.receipts.find({ tenantId, workspaceId, idempotencyKey: 'ping-1' }),
      ).resolves.toMatchObject({ commandType: 'Ping', status: 'committed' });
    } finally {
      await fixture.close();
    }
  });

  it('fails closed for denied authorization and does not create a receipt', async () => {
    const fixture = await createCommandFixture();
    try {
      await expect(fixture.bus({ allow: false }).execute(command())).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      await expect(
        fixture.receipts.find({ tenantId, workspaceId, idempotencyKey: 'ping-1' }),
      ).resolves.toBeNull();
    } finally {
      await fixture.close();
    }
  });

  it('persists a domain event atomically with its command receipt', async () => {
    const fixture = await createCommandFixture();
    try {
      await expect(fixture.bus({ withEvent: true }).execute(command())).resolves.toMatchObject({
        status: 'committed',
      });
      await expect(
        fixture.receipts.find({ tenantId, workspaceId, idempotencyKey: 'ping-1' }),
      ).resolves.toMatchObject({ status: 'committed' });
      await expect(
        fixture.db
          .selectFrom('domain_events')
          .selectAll()
          .where('tenant_id', '=', tenantId)
          .where('workspace_id', '=', workspaceId)
          .execute(),
      ).resolves.toHaveLength(1);
    } finally {
      await fixture.close();
    }
  });

  it('persists the authorizer policy snapshot reference in the committed result', async () => {
    const fixture = await createCommandFixture();
    try {
      const result = await fixture.bus({ policySnapshotId: 'pol_00000001' }).execute(command());
      expect(result.policySnapshotId).toBe('pol_00000001');
      await expect(
        fixture.receipts.find({ tenantId, workspaceId, idempotencyKey: 'ping-1' }),
      ).resolves.toMatchObject({
        result: { policySnapshotId: 'pol_00000001' },
      });
    } finally {
      await fixture.close();
    }
  });

  it('rejects a receipt that attempts to cross the workspace tenant boundary', async () => {
    const fixture = await createCommandFixture();
    try {
      await expect(
        fixture.db
          .insertInto('command_receipts')
          .values({
            id: 'cmd_00000009',
            tenant_id: tenantId,
            workspace_id: 'wsp_99999999',
            idempotency_key: 'attack',
            command_type: 'Ping',
            payload_hash: 'hash',
            result_json: '{}',
            status: 'committed',
            created_at: timestamp,
          })
          .execute(),
      ).rejects.toThrow(/FOREIGN KEY constraint failed/);
    } finally {
      await fixture.close();
    }
  });
});
