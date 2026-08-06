import { describe, expect, it } from 'vitest';
import type {
  CommandEnvelope,
  CommandExecutionResult,
  CommandReceipt,
  EventEnvelope,
  TenantId,
  WorkspaceId,
} from '@gaudi/contracts';
import type {
  AuditReconstruction,
  KernelApplication,
  KernelQueryScope,
  WorkspaceRecord,
} from '@gaudi/kernel';
import { runCli } from '../apps/cli/src/main.js';

const tenantId = 'ten_00000001' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const command: CommandEnvelope<unknown> = {
  commandId: 'cmd_00000001',
  commandType: 'CreateWorkspace',
  idempotencyKey: 'create-workspace-1',
  tenantId,
  workspaceId,
  actorId: 'act_00000001',
  correlationId: 'cor_00000001',
  issuedAt: '2026-08-05T12:00:00.000Z',
  payload: { name: 'Workspace' },
};

class FakeApplication implements KernelApplication {
  readonly executed: CommandEnvelope<unknown>[] = [];
  async execute<TResult>(
    received: CommandEnvelope<unknown>,
  ): Promise<CommandExecutionResult<TResult>> {
    this.executed.push(received);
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
      committedAt: received.issuedAt,
      data: {} as TResult,
    };
  }
  async getWorkspace(_scope: KernelQueryScope): Promise<WorkspaceRecord | null> {
    return null;
  }
  async getCommandReceipt(
    _scope: KernelQueryScope,
    _commandId: string,
  ): Promise<CommandReceipt | null> {
    return null;
  }
  async listEvents(
    _scope: KernelQueryScope,
    _after?: string,
  ): Promise<readonly EventEnvelope<unknown>[]> {
    return [];
  }
  async reconstructAudit(): Promise<AuditReconstruction> {
    return {
      scope: { tenantId, workspaceId },
      aggregate: { aggregateType: 'mission', aggregateId: 'mis_00000001' },
      commandReceipts: [],
      revisions: [],
      events: [],
      policySnapshots: [],
      approvals: [],
      causationChain: [],
      findings: [],
    } as AuditReconstruction;
  }
}

describe('provider-neutral CLI', () => {
  it('dispatches JSON commands through the application port', async () => {
    const application = new FakeApplication();
    const lines: string[] = [];
    const errors: string[] = [];
    const exitCode = await runCli(['command', 'execute', '--json', JSON.stringify(command)], {
      application,
      writeLine: (line) => lines.push(line),
      writeError: (line) => errors.push(line),
    });
    expect(exitCode).toBe(0);
    expect(errors).toEqual([]);
    expect(application.executed).toEqual([command]);
    expect(JSON.parse(lines[0] ?? '{}')).toMatchObject({ commandId: command.commandId });
  });

  it('returns a deterministic typed usage error for missing arguments', async () => {
    const errors: string[] = [];
    const exitCode = await runCli(['events', 'list'], {
      application: new FakeApplication(),
      writeLine: () => undefined,
      writeError: (line) => errors.push(line),
    });
    expect(exitCode).toBe(2);
    expect(JSON.parse(errors[0] ?? '{}')).toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('queries explicit workspace scope without dispatching a command', async () => {
    const application = new FakeApplication();
    const lines: string[] = [];
    const exitCode = await runCli(
      ['workspace', 'get', '--tenant', tenantId, '--workspace', workspaceId],
      {
        application,
        writeLine: (line) => lines.push(line),
        writeError: () => undefined,
      },
    );
    expect(exitCode).toBe(0);
    expect(JSON.parse(lines[0] ?? 'null')).toBeNull();
    expect(application.executed).toHaveLength(0);
  });

  it('reconstructs audit through the scoped application port', async () => {
    const lines: string[] = [];
    const exitCode = await runCli(
      [
        'audit',
        'reconstruct',
        '--tenant',
        tenantId,
        '--workspace',
        workspaceId,
        '--type',
        'mission',
        '--id',
        'mis_00000001',
      ],
      {
        application: new FakeApplication(),
        writeLine: (line) => lines.push(line),
        writeError: () => undefined,
      },
    );
    expect(exitCode).toBe(0);
    expect(JSON.parse(lines[0] ?? '{}')).toMatchObject({
      aggregate: { aggregateType: 'mission', aggregateId: 'mis_00000001' },
    });
  });
});
