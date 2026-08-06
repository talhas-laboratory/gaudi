import type {
  ActorId,
  CommandEnvelope,
  CommandId,
  EventEnvelope,
  GaudiId,
  TenantId,
  WorkspaceId,
} from '@gaudi/contracts';

import type { CommandExecutionResult, CommandReceipt } from './command-bus.js';
import type { WorkspaceRecord } from './identity.js';
import type { AuditReconstruction } from './audit.js';

/** Explicit scope required by every kernel query surface. */
export interface KernelQueryScope {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
}

/**
 * In-process application port shared by the API and CLI.
 *
 * Transport surfaces depend on this port rather than repositories. Concrete
 * command handlers and query implementations belong to the application
 * composition root and can be replaced by tests or later adapters.
 */
export interface KernelApplication {
  execute<TResult>(command: CommandEnvelope<unknown>): Promise<CommandExecutionResult<TResult>>;
  getWorkspace(scope: KernelQueryScope): Promise<WorkspaceRecord | null>;
  getCommandReceipt(scope: KernelQueryScope, commandId: CommandId): Promise<CommandReceipt | null>;
  listEvents(
    scope: KernelQueryScope,
    afterEventId?: GaudiId,
  ): Promise<readonly EventEnvelope<unknown>[]>;
  reconstructAudit(
    scope: KernelQueryScope,
    aggregateType: string,
    aggregateId: GaudiId,
  ): Promise<AuditReconstruction>;
}

export type KernelActorId = ActorId;
