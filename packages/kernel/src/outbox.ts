import type { EventEnvelope, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';

export type OutboxMessageStatus = 'pending' | 'leased' | 'delivered' | 'dead_letter';

export interface OutboxMessageDraft {
  readonly id: GaudiId;
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly eventId: GaudiId;
  readonly topic: string;
  readonly payload: unknown;
  readonly dedupeKey: string;
  /** Defaults to the transaction adapter's clock when omitted. */
  readonly availableAt?: UtcTimestamp;
}

export interface OutboxMessageRecord {
  readonly id: GaudiId;
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly eventId: GaudiId;
  readonly topic: string;
  readonly payload: unknown;
  readonly status: OutboxMessageStatus;
  readonly attempts: number;
  readonly availableAt: UtcTimestamp;
  readonly leaseOwner: string | null;
  readonly leaseExpiresAt: UtcTimestamp | null;
  readonly lastError: string | null;
  readonly dedupeKey: string;
  readonly event: EventEnvelope<unknown>;
}

export interface DeadLetterRecord {
  readonly id: GaudiId;
  readonly outboxMessageId: GaudiId;
  readonly message: OutboxMessageRecord;
  readonly finalError: string;
  readonly payloadArtifactId: GaudiId | null;
  readonly createdAt: UtcTimestamp;
  readonly resolvedAt: UtcTimestamp | null;
}

export interface OutboxClock {
  now(): UtcTimestamp;
}

export interface OutboxRetryPolicy {
  /** Maximum number of leases/delivery attempts before dead-lettering. */
  readonly maxAttempts: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
}

export const DEFAULT_OUTBOX_RETRY_POLICY: OutboxRetryPolicy = {
  maxAttempts: 5,
  baseDelayMs: 1_000,
  maxDelayMs: 60_000,
};

export function validateOutboxRetryPolicy(policy: OutboxRetryPolicy): void {
  if (!Number.isSafeInteger(policy.maxAttempts) || policy.maxAttempts < 1) {
    throw new RangeError('Outbox maxAttempts must be a positive safe integer');
  }
  if (!Number.isSafeInteger(policy.baseDelayMs) || policy.baseDelayMs < 0) {
    throw new RangeError('Outbox baseDelayMs must be a non-negative safe integer');
  }
  if (!Number.isSafeInteger(policy.maxDelayMs) || policy.maxDelayMs < policy.baseDelayMs) {
    throw new RangeError('Outbox maxDelayMs must be a safe integer >= baseDelayMs');
  }
}

/**
 * Computes a bounded exponential delay from a one-based delivery attempt.
 * The function has no clock or I/O, which keeps retry behavior reproducible.
 */
export function computeOutboxRetryDelayMs(policy: OutboxRetryPolicy, attempt: number): number {
  validateOutboxRetryPolicy(policy);
  if (!Number.isSafeInteger(attempt) || attempt < 1) {
    throw new RangeError('Outbox retry attempt must be a positive safe integer');
  }
  const exponent = Math.min(attempt - 1, 30);
  return Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** exponent);
}

export function addUtcMilliseconds(timestamp: UtcTimestamp, milliseconds: number): UtcTimestamp {
  if (!Number.isSafeInteger(milliseconds) || milliseconds < 0) {
    throw new RangeError('UTC timestamp offset must be a non-negative safe integer');
  }
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) throw new RangeError(`Invalid UTC timestamp: ${timestamp}`);
  return new Date(parsed + milliseconds).toISOString() as UtcTimestamp;
}

export class OutboxValidationError extends Error {
  readonly code = 'VALIDATION_FAILED';

  constructor(message: string) {
    super(message);
    this.name = 'OutboxValidationError';
  }
}

export class OutboxConflictError extends Error {
  readonly code = 'CONFLICTED';

  constructor(message: string) {
    super(message);
    this.name = 'OutboxConflictError';
  }
}

export class OutboxScopeError extends Error {
  readonly code = 'TENANT_SCOPE_VIOLATION';

  constructor(message: string) {
    super(message);
    this.name = 'OutboxScopeError';
  }
}

export class OutboxNotFoundError extends Error {
  readonly code = 'NOT_FOUND';

  constructor(message: string) {
    super(message);
    this.name = 'OutboxNotFoundError';
  }
}

export class OutboxLeaseError extends Error {
  readonly code = 'ILLEGAL_TRANSITION';

  constructor(message: string) {
    super(message);
    this.name = 'OutboxLeaseError';
  }
}

export interface OutboxFailureResult {
  readonly status: 'retry_scheduled' | 'dead_letter';
  readonly message: OutboxMessageRecord;
  readonly deadLetter: DeadLetterRecord | null;
}

export interface OutboxRepository {
  leaseNext(
    owner: string,
    now: UtcTimestamp,
    leaseDurationMs: number,
  ): Promise<OutboxMessageRecord | null>;
  heartbeat(
    messageId: GaudiId,
    owner: string,
    now: UtcTimestamp,
    leaseDurationMs: number,
  ): Promise<OutboxMessageRecord>;
  markDelivered(messageId: GaudiId, owner: string, now: UtcTimestamp): Promise<OutboxMessageRecord>;
  recordFailure(
    messageId: GaudiId,
    owner: string,
    now: UtcTimestamp,
    error: string,
    retryPolicy: OutboxRetryPolicy,
  ): Promise<OutboxFailureResult>;
  recoverExpiredLeases(now: UtcTimestamp): Promise<number>;
  getDeadLetter(deadLetterId: GaudiId): Promise<DeadLetterRecord | null>;
}

export type OutboxConsumer = (message: OutboxMessageRecord) => Promise<void> | void;

export interface OutboxWorkerOptions {
  readonly owner: string;
  readonly clock: OutboxClock;
  readonly leaseDurationMs?: number;
  readonly retryPolicy?: OutboxRetryPolicy;
}

export type OutboxDeliveryResult =
  | { readonly status: 'delivered'; readonly message: OutboxMessageRecord }
  | {
      readonly status: 'retry_scheduled' | 'dead_letter';
      readonly message: OutboxMessageRecord;
      readonly deadLetter: DeadLetterRecord | null;
    };

/** Provider-neutral one-message worker. Side effects happen only in the consumer after leasing. */
export class OutboxWorker {
  readonly #repository: OutboxRepository;
  readonly #owner: string;
  readonly #clock: OutboxClock;
  readonly #leaseDurationMs: number;
  readonly #retryPolicy: OutboxRetryPolicy;

  constructor(repository: OutboxRepository, options: OutboxWorkerOptions) {
    if (options.owner.trim().length === 0)
      throw new OutboxValidationError('Worker owner is required');
    if (
      !Number.isSafeInteger(options.leaseDurationMs ?? 30_000) ||
      (options.leaseDurationMs ?? 30_000) < 1
    ) {
      throw new OutboxValidationError('Lease duration must be a positive safe integer');
    }
    const retryPolicy = options.retryPolicy ?? DEFAULT_OUTBOX_RETRY_POLICY;
    validateOutboxRetryPolicy(retryPolicy);
    this.#repository = repository;
    this.#owner = options.owner;
    this.#clock = options.clock;
    this.#leaseDurationMs = options.leaseDurationMs ?? 30_000;
    this.#retryPolicy = retryPolicy;
  }

  async deliverNext(consumer: OutboxConsumer): Promise<OutboxDeliveryResult | null> {
    const leased = await this.#repository.leaseNext(
      this.#owner,
      this.#clock.now(),
      this.#leaseDurationMs,
    );
    if (!leased) return null;
    try {
      await consumer(leased);
      const delivered = await this.#repository.markDelivered(
        leased.id,
        this.#owner,
        this.#clock.now(),
      );
      return { status: 'delivered', message: delivered };
    } catch (error) {
      const failure = await this.#repository.recordFailure(
        leased.id,
        this.#owner,
        this.#clock.now(),
        error instanceof Error ? error.message : String(error),
        this.#retryPolicy,
      );
      return failure;
    }
  }
}
