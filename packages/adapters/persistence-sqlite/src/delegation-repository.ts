import {
  checkSchema,
  UtcTimestampSchema,
  type ActorId,
  type TenantId,
  type WorkspaceId,
} from '@gaudi/contracts';
import {
  TenantScopeViolation,
  RevisionValidationError,
  type CreateDelegationGrantInput,
  type DelegationGrantId,
  type DelegationGrantRecord,
  type DelegationGrantRepository,
} from '@gaudi/kernel';
import type { Kysely } from 'kysely';

import type { DelegationGrantTable, SqliteDatabase } from './database.js';

function mapGrant(row: DelegationGrantTable): DelegationGrantRecord {
  return {
    id: row.id as DelegationGrantId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    grantorActorId: row.grantor_actor_id as ActorId,
    granteeActorId: row.grantee_actor_id as ActorId,
    actionScope: row.action_scope,
    objectScope: row.object_scope,
    riskLimit: row.risk_limit,
    expiresAt: row.expires_at as DelegationGrantRecord['expiresAt'],
    revokedAt: row.revoked_at as DelegationGrantRecord['revokedAt'],
    revision: row.revision,
  };
}

function validateInput(input: CreateDelegationGrantInput): void {
  if (input.actionScope.trim().length === 0 || input.objectScope.trim().length === 0) {
    throw new RevisionValidationError('Delegation action and object scopes must not be empty');
  }
  if (!Number.isSafeInteger(input.riskLimit) || input.riskLimit < 0) {
    throw new RevisionValidationError('Delegation risk limit must be a non-negative safe integer');
  }
  for (const timestamp of [input.expiresAt, input.revokedAt]) {
    if (timestamp !== null && !checkSchema(UtcTimestampSchema, timestamp)) {
      throw new RevisionValidationError(`Invalid delegation timestamp: ${timestamp}`);
    }
  }
}

export class SqliteDelegationGrantRepository implements DelegationGrantRepository {
  readonly #db: Kysely<SqliteDatabase>;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
  }

  async createGrant(
    tenantId: TenantId,
    input: CreateDelegationGrantInput,
  ): Promise<DelegationGrantRecord> {
    validateInput(input);
    const [workspace, grantor, grantee] = await Promise.all([
      this.#db
        .selectFrom('workspaces')
        .select('id')
        .where('tenant_id', '=', tenantId)
        .where('id', '=', input.workspaceId)
        .executeTakeFirst(),
      this.#db
        .selectFrom('actors')
        .select('id')
        .where('tenant_id', '=', tenantId)
        .where('id', '=', input.grantorActorId)
        .executeTakeFirst(),
      this.#db
        .selectFrom('actors')
        .select('id')
        .where('tenant_id', '=', tenantId)
        .where('id', '=', input.granteeActorId)
        .executeTakeFirst(),
    ]);
    if (!workspace || !grantor || !grantee) {
      throw new TenantScopeViolation('Delegation grant references a record outside tenant scope');
    }
    try {
      const row = await this.#db
        .insertInto('delegation_grants')
        .values({
          id: input.id,
          tenant_id: tenantId,
          workspace_id: input.workspaceId,
          grantor_actor_id: input.grantorActorId,
          grantee_actor_id: input.granteeActorId,
          action_scope: input.actionScope,
          object_scope: input.objectScope,
          risk_limit: input.riskLimit,
          expires_at: input.expiresAt,
          revoked_at: input.revokedAt,
          revision: 1,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return mapGrant(row);
    } catch (error) {
      if (error instanceof Error && error.message.includes('FOREIGN KEY constraint failed')) {
        throw new TenantScopeViolation('Delegation grant violated tenant ownership', {
          cause: error,
        });
      }
      throw error;
    }
  }

  async getGrant(
    tenantId: TenantId,
    grantId: DelegationGrantId,
  ): Promise<DelegationGrantRecord | null> {
    const row = await this.#db
      .selectFrom('delegation_grants')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('id', '=', grantId)
      .executeTakeFirst();
    return row ? mapGrant(row) : null;
  }

  async listGrantsForActor(
    tenantId: TenantId,
    workspaceId: WorkspaceId,
    granteeActorId: ActorId,
  ): Promise<readonly DelegationGrantRecord[]> {
    const rows = await this.#db
      .selectFrom('delegation_grants')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('workspace_id', '=', workspaceId)
      .where('grantee_actor_id', '=', granteeActorId)
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapGrant);
  }
}
