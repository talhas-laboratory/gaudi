import { describe, expect, it } from 'vitest';

import type { ActorId, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';
import {
  AcceptMissionEvaluator,
  EvaluationConflictError,
  EvaluatorExecutionError,
  EvaluatorScopeError,
  EvaluatorValidationError,
  StartRunEvaluator,
  all,
  assertEvaluationResult,
  atLeast,
  createEvaluationResult,
  defineEvaluator,
  runEvaluator,
  any,
  type ApprovalRecord,
  type AuthorizationDecision,
  type EvaluationContext,
  type EvaluationDecision,
  type EvaluationResult,
  type SeedEvaluationInput,
} from '@gaudi/kernel';

const tenantId = 'ten_00000001' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const actorId = 'act_00000001' as ActorId;
const targetId = 'mis_00000001' as GaudiId;
const approvalId = 'apr_00000001' as GaudiId;
const policySnapshotId = 'pol_00000001' as GaudiId;
const at = '2026-08-05T12:00:00.000Z' as UtcTimestamp;
const tomorrow = '2026-08-06T12:00:00.000Z' as UtcTimestamp;

const context: EvaluationContext = {
  tenantId,
  workspaceId,
  actorId,
  evaluatedAt: at,
  policySnapshotId,
};

const allow: AuthorizationDecision = {
  decision: 'ALLOW',
  ruleIds: ['role:operator'],
  reasons: ['Active operator capability matches'],
  evaluatorVersion: 'role-delegation-v1',
  policySnapshotId,
};

function result(
  decision: EvaluationDecision,
  evaluatorVersion = 'leaf-v1',
  overrides: Partial<Pick<EvaluationResult, 'ruleIds' | 'reasons' | 'evidenceRefs'>> = {},
): EvaluationResult {
  return createEvaluationResult({
    decision,
    ruleIds: overrides.ruleIds ?? [`rule.${decision.toLowerCase()}`],
    reasons: overrides.reasons ?? [`${decision} child`],
    evidenceRefs: overrides.evidenceRefs ?? [`evidence.${decision.toLowerCase()}`],
    evaluatorVersion,
    policySnapshotId,
    evaluatedAt: at,
  });
}

function leaf(
  id: string,
  decision: EvaluationDecision,
  overrides = {},
): ReturnType<typeof defineEvaluator> {
  return defineEvaluator({
    evaluatorId: id,
    evaluatorVersion: 'leaf-v1',
    evaluate: () => result(decision, 'leaf-v1', overrides),
  });
}

function approval(overrides: Partial<ApprovalRecord> = {}): ApprovalRecord {
  return {
    id: approvalId,
    tenantId,
    workspaceId,
    targetType: 'mission',
    targetId,
    targetRevision: 1,
    approverActorId: 'act_00000002' as ActorId,
    decision: 'approved',
    expiresAt: tomorrow,
    revokedAt: null,
    evidenceArtifactId: null,
    createdAt: at,
    updatedAt: at,
    ...overrides,
  };
}

function seedInput(overrides: Partial<SeedEvaluationInput> = {}): SeedEvaluationInput {
  return {
    workspace: {
      id: workspaceId,
      tenantId,
      name: 'Workspace',
      status: 'active',
      revision: 1,
      createdAt: at,
      updatedAt: at,
    },
    authorization: allow,
    target: {
      tenantId,
      workspaceId,
      targetType: 'mission',
      targetId,
      targetRevision: 1,
      currentRevision: 1,
    },
    approvals: [approval()],
    ...overrides,
  };
}

describe('versioned evaluator result contract', () => {
  it('creates immutable, schema-valid results and rejects malformed result metadata', () => {
    const created = result('PASS');
    expect(created).toMatchObject({
      schemaVersion: 1,
      decision: 'PASS',
      evaluatorVersion: 'leaf-v1',
      policySnapshotId,
      evaluatedAt: at,
    });
    expect(Object.isFrozen(created)).toBe(true);
    expect(Object.isFrozen(created.ruleIds)).toBe(true);
    expect(() =>
      assertEvaluationResult({
        ...created,
        ruleIds: ['duplicate', 'duplicate'],
      }),
    ).toThrow(EvaluatorValidationError);
    expect(() =>
      assertEvaluationResult({
        ...created,
        unexpected: true,
      }),
    ).toThrow(EvaluatorValidationError);
    expect(() =>
      assertEvaluationResult(created, { expectedEvaluatorVersion: 'other-v1', context }),
    ).toThrow(EvaluatorValidationError);
    expect(() =>
      assertEvaluationResult({ ...created, policySnapshotId: null }, { context }),
    ).toThrow(EvaluationConflictError);
  });
});

describe('deterministic evaluator composition', () => {
  it('uses conservative all/any truth tables and stable evidence aggregation', () => {
    const pass = leaf('pass', 'PASS', {
      ruleIds: ['shared', 'pass'],
      reasons: ['shared reason', 'pass reason'],
      evidenceRefs: ['shared-ref', 'pass-ref'],
    });
    const passAgain = leaf('pass-again', 'PASS');
    const fail = leaf('fail', 'FAIL', {
      ruleIds: ['shared', 'fail'],
      reasons: ['shared reason', 'fail reason'],
      evidenceRefs: ['shared-ref', 'fail-ref'],
    });
    const unknown = leaf('unknown', 'UNKNOWN');
    const blocked = leaf('blocked', 'BLOCKED');

    expect(
      all([pass, passAgain], { evaluatorId: 'test.all', evaluatorVersion: 'test-v1' }).evaluate(
        {},
        context,
      ).decision,
    ).toBe('PASS');
    expect(
      all([pass, unknown], {
        evaluatorId: 'test.all-unknown',
        evaluatorVersion: 'test-v1',
      }).evaluate({}, context).decision,
    ).toBe('UNKNOWN');
    expect(
      all([pass, fail], { evaluatorId: 'test.all-fail', evaluatorVersion: 'test-v1' }).evaluate(
        {},
        context,
      ).decision,
    ).toBe('FAIL');
    expect(
      all([fail, blocked], {
        evaluatorId: 'test.all-blocked',
        evaluatorVersion: 'test-v1',
      }).evaluate({}, context).decision,
    ).toBe('BLOCKED');
    expect(
      any([fail, unknown], {
        evaluatorId: 'test.any-unknown',
        evaluatorVersion: 'test-v1',
      }).evaluate({}, context).decision,
    ).toBe('UNKNOWN');
    expect(
      any([fail, blocked], {
        evaluatorId: 'test.any-blocked',
        evaluatorVersion: 'test-v1',
      }).evaluate({}, context).decision,
    ).toBe('BLOCKED');
    expect(
      any([fail, pass], { evaluatorId: 'test.any-pass', evaluatorVersion: 'test-v1' }).evaluate(
        {},
        context,
      ).decision,
    ).toBe('PASS');

    const aggregated = all([pass, fail], {
      evaluatorId: 'test.aggregate',
      evaluatorVersion: 'test-v1',
    }).evaluate({}, context);
    expect(aggregated.ruleIds).toEqual(['shared', 'pass', 'fail']);
    expect(aggregated.reasons).toEqual(['shared reason', 'pass reason', 'fail reason']);
    expect(aggregated.evidenceRefs).toEqual(['shared-ref', 'pass-ref', 'fail-ref']);
    expect(aggregated.evaluatorVersion).toBe('test-v1');
  });

  it('implements bounded atLeast and rejects invalid compositions', () => {
    const passA = leaf('pass-a', 'PASS');
    const passB = leaf('pass-b', 'PASS');
    const unknown = leaf('unknown-atleast', 'UNKNOWN');
    const blocked = leaf('blocked-atleast', 'BLOCKED');
    const fail = leaf('fail-atleast', 'FAIL');
    const failAgain = leaf('fail-atleast-again', 'FAIL');

    expect(
      atLeast(2, [passA, passB, fail], {
        evaluatorId: 'test.atleast-pass',
        evaluatorVersion: 'test-v1',
      }).evaluate({}, context).decision,
    ).toBe('PASS');
    expect(
      atLeast(2, [passA, unknown, fail], {
        evaluatorId: 'test.atleast-unknown',
        evaluatorVersion: 'test-v1',
      }).evaluate({}, context).decision,
    ).toBe('UNKNOWN');
    expect(
      atLeast(2, [passA, blocked, fail], {
        evaluatorId: 'test.atleast-blocked',
        evaluatorVersion: 'test-v1',
      }).evaluate({}, context).decision,
    ).toBe('BLOCKED');
    expect(
      atLeast(2, [passA, fail, failAgain], {
        evaluatorId: 'test.atleast-fail',
        evaluatorVersion: 'test-v1',
      }).evaluate({}, context).decision,
    ).toBe('FAIL');
    expect(() => all([])).toThrow(EvaluatorValidationError);
    expect(() => any([passA, passA])).toThrow(EvaluatorValidationError);
    expect(() => atLeast(0, [passA])).toThrow(EvaluatorValidationError);
    expect(() => atLeast(2, [passA])).toThrow(EvaluatorValidationError);
  });

  it('fails visibly for child exceptions and conflicting policy snapshots', () => {
    const throwing = defineEvaluator({
      evaluatorId: 'throwing',
      evaluatorVersion: 'throw-v1',
      evaluate: () => {
        throw new Error('secret implementation detail');
      },
    });
    expect(() => runEvaluator(throwing, {}, context)).toThrow(EvaluatorExecutionError);
    try {
      runEvaluator(throwing, {}, context);
    } catch (error) {
      expect(error).toMatchObject({ code: 'EVALUATION_FAILED' });
      expect((error as Error).message).not.toContain('secret implementation detail');
    }

    const wrongSnapshot = defineEvaluator({
      evaluatorId: 'wrong-snapshot',
      evaluatorVersion: 'wrong-v1',
      evaluate: () =>
        createEvaluationResult({
          ...result('PASS'),
          evaluatorVersion: 'wrong-v1',
          policySnapshotId: null,
        }),
    });
    expect(() => runEvaluator(wrongSnapshot, {}, context)).toThrow(EvaluationConflictError);
  });
});

describe('StartRun and AcceptMission seed evaluators', () => {
  it('passes only for active/current/authorized/exact-approved input', () => {
    const input = seedInput();
    const start = new StartRunEvaluator();
    const accept = new AcceptMissionEvaluator();
    expect(start.evaluate(input, context)).toMatchObject({
      decision: 'PASS',
      evaluatorVersion: 'start-run-v1',
    });
    expect(accept.evaluate(input, context)).toMatchObject({
      decision: 'PASS',
      evaluatorVersion: 'accept-mission-v1',
    });
    expect(input).toEqual(seedInput());
  });

  it('fails or blocks each governance prerequisite without mutating evidence', () => {
    const evaluator = new StartRunEvaluator();
    expect(
      evaluator.evaluate(
        seedInput({ workspace: { ...seedInput().workspace, status: 'suspended' } }),
        context,
      ).decision,
    ).toBe('FAIL');
    expect(
      evaluator.evaluate(
        seedInput({ authorization: { ...allow, decision: 'DENY', reasons: ['denied'] } }),
        context,
      ).decision,
    ).toBe('FAIL');
    expect(
      evaluator.evaluate(
        seedInput({
          authorization: { ...allow, decision: 'REQUIRE_APPROVAL', reasons: ['approval required'] },
        }),
        context,
      ).decision,
    ).toBe('BLOCKED');
    expect(
      evaluator.evaluate(
        seedInput({ target: { ...seedInput().target, currentRevision: 2 } }),
        context,
      ).decision,
    ).toBe('FAIL');
    expect(evaluator.evaluate(seedInput({ approvals: [] }), context).decision).toBe('BLOCKED');
    expect(
      evaluator.evaluate(seedInput({ approvals: [approval({ decision: 'pending' })] }), context)
        .decision,
    ).toBe('BLOCKED');
    expect(
      evaluator.evaluate(seedInput({ approvals: [approval({ expiresAt: at })] }), context).decision,
    ).toBe('BLOCKED');
    expect(
      evaluator.evaluate(seedInput({ approvals: [approval({ revokedAt: at })] }), context).decision,
    ).toBe('BLOCKED');
    expect(
      evaluator.evaluate(seedInput({ approvals: [approval({ targetRevision: 2 })] }), context)
        .decision,
    ).toBe('BLOCKED');
    const original = seedInput();
    const before = structuredClone(original);
    evaluator.evaluate(original, context);
    expect(original).toEqual(before);
  });

  it('rejects cross-scope input and policy conflicts before making a decision', () => {
    const evaluator = new AcceptMissionEvaluator();
    expect(() =>
      evaluator.evaluate(
        seedInput({
          workspace: { ...seedInput().workspace, tenantId: 'ten_00000002' as TenantId },
        }),
        context,
      ),
    ).toThrow(EvaluatorScopeError);
    expect(() =>
      evaluator.evaluate(
        seedInput({
          target: { ...seedInput().target, workspaceId: 'wsp_00000002' as WorkspaceId },
        }),
        context,
      ),
    ).toThrow(EvaluatorScopeError);
    expect(() =>
      evaluator.evaluate(
        seedInput({ authorization: { ...allow, policySnapshotId: null } }),
        context,
      ),
    ).toThrow(EvaluationConflictError);
  });
});
