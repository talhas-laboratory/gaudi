import {
  checkSchema,
  hashCanonicalJson,
  UtcTimestampSchema,
  type ActorId,
  type GaudiId,
  type TenantId,
  type UtcTimestamp,
  type WorkspaceId,
} from '@gaudi/contracts';

import { CommandBusError, type AuthorizationDecision } from './command-bus.js';

export type PolicyDefinitionId = GaudiId;
export type PolicySnapshotId = GaudiId;
export type PolicyOverrideId = GaudiId;

export type PolicyScopeType = 'tenant' | 'workspace';
export type PolicyDefinitionStatus = 'draft' | 'active' | 'superseded' | 'retired';
export type PolicyBody = Readonly<Record<string, unknown>>;

export interface PolicyDefinition {
  readonly id: PolicyDefinitionId;
  readonly tenantId: TenantId;
  readonly scopeType: PolicyScopeType;
  readonly scopeId: TenantId | WorkspaceId;
  readonly policyType: string;
  readonly version: number;
  readonly body: PolicyBody;
  readonly contentHash: string;
  readonly status: PolicyDefinitionStatus;
  readonly createdAt: UtcTimestamp;
}

export interface CreatePolicyDefinitionInput {
  readonly id: PolicyDefinitionId;
  readonly scopeType: PolicyScopeType;
  readonly scopeId: TenantId | WorkspaceId;
  readonly policyType: string;
  readonly version: number;
  readonly body: PolicyBody;
  readonly status: PolicyDefinitionStatus;
  readonly createdAt: UtcTimestamp;
}

export interface PolicySnapshotItem {
  readonly policyDefinitionId: PolicyDefinitionId;
  readonly policyType: string;
  readonly precedence: 0 | 1;
  readonly overrideId: PolicyOverrideId | null;
}

export interface PolicyOverrideRecord {
  readonly id: PolicyOverrideId;
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly policyType: string;
  readonly broaderDefinitionId: PolicyDefinitionId;
  readonly narrowerDefinitionId: PolicyDefinitionId;
  readonly approverActorId: ActorId;
  readonly rationale: string;
  readonly expiresAt: UtcTimestamp;
  readonly evidenceArtifactId: GaudiId | null;
  readonly createdAt: UtcTimestamp;
}

export interface PolicySnapshot {
  readonly id: PolicySnapshotId;
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly assembledAt: UtcTimestamp;
  readonly contentHash: string;
  readonly items: readonly PolicySnapshotItem[];
  readonly overrides: readonly PolicyOverrideRecord[];
}

export type PolicyTighteningRelation = 'equal' | 'tightens' | 'loosens' | 'incomparable';

export interface PolicyTighteningResult {
  readonly relation: PolicyTighteningRelation;
  readonly reasons: readonly string[];
  readonly evaluatorVersion: string;
}

/**
 * Policy semantics stay outside the registry. Implementations must be
 * versioned and inspectable; the registry only enforces their result.
 */
export interface PolicyTighteningEvaluator {
  compare(broader: PolicyDefinition, narrower: PolicyDefinition): PolicyTighteningResult;
}

export interface PolicyOverrideAuthorizationRequest {
  readonly operation: 'policy.override';
  readonly actorId: ActorId;
  readonly override: PolicyOverrideRecord;
  readonly broader: PolicyDefinition;
  readonly narrower: PolicyDefinition;
}

export interface PolicyOverrideAuthorizer {
  authorize(request: PolicyOverrideAuthorizationRequest): Promise<AuthorizationDecision>;
}

export interface PolicyRepository {
  createDefinition(
    tenantId: TenantId,
    input: CreatePolicyDefinitionInput,
  ): Promise<PolicyDefinition>;
  getDefinition(
    tenantId: TenantId,
    definitionId: PolicyDefinitionId,
  ): Promise<PolicyDefinition | null>;
  listDefinitions(
    tenantId: TenantId,
    scopeType: PolicyScopeType,
    scopeId: TenantId | WorkspaceId,
  ): Promise<readonly PolicyDefinition[]>;
  createSnapshot(snapshot: PolicySnapshot): Promise<PolicySnapshot>;
  getSnapshot(tenantId: TenantId, snapshotId: PolicySnapshotId): Promise<PolicySnapshot | null>;
}

export class PolicyValidationError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION_FAILED', message, details ? { details } : undefined);
    this.name = 'PolicyValidationError';
  }
}

export class PolicyBlockedError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('POLICY_BLOCKED', message, details ? { details } : undefined);
    this.name = 'PolicyBlockedError';
  }
}

export class PolicyNotFoundError extends CommandBusError {
  constructor(snapshotId: PolicySnapshotId) {
    super('NOT_FOUND', `Policy snapshot not found: ${snapshotId}`, {
      details: { snapshotId },
    });
    this.name = 'PolicyNotFoundError';
  }
}

export class PolicyDefinitionNotFoundError extends CommandBusError {
  constructor(definitionId: PolicyDefinitionId) {
    super('NOT_FOUND', `Policy definition not found: ${definitionId}`, {
      details: { definitionId },
    });
    this.name = 'PolicyDefinitionNotFoundError';
  }
}

export class PolicyConflictError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('CONFLICTED', message, details ? { details } : undefined);
    this.name = 'PolicyConflictError';
  }
}

function isJsonObject(value: unknown): value is PolicyBody {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function policyDefinitionContentHash(policyType: string, body: PolicyBody): string {
  return hashCanonicalJson({ policyType, body });
}

function validateTimestamp(value: UtcTimestamp, field: string): void {
  if (!checkSchema(UtcTimestampSchema, value)) {
    throw new PolicyValidationError(`${field} must be a UTC timestamp`);
  }
}

function validateDefinitionInput(tenantId: TenantId, input: CreatePolicyDefinitionInput): void {
  if (input.id.trim().length === 0) throw new PolicyValidationError('Policy ID is required');
  if (input.policyType.trim().length === 0) {
    throw new PolicyValidationError('Policy type is required');
  }
  if (!Number.isSafeInteger(input.version) || input.version < 1) {
    throw new PolicyValidationError('Policy version must be a positive safe integer');
  }
  if (input.scopeType === 'tenant' && input.scopeId !== tenantId) {
    throw new PolicyValidationError('Tenant policy scope ID must equal its tenant ID', {
      tenantId,
      scopeId: input.scopeId,
    });
  }
  if (input.scopeType !== 'tenant' && input.scopeType !== 'workspace') {
    throw new PolicyValidationError(`Unsupported policy scope: ${input.scopeType}`);
  }
  if (!isJsonObject(input.body)) {
    throw new PolicyValidationError('Policy body must be a JSON object');
  }
  try {
    policyDefinitionContentHash(input.policyType, input.body);
  } catch (error) {
    throw new PolicyValidationError(
      `Policy body must be canonical JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  validateTimestamp(input.createdAt, 'Policy creation timestamp');
}

function latestActive(
  definitions: readonly PolicyDefinition[],
): ReadonlyMap<string, PolicyDefinition> {
  const latest = new Map<string, PolicyDefinition>();
  for (const definition of definitions) {
    if (definition.status !== 'active') continue;
    const current = latest.get(definition.policyType);
    if (!current || definition.version > current.version) {
      latest.set(definition.policyType, definition);
    }
  }
  return latest;
}

function assertAllowed(decision: AuthorizationDecision): void {
  if (decision.decision === 'ALLOW') return;
  if (decision.decision === 'REQUIRE_APPROVAL') {
    throw new CommandBusError('APPROVAL_REQUIRED', 'Policy override requires approval', {
      details: { ruleIds: decision.ruleIds, reasons: decision.reasons },
    });
  }
  throw new CommandBusError('UNAUTHORIZED', 'Policy override was denied', {
    details: { ruleIds: decision.ruleIds, reasons: decision.reasons },
  });
}

function validateOverride(
  override: PolicyOverrideRecord,
  tenantId: TenantId,
  workspaceId: WorkspaceId,
  broader: PolicyDefinition,
  narrower: PolicyDefinition,
  assembledAt: UtcTimestamp,
): void {
  if (
    override.tenantId !== tenantId ||
    override.workspaceId !== workspaceId ||
    override.policyType !== narrower.policyType ||
    override.broaderDefinitionId !== broader.id ||
    override.narrowerDefinitionId !== narrower.id
  ) {
    throw new PolicyBlockedError('Policy override does not match the exact policy pair', {
      policyType: narrower.policyType,
      broaderDefinitionId: broader.id,
      narrowerDefinitionId: narrower.id,
    });
  }
  if (override.rationale.trim().length === 0) {
    throw new PolicyValidationError('Policy override rationale is required');
  }
  if (override.approverActorId.trim().length === 0) {
    throw new PolicyValidationError('Policy override approver is required');
  }
  validateTimestamp(override.createdAt, 'Policy override creation timestamp');
  validateTimestamp(override.expiresAt, 'Policy override expiry timestamp');
  if (override.createdAt > assembledAt) {
    throw new PolicyValidationError('Policy override cannot be created after snapshot assembly', {
      createdAt: override.createdAt,
      assembledAt,
    });
  }
  if (override.expiresAt <= assembledAt) {
    throw new PolicyBlockedError('Policy override is expired at snapshot assembly', {
      policyType: narrower.policyType,
      expiresAt: override.expiresAt,
      assembledAt,
    });
  }
}

export interface AssemblePolicySnapshotInput {
  readonly id: PolicySnapshotId;
  readonly assembledAt: UtcTimestamp;
  readonly overrides?: readonly PolicyOverrideRecord[];
}

export class PolicyRegistry {
  readonly #repository: PolicyRepository;
  readonly #tighteningEvaluator: PolicyTighteningEvaluator;
  readonly #overrideAuthorizer: PolicyOverrideAuthorizer | undefined;

  constructor(options: {
    readonly repository: PolicyRepository;
    readonly tighteningEvaluator: PolicyTighteningEvaluator;
    readonly overrideAuthorizer?: PolicyOverrideAuthorizer;
  }) {
    this.#repository = options.repository;
    this.#tighteningEvaluator = options.tighteningEvaluator;
    this.#overrideAuthorizer = options.overrideAuthorizer;
  }

  async registerDefinition(
    tenantId: TenantId,
    input: CreatePolicyDefinitionInput,
  ): Promise<PolicyDefinition> {
    validateDefinitionInput(tenantId, input);
    return this.#repository.createDefinition(tenantId, input);
  }

  async loadDefinition(
    tenantId: TenantId,
    definitionId: PolicyDefinitionId,
  ): Promise<PolicyDefinition> {
    const definition = await this.#repository.getDefinition(tenantId, definitionId);
    if (!definition) {
      throw new PolicyDefinitionNotFoundError(definitionId);
    }
    return definition;
  }

  async assembleSnapshot(
    tenantId: TenantId,
    workspaceId: WorkspaceId,
    input: AssemblePolicySnapshotInput,
  ): Promise<PolicySnapshot> {
    if (input.id.trim().length === 0)
      throw new PolicyValidationError('Policy snapshot ID is required');
    validateTimestamp(input.assembledAt, 'Policy snapshot assembly timestamp');
    const [tenantDefinitions, workspaceDefinitions] = await Promise.all([
      this.#repository.listDefinitions(tenantId, 'tenant', tenantId),
      this.#repository.listDefinitions(tenantId, 'workspace', workspaceId),
    ]);
    const tenantPolicies = latestActive(tenantDefinitions);
    const workspacePolicies = latestActive(workspaceDefinitions);
    const policyTypes = [
      ...new Set([...tenantPolicies.keys(), ...workspacePolicies.keys()]),
    ].sort();
    const items: PolicySnapshotItem[] = [];
    const overrides: PolicyOverrideRecord[] = [];
    const usedOverrideIds = new Set<PolicyOverrideId>();

    for (const policyType of policyTypes) {
      const broader = tenantPolicies.get(policyType);
      const narrower = workspacePolicies.get(policyType);
      if (broader) {
        items.push({
          policyDefinitionId: broader.id,
          policyType,
          precedence: 0,
          overrideId: null,
        });
      }
      if (!narrower) continue;

      let overrideId: PolicyOverrideId | null = null;
      if (broader) {
        let comparison: PolicyTighteningResult;
        try {
          comparison = this.#tighteningEvaluator.compare(broader, narrower);
        } catch (error) {
          throw new CommandBusError(
            'EVALUATION_FAILED',
            `Policy tightening evaluation failed: ${error instanceof Error ? error.message : String(error)}`,
            {
              details: {
                policyType,
                broaderDefinitionId: broader.id,
                narrowerDefinitionId: narrower.id,
              },
            },
          );
        }
        if (comparison.relation !== 'equal' && comparison.relation !== 'tightens') {
          const override = input.overrides?.find(
            (candidate) =>
              candidate.policyType === policyType &&
              candidate.broaderDefinitionId === broader.id &&
              candidate.narrowerDefinitionId === narrower.id,
          );
          if (!override) {
            throw new PolicyBlockedError(
              'Workspace policy does not tighten the tenant policy and has no exact override',
              {
                policyType,
                relation: comparison.relation,
                reasons: comparison.reasons,
                evaluatorVersion: comparison.evaluatorVersion,
              },
            );
          }
          validateOverride(override, tenantId, workspaceId, broader, narrower, input.assembledAt);
          if (!this.#overrideAuthorizer) {
            throw new CommandBusError(
              'MISSING_PREREQUISITE',
              'Policy loosening requires an override authorizer',
            );
          }
          assertAllowed(
            await this.#overrideAuthorizer.authorize({
              operation: 'policy.override',
              actorId: override.approverActorId,
              override,
              broader,
              narrower,
            }),
          );
          overrideId = override.id;
          overrides.push(override);
          usedOverrideIds.add(override.id);
        }
      }
      items.push({
        policyDefinitionId: narrower.id,
        policyType,
        precedence: 1,
        overrideId,
      });
    }

    for (const override of input.overrides ?? []) {
      if (!usedOverrideIds.has(override.id)) {
        throw new PolicyValidationError('Policy override is not used by this snapshot', {
          overrideId: override.id,
        });
      }
    }

    const contentHash = hashCanonicalJson({
      tenantId,
      workspaceId,
      assembledAt: input.assembledAt,
      items: items.map((item) => ({
        ...item,
        definition: [...tenantDefinitions, ...workspaceDefinitions].find(
          (definition) => definition.id === item.policyDefinitionId,
        ),
      })),
      overrides,
    });
    return this.#repository.createSnapshot({
      id: input.id,
      tenantId,
      workspaceId,
      assembledAt: input.assembledAt,
      contentHash,
      items,
      overrides,
    });
  }

  async getSnapshot(tenantId: TenantId, snapshotId: PolicySnapshotId): Promise<PolicySnapshot> {
    const snapshot = await this.#repository.getSnapshot(tenantId, snapshotId);
    if (!snapshot) throw new PolicyNotFoundError(snapshotId);
    return snapshot;
  }
}
