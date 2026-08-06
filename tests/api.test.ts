import { describe, expect, it } from 'vitest';
import type {
  ActorId,
  CommandEnvelope,
  CommandId,
  CommandExecutionResult,
  CommandReceipt,
  EventEnvelope,
  TenantId,
  UtcTimestamp,
  WorkspaceId,
} from '@gaudi/contracts';
import {
  CommandBusError,
  type AuditReconstruction,
  type KernelApplication,
  type KernelQueryScope,
  type WorkspaceRecord,
} from '@gaudi/kernel';
import { buildApi, type CorrelationIdGenerator } from '../apps/api/src/index.js';

const tenantId = 'ten_00000001' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const actorId = 'act_00000001' as ActorId;
const commandId = 'cmd_00000001' as CommandId;
const correlationId = 'cor_00000001';
const at = '2026-08-05T12:00:00.000Z' as UtcTimestamp;

const command: CommandEnvelope<unknown> = {
  commandId,
  commandType: 'CreateWorkspace',
  idempotencyKey: 'create-workspace-1',
  tenantId,
  workspaceId,
  actorId,
  correlationId,
  issuedAt: at,
  payload: { name: 'Workspace' },
};

const workspace: WorkspaceRecord = {
  id: workspaceId,
  tenantId,
  name: 'Workspace',
  status: 'active',
  revision: 1,
  createdAt: at,
  updatedAt: at,
};

class FixedCorrelationIds implements CorrelationIdGenerator {
  next(): typeof correlationId {
    return correlationId;
  }
}

class FakeApplication implements KernelApplication {
  readonly commands: CommandEnvelope<unknown>[] = [];
  readonly scopes: KernelQueryScope[] = [];
  workspace: WorkspaceRecord | null = workspace;
  receipt: CommandReceipt | null = null;
  events: readonly EventEnvelope<unknown>[] = [];
  audit: AuditReconstruction = {
    scope: { tenantId, workspaceId },
    aggregate: { aggregateType: 'mission', aggregateId: 'mis_00000001' },
    commandReceipts: [],
    revisions: [],
    events: [],
    policySnapshots: [],
    approvals: [],
    causationChain: [],
    findings: [],
  };
  error: CommandBusError | null = null;

  async execute<TResult>(
    received: CommandEnvelope<unknown>,
  ): Promise<CommandExecutionResult<TResult>> {
    this.commands.push(received);
    if (this.error) throw this.error;
    return {
      status: 'committed',
      commandId: received.commandId,
      commandType: received.commandType,
      tenantId: received.tenantId,
      workspaceId: received.workspaceId,
      actorId: received.actorId,
      correlationId: received.correlationId,
      causationId: null,
      target: null,
      committedAt: at,
      data: { ok: true } as TResult,
    };
  }

  async getWorkspace(scope: KernelQueryScope): Promise<WorkspaceRecord | null> {
    this.scopes.push(scope);
    return this.workspace;
  }

  async getCommandReceipt(scope: KernelQueryScope): Promise<CommandReceipt | null> {
    this.scopes.push(scope);
    return this.receipt;
  }

  async listEvents(scope: KernelQueryScope): Promise<readonly EventEnvelope<unknown>[]> {
    this.scopes.push(scope);
    return this.events;
  }

  async reconstructAudit(scope: KernelQueryScope): Promise<AuditReconstruction> {
    this.scopes.push(scope);
    return this.audit;
  }
}

describe('M1 API surface', () => {
  it('dispatches validated command envelopes and enforces route command aliases', async () => {
    const application = new FakeApplication();
    const app = await buildApi({ application, correlationIds: new FixedCorrelationIds() });
    try {
      const valid = await app.inject({
        method: 'POST',
        url: '/v1/workspaces/wsp_00000001',
        payload: command,
      });
      expect(valid.statusCode).toBe(200);
      expect(valid.json()).toMatchObject({ commandId, commandType: 'CreateWorkspace' });
      expect(application.commands).toHaveLength(1);

      const wrong = await app.inject({
        method: 'POST',
        url: '/v1/workspaces/wsp_00000001',
        payload: { ...command, commandType: 'CreateTenant' },
      });
      expect(wrong.statusCode).toBe(400);
      expect(wrong.json()).toMatchObject({ code: 'VALIDATION_FAILED', correlationId });
      expect(application.commands).toHaveLength(1);
    } finally {
      await app.close();
    }
  });

  it('rejects unknown or malformed fields before the application port is called', async () => {
    const application = new FakeApplication();
    const app = await buildApi({ application, correlationIds: new FixedCorrelationIds() });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/commands',
        payload: { ...command, unexpected: true },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: 'VALIDATION_FAILED', correlationId });
      expect(application.commands).toHaveLength(0);

      const malformed = await app.inject({
        method: 'POST',
        url: '/v1/commands',
        payload: { ...command, commandId: 'not-a-command-id' },
      });
      expect(malformed.statusCode).toBe(400);
      expect(malformed.json()).toMatchObject({ code: 'VALIDATION_FAILED', correlationId });
      expect(application.commands).toHaveLength(0);
    } finally {
      await app.close();
    }
  });

  it('rejects a command whose workspace differs from the versioned route scope', async () => {
    const application = new FakeApplication();
    const app = await buildApi({ application, correlationIds: new FixedCorrelationIds() });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/workspaces/wsp_00000002',
        payload: command,
      });
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({
        code: 'TENANT_SCOPE_VIOLATION',
        correlationId,
        details: {
          routeWorkspaceId: 'wsp_00000002',
          commandWorkspaceId: workspaceId,
        },
      });
      expect(application.commands).toHaveLength(0);
    } finally {
      await app.close();
    }
  });

  it('maps typed application failures and keeps stack traces out of the response', async () => {
    const application = new FakeApplication();
    application.error = new CommandBusError('UNAUTHORIZED', 'No permission', {
      details: { ruleIds: ['role.denied'] },
    });
    const app = await buildApi({ application, correlationIds: new FixedCorrelationIds() });
    try {
      const response = await app.inject({ method: 'POST', url: '/v1/commands', payload: command });
      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'No permission',
        correlationId,
        details: { ruleIds: ['role.denied'] },
      });
      expect(response.body).not.toContain('stack');
    } finally {
      await app.close();
    }
  });

  it('keeps query scope explicit and queries do not dispatch commands', async () => {
    const application = new FakeApplication();
    const app = await buildApi({ application, correlationIds: new FixedCorrelationIds() });
    try {
      const workspaceResponse = await app.inject({
        method: 'GET',
        url: '/v1/workspaces/wsp_00000001?tenantId=ten_00000001',
      });
      expect(workspaceResponse.statusCode).toBe(200);
      expect(workspaceResponse.json()).toMatchObject({ id: workspaceId, tenantId });
      const eventsResponse = await app.inject({
        method: 'GET',
        url: '/v1/events?tenantId=ten_00000001&workspaceId=wsp_00000001',
      });
      expect(eventsResponse.statusCode).toBe(200);
      expect(application.commands).toHaveLength(0);
      expect(application.scopes).toEqual([
        { tenantId, workspaceId },
        { tenantId, workspaceId },
      ]);

      const auditResponse = await app.inject({
        method: 'GET',
        url: '/v1/workspaces/wsp_00000001/audit/mission/mis_00000001?tenantId=ten_00000001',
      });
      expect(auditResponse.statusCode).toBe(200);
      expect(auditResponse.json()).toMatchObject({
        aggregate: { aggregateType: 'mission', aggregateId: 'mis_00000001' },
      });
      expect(application.commands).toHaveLength(0);
      expect(application.scopes).toHaveLength(3);
    } finally {
      await app.close();
    }
  });

  it('generates an OpenAPI document containing the M1 route families', async () => {
    const app = await buildApi({ application: new FakeApplication() });
    await app.ready();
    const document = app.swagger() as { paths: Record<string, unknown> };
    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining([
        '/v1/commands',
        '/v1/tenants',
        '/v1/workspaces/{workspaceId}',
        '/v1/workspaces/{workspaceId}/grants',
        '/v1/workspaces/{workspaceId}/approvals',
        '/v1/commands/{commandId}',
        '/v1/events',
        '/v1/workspaces/{workspaceId}/audit/{aggregateType}/{aggregateId}',
      ]),
    );
    await app.close();
  });
});
