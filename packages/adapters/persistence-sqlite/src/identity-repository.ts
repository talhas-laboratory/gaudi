import type { Kysely } from 'kysely';
import type { ActorId, TenantId, WorkspaceId } from '@gaudi/contracts';
import {
  TenantScopeViolation,
  type ActorRecord,
  type AssignRoleInput,
  type CreateActorInput,
  type CreateRoleInput,
  type CreateTenantInput,
  type CreateWorkspaceInput,
  type IdentityRepository,
  type RoleAssignmentId,
  type RoleAssignmentRecord,
  type RoleId,
  type RoleRecord,
  type TenantRecord,
  type WorkspaceRecord,
  type WorkspaceStatus,
} from '@gaudi/kernel';

import type {
  ActorTable,
  RoleAssignmentTable,
  RoleTable,
  SqliteDatabase,
  TenantTable,
  WorkspaceTable,
} from './database.js';

const WORKSPACE_STATUSES: readonly WorkspaceStatus[] = [
  'provisioning',
  'active',
  'suspended',
  'archived',
];

function workspaceStatus(value: string): WorkspaceStatus {
  if (!WORKSPACE_STATUSES.includes(value as WorkspaceStatus)) {
    throw new Error(`Unknown workspace status in database: ${value}`);
  }
  return value as WorkspaceStatus;
}

function mapTenant(row: TenantTable): TenantRecord {
  return {
    id: row.id as TenantId,
    name: row.name,
    status: row.status,
    createdAt: row.created_at as TenantRecord['createdAt'],
  };
}

function mapWorkspace(row: WorkspaceTable): WorkspaceRecord {
  return {
    id: row.id as WorkspaceId,
    tenantId: row.tenant_id as TenantId,
    name: row.name,
    status: workspaceStatus(row.status),
    revision: row.revision,
    createdAt: row.created_at as WorkspaceRecord['createdAt'],
    updatedAt: row.updated_at as WorkspaceRecord['updatedAt'],
  };
}

function mapActor(row: ActorTable): ActorRecord {
  return {
    id: row.id as ActorId,
    tenantId: row.tenant_id as TenantId,
    kind: row.kind,
    externalRef: row.external_ref,
    status: row.status,
    createdAt: row.created_at as ActorRecord['createdAt'],
  };
}

function mapRole(row: RoleTable): RoleRecord {
  return {
    id: row.id as RoleId,
    tenantId: row.tenant_id as TenantId,
    name: row.name,
    version: row.version,
    status: row.status,
  };
}

function mapRoleAssignment(row: RoleAssignmentTable): RoleAssignmentRecord {
  return {
    id: row.id as RoleAssignmentId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    actorId: row.actor_id as ActorId,
    roleId: row.role_id as RoleId,
    validFrom: row.valid_from as RoleAssignmentRecord['validFrom'],
    expiresAt: row.expires_at as RoleAssignmentRecord['expiresAt'],
    revokedAt: row.revoked_at as RoleAssignmentRecord['revokedAt'],
  };
}

export class SqliteIdentityRepository implements IdentityRepository {
  readonly #db: Kysely<SqliteDatabase>;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
  }

  async createTenant(input: CreateTenantInput): Promise<TenantRecord> {
    const row = await this.#db
      .insertInto('tenants')
      .values({
        id: input.id,
        name: input.name,
        status: input.status,
        created_at: input.createdAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapTenant(row);
  }

  async getTenant(tenantId: TenantId): Promise<TenantRecord | null> {
    const row = await this.#db
      .selectFrom('tenants')
      .selectAll()
      .where('id', '=', tenantId)
      .executeTakeFirst();
    return row ? mapTenant(row) : null;
  }

  async createWorkspace(tenantId: TenantId, input: CreateWorkspaceInput): Promise<WorkspaceRecord> {
    await this.#requireTenant(tenantId);
    const row = await this.#db
      .insertInto('workspaces')
      .values({
        id: input.id,
        tenant_id: tenantId,
        name: input.name,
        status: input.status,
        revision: 1,
        created_at: input.createdAt,
        updated_at: input.createdAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapWorkspace(row);
  }

  async getWorkspace(
    tenantId: TenantId,
    workspaceId: WorkspaceId,
  ): Promise<WorkspaceRecord | null> {
    const row = await this.#db
      .selectFrom('workspaces')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('id', '=', workspaceId)
      .executeTakeFirst();
    return row ? mapWorkspace(row) : null;
  }

  async createActor(tenantId: TenantId, input: CreateActorInput): Promise<ActorRecord> {
    await this.#requireTenant(tenantId);
    const row = await this.#db
      .insertInto('actors')
      .values({
        id: input.id,
        tenant_id: tenantId,
        kind: input.kind,
        external_ref: input.externalRef,
        status: input.status,
        created_at: input.createdAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapActor(row);
  }

  async getActor(tenantId: TenantId, actorId: ActorId): Promise<ActorRecord | null> {
    const row = await this.#db
      .selectFrom('actors')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('id', '=', actorId)
      .executeTakeFirst();
    return row ? mapActor(row) : null;
  }

  async createRole(tenantId: TenantId, input: CreateRoleInput): Promise<RoleRecord> {
    await this.#requireTenant(tenantId);
    const row = await this.#db
      .insertInto('roles')
      .values({
        id: input.id,
        tenant_id: tenantId,
        name: input.name,
        version: input.version,
        status: input.status,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return mapRole(row);
  }

  async getRole(tenantId: TenantId, roleId: RoleId): Promise<RoleRecord | null> {
    const row = await this.#db
      .selectFrom('roles')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('id', '=', roleId)
      .executeTakeFirst();
    return row ? mapRole(row) : null;
  }

  async assignRole(tenantId: TenantId, input: AssignRoleInput): Promise<RoleAssignmentRecord> {
    const [workspace, actor, role] = await Promise.all([
      this.getWorkspace(tenantId, input.workspaceId),
      this.getActor(tenantId, input.actorId),
      this.getRole(tenantId, input.roleId),
    ]);
    if (!workspace || !actor || !role) {
      throw new TenantScopeViolation('Role assignment references a record outside tenant scope');
    }
    try {
      const row = await this.#db
        .insertInto('role_assignments')
        .values({
          id: input.id,
          tenant_id: tenantId,
          workspace_id: input.workspaceId,
          actor_id: input.actorId,
          role_id: input.roleId,
          valid_from: input.validFrom,
          expires_at: input.expiresAt,
          revoked_at: input.revokedAt,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return mapRoleAssignment(row);
    } catch (error) {
      if (error instanceof Error && error.message.includes('FOREIGN KEY constraint failed')) {
        throw new TenantScopeViolation('Role assignment violated tenant ownership', {
          cause: error,
        });
      }
      throw error;
    }
  }

  async getRoleAssignment(
    tenantId: TenantId,
    assignmentId: RoleAssignmentId,
  ): Promise<RoleAssignmentRecord | null> {
    const row = await this.#db
      .selectFrom('role_assignments')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('id', '=', assignmentId)
      .executeTakeFirst();
    return row ? mapRoleAssignment(row) : null;
  }

  async listRoleAssignments(
    tenantId: TenantId,
    workspaceId: WorkspaceId,
  ): Promise<readonly RoleAssignmentRecord[]> {
    const rows = await this.#db
      .selectFrom('role_assignments')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('workspace_id', '=', workspaceId)
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapRoleAssignment);
  }

  async #requireTenant(tenantId: TenantId): Promise<void> {
    if (!(await this.getTenant(tenantId))) {
      throw new TenantScopeViolation(`Tenant does not exist: ${tenantId}`);
    }
  }
}
