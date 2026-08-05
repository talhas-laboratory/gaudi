import {
  checkSchema,
  UtcTimestampSchema,
  type ActorId,
  type GaudiId,
  type TenantId,
  type UtcTimestamp,
  type WorkspaceId,
} from '@gaudi/contracts';

import { CommandBusError, type AuthorizationDecision } from './command-bus.js';

export type ApprovalId = GaudiId;

/** Persisted approval states. Expiry is materialized explicitly by the service. */
export type ApprovalDecision = 'pending' | 'approved' | 'rejected' | 'expired' | 'revoked';

export type ApprovalResolution = Exclude<ApprovalDecision, 'pending' | 'expired' | 'revoked'>;

export interface ApprovalTarget {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly targetType: string;
  readonly targetId: GaudiId;
  readonly targetRevision: number;
}

export interface ApprovalRecord extends ApprovalTarget {
  readonly id: ApprovalId;
  readonly approverActorId: ActorId;
  readonly decision: ApprovalDecision;
  readonly expiresAt: UtcTimestamp | null;
  readonly revokedAt: UtcTimestamp | null;
  readonly evidenceArtifactId: GaudiId | null;
  readonly createdAt: UtcTimestamp;
  readonly updatedAt: UtcTimestamp;
}

export interface CreateApprovalInput {
  readonly id: ApprovalId;
  readonly workspaceId: WorkspaceId;
  readonly targetType: string;
  readonly targetId: GaudiId;
  readonly targetRevision: number;
  readonly approverActorId: ActorId;
  readonly expiresAt: UtcTimestamp | null;
  readonly evidenceArtifactId: GaudiId | null;
  readonly createdAt: UtcTimestamp;
  /**
   * The actor who asks the service to create the pending approval. If omitted,
   * the approver is the actor being authorized. The requester is intentionally
   * not persisted by this task; the approval itself remains bound to its
   * approver and exact target.
   */
  readonly requestedByActorId?: ActorId;
}

export interface ApprovalAuthorizationRequest {
  readonly operation: 'create' | 'decide' | 'revoke';
  readonly actorId: ActorId;
  readonly approvalId?: ApprovalId;
  readonly approverActorId: ActorId;
  readonly target: ApprovalTarget;
}

export interface ApprovalAuthorizer {
  authorize(request: ApprovalAuthorizationRequest): Promise<AuthorizationDecision>;
}

export interface ApprovalClock {
  now(): UtcTimestamp;
}

export interface ApprovalRepository {
  createPending(tenantId: TenantId, input: CreateApprovalInput): Promise<ApprovalRecord>;
  get(tenantId: TenantId, approvalId: ApprovalId): Promise<ApprovalRecord | null>;
  /** Atomically materialize time-based expiry for an otherwise live approval. */
  expire(
    tenantId: TenantId,
    approvalId: ApprovalId,
    at: UtcTimestamp,
    updatedAt: UtcTimestamp,
  ): Promise<ApprovalRecord | null>;
  transitionPending(
    tenantId: TenantId,
    approvalId: ApprovalId,
    decision: Extract<ApprovalDecision, 'approved' | 'rejected'>,
    actorId: ActorId,
    evidenceArtifactId: GaudiId | null,
    updatedAt: UtcTimestamp,
  ): Promise<ApprovalRecord | null>;
  revoke(
    tenantId: TenantId,
    approvalId: ApprovalId,
    revokedAt: UtcTimestamp,
    updatedAt: UtcTimestamp,
  ): Promise<ApprovalRecord | null>;
  findApplicable(target: ApprovalTarget, at: UtcTimestamp): Promise<ApprovalRecord | null>;
}

export class ApprovalNotFoundError extends CommandBusError {
  constructor(approvalId: ApprovalId) {
    super('NOT_FOUND', `Approval not found: ${approvalId}`, {
      details: { approvalId },
    });
    this.name = 'ApprovalNotFoundError';
  }
}

export class ApprovalTransitionError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('ILLEGAL_TRANSITION', message, details ? { details } : undefined);
    this.name = 'ApprovalTransitionError';
  }
}

export class ApprovalRequiredError extends CommandBusError {
  constructor(target: ApprovalTarget) {
    super('APPROVAL_REQUIRED', 'No current approval applies to the exact target revision', {
      details: {
        workspaceId: target.workspaceId,
        targetType: target.targetType,
        targetId: target.targetId,
        targetRevision: target.targetRevision,
      },
    });
    this.name = 'ApprovalRequiredError';
  }
}

function validRevision(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}

function validateTarget(target: ApprovalTarget): void {
  if (target.targetType.trim().length === 0) {
    throw new CommandBusError('VALIDATION_FAILED', 'Approval target type must not be empty');
  }
  if (target.targetId.trim().length === 0) {
    throw new CommandBusError('VALIDATION_FAILED', 'Approval target ID must not be empty');
  }
  if (!validRevision(target.targetRevision)) {
    throw new CommandBusError(
      'VALIDATION_FAILED',
      'Approval target revision must be a positive safe integer',
    );
  }
}

function assertAllowed(
  decision: AuthorizationDecision,
  operation: ApprovalAuthorizationRequest['operation'],
): void {
  if (decision.decision === 'ALLOW') return;
  if (decision.decision === 'REQUIRE_APPROVAL') {
    throw new CommandBusError('APPROVAL_REQUIRED', `Approval ${operation} requires approval`, {
      details: { ruleIds: decision.ruleIds, reasons: decision.reasons },
    });
  }
  throw new CommandBusError('UNAUTHORIZED', `Approval ${operation} was denied`, {
    details: { ruleIds: decision.ruleIds, reasons: decision.reasons },
  });
}

/**
 * Application service for exact-target approvals. It owns no policy logic:
 * authority is supplied by an injected authorizer, while the repository owns
 * durable transition predicates.
 */
export class ApprovalService {
  readonly #repository: ApprovalRepository;
  readonly #authorizer: ApprovalAuthorizer;
  readonly #clock: ApprovalClock;

  constructor(options: {
    readonly repository: ApprovalRepository;
    readonly authorizer: ApprovalAuthorizer;
    readonly clock: ApprovalClock;
  }) {
    this.#repository = options.repository;
    this.#authorizer = options.authorizer;
    this.#clock = options.clock;
  }

  async createPending(tenantId: TenantId, input: CreateApprovalInput): Promise<ApprovalRecord> {
    const target: ApprovalTarget = {
      tenantId,
      workspaceId: input.workspaceId,
      targetType: input.targetType,
      targetId: input.targetId,
      targetRevision: input.targetRevision,
    };
    validateTarget(target);
    if (!checkSchema(UtcTimestampSchema, input.createdAt)) {
      throw new CommandBusError('VALIDATION_FAILED', 'Approval creation timestamp must be UTC');
    }
    if (input.expiresAt !== null && !checkSchema(UtcTimestampSchema, input.expiresAt)) {
      throw new CommandBusError('VALIDATION_FAILED', 'Approval expiry timestamp must be UTC');
    }
    const actorId = input.requestedByActorId ?? input.approverActorId;
    assertAllowed(
      await this.#authorizer.authorize({
        operation: 'create',
        actorId,
        approverActorId: input.approverActorId,
        target,
      }),
      'create',
    );
    return this.#repository.createPending(tenantId, input);
  }

  async getApproval(tenantId: TenantId, approvalId: ApprovalId): Promise<ApprovalRecord | null> {
    const record = await this.#repository.get(tenantId, approvalId);
    if (!record) return null;
    return this.#materializeExpiry(record);
  }

  async decide(
    tenantId: TenantId,
    approvalId: ApprovalId,
    actorId: ActorId,
    decision: Extract<ApprovalDecision, 'approved' | 'rejected'>,
    evidenceArtifactId: GaudiId | null = null,
  ): Promise<ApprovalRecord> {
    if (decision !== 'approved' && decision !== 'rejected') {
      throw new CommandBusError('VALIDATION_FAILED', `Unsupported approval decision: ${decision}`);
    }
    const current = await this.#requireCurrent(tenantId, approvalId);
    if (current.decision !== 'pending') {
      throw new ApprovalTransitionError(
        `Approval ${approvalId} cannot transition from ${current.decision}`,
        { approvalId, currentDecision: current.decision, requestedDecision: decision },
      );
    }
    if (actorId !== current.approverActorId) {
      throw new CommandBusError(
        'UNAUTHORIZED',
        'Only the bound approver may decide this approval',
        {
          details: { approvalId, approverActorId: current.approverActorId },
        },
      );
    }
    assertAllowed(
      await this.#authorizer.authorize({
        operation: 'decide',
        actorId,
        approvalId,
        approverActorId: current.approverActorId,
        target: current,
      }),
      'decide',
    );
    if (evidenceArtifactId !== null && current.evidenceArtifactId !== null) {
      if (evidenceArtifactId !== current.evidenceArtifactId) {
        throw new ApprovalTransitionError(
          'An approval evidence reference cannot be replaced once recorded',
          { approvalId, existingEvidenceArtifactId: current.evidenceArtifactId },
        );
      }
    }
    const transitioned = await this.#repository.transitionPending(
      tenantId,
      approvalId,
      decision,
      actorId,
      evidenceArtifactId ?? current.evidenceArtifactId,
      this.#clock.now(),
    );
    if (transitioned) return transitioned;
    const afterRace = await this.#requireCurrent(tenantId, approvalId);
    throw new ApprovalTransitionError(
      `Approval ${approvalId} cannot transition from ${afterRace.decision}`,
      { approvalId, currentDecision: afterRace.decision, requestedDecision: decision },
    );
  }

  async revoke(
    tenantId: TenantId,
    approvalId: ApprovalId,
    actorId: ActorId,
  ): Promise<ApprovalRecord> {
    const current = await this.#requireCurrent(tenantId, approvalId);
    if (current.decision !== 'pending' && current.decision !== 'approved') {
      throw new ApprovalTransitionError(
        `Approval ${approvalId} cannot transition from ${current.decision}`,
        { approvalId, currentDecision: current.decision, requestedDecision: 'revoked' },
      );
    }
    assertAllowed(
      await this.#authorizer.authorize({
        operation: 'revoke',
        actorId,
        approvalId,
        approverActorId: current.approverActorId,
        target: current,
      }),
      'revoke',
    );
    const at = this.#clock.now();
    const revoked = await this.#repository.revoke(tenantId, approvalId, at, at);
    if (revoked) return revoked;
    const afterRace = await this.#requireCurrent(tenantId, approvalId);
    throw new ApprovalTransitionError(
      `Approval ${approvalId} cannot transition from ${afterRace.decision}`,
      { approvalId, currentDecision: afterRace.decision, requestedDecision: 'revoked' },
    );
  }

  async findApplicable(
    target: ApprovalTarget,
    at: UtcTimestamp = this.#clock.now(),
  ): Promise<ApprovalRecord | null> {
    validateTarget(target);
    if (!checkSchema(UtcTimestampSchema, at)) {
      throw new CommandBusError('VALIDATION_FAILED', 'Approval evaluation timestamp must be UTC');
    }
    return this.#repository.findApplicable(target, at);
  }

  async requireApplicable(
    target: ApprovalTarget,
    at: UtcTimestamp = this.#clock.now(),
  ): Promise<ApprovalRecord> {
    const approval = await this.findApplicable(target, at);
    if (!approval) throw new ApprovalRequiredError(target);
    return approval;
  }

  async #requireCurrent(tenantId: TenantId, approvalId: ApprovalId): Promise<ApprovalRecord> {
    const record = await this.#repository.get(tenantId, approvalId);
    if (!record) throw new ApprovalNotFoundError(approvalId);
    return this.#materializeExpiry(record);
  }

  async #materializeExpiry(record: ApprovalRecord): Promise<ApprovalRecord> {
    const at = this.#clock.now();
    if (
      (record.decision !== 'pending' && record.decision !== 'approved') ||
      record.expiresAt === null ||
      at < record.expiresAt
    ) {
      return record;
    }
    return (
      (await this.#repository.expire(record.tenantId, record.id, at, at)) ??
      (await this.#repository.get(record.tenantId, record.id)) ??
      record
    );
  }
}
