import {
  checkSchema,
  serializeCanonicalJson,
  UtcTimestampSchema,
  type EventEnvelope,
  type GaudiId,
  type TenantId,
  type UtcTimestamp,
  type WorkspaceId,
} from '@gaudi/contracts';
import {
  addUtcMilliseconds,
  computeOutboxRetryDelayMs,
  OutboxConflictError,
  OutboxLeaseError,
  OutboxNotFoundError,
  OutboxScopeError,
  OutboxValidationError,
  type CommandTransactionScope,
  type DeadLetterRecord,
  type OutboxFailureResult,
  type OutboxMessageDraft,
  type OutboxMessageRecord,
  type OutboxMessageStatus,
  type OutboxRepository,
  type OutboxRetryPolicy,
  validateOutboxRetryPolicy,
} from '@gaudi/kernel';
import type { Kysely, Transaction } from 'kysely';

import type {
  DeadLetterTable,
  DomainEventTable,
  OutboxMessageTable,
  SqliteDatabase,
} from './database.js';

type SqliteExecutor = Kysely<SqliteDatabase> | Transaction<SqliteDatabase>;

const OUTBOX_STATUSES: readonly OutboxMessageStatus[] = [
  'pending',
  'leased',
  'delivered',
  'dead_letter',
];

function parseJson(value: string, field: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid ${field} JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export function mapEvent(row: DomainEventTable): EventEnvelope<unknown> {
  return {
    eventId: row.id as EventEnvelope<unknown>['eventId'],
    eventType: row.event_type,
    schemaVersion: row.schema_version,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    aggregateType: row.aggregate_type,
    aggregateId: row.aggregate_id as GaudiId,
    aggregateRevision: row.aggregate_revision,
    occurredAt: row.occurred_at as UtcTimestamp,
    actorId: row.actor_id as EventEnvelope<unknown>['actorId'],
    correlationId: row.correlation_id as EventEnvelope<unknown>['correlationId'],
    causationId: row.causation_id as EventEnvelope<unknown>['causationId'],
    payload: parseJson(row.payload_json, 'event payload'),
  };
}

function outboxStatus(value: string): OutboxMessageStatus {
  if (!OUTBOX_STATUSES.includes(value as OutboxMessageStatus)) {
    throw new Error(`Unknown outbox status in database: ${value}`);
  }
  return value as OutboxMessageStatus;
}

function mapOutbox(row: OutboxMessageTable, event: EventEnvelope<unknown>): OutboxMessageRecord {
  return {
    id: row.id as GaudiId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    eventId: row.event_id as GaudiId,
    topic: row.topic,
    payload: parseJson(row.payload_json, 'outbox payload'),
    status: outboxStatus(row.status),
    attempts: row.attempts,
    availableAt: row.available_at as UtcTimestamp,
    leaseOwner: row.lease_owner,
    leaseExpiresAt: row.lease_expires_at as UtcTimestamp | null,
    lastError: row.last_error,
    dedupeKey: row.dedupe_key,
    event,
  };
}

function validateTimestamp(value: string, field: string): void {
  if (!checkSchema(UtcTimestampSchema, value)) {
    throw new OutboxValidationError(`${field} must be a UTC timestamp`);
  }
}

function requireText(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new OutboxValidationError(`${field} must not be empty`);
  }
}

function validateEvent(event: EventEnvelope<unknown>, scope?: CommandTransactionScope): string {
  requireText(event.eventId, 'Event ID');
  requireText(event.eventType, 'Event type');
  requireText(event.aggregateType, 'Aggregate type');
  requireText(event.aggregateId, 'Aggregate ID');
  requireText(event.tenantId, 'Event tenant ID');
  requireText(event.workspaceId, 'Event workspace ID');
  requireText(event.actorId, 'Event actor ID');
  requireText(event.correlationId, 'Event correlation ID');
  if (!Number.isSafeInteger(event.schemaVersion) || event.schemaVersion < 1) {
    throw new OutboxValidationError('Event schema version must be a positive safe integer');
  }
  if (!Number.isSafeInteger(event.aggregateRevision) || event.aggregateRevision < 1) {
    throw new OutboxValidationError('Event aggregate revision must be a positive safe integer');
  }
  validateTimestamp(event.occurredAt, 'Event occurrence timestamp');
  if (event.causationId !== null) requireText(event.causationId, 'Event causation ID');
  if (scope && (event.tenantId !== scope.tenantId || event.workspaceId !== scope.workspaceId)) {
    throw new OutboxScopeError('Event scope does not match the command transaction scope');
  }
  try {
    return serializeCanonicalJson(event.payload);
  } catch (error) {
    throw new OutboxValidationError(
      `Event payload must be canonical JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function validateOutboxDraft(
  message: OutboxMessageDraft,
  scope?: CommandTransactionScope,
): { payloadJson: string; availableAt?: UtcTimestamp } {
  requireText(message.id, 'Outbox message ID');
  requireText(message.tenantId, 'Outbox tenant ID');
  requireText(message.workspaceId, 'Outbox workspace ID');
  requireText(message.eventId, 'Outbox event ID');
  requireText(message.topic, 'Outbox topic');
  requireText(message.dedupeKey, 'Outbox dedupe key');
  if (scope && (message.tenantId !== scope.tenantId || message.workspaceId !== scope.workspaceId)) {
    throw new OutboxScopeError('Outbox scope does not match the command transaction scope');
  }
  if (message.availableAt !== undefined)
    validateTimestamp(message.availableAt, 'Outbox availability');
  let payloadJson: string;
  try {
    payloadJson = serializeCanonicalJson(message.payload);
  } catch (error) {
    throw new OutboxValidationError(
      `Outbox payload must be canonical JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return message.availableAt === undefined
    ? { payloadJson }
    : { payloadJson, availableAt: message.availableAt };
}

function isConstraint(error: unknown, kind: 'UNIQUE' | 'FOREIGN KEY'): boolean {
  return (
    error instanceof Error && error.message.toUpperCase().includes(`${kind} CONSTRAINT FAILED`)
  );
}

async function selectEvent(
  executor: SqliteExecutor,
  tenantId: TenantId,
  eventId: GaudiId,
): Promise<EventEnvelope<unknown> | null> {
  const row = await executor
    .selectFrom('domain_events')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('id', '=', eventId)
    .executeTakeFirst();
  return row ? mapEvent(row) : null;
}

async function selectOutbox(
  executor: SqliteExecutor,
  messageId: GaudiId,
): Promise<OutboxMessageRecord | null> {
  const row = await executor
    .selectFrom('outbox_messages')
    .selectAll()
    .where('id', '=', messageId)
    .executeTakeFirst();
  if (!row) return null;
  const eventRow = await executor
    .selectFrom('domain_events')
    .selectAll()
    .where('tenant_id', '=', row.tenant_id)
    .where('id', '=', row.event_id)
    .executeTakeFirst();
  if (!eventRow) throw new Error(`Outbox event is missing: ${row.event_id}`);
  return mapOutbox(row, mapEvent(eventRow));
}

export async function appendDomainEvent(
  executor: SqliteExecutor,
  event: EventEnvelope<unknown>,
  scope?: CommandTransactionScope,
): Promise<void> {
  const payloadJson = validateEvent(event, scope);
  try {
    await executor
      .insertInto('domain_events')
      .values({
        id: event.eventId,
        tenant_id: event.tenantId,
        workspace_id: event.workspaceId,
        aggregate_type: event.aggregateType,
        aggregate_id: event.aggregateId,
        aggregate_revision: event.aggregateRevision,
        event_type: event.eventType,
        schema_version: event.schemaVersion,
        payload_json: payloadJson,
        correlation_id: event.correlationId,
        causation_id: event.causationId,
        occurred_at: event.occurredAt,
        actor_id: event.actorId,
      })
      .execute();
  } catch (error) {
    if (isConstraint(error, 'UNIQUE')) {
      throw new OutboxConflictError(`Domain event already exists: ${event.eventId}`);
    }
    if (isConstraint(error, 'FOREIGN KEY')) {
      throw new OutboxScopeError('Domain event references a missing or foreign tenant record');
    }
    throw error;
  }
}

export async function enqueueOutboxMessage(
  executor: SqliteExecutor,
  message: OutboxMessageDraft,
  now: UtcTimestamp,
  scope?: CommandTransactionScope,
): Promise<void> {
  const { payloadJson, availableAt } = validateOutboxDraft(message, scope);
  validateTimestamp(now, 'Outbox transaction timestamp');
  const event = await executor
    .selectFrom('domain_events')
    .select(['id', 'tenant_id', 'workspace_id'])
    .where('tenant_id', '=', message.tenantId)
    .where('id', '=', message.eventId)
    .executeTakeFirst();
  if (!event) throw new OutboxNotFoundError(`Domain event does not exist: ${message.eventId}`);
  if (event.workspace_id !== message.workspaceId) {
    throw new OutboxScopeError('Outbox event and message workspace scopes do not match');
  }

  const existing = await executor
    .selectFrom('outbox_messages')
    .selectAll()
    .where('tenant_id', '=', message.tenantId)
    .where('workspace_id', '=', message.workspaceId)
    .where('dedupe_key', '=', message.dedupeKey)
    .executeTakeFirst();
  if (existing) {
    if (
      existing.event_id === message.eventId &&
      existing.topic === message.topic &&
      existing.payload_json === payloadJson
    ) {
      return;
    }
    throw new OutboxConflictError(
      `Outbox dedupe key already belongs to another message: ${message.dedupeKey}`,
    );
  }

  try {
    await executor
      .insertInto('outbox_messages')
      .values({
        id: message.id,
        tenant_id: message.tenantId,
        workspace_id: message.workspaceId,
        event_id: message.eventId,
        topic: message.topic,
        payload_json: payloadJson,
        status: 'pending',
        attempts: 0,
        available_at: availableAt ?? now,
        lease_owner: null,
        lease_expires_at: null,
        last_error: null,
        dedupe_key: message.dedupeKey,
      })
      .execute();
  } catch (error) {
    if (isConstraint(error, 'UNIQUE')) {
      throw new OutboxConflictError(`Outbox message already exists: ${message.id}`);
    }
    if (isConstraint(error, 'FOREIGN KEY')) {
      throw new OutboxScopeError('Outbox message references a missing or foreign record');
    }
    throw error;
  }
}

function validateLeaseRequest(owner: string, now: UtcTimestamp, leaseDurationMs: number): void {
  requireText(owner, 'Outbox lease owner');
  validateTimestamp(now, 'Outbox lease timestamp');
  if (!Number.isSafeInteger(leaseDurationMs) || leaseDurationMs < 1) {
    throw new OutboxValidationError('Outbox lease duration must be a positive safe integer');
  }
}

function deadLetterId(messageId: GaudiId): GaudiId {
  const suffix = messageId.replace(/^[^_]+_/, '');
  return `dlq_${suffix}` as GaudiId;
}

function mapDeadLetter(row: DeadLetterTable, message: OutboxMessageRecord): DeadLetterRecord {
  return {
    id: row.id as GaudiId,
    outboxMessageId: row.outbox_message_id as GaudiId,
    message,
    finalError: row.final_error,
    payloadArtifactId: row.payload_artifact_id as GaudiId | null,
    createdAt: row.created_at as UtcTimestamp,
    resolvedAt: row.resolved_at as UtcTimestamp | null,
  };
}

export class SqliteEventOutboxRepository implements OutboxRepository {
  readonly #db: Kysely<SqliteDatabase>;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
  }

  async getEvent(tenantId: TenantId, eventId: GaudiId): Promise<EventEnvelope<unknown> | null> {
    return selectEvent(this.#db, tenantId, eventId);
  }

  async listEvents(
    tenantId: TenantId,
    workspaceId: WorkspaceId,
  ): Promise<readonly EventEnvelope<unknown>[]> {
    const rows = await this.#db
      .selectFrom('domain_events')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('workspace_id', '=', workspaceId)
      .orderBy('occurred_at', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapEvent);
  }

  async getOutboxMessage(
    tenantId: TenantId,
    messageId: GaudiId,
  ): Promise<OutboxMessageRecord | null> {
    const message = await selectOutbox(this.#db, messageId);
    return message?.tenantId === tenantId ? message : null;
  }

  async enqueue(message: OutboxMessageDraft, now: UtcTimestamp): Promise<void> {
    await enqueueOutboxMessage(this.#db, message, now);
  }

  async leaseNext(
    owner: string,
    now: UtcTimestamp,
    leaseDurationMs: number,
  ): Promise<OutboxMessageRecord | null> {
    validateLeaseRequest(owner, now, leaseDurationMs);
    return this.#db.transaction().execute(async (transaction) => {
      await this.#recoverExpiredLeases(transaction, now);
      const row = await transaction
        .selectFrom('outbox_messages')
        .selectAll()
        .where('status', '=', 'pending')
        .where('available_at', '<=', now)
        .orderBy('available_at', 'asc')
        .orderBy('id', 'asc')
        .executeTakeFirst();
      if (!row) return null;
      const leaseExpiresAt = addUtcMilliseconds(now, leaseDurationMs);
      const updated = await transaction
        .updateTable('outbox_messages')
        .set({
          status: 'leased',
          attempts: row.attempts + 1,
          lease_owner: owner,
          lease_expires_at: leaseExpiresAt,
        })
        .where('id', '=', row.id)
        .where('status', '=', 'pending')
        .executeTakeFirst();
      if (Number(updated.numUpdatedRows) !== 1) return null;
      return selectOutbox(transaction, row.id as GaudiId);
    });
  }

  async heartbeat(
    messageId: GaudiId,
    owner: string,
    now: UtcTimestamp,
    leaseDurationMs: number,
  ): Promise<OutboxMessageRecord> {
    validateLeaseRequest(owner, now, leaseDurationMs);
    const leaseExpiresAt = addUtcMilliseconds(now, leaseDurationMs);
    const updated = await this.#db
      .updateTable('outbox_messages')
      .set({ lease_expires_at: leaseExpiresAt })
      .where('id', '=', messageId)
      .where('status', '=', 'leased')
      .where('lease_owner', '=', owner)
      .where('lease_expires_at', '>', now)
      .executeTakeFirst();
    if (Number(updated.numUpdatedRows) !== 1) {
      throw new OutboxLeaseError(`Outbox lease is not owned by ${owner}: ${messageId}`);
    }
    const message = await selectOutbox(this.#db, messageId);
    if (!message) throw new OutboxNotFoundError(`Outbox message does not exist: ${messageId}`);
    return message;
  }

  async markDelivered(
    messageId: GaudiId,
    owner: string,
    now: UtcTimestamp,
  ): Promise<OutboxMessageRecord> {
    requireText(owner, 'Outbox lease owner');
    validateTimestamp(now, 'Outbox delivery timestamp');
    const updated = await this.#db
      .updateTable('outbox_messages')
      .set({
        status: 'delivered',
        lease_owner: null,
        lease_expires_at: null,
        last_error: null,
      })
      .where('id', '=', messageId)
      .where('status', '=', 'leased')
      .where('lease_owner', '=', owner)
      .where('lease_expires_at', '>', now)
      .executeTakeFirst();
    if (Number(updated.numUpdatedRows) !== 1) {
      throw new OutboxLeaseError(`Outbox lease is not owned by ${owner}: ${messageId}`);
    }
    const message = await selectOutbox(this.#db, messageId);
    if (!message) throw new OutboxNotFoundError(`Outbox message does not exist: ${messageId}`);
    return message;
  }

  async recordFailure(
    messageId: GaudiId,
    owner: string,
    now: UtcTimestamp,
    error: string,
    retryPolicy: OutboxRetryPolicy,
  ): Promise<OutboxFailureResult> {
    requireText(error, 'Outbox failure');
    validateTimestamp(now, 'Outbox failure timestamp');
    validateOutboxRetryPolicy(retryPolicy);
    return this.#db.transaction().execute(async (transaction) => {
      const row = await transaction
        .selectFrom('outbox_messages')
        .selectAll()
        .where('id', '=', messageId)
        .executeTakeFirst();
      if (!row) throw new OutboxNotFoundError(`Outbox message does not exist: ${messageId}`);
      if (
        row.status !== 'leased' ||
        row.lease_owner !== owner ||
        row.lease_expires_at === null ||
        row.lease_expires_at <= now
      ) {
        throw new OutboxLeaseError(`Outbox lease is not owned by ${owner}: ${messageId}`);
      }
      if (row.attempts >= retryPolicy.maxAttempts) {
        await transaction
          .updateTable('outbox_messages')
          .set({
            status: 'dead_letter',
            lease_owner: null,
            lease_expires_at: null,
            last_error: error,
          })
          .where('id', '=', messageId)
          .execute();
        const letterId = deadLetterId(messageId);
        try {
          await transaction
            .insertInto('dead_letters')
            .values({
              id: letterId,
              outbox_message_id: messageId,
              final_error: error,
              payload_artifact_id: null,
              created_at: now,
              resolved_at: null,
            })
            .execute();
        } catch (insertError) {
          if (!isConstraint(insertError, 'UNIQUE')) throw insertError;
        }
        const message = await selectOutbox(transaction, messageId);
        if (!message) throw new OutboxNotFoundError(`Outbox message does not exist: ${messageId}`);
        const rowAfter = await transaction
          .selectFrom('dead_letters')
          .selectAll()
          .where('id', '=', letterId)
          .executeTakeFirstOrThrow();
        return {
          status: 'dead_letter',
          message,
          deadLetter: mapDeadLetter(rowAfter, message),
        };
      }

      const availableAt = addUtcMilliseconds(
        now,
        computeOutboxRetryDelayMs(retryPolicy, row.attempts),
      );
      await transaction
        .updateTable('outbox_messages')
        .set({
          status: 'pending',
          available_at: availableAt,
          lease_owner: null,
          lease_expires_at: null,
          last_error: error,
        })
        .where('id', '=', messageId)
        .execute();
      const message = await selectOutbox(transaction, messageId);
      if (!message) throw new OutboxNotFoundError(`Outbox message does not exist: ${messageId}`);
      return { status: 'retry_scheduled', message, deadLetter: null };
    });
  }

  async recoverExpiredLeases(now: UtcTimestamp): Promise<number> {
    validateTimestamp(now, 'Outbox recovery timestamp');
    return this.#recoverExpiredLeases(this.#db, now);
  }

  async getDeadLetter(deadLetterId: GaudiId): Promise<DeadLetterRecord | null> {
    const row = await this.#db
      .selectFrom('dead_letters')
      .selectAll()
      .where('id', '=', deadLetterId)
      .executeTakeFirst();
    if (!row) return null;
    const message = await selectOutbox(this.#db, row.outbox_message_id as GaudiId);
    if (!message)
      throw new Error(`Dead letter outbox message is missing: ${row.outbox_message_id}`);
    return mapDeadLetter(row, message);
  }

  async #recoverExpiredLeases(executor: SqliteExecutor, now: UtcTimestamp): Promise<number> {
    const updated = await executor
      .updateTable('outbox_messages')
      .set({ status: 'pending', lease_owner: null, lease_expires_at: null })
      .where('status', '=', 'leased')
      .where('lease_expires_at', 'is not', null)
      .where('lease_expires_at', '<=', now)
      .executeTakeFirst();
    return Number(updated.numUpdatedRows);
  }
}
