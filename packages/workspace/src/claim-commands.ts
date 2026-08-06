import type {
  ActorId,
  CommandId,
  CorrelationId,
  ErrorCode,
  GaudiId,
  IdempotencyKey,
  TenantId,
  UtcTimestamp,
  WorkspaceId,
} from '@gaudi/contracts';

import type {
  ClaimRecord,
  ClaimRelationRecord,
  RegisterClaimInput,
  WorldModelId,
  WorldModelScope,
} from './world-model.js';

export const CLAIM_COMMAND_TYPES = [
  'ProposeClaim',
  'ValidateClaim',
  'DisputeClaim',
  'SupersedeClaim',
] as const;
export type ClaimCommandType = (typeof CLAIM_COMMAND_TYPES)[number];

export type ClaimCommandAction = ClaimCommandType;

export interface ClaimCommandScope extends WorldModelScope {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
}

/** Metadata needed to make a claim command and its event/outbox publication reproducible. */
export interface ClaimCommandMetadata {
  readonly commandId: CommandId;
  readonly idempotencyKey: IdempotencyKey;
  readonly actorId: ActorId;
  readonly issuedAt: UtcTimestamp;
  readonly correlationId: CorrelationId;
  readonly causationId: GaudiId | null;
  readonly eventId: GaudiId;
  readonly outboxMessageId: GaudiId;
}

export interface ProposeClaimCommand {
  readonly commandType: 'ProposeClaim';
  readonly scope: ClaimCommandScope;
  readonly metadata: ClaimCommandMetadata;
  readonly claim: RegisterClaimInput;
}

export interface ValidateClaimCommand {
  readonly commandType: 'ValidateClaim';
  readonly scope: ClaimCommandScope;
  readonly metadata: ClaimCommandMetadata;
  readonly targetClaimId: WorldModelId;
  readonly expectedRevision: number;
  /** A new immutable version; its semantic fields must equal the target. */
  readonly successor: RegisterClaimInput;
  readonly supersedesRelationId: WorldModelId;
}

export interface DisputeClaimCommand {
  readonly commandType: 'DisputeClaim';
  readonly scope: ClaimCommandScope;
  readonly metadata: ClaimCommandMetadata;
  readonly targetClaimId: WorldModelId;
  readonly expectedRevision: number;
  /** The existing claim whose evidence or interpretation is in conflict. */
  readonly againstClaimId: WorldModelId;
  /** A new immutable disputed version; its semantic fields must equal the target. */
  readonly successor: RegisterClaimInput;
  readonly supersedesRelationId: WorldModelId;
  readonly disputesRelationId: WorldModelId;
}

export interface SupersedeClaimCommand {
  readonly commandType: 'SupersedeClaim';
  readonly scope: ClaimCommandScope;
  readonly metadata: ClaimCommandMetadata;
  readonly targetClaimId: WorldModelId;
  readonly expectedRevision: number;
  /** A new immutable version that may change the target's semantic content. */
  readonly successor: RegisterClaimInput;
  readonly supersedesRelationId: WorldModelId;
}

export type ClaimCommand =
  | ProposeClaimCommand
  | ValidateClaimCommand
  | DisputeClaimCommand
  | SupersedeClaimCommand;

export interface ClaimAuthorizationContext {
  readonly action: ClaimCommandAction;
  readonly scope: ClaimCommandScope;
  readonly actorId: ActorId;
  readonly targetClaimId: WorldModelId | null;
  readonly expectedRevision: number | null;
}

export type ClaimAuthorizationDecisionKind = 'ALLOW' | 'DENY' | 'REQUIRE_APPROVAL';

export interface ClaimAuthorizationDecision {
  readonly decision: ClaimAuthorizationDecisionKind;
  readonly ruleIds: readonly string[];
  readonly reasons: readonly string[];
  readonly evaluatorVersion: string;
  readonly policySnapshotId: GaudiId | null;
}

/** The command service never supplies a default allow policy. */
export interface ClaimCommandAuthorizer {
  authorize(context: ClaimAuthorizationContext): Promise<ClaimAuthorizationDecision>;
}

export interface ClaimCommandResult {
  readonly commandId: CommandId;
  readonly commandType: ClaimCommandType;
  readonly scope: ClaimCommandScope;
  readonly claim: ClaimRecord;
  readonly previousClaim: ClaimRecord | null;
  readonly relations: readonly ClaimRelationRecord[];
  readonly authorization: ClaimAuthorizationDecision;
  readonly eventId: GaudiId;
  readonly outboxMessageId: GaudiId;
  readonly committedAt: UtcTimestamp;
}

export interface ClaimCommandService {
  execute(command: ClaimCommand): Promise<ClaimCommandResult>;
}

export class ClaimCommandError extends Error {
  readonly code: ErrorCode;
  readonly details?: Readonly<Record<string, unknown>>;

  constructor(code: ErrorCode, message: string, details?: Readonly<Record<string, unknown>>) {
    super(message);
    this.name = 'ClaimCommandError';
    this.code = code;
    if (details) this.details = details;
  }
}

export class ClaimCommandValidationError extends ClaimCommandError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super('VALIDATION_FAILED', message, details);
    this.name = 'ClaimCommandValidationError';
  }
}

export class ClaimCommandConflictError extends ClaimCommandError {
  constructor(
    message: string,
    code: 'CONFLICTED' | 'IDEMPOTENCY_CONFLICT' = 'CONFLICTED',
    details?: Readonly<Record<string, unknown>>,
  ) {
    super(code, message, details);
    this.name = 'ClaimCommandConflictError';
  }
}

export class ClaimCommandAuthorizationError extends ClaimCommandError {
  readonly decision: Exclude<ClaimAuthorizationDecisionKind, 'ALLOW'>;

  constructor(
    decision: Exclude<ClaimAuthorizationDecisionKind, 'ALLOW'>,
    authorization: ClaimAuthorizationDecision,
  ) {
    super(
      decision === 'REQUIRE_APPROVAL' ? 'APPROVAL_REQUIRED' : 'UNAUTHORIZED',
      decision === 'REQUIRE_APPROVAL'
        ? 'Claim command requires an explicit approval'
        : 'Claim command authorization was denied',
      {
        decision,
        ruleIds: authorization.ruleIds,
        reasons: authorization.reasons,
        evaluatorVersion: authorization.evaluatorVersion,
        policySnapshotId: authorization.policySnapshotId,
      },
    );
    this.name = 'ClaimCommandAuthorizationError';
    this.decision = decision;
  }
}
