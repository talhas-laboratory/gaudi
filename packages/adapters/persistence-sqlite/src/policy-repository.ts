import {
  checkSchema,
  serializeCanonicalJson,
  UtcTimestampSchema,
  type ActorId,
  type GaudiId,
  type TenantId,
  type UtcTimestamp,
  type WorkspaceId,
} from '@gaudi/contracts';
import {
  PolicyConflictError,
  policyDefinitionContentHash,
  PolicyValidationError,
  TenantScopeViolation,
  type CreatePolicyDefinitionInput,
  type PolicyBody,
  type PolicyDefinition,
  type PolicyDefinitionId,
  type PolicyDefinitionStatus,
  type PolicyOverrideId,
  type PolicyOverrideRecord,
  type PolicyRepository,
  type PolicyScopeType,
  type PolicyScopeType as KernelPolicyScopeType,
  type PolicySnapshot,
  type PolicySnapshotId,
  type PolicySnapshotItem,
} from '@gaudi/kernel';
import type { Kysely } from 'kysely';

import type {
  PolicyDefinitionTable,
  PolicyOverrideTable,
  PolicySnapshotItemTable,
  SqliteDatabase,
} from './database.js';

const POLICY_SCOPE_TYPES: readonly KernelPolicyScopeType[] = ['tenant', 'workspace'];
const POLICY_STATUSES: readonly PolicyDefinitionStatus[] = [
  'draft',
  'active',
  'superseded',
  'retired',
];

function policyScopeType(value: string): KernelPolicyScopeType {
  if (!POLICY_SCOPE_TYPES.includes(value as KernelPolicyScopeType)) {
    throw new Error(`Unknown policy scope type in database: ${value}`);
  }
  return value as KernelPolicyScopeType;
}

function policyStatus(value: string): PolicyDefinitionStatus {
  if (!POLICY_STATUSES.includes(value as PolicyDefinitionStatus)) {
    throw new Error(`Unknown policy definition status in database: ${value}`);
  }
  return value as PolicyDefinitionStatus;
}

function parseBody(value: string): PolicyBody {
  const body = JSON.parse(value) as unknown;
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Policy definition body is not a JSON object');
  }
  return body as PolicyBody;
}

function mapDefinition(row: PolicyDefinitionTable): PolicyDefinition {
  return {
    id: row.id as PolicyDefinitionId,
    tenantId: row.tenant_id as TenantId,
    scopeType: policyScopeType(row.scope_type),
    scopeId: row.scope_id as TenantId | WorkspaceId,
    policyType: row.policy_type,
    version: row.version,
    body: parseBody(row.body_json),
    contentHash: row.content_hash,
    status: policyStatus(row.status),
    createdAt: row.created_at as UtcTimestamp,
  };
}

function mapOverride(row: PolicyOverrideTable): PolicyOverrideRecord {
  return {
    id: row.id as PolicyOverrideId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    policyType: row.policy_type,
    broaderDefinitionId: row.broader_definition_id as PolicyDefinitionId,
    narrowerDefinitionId: row.narrower_definition_id as PolicyDefinitionId,
    approverActorId: row.approver_actor_id as ActorId,
    rationale: row.rationale,
    expiresAt: row.expires_at as UtcTimestamp,
    evidenceArtifactId: row.evidence_artifact_id as GaudiId | null,
    createdAt: row.created_at as UtcTimestamp,
  };
}

function mapItem(row: PolicySnapshotItemTable): PolicySnapshotItem {
  if (row.precedence !== 0 && row.precedence !== 1) {
    throw new Error(`Unknown policy precedence in database: ${row.precedence}`);
  }
  return {
    policyDefinitionId: row.policy_definition_id as PolicyDefinitionId,
    policyType: row.policy_type,
    precedence: row.precedence,
    overrideId: row.override_id as PolicyOverrideId | null,
  };
}

function validateTimestamp(value: string, field: string): void {
  if (!checkSchema(UtcTimestampSchema, value)) {
    throw new PolicyValidationError(`${field} must be a UTC timestamp`);
  }
}

function validateBody(body: PolicyBody): string {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new PolicyValidationError('Policy body must be a JSON object');
  }
  try {
    return serializeCanonicalJson(body);
  } catch (error) {
    throw new PolicyValidationError(
      `Policy body must be canonical JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function validateDefinition(tenantId: TenantId, input: CreatePolicyDefinitionInput): string {
  if (input.policyType.trim().length === 0 || input.scopeId.trim().length === 0) {
    throw new PolicyValidationError('Policy type and scope ID must not be empty');
  }
  if (!Number.isSafeInteger(input.version) || input.version < 1) {
    throw new PolicyValidationError('Policy version must be a positive safe integer');
  }
  if (input.scopeType === 'tenant' && input.scopeId !== tenantId) {
    throw new TenantScopeViolation('Tenant policy scope ID does not match tenant');
  }
  if (!POLICY_SCOPE_TYPES.includes(input.scopeType)) {
    throw new PolicyValidationError(`Unsupported policy scope: ${input.scopeType}`);
  }
  if (!POLICY_STATUSES.includes(input.status)) {
    throw new PolicyValidationError(`Unsupported policy status: ${input.status}`);
  }
  validateTimestamp(input.createdAt, 'Policy creation timestamp');
  const bodyJson = validateBody(input.body);
  const expectedHash = policyDefinitionContentHash(input.policyType, input.body);
  if (expectedHash.length === 0 || bodyJson.length === 0) {
    throw new PolicyValidationError('Policy body hash could not be computed');
  }
  return bodyJson;
}

export class SqlitePolicyRepository implements PolicyRepository {
  readonly #db: Kysely<SqliteDatabase>;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
  }

  async createDefinition(
    tenantId: TenantId,
    input: CreatePolicyDefinitionInput,
  ): Promise<PolicyDefinition> {
    const bodyJson = validateDefinition(tenantId, input);
    await this.#requireDefinitionScope(tenantId, input.scopeType, input.scopeId);
    try {
      const row = await this.#db
        .insertInto('policy_definitions')
        .values({
          id: input.id,
          tenant_id: tenantId,
          scope_type: input.scopeType,
          scope_id: input.scopeId,
          policy_type: input.policyType,
          version: input.version,
          body_json: bodyJson,
          content_hash: policyDefinitionContentHash(input.policyType, input.body),
          status: input.status,
          created_at: input.createdAt,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return mapDefinition(row);
    } catch (error) {
      if (error instanceof Error && /UNIQUE constraint failed/.test(error.message)) {
        throw new PolicyConflictError('Policy definition version already exists', {
          tenantId,
          scopeType: input.scopeType,
          scopeId: input.scopeId,
          policyType: input.policyType,
          version: input.version,
        });
      }
      if (error instanceof Error && /FOREIGN KEY|scope violation/.test(error.message)) {
        throw new TenantScopeViolation('Policy definition violated tenant scope', { cause: error });
      }
      throw error;
    }
  }

  async getDefinition(
    tenantId: TenantId,
    definitionId: PolicyDefinitionId,
  ): Promise<PolicyDefinition | null> {
    const row = await this.#db
      .selectFrom('policy_definitions')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('id', '=', definitionId)
      .executeTakeFirst();
    return row ? mapDefinition(row) : null;
  }

  async listDefinitions(
    tenantId: TenantId,
    scopeType: PolicyScopeType,
    scopeId: TenantId | WorkspaceId,
  ): Promise<readonly PolicyDefinition[]> {
    await this.#requireDefinitionScope(tenantId, scopeType, scopeId);
    const rows = await this.#db
      .selectFrom('policy_definitions')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('scope_type', '=', scopeType)
      .where('scope_id', '=', scopeId)
      .orderBy('policy_type', 'asc')
      .orderBy('version', 'desc')
      .execute();
    return rows.map(mapDefinition);
  }

  async createSnapshot(snapshot: PolicySnapshot): Promise<PolicySnapshot> {
    validateTimestamp(snapshot.assembledAt, 'Policy snapshot assembly timestamp');
    await this.#requireSnapshotScope(snapshot.tenantId, snapshot.workspaceId);
    try {
      await this.#db.transaction().execute(async (transaction) => {
        await transaction
          .insertInto('policy_snapshots')
          .values({
            id: snapshot.id,
            tenant_id: snapshot.tenantId,
            workspace_id: snapshot.workspaceId,
            assembled_at: snapshot.assembledAt,
            content_hash: snapshot.contentHash,
          })
          .execute();
        if (snapshot.overrides.length > 0) {
          await transaction
            .insertInto('policy_overrides')
            .values(snapshot.overrides.map((override) => this.#overrideValues(override)))
            .execute();
        }
        await transaction
          .insertInto('policy_snapshot_items')
          .values(snapshot.items.map((item) => this.#itemValues(snapshot.id, item)))
          .execute();
      });
      return snapshot;
    } catch (error) {
      if (error instanceof Error && /UNIQUE constraint failed/.test(error.message)) {
        throw new PolicyConflictError('Policy snapshot or item already exists', {
          snapshotId: snapshot.id,
        });
      }
      if (error instanceof Error && /FOREIGN KEY|scope violation/.test(error.message)) {
        throw new TenantScopeViolation('Policy snapshot violated tenant scope', { cause: error });
      }
      throw error;
    }
  }

  async getSnapshot(
    tenantId: TenantId,
    snapshotId: PolicySnapshotId,
  ): Promise<PolicySnapshot | null> {
    const snapshot = await this.#db
      .selectFrom('policy_snapshots')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('id', '=', snapshotId)
      .executeTakeFirst();
    if (!snapshot) return null;
    const itemRows = await this.#db
      .selectFrom('policy_snapshot_items')
      .selectAll()
      .where('snapshot_id', '=', snapshot.id)
      .orderBy('precedence', 'asc')
      .orderBy('policy_type', 'asc')
      .execute();
    const items = itemRows.map(mapItem);
    const overrideIds = items
      .map((item) => item.overrideId)
      .filter((id): id is PolicyOverrideId => id !== null);
    const overrideRows =
      overrideIds.length === 0
        ? []
        : await this.#db
            .selectFrom('policy_overrides')
            .selectAll()
            .where('tenant_id', '=', tenantId)
            .where('id', 'in', overrideIds)
            .orderBy('id', 'asc')
            .execute();
    return {
      id: snapshot.id as PolicySnapshotId,
      tenantId: snapshot.tenant_id as TenantId,
      workspaceId: snapshot.workspace_id as WorkspaceId,
      assembledAt: snapshot.assembled_at as UtcTimestamp,
      contentHash: snapshot.content_hash,
      items,
      overrides: overrideRows.map(mapOverride),
    };
  }

  #overrideValues(override: PolicyOverrideRecord): PolicyOverrideTable {
    return {
      id: override.id,
      tenant_id: override.tenantId,
      workspace_id: override.workspaceId,
      policy_type: override.policyType,
      broader_definition_id: override.broaderDefinitionId,
      narrower_definition_id: override.narrowerDefinitionId,
      approver_actor_id: override.approverActorId,
      rationale: override.rationale,
      expires_at: override.expiresAt,
      evidence_artifact_id: override.evidenceArtifactId,
      created_at: override.createdAt,
    };
  }

  #itemValues(snapshotId: PolicySnapshotId, item: PolicySnapshotItem): PolicySnapshotItemTable {
    return {
      snapshot_id: snapshotId,
      policy_definition_id: item.policyDefinitionId,
      policy_type: item.policyType,
      precedence: item.precedence,
      override_id: item.overrideId,
    };
  }

  async #requireDefinitionScope(
    tenantId: TenantId,
    scopeType: KernelPolicyScopeType,
    scopeId: TenantId | WorkspaceId,
  ): Promise<void> {
    if (scopeType === 'tenant') {
      if (scopeId !== tenantId) {
        throw new TenantScopeViolation('Tenant policy scope ID does not match tenant');
      }
      const tenant = await this.#db
        .selectFrom('tenants')
        .select('id')
        .where('id', '=', tenantId)
        .executeTakeFirst();
      if (!tenant) throw new TenantScopeViolation(`Tenant does not exist: ${tenantId}`);
      return;
    }
    const workspace = await this.#db
      .selectFrom('workspaces')
      .select('id')
      .where('tenant_id', '=', tenantId)
      .where('id', '=', scopeId)
      .executeTakeFirst();
    if (!workspace) throw new TenantScopeViolation('Workspace is outside tenant scope');
  }

  async #requireSnapshotScope(tenantId: TenantId, workspaceId: WorkspaceId): Promise<void> {
    const workspace = await this.#db
      .selectFrom('workspaces')
      .select('id')
      .where('tenant_id', '=', tenantId)
      .where('id', '=', workspaceId)
      .executeTakeFirst();
    if (!workspace)
      throw new TenantScopeViolation('Policy snapshot workspace is outside tenant scope');
  }
}
