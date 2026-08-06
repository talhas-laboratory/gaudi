import {
  CommandEnvelopeSchema,
  checkSchema,
  hashCanonicalJson,
  type ActorId,
  type CommandId,
  type CommandEnvelope,
  type CorrelationId,
  type ErrorCode,
  type EventEnvelope,
  type GaudiId,
  type IdempotencyKey,
  type TSchema,
  type TenantId,
  type UtcTimestamp,
  type WorkspaceId,
} from '@gaudi/contracts';
import type { OutboxMessageDraft } from './outbox.js';

export type { OutboxMessageDraft } from './outbox.js';

export const COMMAND_MIDDLEWARE_ORDER = [
  'parse',
  'authenticate',
  'validate scope',
  'authorize',
  'idempotency lookup',
  'expected revision',
  'transaction',
  'handler',
  'events/outbox',
  'result',
] as const;

export type CommandMiddlewareStage = (typeof COMMAND_MIDDLEWARE_ORDER)[number];

export interface AuthenticatedPrincipal {
  readonly actorId: ActorId;
  readonly tenantId: TenantId;
  readonly authenticatedAt: UtcTimestamp;
}

export type AuthorizationDecisionKind = 'ALLOW' | 'DENY' | 'REQUIRE_APPROVAL';

export interface AuthorizationDecision {
  readonly decision: AuthorizationDecisionKind;
  readonly ruleIds: readonly string[];
  readonly reasons: readonly string[];
  readonly evaluatorVersion: string;
  readonly policySnapshotId: GaudiId | null;
}

export interface CommandTarget {
  readonly aggregateType: string;
  readonly aggregateId: GaudiId;
  readonly revision: number;
}

export interface CommandExecutionResult<TResult> {
  readonly status: 'committed';
  readonly commandId: CommandId;
  readonly commandType: string;
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly actorId: ActorId;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
  /**
   * The immutable policy snapshot used by authorization, when one was bound.
   * Optional keeps receipts written before TASK-M1-011 readable; new command
   * results always write the field, including an explicit null.
   */
  readonly policySnapshotId?: GaudiId | null;
  readonly target: CommandTarget | null;
  readonly committedAt: UtcTimestamp;
  readonly data: TResult;
}

export interface CommandReceipt {
  readonly id: CommandId;
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly idempotencyKey: IdempotencyKey;
  readonly commandType: string;
  readonly payloadHash: string;
  readonly result: CommandExecutionResult<unknown>;
  readonly status: 'committed';
  readonly createdAt: UtcTimestamp;
}

export interface CommandScope {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly idempotencyKey: IdempotencyKey;
}

export type CommandTransactionScope = Pick<CommandScope, 'tenantId' | 'workspaceId'>;

export interface CommandAuthenticator {
  authenticate(command: CommandEnvelope<unknown>): Promise<AuthenticatedPrincipal>;
}

export interface CommandScopeValidator {
  validate(command: CommandEnvelope<unknown>, principal: AuthenticatedPrincipal): Promise<void>;
}

export interface CommandAuthorizer {
  authorize(
    command: CommandEnvelope<unknown>,
    principal: AuthenticatedPrincipal,
  ): Promise<AuthorizationDecision>;
}

export interface CommandRevisionChecker {
  check(command: CommandEnvelope<unknown>, principal: AuthenticatedPrincipal): Promise<void>;
}

export interface CommandReceiptReader {
  find(scope: CommandScope): Promise<CommandReceipt | null>;
}

export interface CommandTransaction {
  recordReceipt(receipt: CommandReceipt): Promise<void>;
  appendEvent(event: EventEnvelope<unknown>): Promise<void>;
  enqueueOutbox(message: OutboxMessageDraft): Promise<void>;
}

export interface CommandTransactionManager {
  run<TResult>(
    work: (transaction: CommandTransaction) => Promise<TResult>,
    scope?: CommandTransactionScope,
  ): Promise<TResult>;
}

export interface CommandClock {
  now(): UtcTimestamp;
}

export interface CommandHandlerResult<TResult> {
  readonly data: TResult;
  readonly target?: CommandTarget | null;
  readonly events?: readonly EventEnvelope<unknown>[];
  readonly outbox?: readonly OutboxMessageDraft[];
}

export interface CommandHandlerContext<TPayload> {
  readonly command: CommandEnvelope<TPayload>;
  readonly principal: AuthenticatedPrincipal;
}

export type CommandHandler<TPayload, TResult> = (
  context: CommandHandlerContext<TPayload>,
) => Promise<CommandHandlerResult<TResult>>;

export interface CommandDefinition<TPayload, TResult> {
  readonly commandType: string;
  readonly payloadSchema: TSchema;
  readonly handle: CommandHandler<TPayload, TResult>;
}

type UntypedCommandDefinition = CommandDefinition<unknown, unknown>;

export class CommandRegistry {
  readonly #definitions = new Map<string, UntypedCommandDefinition>();

  register<TPayload, TResult>(definition: CommandDefinition<TPayload, TResult>): this {
    if (!/^[A-Za-z][A-Za-z0-9._:-]{0,127}$/.test(definition.commandType)) {
      throw new TypeError(`Invalid command type: ${definition.commandType}`);
    }
    if (this.#definitions.has(definition.commandType)) {
      throw new TypeError(`Command type is already registered: ${definition.commandType}`);
    }
    this.#definitions.set(definition.commandType, definition as UntypedCommandDefinition);
    return this;
  }

  resolve(commandType: string): UntypedCommandDefinition | undefined {
    return this.#definitions.get(commandType);
  }
}

export class CommandBusError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly details?: Readonly<Record<string, unknown>>;

  constructor(
    code: ErrorCode,
    message: string,
    options: { readonly retryable?: boolean; readonly details?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.name = 'CommandBusError';
    this.code = code;
    this.retryable = options.retryable ?? false;
    if (options.details) this.details = options.details;
  }
}

export class CommandValidationError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION_FAILED', message, details ? { details } : undefined);
    this.name = 'CommandValidationError';
  }
}

export class IdempotencyConflictError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('IDEMPOTENCY_CONFLICT', message, details ? { details } : undefined);
    this.name = 'IdempotencyConflictError';
  }
}

export interface CommandBusOptions {
  readonly registry: CommandRegistry;
  readonly authenticator: CommandAuthenticator;
  readonly scopeValidator: CommandScopeValidator;
  readonly authorizer: CommandAuthorizer;
  readonly receiptReader: CommandReceiptReader;
  readonly revisionChecker: CommandRevisionChecker;
  readonly transactionManager: CommandTransactionManager;
  readonly clock: CommandClock;
  readonly observeStage?: (stage: CommandMiddlewareStage) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function commandPayloadHash(command: CommandEnvelope<unknown>): string {
  return hashCanonicalJson({ commandType: command.commandType, payload: command.payload });
}

export class CommandBus {
  readonly #options: CommandBusOptions;

  constructor(options: CommandBusOptions) {
    this.#options = options;
  }

  async execute<TResult>(rawCommand: unknown): Promise<CommandExecutionResult<TResult>> {
    const command = this.#parse(rawCommand);
    this.#observe('authenticate');
    const principal = await this.#options.authenticator.authenticate(command);

    this.#observe('validate scope');
    if (principal.actorId !== command.actorId || principal.tenantId !== command.tenantId) {
      throw new CommandBusError(
        'TENANT_SCOPE_VIOLATION',
        'Authenticated principal does not match command scope',
      );
    }
    await this.#options.scopeValidator.validate(command, principal);

    this.#observe('authorize');
    const authorization = await this.#options.authorizer.authorize(command, principal);
    if (authorization.decision === 'DENY') {
      throw new CommandBusError('UNAUTHORIZED', 'Command authorization was denied', {
        details: { ruleIds: authorization.ruleIds, reasons: authorization.reasons },
      });
    }
    if (authorization.decision === 'REQUIRE_APPROVAL') {
      throw new CommandBusError('APPROVAL_REQUIRED', 'Command requires an approval', {
        details: { ruleIds: authorization.ruleIds, reasons: authorization.reasons },
      });
    }

    this.#observe('idempotency lookup');
    const payloadHash = commandPayloadHash(command);
    const existing = await this.#options.receiptReader.find({
      tenantId: command.tenantId,
      workspaceId: command.workspaceId,
      idempotencyKey: command.idempotencyKey,
    });
    if (existing) {
      if (existing.commandType !== command.commandType || existing.payloadHash !== payloadHash) {
        throw new IdempotencyConflictError('Idempotency key was already used for another payload', {
          idempotencyKey: command.idempotencyKey,
        });
      }
      return existing.result as CommandExecutionResult<TResult>;
    }

    this.#observe('expected revision');
    await this.#options.revisionChecker.check(command, principal);

    this.#observe('transaction');
    return this.#options.transactionManager.run(
      async (transaction) => {
        this.#observe('handler');
        const definition = this.#options.registry.resolve(command.commandType);
        if (!definition) {
          throw new CommandValidationError(`Unknown command type: ${command.commandType}`);
        }
        const handled = await definition.handle({ command, principal });

        this.#observe('events/outbox');
        for (const event of handled.events ?? []) await transaction.appendEvent(event);
        for (const message of handled.outbox ?? []) await transaction.enqueueOutbox(message);

        this.#observe('result');
        const result: CommandExecutionResult<unknown> = {
          status: 'committed',
          commandId: command.commandId,
          commandType: command.commandType,
          tenantId: command.tenantId,
          workspaceId: command.workspaceId,
          actorId: command.actorId,
          correlationId: command.correlationId,
          causationId: command.causationId ?? null,
          policySnapshotId: authorization.policySnapshotId,
          target: handled.target ?? null,
          committedAt: this.#options.clock.now(),
          data: handled.data,
        };
        await transaction.recordReceipt({
          id: command.commandId,
          tenantId: command.tenantId,
          workspaceId: command.workspaceId,
          idempotencyKey: command.idempotencyKey,
          commandType: command.commandType,
          payloadHash,
          result,
          status: 'committed',
          createdAt: result.committedAt,
        });
        return result as CommandExecutionResult<TResult>;
      },
      {
        tenantId: command.tenantId,
        workspaceId: command.workspaceId,
      },
    );
  }

  #parse(rawCommand: unknown): CommandEnvelope<unknown> {
    this.#observe('parse');
    if (!isRecord(rawCommand) || typeof rawCommand.commandType !== 'string') {
      throw new CommandValidationError('Command must be an object with a commandType');
    }
    const definition = this.#options.registry.resolve(rawCommand.commandType);
    if (!definition) {
      throw new CommandValidationError(`Unknown command type: ${rawCommand.commandType}`);
    }
    const schema = CommandEnvelopeSchema(definition.payloadSchema);
    if (!checkSchema(schema, rawCommand)) {
      throw new CommandValidationError(
        `Command failed schema validation: ${rawCommand.commandType}`,
      );
    }
    return rawCommand as CommandEnvelope<unknown>;
  }

  #observe(stage: CommandMiddlewareStage): void {
    this.#options.observeStage?.(stage);
  }
}
