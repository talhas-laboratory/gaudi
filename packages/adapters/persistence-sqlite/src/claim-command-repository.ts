import {
  ActorIdSchema,
  checkSchema,
  CommandIdSchema,
  CorrelationIdSchema,
  GaudiIdSchema,
  hashCanonicalJson,
  IdempotencyKeySchema,
  serializeCanonicalJson,
  TenantIdSchema,
  UtcTimestampSchema,
  WorkspaceIdSchema,
  type EventEnvelope,
  type GaudiId,
  type TSchema,
  type UtcTimestamp,
} from '@gaudi/contracts';
import type { CommandExecutionResult, CommandReceipt } from '@gaudi/kernel';
import {
  ClaimCommandAuthorizationError,
  type ClaimAuthorizationDecision,
  type ClaimCommand,
  type ClaimCommandAuthorizer,
  ClaimCommandConflictError,
  ClaimCommandError,
  type ClaimCommandResult,
  ClaimCommandValidationError,
  type RegisterClaimInput,
  WorldModelNotFoundError,
  WorldModelStaleRevisionError,
  type ClaimRecord,
  type ClaimRelationRecord,
  type RegisterClaimRelationInput,
  type WorldModelId,
} from '@gaudi/workspace';
import type { Kysely, Transaction } from 'kysely';

import { SqliteCommandReceiptStore } from './command-receipts.js';
import type { SqliteDatabase } from './database.js';
import { appendDomainEvent, enqueueOutboxMessage } from './event-outbox-repository.js';
import { SqliteWorldModelRepository } from './world-model-repository.js';

type SqliteExecutor = Kysely<SqliteDatabase> | Transaction<SqliteDatabase>;

export interface ClaimCommandClock {
  now(): UtcTimestamp;
}

interface CommandOutcome {
  readonly claim: ClaimRecord;
  readonly previousClaim: ClaimRecord | null;
  readonly relations: readonly ClaimRelationRecord[];
  readonly eventType: 'ClaimProposed' | 'ClaimValidated' | 'ClaimDisputed' | 'ClaimSuperseded';
  readonly topic: string;
  readonly aggregateId: WorldModelId;
}

function requireScope(command: ClaimCommand): void {
  if (!checkSchema(TenantIdSchema, command.scope.tenantId)) {
    throw new ClaimCommandValidationError('Tenant scope is invalid');
  }
  if (!checkSchema(WorkspaceIdSchema, command.scope.workspaceId)) {
    throw new ClaimCommandValidationError('Workspace scope is invalid');
  }
}

function requireId(value: string, field: string, schema: TSchema = GaudiIdSchema): void {
  if (!checkSchema(schema, value)) throw new ClaimCommandValidationError(`${field} is invalid`);
}

function requireText(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ClaimCommandValidationError(`${field} must not be empty`);
  }
}

function requireRevision(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new ClaimCommandValidationError(`${field} must be a positive safe integer`);
  }
}

function validateDecision(decision: ClaimAuthorizationDecision): void {
  if (!['ALLOW', 'DENY', 'REQUIRE_APPROVAL'].includes(decision.decision)) {
    throw new ClaimCommandValidationError('Authorizer returned an unsupported decision');
  }
  if (!Array.isArray(decision.ruleIds) || decision.ruleIds.some((id) => typeof id !== 'string')) {
    throw new ClaimCommandValidationError('Authorizer rule IDs must be strings');
  }
  if (
    !Array.isArray(decision.reasons) ||
    decision.reasons.some((reason) => typeof reason !== 'string')
  ) {
    throw new ClaimCommandValidationError('Authorizer reasons must be strings');
  }
  requireText(decision.evaluatorVersion, 'Authorizer evaluator version');
  if (decision.policySnapshotId !== null)
    requireId(decision.policySnapshotId, 'Policy snapshot ID');
}

function validateMetadata(command: ClaimCommand): void {
  const metadata = command.metadata;
  requireId(metadata.commandId, 'Command ID', CommandIdSchema);
  if (!checkSchema(IdempotencyKeySchema, metadata.idempotencyKey)) {
    throw new ClaimCommandValidationError('Idempotency key is invalid');
  }
  requireId(metadata.actorId, 'Command actor ID', ActorIdSchema);
  if (!checkSchema(UtcTimestampSchema, metadata.issuedAt)) {
    throw new ClaimCommandValidationError('Command issuedAt must be a UTC timestamp');
  }
  requireId(metadata.correlationId, 'Command correlation ID', CorrelationIdSchema);
  if (metadata.causationId !== null) requireId(metadata.causationId, 'Command causation ID');
  requireId(metadata.eventId, 'Event ID');
  requireId(metadata.outboxMessageId, 'Outbox message ID');
}

function validateRecordMetadata(input: RegisterClaimInput, command: ClaimCommand): void {
  const metadata = command.metadata;
  if (input.createdByActorId !== metadata.actorId) {
    throw new ClaimCommandValidationError('Claim creator must match the command actor');
  }
  if (input.createdAt !== metadata.issuedAt) {
    throw new ClaimCommandValidationError('Claim creation time must match command issuedAt');
  }
  if (input.correlationId !== metadata.correlationId) {
    throw new ClaimCommandValidationError('Claim correlation ID must match the command');
  }
  if (input.causationId !== metadata.causationId) {
    throw new ClaimCommandValidationError('Claim causation ID must match the command');
  }
  for (const provenance of input.provenance ?? []) {
    if (provenance.createdByActorId !== metadata.actorId) {
      throw new ClaimCommandValidationError('Provenance creator must match the command actor');
    }
    if (provenance.createdAt !== metadata.issuedAt) {
      throw new ClaimCommandValidationError('Provenance creation time must match command issuedAt');
    }
    if (provenance.correlationId !== metadata.correlationId) {
      throw new ClaimCommandValidationError('Provenance correlation ID must match the command');
    }
    if (provenance.causationId !== metadata.causationId) {
      throw new ClaimCommandValidationError('Provenance causation ID must match the command');
    }
  }
}

function validateRelationId(id: WorldModelId, field: string, command: ClaimCommand): void {
  requireId(id, field);
  if (id === (command.metadata.commandId as unknown as string) || id === command.metadata.eventId) {
    throw new ClaimCommandValidationError(`${field} must be distinct from command/event IDs`);
  }
}

function validateClaimCommand(command: ClaimCommand): void {
  if (!command || typeof command !== 'object') {
    throw new ClaimCommandValidationError('Claim command must be an object');
  }
  if (command.commandType === undefined) {
    throw new ClaimCommandValidationError('Claim command type is required');
  }
  requireScope(command);
  validateMetadata(command);
  if (command.commandType === 'ProposeClaim') {
    validateRecordMetadata(command.claim, command);
    if (command.claim.status !== 'proposed') {
      throw new ClaimCommandValidationError('ProposeClaim requires proposed lifecycle status');
    }
    return;
  }

  requireId(command.targetClaimId, 'Target claim ID');
  requireRevision(command.expectedRevision, 'Expected claim revision');
  validateRecordMetadata(command.successor, command);
  if (command.successor.id === command.targetClaimId) {
    throw new ClaimCommandValidationError('Successor claim ID must differ from target claim ID');
  }
  if (command.commandType === 'ValidateClaim') {
    if (
      command.successor.status !== 'validated' ||
      command.successor.epistemicStatus !== 'validated'
    ) {
      throw new ClaimCommandValidationError(
        'ValidateClaim requires validated lifecycle and epistemic status',
      );
    }
    validateRelationId(command.supersedesRelationId, 'Supersedes relation ID', command);
    return;
  }
  if (command.commandType === 'DisputeClaim') {
    requireId(command.againstClaimId, 'Against claim ID');
    if (command.againstClaimId === command.targetClaimId) {
      throw new ClaimCommandValidationError('A claim cannot dispute itself');
    }
    if (
      command.successor.status !== 'disputed' ||
      command.successor.epistemicStatus !== 'disputed'
    ) {
      throw new ClaimCommandValidationError(
        'DisputeClaim requires disputed lifecycle and epistemic status',
      );
    }
    validateRelationId(command.supersedesRelationId, 'Supersedes relation ID', command);
    validateRelationId(command.disputesRelationId, 'Disputes relation ID', command);
    if (command.supersedesRelationId === command.disputesRelationId) {
      throw new ClaimCommandValidationError('Relation IDs must be distinct');
    }
    return;
  }
  if (command.successor.status === 'superseded') {
    throw new ClaimCommandValidationError('SupersedeClaim successor cannot already be superseded');
  }
  validateRelationId(command.supersedesRelationId, 'Supersedes relation ID', command);
}

function claimValueKey(claim: ClaimRecord | RegisterClaimInput): string {
  if (claim.objectEntityId !== null) return `entity:${claim.objectEntityId}`;
  if (!('scalarValue' in claim) || claim.scalarValue === undefined) return 'scalar:undefined';
  return `scalar:${serializeCanonicalJson(claim.scalarValue)}`;
}

function assertSemanticContinuity(previous: ClaimRecord, successor: RegisterClaimInput): void {
  const comparable = [
    ['subject entity', previous.subjectEntityId, successor.subjectEntityId],
    ['predicate', previous.predicate, successor.predicate],
    ['value', claimValueKey(previous), claimValueKey(successor)],
    ['determination', previous.determination, successor.determination],
    ['confidence', previous.confidence, successor.confidence],
    [
      'applicability scope',
      serializeCanonicalJson(previous.applicabilityScope),
      serializeCanonicalJson(successor.applicabilityScope),
    ],
    ['valid from', previous.validFrom, successor.validFrom],
    ['valid to', previous.validTo, successor.validTo],
    ['observed at', previous.observedAt, successor.observedAt],
  ] as const;
  for (const [field, oldValue, newValue] of comparable) {
    if (oldValue !== newValue) {
      throw new ClaimCommandValidationError(`Successor ${field} must preserve the target claim`);
    }
  }
}

function relationInput(
  id: WorldModelId,
  fromClaimId: WorldModelId,
  toClaimId: WorldModelId,
  relationType: 'disputes' | 'supersedes',
  command: ClaimCommand,
): RegisterClaimRelationInput {
  return {
    id,
    fromClaimId,
    toClaimId,
    relationType,
    createdByActorId: command.metadata.actorId,
    createdAt: command.metadata.issuedAt,
    correlationId: command.metadata.correlationId,
    causationId: command.metadata.causationId,
  };
}

function eventPayload(command: ClaimCommand, outcome: CommandOutcome): Record<string, unknown> {
  return {
    commandId: command.metadata.commandId,
    claimId: outcome.claim.id,
    previousClaimId: outcome.previousClaim?.id ?? null,
    claimRevision: outcome.claim.revision,
    relationIds: outcome.relations.map((relation) => relation.id),
    epistemicStatus: outcome.claim.epistemicStatus,
    determination: outcome.claim.determination,
  };
}

function eventFor(
  command: ClaimCommand,
  outcome: CommandOutcome,
): EventEnvelope<Record<string, unknown>> {
  return {
    eventId: command.metadata.eventId as unknown as EventEnvelope<
      Record<string, unknown>
    >['eventId'],
    eventType: outcome.eventType,
    schemaVersion: 1,
    tenantId: command.scope.tenantId,
    workspaceId: command.scope.workspaceId,
    aggregateType: 'claim',
    aggregateId: outcome.aggregateId,
    aggregateRevision: outcome.claim.revision,
    occurredAt: command.metadata.issuedAt,
    actorId: command.metadata.actorId,
    correlationId: command.metadata.correlationId,
    causationId: command.metadata.causationId,
    payload: eventPayload(command, outcome),
  };
}

function resultFromReceipt(
  command: ClaimCommand,
  payloadHash: string,
  receipt: CommandReceipt,
): ClaimCommandResult {
  if (receipt.commandType !== command.commandType || receipt.payloadHash !== payloadHash) {
    throw new ClaimCommandConflictError(
      'Idempotency key was already used for a different claim command',
      'IDEMPOTENCY_CONFLICT',
      { idempotencyKey: command.metadata.idempotencyKey },
    );
  }
  const result = receipt.result as CommandExecutionResult<ClaimCommandResult>;
  if (!result.data || result.data.commandId !== command.metadata.commandId) {
    throw new ClaimCommandError('CONFLICTED', 'Stored claim command receipt is malformed');
  }
  return result.data;
}

export interface SqliteClaimCommandServiceOptions {
  readonly authorizer: ClaimCommandAuthorizer;
  readonly clock?: ClaimCommandClock;
}

export class SqliteClaimCommandService {
  readonly #db: Kysely<SqliteDatabase>;
  readonly #world: SqliteWorldModelRepository;
  readonly #authorizer: ClaimCommandAuthorizer;
  readonly #clock: ClaimCommandClock;

  constructor(db: Kysely<SqliteDatabase>, options: SqliteClaimCommandServiceOptions) {
    this.#db = db;
    this.#world = new SqliteWorldModelRepository(db);
    this.#authorizer = options.authorizer;
    this.#clock = options.clock ?? { now: () => new Date().toISOString() as UtcTimestamp };
  }

  async execute(command: ClaimCommand): Promise<ClaimCommandResult> {
    validateClaimCommand(command);
    const authorization = await this.#authorizer.authorize({
      action: command.commandType,
      scope: command.scope,
      actorId: command.metadata.actorId,
      targetClaimId: command.commandType === 'ProposeClaim' ? null : command.targetClaimId,
      expectedRevision: command.commandType === 'ProposeClaim' ? null : command.expectedRevision,
    });
    validateDecision(authorization);
    if (authorization.decision !== 'ALLOW') {
      throw new ClaimCommandAuthorizationError(authorization.decision, authorization);
    }

    const payloadHash = hashCanonicalJson(command);
    const receiptStore = new SqliteCommandReceiptStore(this.#db);
    const existing = await receiptStore.find({
      tenantId: command.scope.tenantId,
      workspaceId: command.scope.workspaceId,
      idempotencyKey: command.metadata.idempotencyKey,
    });
    if (existing) return resultFromReceipt(command, payloadHash, existing);

    return this.#db.transaction().execute(async (transaction) => {
      const transactionReceipts = new SqliteCommandReceiptStore(transaction);
      const concurrent = await transactionReceipts.find({
        tenantId: command.scope.tenantId,
        workspaceId: command.scope.workspaceId,
        idempotencyKey: command.metadata.idempotencyKey,
      });
      if (concurrent) return resultFromReceipt(command, payloadHash, concurrent);

      const outcome = await this.#executeInTransaction(transaction, command);
      const event = eventFor(command, outcome);
      await appendDomainEvent(transaction, event, command.scope);
      await enqueueOutboxMessage(
        transaction,
        {
          id: command.metadata.outboxMessageId,
          tenantId: command.scope.tenantId,
          workspaceId: command.scope.workspaceId,
          eventId: command.metadata.eventId as unknown as GaudiId,
          topic: outcome.topic,
          payload: event.payload,
          dedupeKey: `claim-command:${command.metadata.commandId}`,
        },
        event.occurredAt,
        command.scope,
      );
      const committedAt = this.#clock.now();
      const result: ClaimCommandResult = {
        commandId: command.metadata.commandId,
        commandType: command.commandType,
        scope: command.scope,
        claim: outcome.claim,
        previousClaim: outcome.previousClaim,
        relations: outcome.relations,
        authorization,
        eventId: command.metadata.eventId,
        outboxMessageId: command.metadata.outboxMessageId,
        committedAt,
      };
      const executionResult: CommandExecutionResult<ClaimCommandResult> = {
        status: 'committed',
        commandId: command.metadata.commandId,
        commandType: command.commandType,
        tenantId: command.scope.tenantId,
        workspaceId: command.scope.workspaceId,
        actorId: command.metadata.actorId,
        correlationId: command.metadata.correlationId,
        causationId: command.metadata.causationId,
        policySnapshotId: authorization.policySnapshotId,
        target: {
          aggregateType: 'claim',
          aggregateId: outcome.aggregateId,
          revision: outcome.claim.revision,
        },
        committedAt,
        data: result,
      };
      await transactionReceipts.save({
        id: command.metadata.commandId,
        tenantId: command.scope.tenantId,
        workspaceId: command.scope.workspaceId,
        idempotencyKey: command.metadata.idempotencyKey,
        commandType: command.commandType,
        payloadHash,
        result: executionResult,
        status: 'committed',
        createdAt: committedAt,
      });
      return result;
    });
  }

  async #executeInTransaction(
    transaction: SqliteExecutor,
    command: ClaimCommand,
  ): Promise<CommandOutcome> {
    if (command.commandType === 'ProposeClaim') {
      const claim = await this.#world.registerClaimInExecutor(
        transaction,
        command.scope,
        command.claim,
        1,
      );
      return {
        claim,
        previousClaim: null,
        relations: [],
        eventType: 'ClaimProposed',
        topic: 'claim.proposed',
        aggregateId: claim.id,
      };
    }

    const previousClaim = await this.#world.getClaimInExecutor(
      transaction,
      command.scope,
      command.targetClaimId,
    );
    if (!previousClaim) throw new WorldModelNotFoundError('Claim', command.targetClaimId);
    if (previousClaim.revision !== command.expectedRevision) {
      throw new WorldModelStaleRevisionError(
        command.targetClaimId,
        command.expectedRevision,
        previousClaim.revision,
      );
    }

    if (command.commandType === 'ValidateClaim') {
      assertSemanticContinuity(previousClaim, command.successor);
      const claim = await this.#world.registerClaimInExecutor(
        transaction,
        command.scope,
        command.successor,
        previousClaim.revision + 1,
      );
      const supersedes = await this.#world.addClaimRelationInExecutor(
        transaction,
        command.scope,
        relationInput(
          command.supersedesRelationId,
          claim.id,
          previousClaim.id,
          'supersedes',
          command,
        ),
      );
      return {
        claim,
        previousClaim,
        relations: [supersedes],
        eventType: 'ClaimValidated',
        topic: 'claim.validated',
        aggregateId: previousClaim.id,
      };
    }

    if (command.commandType === 'DisputeClaim') {
      assertSemanticContinuity(previousClaim, command.successor);
      const againstClaim = await this.#world.getClaimInExecutor(
        transaction,
        command.scope,
        command.againstClaimId,
      );
      if (!againstClaim) throw new WorldModelNotFoundError('Claim', command.againstClaimId);
      const claim = await this.#world.registerClaimInExecutor(
        transaction,
        command.scope,
        command.successor,
        previousClaim.revision + 1,
      );
      const supersedes = await this.#world.addClaimRelationInExecutor(
        transaction,
        command.scope,
        relationInput(
          command.supersedesRelationId,
          claim.id,
          previousClaim.id,
          'supersedes',
          command,
        ),
      );
      const disputes = await this.#world.addClaimRelationInExecutor(
        transaction,
        command.scope,
        relationInput(command.disputesRelationId, claim.id, againstClaim.id, 'disputes', command),
      );
      return {
        claim,
        previousClaim,
        relations: [supersedes, disputes],
        eventType: 'ClaimDisputed',
        topic: 'claim.disputed',
        aggregateId: previousClaim.id,
      };
    }

    const claim = await this.#world.registerClaimInExecutor(
      transaction,
      command.scope,
      command.successor,
      previousClaim.revision + 1,
    );
    const supersedes = await this.#world.addClaimRelationInExecutor(
      transaction,
      command.scope,
      relationInput(
        command.supersedesRelationId,
        claim.id,
        previousClaim.id,
        'supersedes',
        command,
      ),
    );
    return {
      claim,
      previousClaim,
      relations: [supersedes],
      eventType: 'ClaimSuperseded',
      topic: 'claim.superseded',
      aggregateId: previousClaim.id,
    };
  }
}
