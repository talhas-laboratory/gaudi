import type { ActorId, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';

export type RoleId = GaudiId;
export type RoleAssignmentId = GaudiId;

export type WorkspaceStatus = 'provisioning' | 'active' | 'suspended' | 'archived';

export interface TenantRecord {
  readonly id: TenantId;
  readonly name: string;
  readonly status: string;
  readonly createdAt: UtcTimestamp;
}

export interface WorkspaceRecord {
  readonly id: WorkspaceId;
  readonly tenantId: TenantId;
  readonly name: string;
  readonly status: WorkspaceStatus;
  readonly revision: number;
  readonly createdAt: UtcTimestamp;
  readonly updatedAt: UtcTimestamp;
}

export interface ActorRecord {
  readonly id: ActorId;
  readonly tenantId: TenantId;
  readonly kind: string;
  readonly externalRef: string | null;
  readonly status: string;
  readonly createdAt: UtcTimestamp;
}

export interface RoleRecord {
  readonly id: RoleId;
  readonly tenantId: TenantId;
  readonly name: string;
  readonly version: number;
  readonly status: string;
}

export interface RoleAssignmentRecord {
  readonly id: RoleAssignmentId;
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly actorId: ActorId;
  readonly roleId: RoleId;
  readonly validFrom: UtcTimestamp;
  readonly expiresAt: UtcTimestamp | null;
  readonly revokedAt: UtcTimestamp | null;
}

export interface CreateTenantInput {
  readonly id: TenantId;
  readonly name: string;
  readonly status: string;
  readonly createdAt: UtcTimestamp;
}

export interface CreateWorkspaceInput {
  readonly id: WorkspaceId;
  readonly name: string;
  readonly status: WorkspaceStatus;
  readonly createdAt: UtcTimestamp;
}

export interface CreateActorInput {
  readonly id: ActorId;
  readonly kind: string;
  readonly externalRef: string | null;
  readonly status: string;
  readonly createdAt: UtcTimestamp;
}

export interface CreateRoleInput {
  readonly id: RoleId;
  readonly name: string;
  readonly version: number;
  readonly status: string;
}

export interface AssignRoleInput {
  readonly id: RoleAssignmentId;
  readonly workspaceId: WorkspaceId;
  readonly actorId: ActorId;
  readonly roleId: RoleId;
  readonly validFrom: UtcTimestamp;
  readonly expiresAt: UtcTimestamp | null;
  readonly revokedAt: UtcTimestamp | null;
}

export class TenantScopeViolation extends Error {
  readonly code = 'TENANT_SCOPE_VIOLATION';
}

export interface IdentityRepository {
  createTenant(input: CreateTenantInput): Promise<TenantRecord>;
  getTenant(tenantId: TenantId): Promise<TenantRecord | null>;
  createWorkspace(tenantId: TenantId, input: CreateWorkspaceInput): Promise<WorkspaceRecord>;
  getWorkspace(tenantId: TenantId, workspaceId: WorkspaceId): Promise<WorkspaceRecord | null>;
  createActor(tenantId: TenantId, input: CreateActorInput): Promise<ActorRecord>;
  getActor(tenantId: TenantId, actorId: ActorId): Promise<ActorRecord | null>;
  createRole(tenantId: TenantId, input: CreateRoleInput): Promise<RoleRecord>;
  getRole(tenantId: TenantId, roleId: RoleId): Promise<RoleRecord | null>;
  assignRole(tenantId: TenantId, input: AssignRoleInput): Promise<RoleAssignmentRecord>;
  listRoleAssignments(
    tenantId: TenantId,
    workspaceId: WorkspaceId,
  ): Promise<readonly RoleAssignmentRecord[]>;
  getRoleAssignment(
    tenantId: TenantId,
    assignmentId: RoleAssignmentId,
  ): Promise<RoleAssignmentRecord | null>;
}
