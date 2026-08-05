import type { ActorId, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';

export type DelegationGrantId = GaudiId;

export interface DelegationGrantRecord {
  readonly id: DelegationGrantId;
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
  readonly grantorActorId: ActorId;
  readonly granteeActorId: ActorId;
  readonly actionScope: string;
  readonly objectScope: string;
  readonly riskLimit: number;
  readonly expiresAt: UtcTimestamp | null;
  readonly revokedAt: UtcTimestamp | null;
  readonly revision: number;
}

export interface CreateDelegationGrantInput {
  readonly id: DelegationGrantId;
  readonly workspaceId: WorkspaceId;
  readonly grantorActorId: ActorId;
  readonly granteeActorId: ActorId;
  readonly actionScope: string;
  readonly objectScope: string;
  readonly riskLimit: number;
  readonly expiresAt: UtcTimestamp | null;
  readonly revokedAt: UtcTimestamp | null;
}

export interface DelegationGrantRepository {
  createGrant(
    tenantId: TenantId,
    input: CreateDelegationGrantInput,
  ): Promise<DelegationGrantRecord>;
  getGrant(tenantId: TenantId, grantId: DelegationGrantId): Promise<DelegationGrantRecord | null>;
  listGrantsForActor(
    tenantId: TenantId,
    workspaceId: WorkspaceId,
    granteeActorId: ActorId,
  ): Promise<readonly DelegationGrantRecord[]>;
}
