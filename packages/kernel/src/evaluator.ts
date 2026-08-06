import {
  ActorIdSchema,
  checkSchema,
  EvaluationResultSchema,
  GaudiIdSchema,
  TenantIdSchema,
  UtcTimestampSchema,
  WorkspaceIdSchema,
  type ActorId,
  type GaudiId,
  type TenantId,
  type UtcTimestamp,
  type WorkspaceId,
} from '@gaudi/contracts';

import { CommandBusError, type AuthorizationDecision } from './command-bus.js';
import type { ApprovalRecord, ApprovalDecision } from './approval.js';
import type { WorkspaceRecord, WorkspaceStatus } from './identity.js';

export const EVALUATION_RESULT_SCHEMA_VERSION = 1 as const;

export type EvaluationDecision = 'PASS' | 'FAIL' | 'UNKNOWN' | 'BLOCKED';

export interface EvaluationResult {
  readonly schemaVersion: typeof EVALUATION_RESULT_SCHEMA_VERSION;
  readonly decision: EvaluationDecision;
  readonly ruleIds: readonly string[];
  readonly reasons: readonly string[];
  readonly evidenceRefs: readonly string[];
  readonly evaluatorVersion: string;
  readonly policySnapshotId: GaudiId | null;
  readonly evaluatedAt: UtcTimestamp;
}

export interface EvaluationContext {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly actorId: ActorId;
  readonly evaluatedAt: UtcTimestamp;
  readonly policySnapshotId: GaudiId | null;
}

export interface EvaluationResultInput {
  readonly decision: EvaluationDecision;
  readonly ruleIds: readonly string[];
  readonly reasons: readonly string[];
  readonly evidenceRefs: readonly string[];
  readonly evaluatorVersion: string;
  readonly policySnapshotId: GaudiId | null;
  readonly evaluatedAt: UtcTimestamp;
}

export interface KernelEvaluator<TInput> {
  readonly evaluatorId: string;
  readonly evaluatorVersion: string;
  evaluate(input: TInput, context: EvaluationContext): EvaluationResult;
}

export interface EvaluatorDefinition<TInput> {
  readonly evaluatorId: string;
  readonly evaluatorVersion: string;
  evaluate(input: TInput, context: EvaluationContext): EvaluationResult;
}

export interface EvaluatorCompositionOptions {
  readonly evaluatorId?: string;
  readonly evaluatorVersion?: string;
}

export class EvaluatorValidationError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION_FAILED', message, details ? { details } : undefined);
    this.name = 'EvaluatorValidationError';
  }
}

export class EvaluatorExecutionError extends CommandBusError {
  readonly evaluatorId: string;
  readonly evaluatorVersion: string;

  constructor(evaluatorId: string, evaluatorVersion: string) {
    super('EVALUATION_FAILED', `Evaluator ${evaluatorId} failed`, {
      details: { evaluatorId, evaluatorVersion },
    });
    this.name = 'EvaluatorExecutionError';
    this.evaluatorId = evaluatorId;
    this.evaluatorVersion = evaluatorVersion;
  }
}

export class EvaluationConflictError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('CONFLICTED', message, details ? { details } : undefined);
    this.name = 'EvaluationConflictError';
  }
}

export class EvaluatorScopeError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('TENANT_SCOPE_VIOLATION', message, details ? { details } : undefined);
    this.name = 'EvaluatorScopeError';
  }
}

const EVALUATION_DECISIONS = new Set<EvaluationDecision>(['PASS', 'FAIL', 'UNKNOWN', 'BLOCKED']);
const WORKSPACE_STATUSES = new Set<WorkspaceStatus>([
  'provisioning',
  'active',
  'suspended',
  'archived',
]);
const APPROVAL_DECISIONS = new Set<ApprovalDecision>([
  'pending',
  'approved',
  'rejected',
  'expired',
  'revoked',
]);
const EVALUATOR_ID_PATTERN = /^[A-Za-z][A-Za-z0-9._:-]{0,127}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertEvaluatorIdentity(evaluatorId: string, evaluatorVersion: string): void {
  if (!EVALUATOR_ID_PATTERN.test(evaluatorId)) {
    throw new EvaluatorValidationError(`Invalid evaluator ID: ${evaluatorId}`);
  }
  if (evaluatorVersion.trim().length === 0 || evaluatorVersion.length > 128) {
    throw new EvaluatorValidationError(
      'Evaluator version must be a non-empty string of at most 128 characters',
    );
  }
}

function assertUniqueStrings(values: readonly string[], field: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (value.trim().length === 0) {
      throw new EvaluatorValidationError(`${field} must not contain empty strings`, { field });
    }
    if (seen.has(value)) {
      throw new EvaluatorValidationError(`${field} must not contain duplicates`, { field, value });
    }
    seen.add(value);
  }
}

export function assertEvaluationContext(context: EvaluationContext): void {
  if (!isRecord(context)) {
    throw new EvaluatorValidationError('Evaluation context must be an object');
  }
  if (!checkSchema(TenantIdSchema, context.tenantId)) {
    throw new EvaluatorValidationError('Evaluation tenant ID is invalid');
  }
  if (!checkSchema(WorkspaceIdSchema, context.workspaceId)) {
    throw new EvaluatorValidationError('Evaluation workspace ID is invalid');
  }
  if (!checkSchema(ActorIdSchema, context.actorId)) {
    throw new EvaluatorValidationError('Evaluation actor ID is invalid');
  }
  if (!checkSchema(UtcTimestampSchema, context.evaluatedAt)) {
    throw new EvaluatorValidationError('Evaluation timestamp must be UTC');
  }
  if (context.policySnapshotId !== null && !checkSchema(GaudiIdSchema, context.policySnapshotId)) {
    throw new EvaluatorValidationError('Evaluation policy snapshot ID is invalid');
  }
}

export function assertEvaluationResult(
  value: unknown,
  options: {
    readonly expectedEvaluatorVersion?: string;
    readonly context?: EvaluationContext;
  } = {},
): EvaluationResult {
  if (!checkSchema(EvaluationResultSchema, value)) {
    throw new EvaluatorValidationError(
      'Evaluator returned a result that does not match the versioned result schema',
    );
  }

  const result = value as EvaluationResult;
  if (!EVALUATION_DECISIONS.has(result.decision)) {
    throw new EvaluatorValidationError(`Unsupported evaluator decision: ${result.decision}`);
  }
  assertUniqueStrings(result.ruleIds, 'ruleIds');
  assertUniqueStrings(result.evidenceRefs, 'evidenceRefs');
  if (options.expectedEvaluatorVersion !== undefined) {
    if (result.evaluatorVersion !== options.expectedEvaluatorVersion) {
      throw new EvaluatorValidationError(
        'Evaluator result version does not match the evaluator implementation',
        {
          expectedEvaluatorVersion: options.expectedEvaluatorVersion,
          actualEvaluatorVersion: result.evaluatorVersion,
        },
      );
    }
  }
  if (options.context) {
    assertEvaluationContext(options.context);
    if (result.policySnapshotId !== options.context.policySnapshotId) {
      throw new EvaluationConflictError(
        'Evaluator result uses a different policy snapshot than its context',
        {
          expectedPolicySnapshotId: options.context.policySnapshotId,
          actualPolicySnapshotId: result.policySnapshotId,
        },
      );
    }
    if (result.evaluatedAt !== options.context.evaluatedAt) {
      throw new EvaluationConflictError('Evaluator result timestamp does not match its context', {
        expectedEvaluatedAt: options.context.evaluatedAt,
        actualEvaluatedAt: result.evaluatedAt,
      });
    }
  }
  return result;
}

export const validateEvaluationResult = assertEvaluationResult;

export function createEvaluationResult(input: EvaluationResultInput): EvaluationResult {
  const result: EvaluationResult = Object.freeze({
    schemaVersion: EVALUATION_RESULT_SCHEMA_VERSION,
    decision: input.decision,
    ruleIds: Object.freeze([...input.ruleIds]),
    reasons: Object.freeze([...input.reasons]),
    evidenceRefs: Object.freeze([...input.evidenceRefs]),
    evaluatorVersion: input.evaluatorVersion,
    policySnapshotId: input.policySnapshotId,
    evaluatedAt: input.evaluatedAt,
  });
  return assertEvaluationResult(result);
}

function isKnownEvaluatorError(
  error: unknown,
): error is
  | EvaluatorValidationError
  | EvaluatorExecutionError
  | EvaluationConflictError
  | EvaluatorScopeError {
  return (
    error instanceof EvaluatorValidationError ||
    error instanceof EvaluatorExecutionError ||
    error instanceof EvaluationConflictError ||
    error instanceof EvaluatorScopeError
  );
}

export function defineEvaluator<TInput>(
  definition: EvaluatorDefinition<TInput>,
): KernelEvaluator<TInput> {
  assertEvaluatorIdentity(definition.evaluatorId, definition.evaluatorVersion);
  return Object.freeze({
    evaluatorId: definition.evaluatorId,
    evaluatorVersion: definition.evaluatorVersion,
    evaluate(input: TInput, context: EvaluationContext): EvaluationResult {
      assertEvaluationContext(context);
      try {
        return assertEvaluationResult(definition.evaluate(input, context), {
          expectedEvaluatorVersion: definition.evaluatorVersion,
          context,
        });
      } catch (error) {
        if (isKnownEvaluatorError(error)) throw error;
        throw new EvaluatorExecutionError(definition.evaluatorId, definition.evaluatorVersion);
      }
    },
  });
}

export function runEvaluator<TInput>(
  evaluator: KernelEvaluator<TInput>,
  input: TInput,
  context: EvaluationContext,
): EvaluationResult {
  assertEvaluationContext(context);
  try {
    return assertEvaluationResult(evaluator.evaluate(input, context), {
      expectedEvaluatorVersion: evaluator.evaluatorVersion,
      context,
    });
  } catch (error) {
    if (isKnownEvaluatorError(error)) throw error;
    throw new EvaluatorExecutionError(evaluator.evaluatorId, evaluator.evaluatorVersion);
  }
}

function mergeUnique(results: readonly EvaluationResult[], field: 'ruleIds' | 'evidenceRefs') {
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const result of results) {
    for (const value of result[field]) {
      if (!seen.has(value)) {
        seen.add(value);
        merged.push(value);
      }
    }
  }
  return merged;
}

function mergeReasons(results: readonly EvaluationResult[]): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const result of results) {
    for (const reason of result.reasons) {
      if (!seen.has(reason)) {
        seen.add(reason);
        merged.push(reason);
      }
    }
  }
  return merged;
}

function compositionDecision(
  kind: 'all' | 'any' | 'atLeast',
  results: readonly EvaluationResult[],
  threshold?: number,
): EvaluationDecision {
  const counts = {
    pass: results.filter((result) => result.decision === 'PASS').length,
    fail: results.filter((result) => result.decision === 'FAIL').length,
    unknown: results.filter((result) => result.decision === 'UNKNOWN').length,
    blocked: results.filter((result) => result.decision === 'BLOCKED').length,
  };

  if (kind === 'all') {
    if (counts.blocked > 0) return 'BLOCKED';
    if (counts.fail > 0) return 'FAIL';
    if (counts.unknown > 0) return 'UNKNOWN';
    return 'PASS';
  }

  if (kind === 'any') {
    if (counts.pass > 0) return 'PASS';
    if (counts.blocked > 0) return 'BLOCKED';
    if (counts.unknown > 0) return 'UNKNOWN';
    return 'FAIL';
  }

  if (threshold === undefined) {
    throw new EvaluatorValidationError('atLeast composition requires a threshold');
  }
  if (counts.pass >= threshold) return 'PASS';
  const possible = counts.pass + counts.unknown;
  if (possible < threshold) return counts.blocked > 0 ? 'BLOCKED' : 'FAIL';
  return counts.blocked > 0 ? 'BLOCKED' : 'UNKNOWN';
}

function validateCompositionChildren<TInput>(evaluators: readonly KernelEvaluator<TInput>[]): void {
  if (evaluators.length === 0) {
    throw new EvaluatorValidationError('Evaluator composition must contain at least one child');
  }
  const ids = new Set<string>();
  for (const evaluator of evaluators) {
    assertEvaluatorIdentity(evaluator.evaluatorId, evaluator.evaluatorVersion);
    if (ids.has(evaluator.evaluatorId)) {
      throw new EvaluatorValidationError(
        'Evaluator composition cannot contain duplicate child IDs',
        {
          evaluatorId: evaluator.evaluatorId,
        },
      );
    }
    ids.add(evaluator.evaluatorId);
  }
}

function compositionIdentity(
  kind: 'all' | 'any' | 'atLeast',
  count: number | undefined,
  options: EvaluatorCompositionOptions | undefined,
): { evaluatorId: string; evaluatorVersion: string } {
  const evaluatorId =
    options?.evaluatorId ?? `composition.${kind}${count === undefined ? '' : `.${count}`}`;
  const evaluatorVersion = options?.evaluatorVersion ?? 'composition-v1';
  assertEvaluatorIdentity(evaluatorId, evaluatorVersion);
  return { evaluatorId, evaluatorVersion };
}

function compose<TInput>(
  kind: 'all' | 'any' | 'atLeast',
  evaluators: readonly KernelEvaluator<TInput>[],
  options?: EvaluatorCompositionOptions,
  threshold?: number,
): KernelEvaluator<TInput> {
  validateCompositionChildren(evaluators);
  if (kind === 'atLeast' && (threshold === undefined || !Number.isSafeInteger(threshold))) {
    throw new EvaluatorValidationError('atLeast threshold must be a safe integer');
  }
  if (kind === 'atLeast' && (threshold as number) < 1) {
    throw new EvaluatorValidationError('atLeast threshold must be at least one');
  }
  if (kind === 'atLeast' && (threshold as number) > evaluators.length) {
    throw new EvaluatorValidationError('atLeast threshold cannot exceed child evaluator count');
  }
  const identity = compositionIdentity(kind, threshold, options);
  const children = Object.freeze([...evaluators]);
  return defineEvaluator({
    evaluatorId: identity.evaluatorId,
    evaluatorVersion: identity.evaluatorVersion,
    evaluate(input, context) {
      const results = children.map((evaluator) => runEvaluator(evaluator, input, context));
      return createEvaluationResult({
        decision: compositionDecision(kind, results, threshold),
        ruleIds: mergeUnique(results, 'ruleIds'),
        reasons: mergeReasons(results),
        evidenceRefs: mergeUnique(results, 'evidenceRefs'),
        evaluatorVersion: identity.evaluatorVersion,
        policySnapshotId: context.policySnapshotId,
        evaluatedAt: context.evaluatedAt,
      });
    },
  });
}

export function all<TInput>(
  evaluators: readonly KernelEvaluator<TInput>[],
  options?: EvaluatorCompositionOptions,
): KernelEvaluator<TInput> {
  return compose('all', evaluators, options);
}

export function any<TInput>(
  evaluators: readonly KernelEvaluator<TInput>[],
  options?: EvaluatorCompositionOptions,
): KernelEvaluator<TInput> {
  return compose('any', evaluators, options);
}

export function atLeast<TInput>(
  threshold: number,
  evaluators: readonly KernelEvaluator<TInput>[],
  options?: EvaluatorCompositionOptions,
): KernelEvaluator<TInput> {
  return compose('atLeast', evaluators, options, threshold);
}

export const allOf = all;
export const anyOf = any;

export interface SeedEvaluationTarget {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly targetType: string;
  readonly targetId: GaudiId;
  readonly targetRevision: number;
  readonly currentRevision: number | null;
}

export interface SeedEvaluationInput {
  readonly workspace: Pick<WorkspaceRecord, 'id' | 'tenantId' | 'status' | 'revision'>;
  readonly authorization: AuthorizationDecision;
  readonly target: SeedEvaluationTarget;
  readonly approvals: readonly ApprovalRecord[];
}

export type StartRunEvaluatorInput = SeedEvaluationInput;
export type AcceptMissionEvaluatorInput = SeedEvaluationInput;

export interface SeedEvaluatorOptions {
  readonly evaluatorId?: string;
  readonly evaluatorVersion?: string;
}

interface CheckParts {
  readonly decision: EvaluationDecision;
  readonly ruleIds: readonly string[];
  readonly reasons: readonly string[];
  readonly evidenceRefs: readonly string[];
}

function checkResult(
  evaluatorVersion: string,
  parts: CheckParts,
  context: EvaluationContext,
): EvaluationResult {
  return createEvaluationResult({
    ...parts,
    evaluatorVersion,
    policySnapshotId: context.policySnapshotId,
    evaluatedAt: context.evaluatedAt,
  });
}

function checkEvaluator(
  evaluatorId: string,
  evaluatorVersion: string,
  check: (input: SeedEvaluationInput, context: EvaluationContext) => CheckParts,
): KernelEvaluator<SeedEvaluationInput> {
  return defineEvaluator({
    evaluatorId,
    evaluatorVersion,
    evaluate(input, context) {
      return checkResult(evaluatorVersion, check(input, context), context);
    },
  });
}

function validRevision(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}

function assertAuthorizationShape(
  authorization: AuthorizationDecision,
  context: EvaluationContext,
): void {
  if (!isRecord(authorization)) {
    throw new EvaluatorValidationError('Authorization decision must be an object');
  }
  if (!['ALLOW', 'DENY', 'REQUIRE_APPROVAL'].includes(authorization.decision)) {
    throw new EvaluatorValidationError('Authorization decision is invalid');
  }
  if (!Array.isArray(authorization.ruleIds) || !Array.isArray(authorization.reasons)) {
    throw new EvaluatorValidationError(
      'Authorization decision must contain rule and reason arrays',
    );
  }
  if (authorization.ruleIds.length === 0 || authorization.reasons.length === 0) {
    throw new EvaluatorValidationError('Authorization decision must contain rule IDs and reasons');
  }
  assertUniqueStrings(authorization.ruleIds, 'authorization.ruleIds');
  for (const reason of authorization.reasons) {
    if (reason.trim().length === 0) {
      throw new EvaluatorValidationError('Authorization reasons must not be empty');
    }
  }
  if (
    typeof authorization.evaluatorVersion !== 'string' ||
    authorization.evaluatorVersion.trim().length === 0
  ) {
    throw new EvaluatorValidationError('Authorization evaluator version must not be empty');
  }
  if (authorization.policySnapshotId !== context.policySnapshotId) {
    throw new EvaluationConflictError(
      'Authorization and evaluation context use different policy snapshots',
      {
        authorizationPolicySnapshotId: authorization.policySnapshotId,
        contextPolicySnapshotId: context.policySnapshotId,
      },
    );
  }
}

function assertApprovalShape(approval: ApprovalRecord): void {
  if (!isRecord(approval)) {
    throw new EvaluatorValidationError('Approval evidence must be an object');
  }
  if (!checkSchema(GaudiIdSchema, approval.id)) {
    throw new EvaluatorValidationError('Approval ID is invalid');
  }
  if (!checkSchema(TenantIdSchema, approval.tenantId)) {
    throw new EvaluatorValidationError('Approval tenant ID is invalid');
  }
  if (!checkSchema(WorkspaceIdSchema, approval.workspaceId)) {
    throw new EvaluatorValidationError('Approval workspace ID is invalid');
  }
  if (!checkSchema(GaudiIdSchema, approval.targetId)) {
    throw new EvaluatorValidationError('Approval target ID is invalid');
  }
  if (!checkSchema(ActorIdSchema, approval.approverActorId)) {
    throw new EvaluatorValidationError('Approval approver ID is invalid');
  }
  if (
    typeof approval.targetType !== 'string' ||
    approval.targetType.trim().length === 0 ||
    !validRevision(approval.targetRevision)
  ) {
    throw new EvaluatorValidationError('Approval target type and revision are required');
  }
  if (!APPROVAL_DECISIONS.has(approval.decision)) {
    throw new EvaluatorValidationError('Approval decision is invalid');
  }
  if (
    !checkSchema(UtcTimestampSchema, approval.createdAt) ||
    !checkSchema(UtcTimestampSchema, approval.updatedAt)
  ) {
    throw new EvaluatorValidationError('Approval timestamps must be UTC');
  }
  if (approval.expiresAt !== null && !checkSchema(UtcTimestampSchema, approval.expiresAt)) {
    throw new EvaluatorValidationError('Approval expiry timestamp must be UTC');
  }
  if (approval.revokedAt !== null && !checkSchema(UtcTimestampSchema, approval.revokedAt)) {
    throw new EvaluatorValidationError('Approval revocation timestamp must be UTC');
  }
}

function assertSeedInput(input: SeedEvaluationInput, context: EvaluationContext): void {
  assertEvaluationContext(context);
  if (!isRecord(input) || !isRecord(input.workspace) || !isRecord(input.target)) {
    throw new EvaluatorValidationError('Seed evaluator input is not a valid record');
  }
  if (
    input.workspace.tenantId !== context.tenantId ||
    input.workspace.id !== context.workspaceId ||
    input.target.tenantId !== context.tenantId ||
    input.target.workspaceId !== context.workspaceId
  ) {
    throw new EvaluatorScopeError(
      'Seed evaluator input crosses the evaluation tenant/workspace scope',
      {
        contextTenantId: context.tenantId,
        contextWorkspaceId: context.workspaceId,
      },
    );
  }
  if (!checkSchema(GaudiIdSchema, input.target.targetId)) {
    throw new EvaluatorValidationError('Seed evaluator target ID is invalid');
  }
  if (typeof input.target.targetType !== 'string' || input.target.targetType.trim().length === 0) {
    throw new EvaluatorValidationError('Seed evaluator target type is required');
  }
  if (!validRevision(input.target.targetRevision)) {
    throw new EvaluatorValidationError(
      'Seed evaluator target revision must be a positive safe integer',
    );
  }
  if (input.target.currentRevision !== null && !validRevision(input.target.currentRevision)) {
    throw new EvaluatorValidationError(
      'Seed evaluator current revision must be null or a positive safe integer',
    );
  }
  if (!validRevision(input.workspace.revision)) {
    throw new EvaluatorValidationError(
      'Seed evaluator workspace revision must be a positive safe integer',
    );
  }
  if (!WORKSPACE_STATUSES.has(input.workspace.status)) {
    throw new EvaluatorValidationError('Seed evaluator workspace status is invalid');
  }
  assertAuthorizationShape(input.authorization, context);
  if (!Array.isArray(input.approvals)) {
    throw new EvaluatorValidationError('Seed evaluator approvals must be an array');
  }
  for (const approval of input.approvals) assertApprovalShape(approval);
}

function workspaceCheck(input: SeedEvaluationInput): CheckParts {
  if (input.workspace.status === 'active') {
    return {
      decision: 'PASS',
      ruleIds: ['workspace.active'],
      reasons: ['Workspace is active'],
      evidenceRefs: [`workspace:${input.workspace.id}`],
    };
  }
  return {
    decision: 'FAIL',
    ruleIds: ['workspace.active'],
    reasons: [`Workspace status ${input.workspace.status} does not permit governed work`],
    evidenceRefs: [`workspace:${input.workspace.id}`],
  };
}

function authorizationCheck(input: SeedEvaluationInput): CheckParts {
  if (input.authorization.decision === 'ALLOW') {
    return {
      decision: 'PASS',
      ruleIds: input.authorization.ruleIds,
      reasons: input.authorization.reasons,
      evidenceRefs: [],
    };
  }
  if (input.authorization.decision === 'REQUIRE_APPROVAL') {
    return {
      decision: 'BLOCKED',
      ruleIds: input.authorization.ruleIds,
      reasons: input.authorization.reasons,
      evidenceRefs: [],
    };
  }
  return {
    decision: 'FAIL',
    ruleIds: input.authorization.ruleIds,
    reasons: input.authorization.reasons,
    evidenceRefs: [],
  };
}

function targetRevisionCheck(input: SeedEvaluationInput): CheckParts {
  if (input.target.currentRevision === null) {
    return {
      decision: 'UNKNOWN',
      ruleIds: ['target.revision.current'],
      reasons: ['Current target revision is unavailable'],
      evidenceRefs: [`target:${input.target.targetId}`],
    };
  }
  if (input.target.currentRevision === input.target.targetRevision) {
    return {
      decision: 'PASS',
      ruleIds: ['target.revision.current'],
      reasons: ['Target revision is current'],
      evidenceRefs: [`target:${input.target.targetId}@${input.target.targetRevision}`],
    };
  }
  return {
    decision: 'FAIL',
    ruleIds: ['target.revision.current'],
    reasons: [
      `Target revision ${input.target.targetRevision} is stale; current revision is ${input.target.currentRevision}`,
    ],
    evidenceRefs: [`target:${input.target.targetId}@${input.target.targetRevision}`],
  };
}

function approvalIsCurrent(approval: ApprovalRecord, at: UtcTimestamp): boolean {
  return (
    approval.decision === 'approved' &&
    (approval.expiresAt === null || at < approval.expiresAt) &&
    (approval.revokedAt === null || at < approval.revokedAt)
  );
}

function approvalCheck(input: SeedEvaluationInput, context: EvaluationContext): CheckParts {
  const exact = input.approvals.filter(
    (approval) =>
      approval.tenantId === context.tenantId &&
      approval.workspaceId === context.workspaceId &&
      approval.targetType === input.target.targetType &&
      approval.targetId === input.target.targetId &&
      approval.targetRevision === input.target.targetRevision,
  );
  const current = exact.find((approval) => approvalIsCurrent(approval, context.evaluatedAt));
  if (current) {
    return {
      decision: 'PASS',
      ruleIds: ['approval.current'],
      reasons: ['An approved, unexpired, unrevoked exact-target approval is present'],
      evidenceRefs: [current.id],
    };
  }
  const state = exact[0]?.decision ?? 'missing';
  const detail =
    state === 'missing' ? 'No approval matches the exact target revision' : `Approval is ${state}`;
  return {
    decision: 'BLOCKED',
    ruleIds: ['approval.current'],
    reasons: [detail],
    evidenceRefs: exact.map((approval) => approval.id),
  };
}

function seedEvaluator(
  kind: 'start-run' | 'accept-mission',
  options: SeedEvaluatorOptions,
): KernelEvaluator<SeedEvaluationInput> {
  const evaluatorId = options.evaluatorId ?? kind;
  const evaluatorVersion = options.evaluatorVersion ?? `${kind}-v1`;
  const checks = [
    checkEvaluator(`${kind}.workspace-active`, `${evaluatorVersion}.workspace-active`, (input) =>
      workspaceCheck(input),
    ),
    checkEvaluator(`${kind}.authorization`, `${evaluatorVersion}.authorization`, (input) =>
      authorizationCheck(input),
    ),
    checkEvaluator(`${kind}.target-revision`, `${evaluatorVersion}.target-revision`, (input) =>
      targetRevisionCheck(input),
    ),
    checkEvaluator(`${kind}.approval`, `${evaluatorVersion}.approval`, (input, context) =>
      approvalCheck(input, context),
    ),
  ];
  const composed = all(checks, { evaluatorId, evaluatorVersion });
  return defineEvaluator({
    evaluatorId,
    evaluatorVersion,
    evaluate(input, context) {
      assertSeedInput(input, context);
      return composed.evaluate(input, context);
    },
  });
}

export class StartRunEvaluator implements KernelEvaluator<StartRunEvaluatorInput> {
  readonly evaluatorId: string;
  readonly evaluatorVersion: string;
  readonly #delegate: KernelEvaluator<SeedEvaluationInput>;

  constructor(options: SeedEvaluatorOptions = {}) {
    this.evaluatorId = options.evaluatorId ?? 'start-run';
    this.evaluatorVersion = options.evaluatorVersion ?? 'start-run-v1';
    this.#delegate = seedEvaluator('start-run', {
      evaluatorId: this.evaluatorId,
      evaluatorVersion: this.evaluatorVersion,
    });
  }

  evaluate(input: StartRunEvaluatorInput, context: EvaluationContext): EvaluationResult {
    return runEvaluator(this.#delegate, input, context);
  }
}

export class AcceptMissionEvaluator implements KernelEvaluator<AcceptMissionEvaluatorInput> {
  readonly evaluatorId: string;
  readonly evaluatorVersion: string;
  readonly #delegate: KernelEvaluator<SeedEvaluationInput>;

  constructor(options: SeedEvaluatorOptions = {}) {
    this.evaluatorId = options.evaluatorId ?? 'accept-mission';
    this.evaluatorVersion = options.evaluatorVersion ?? 'accept-mission-v1';
    this.#delegate = seedEvaluator('accept-mission', {
      evaluatorId: this.evaluatorId,
      evaluatorVersion: this.evaluatorVersion,
    });
  }

  evaluate(input: AcceptMissionEvaluatorInput, context: EvaluationContext): EvaluationResult {
    return runEvaluator(this.#delegate, input, context);
  }
}

export function createStartRunEvaluator(options: SeedEvaluatorOptions = {}): StartRunEvaluator {
  return new StartRunEvaluator(options);
}

export function createAcceptMissionEvaluator(
  options: SeedEvaluatorOptions = {},
): AcceptMissionEvaluator {
  return new AcceptMissionEvaluator(options);
}
