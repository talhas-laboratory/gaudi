import type { ActorId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';

import type { AuthorizationDecision } from './command-bus.js';
import type { DelegationGrantRecord } from './delegation.js';
import type { RoleAssignmentRecord, RoleId, RoleRecord } from './identity.js';

export interface AuthorizationRequest {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly actorId: ActorId;
  readonly action: string;
  readonly object: string;
  readonly risk: number;
  readonly at: UtcTimestamp;
}

export interface RoleCapability {
  readonly roleId: RoleId;
  readonly actionScopes: readonly string[];
  readonly objectScopes: readonly string[];
  readonly riskLimit: number;
}

export interface RoleGrantEvidence {
  readonly role: RoleRecord;
  readonly assignment: RoleAssignmentRecord;
  readonly capability: RoleCapability;
}

export interface RoleDelegationEvaluatorOptions {
  readonly eligibleRoleStatuses?: readonly string[];
  readonly evaluatorVersion?: string;
}

const DEFAULT_ELIGIBLE_ROLE_STATUSES = ['active'] as const;
const DEFAULT_EVALUATOR_VERSION = 'role-delegation-v1';

function scopeMatches(scopes: readonly string[], requested: string): boolean {
  return scopes.some((scope) => scope === '*' || scope === requested);
}

function validRisk(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function activeAt(
  validFrom: UtcTimestamp,
  expiresAt: UtcTimestamp | null,
  revokedAt: UtcTimestamp | null,
  at: UtcTimestamp,
): boolean {
  return (
    validFrom <= at &&
    (expiresAt === null || at < expiresAt) &&
    (revokedAt === null || at < revokedAt)
  );
}

function activeGrantAt(grant: DelegationGrantRecord, at: UtcTimestamp): boolean {
  return (
    (grant.expiresAt === null || at < grant.expiresAt) &&
    (grant.revokedAt === null || at < grant.revokedAt)
  );
}

function capabilityMatches(
  capability: RoleCapability,
  action: string,
  object: string,
  risk: number,
): boolean {
  return (
    scopeMatches(capability.actionScopes, action) &&
    scopeMatches(capability.objectScopes, object) &&
    validRisk(capability.riskLimit) &&
    risk <= capability.riskLimit
  );
}

function grantMatches(grant: DelegationGrantRecord, request: AuthorizationRequest): boolean {
  return (
    grant.tenantId === request.tenantId &&
    grant.workspaceId === request.workspaceId &&
    grant.granteeActorId === request.actorId &&
    scopeMatches([grant.actionScope], request.action) &&
    scopeMatches([grant.objectScope], request.object) &&
    validRisk(grant.riskLimit) &&
    request.risk <= grant.riskLimit &&
    activeGrantAt(grant, request.at)
  );
}

export class RoleDelegationEvaluator {
  readonly #eligibleRoleStatuses: readonly string[];
  readonly #evaluatorVersion: string;

  constructor(options: RoleDelegationEvaluatorOptions = {}) {
    this.#eligibleRoleStatuses = options.eligibleRoleStatuses ?? DEFAULT_ELIGIBLE_ROLE_STATUSES;
    this.#evaluatorVersion = options.evaluatorVersion ?? DEFAULT_EVALUATOR_VERSION;
  }

  evaluate(
    request: AuthorizationRequest,
    roleEvidence: readonly RoleGrantEvidence[],
    delegationGrants: readonly DelegationGrantRecord[],
  ): AuthorizationDecision {
    const deny = (reason: string): AuthorizationDecision => ({
      decision: 'DENY',
      ruleIds: ['role-delegation.default-deny'],
      reasons: [reason],
      evaluatorVersion: this.#evaluatorVersion,
      policySnapshotId: null,
    });

    if (!validRisk(request.risk)) return deny('Requested risk is not a non-negative safe integer');
    if (request.action.length === 0 || request.object.length === 0) {
      return deny('Action and object scopes are required');
    }

    const activeRoles = roleEvidence.filter(
      ({ role, assignment, capability }) =>
        role.tenantId === request.tenantId &&
        assignment.tenantId === request.tenantId &&
        assignment.workspaceId === request.workspaceId &&
        assignment.actorId === request.actorId &&
        role.id === assignment.roleId &&
        capability.roleId === role.id &&
        this.#eligibleRoleStatuses.includes(role.status) &&
        activeAt(assignment.validFrom, assignment.expiresAt, assignment.revokedAt, request.at),
    );

    const direct = activeRoles.find(({ capability }) =>
      capabilityMatches(capability, request.action, request.object, request.risk),
    );
    if (direct) {
      return {
        decision: 'ALLOW',
        ruleIds: [`role:${direct.role.id}`],
        reasons: ['Active role capability matches action, object, and risk'],
        evaluatorVersion: this.#evaluatorVersion,
        policySnapshotId: null,
      };
    }

    const delegated = delegationGrants.find((grant) => {
      if (!grantMatches(grant, request)) return false;
      const grantor = roleEvidence.filter(
        ({ role, assignment, capability }) =>
          role.tenantId === request.tenantId &&
          assignment.tenantId === request.tenantId &&
          assignment.workspaceId === request.workspaceId &&
          assignment.actorId === grant.grantorActorId &&
          role.id === assignment.roleId &&
          capability.roleId === role.id &&
          this.#eligibleRoleStatuses.includes(role.status) &&
          activeAt(assignment.validFrom, assignment.expiresAt, assignment.revokedAt, request.at),
      );
      return grantor.some(
        ({ capability }) =>
          capability.riskLimit >= grant.riskLimit &&
          capabilityMatches(capability, request.action, request.object, grant.riskLimit),
      );
    });
    if (delegated) {
      return {
        decision: 'ALLOW',
        ruleIds: [`delegation:${delegated.id}`],
        reasons: ['One-hop delegation is bounded by an active grantor capability'],
        evaluatorVersion: this.#evaluatorVersion,
        policySnapshotId: null,
      };
    }

    return deny('No active role or bounded delegation matches the request');
  }
}
