import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  RoleDelegationEvaluator,
  type AuthorizationRequest,
  type DelegationGrantRecord,
  type RoleGrantEvidence,
} from '@gaudi/kernel';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteDelegationGrantRepository,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
} from '@gaudi/persistence-sqlite';
import type { ActorId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const tenantId = 'ten_00000001' as TenantId;
const otherTenantId = 'ten_00000002' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const otherWorkspaceId = 'wsp_00000002' as WorkspaceId;
const grantorActorId = 'act_00000001' as ActorId;
const granteeActorId = 'act_00000002' as ActorId;
const chainedActorId = 'act_00000003' as ActorId;
const timestamp = '2026-08-05T00:00:00.000Z' as UtcTimestamp;
const afterTimestamp = '2026-08-06T00:00:00.000Z' as UtcTimestamp;

const request: AuthorizationRequest = {
  tenantId,
  workspaceId,
  actorId: granteeActorId,
  action: 'workspace.rename',
  object: workspaceId,
  risk: 2,
  at: timestamp,
};

const grantorRoleEvidence: RoleGrantEvidence = {
  role: {
    id: 'rol_00000001',
    tenantId,
    name: 'operator',
    version: 1,
    status: 'active',
  },
  assignment: {
    id: 'asn_00000001',
    tenantId,
    workspaceId,
    actorId: grantorActorId,
    roleId: 'rol_00000001',
    validFrom: timestamp,
    expiresAt: null,
    revokedAt: null,
  },
  capability: {
    roleId: 'rol_00000001',
    actionScopes: ['workspace.rename'],
    objectScopes: [workspaceId],
    riskLimit: 3,
  },
};

const granteeRoleEvidence: RoleGrantEvidence = {
  ...grantorRoleEvidence,
  role: { ...grantorRoleEvidence.role, id: 'rol_00000002', name: 'reader' },
  assignment: {
    ...grantorRoleEvidence.assignment,
    id: 'asn_00000002',
    actorId: granteeActorId,
    roleId: 'rol_00000002',
  },
  capability: {
    roleId: 'rol_00000002',
    actionScopes: ['workspace.rename'],
    objectScopes: [workspaceId],
    riskLimit: 2,
  },
};

function delegation(overrides: Partial<DelegationGrantRecord> = {}): DelegationGrantRecord {
  return {
    id: 'dlg_00000001',
    tenantId,
    workspaceId,
    grantorActorId,
    granteeActorId,
    actionScope: 'workspace.rename',
    objectScope: workspaceId,
    riskLimit: 2,
    expiresAt: afterTimestamp,
    revokedAt: null,
    revision: 1,
    ...overrides,
  };
}

async function createPersistenceFixture(): Promise<{
  close(): Promise<void>;
  db: ReturnType<typeof createSqliteConnection>['db'];
  identity: SqliteIdentityRepository;
  delegation: SqliteDelegationGrantRepository;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-authorization-'));
  temporaryDirectories.push(directory);
  const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
  const migrations = await loadSqliteMigrations(migrationsPath);
  await new SqliteMigrationRunner(connection.db, migrations).migrateToLatest();
  return {
    close: connection.close,
    db: connection.db,
    identity: new SqliteIdentityRepository(connection.db),
    delegation: new SqliteDelegationGrantRepository(connection.db),
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('role and delegation evaluator', () => {
  it('defaults to deny and allows an active direct role capability', () => {
    const evaluator = new RoleDelegationEvaluator();
    expect(evaluator.evaluate(request, [], []).decision).toBe('DENY');
    expect(evaluator.evaluate(request, [granteeRoleEvidence], [])).toMatchObject({
      decision: 'ALLOW',
      ruleIds: ['role:rol_00000002'],
    });
  });

  it('denies inactive roles, temporal assignment gaps, and excessive risk', () => {
    const evaluator = new RoleDelegationEvaluator();
    expect(evaluator.evaluate({ ...request, risk: 3 }, [granteeRoleEvidence], []).decision).toBe(
      'DENY',
    );
    expect(
      evaluator.evaluate(
        request,
        [
          {
            ...granteeRoleEvidence,
            role: { ...granteeRoleEvidence.role, status: 'suspended' },
          },
        ],
        [],
      ).decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(
        request,
        [
          {
            ...granteeRoleEvidence,
            capability: { ...granteeRoleEvidence.capability, roleId: 'rol_00000099' },
          },
        ],
        [],
      ).decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(
        request,
        [
          {
            ...granteeRoleEvidence,
            assignment: { ...granteeRoleEvidence.assignment, validFrom: afterTimestamp },
          },
        ],
        [],
      ).decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(
        request,
        [
          {
            ...granteeRoleEvidence,
            assignment: { ...granteeRoleEvidence.assignment, expiresAt: timestamp },
          },
        ],
        [],
      ).decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(
        request,
        [
          {
            ...granteeRoleEvidence,
            assignment: { ...granteeRoleEvidence.assignment, revokedAt: timestamp },
          },
        ],
        [],
      ).decision,
    ).toBe('DENY');
  });

  it('allows one-hop delegation only within grantor and grant ceilings', () => {
    const evaluator = new RoleDelegationEvaluator();
    expect(evaluator.evaluate(request, [grantorRoleEvidence], [delegation()])).toMatchObject({
      decision: 'ALLOW',
      ruleIds: ['delegation:dlg_00000001'],
    });
    expect(
      evaluator.evaluate(request, [grantorRoleEvidence], [delegation({ riskLimit: 4 })]).decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(request, [grantorRoleEvidence], [delegation({ expiresAt: timestamp })])
        .decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(request, [grantorRoleEvidence], [delegation({ revokedAt: timestamp })])
        .decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(request, [grantorRoleEvidence], [delegation({ tenantId: otherTenantId })])
        .decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(
        request,
        [grantorRoleEvidence],
        [delegation({ workspaceId: otherWorkspaceId })],
      ).decision,
    ).toBe('DENY');
    expect(
      evaluator.evaluate(
        { ...request, actorId: chainedActorId },
        [grantorRoleEvidence],
        [delegation({ granteeActorId: chainedActorId, grantorActorId: granteeActorId })],
      ).decision,
    ).toBe('DENY');
  });

  it('persists bounded grants with composite tenant and actor ownership', async () => {
    const fixture = await createPersistenceFixture();
    try {
      await fixture.identity.createTenant({
        id: tenantId,
        name: 'Tenant',
        status: 'active',
        createdAt: timestamp,
      });
      await fixture.identity.createTenant({
        id: otherTenantId,
        name: 'Other tenant',
        status: 'active',
        createdAt: timestamp,
      });
      await fixture.identity.createWorkspace(tenantId, {
        id: workspaceId,
        name: 'Workspace',
        status: 'active',
        createdAt: timestamp,
      });
      await fixture.identity.createWorkspace(otherTenantId, {
        id: otherWorkspaceId,
        name: 'Other workspace',
        status: 'active',
        createdAt: timestamp,
      });
      for (const [id, kind] of [
        [grantorActorId, 'human'],
        [granteeActorId, 'human'],
      ] as const) {
        await fixture.identity.createActor(tenantId, {
          id,
          kind,
          externalRef: null,
          status: 'active',
          createdAt: timestamp,
        });
      }
      await fixture.identity.createRole(tenantId, {
        id: 'rol_00000001',
        name: 'operator',
        version: 1,
        status: 'active',
      });
      await fixture.identity.assignRole(tenantId, {
        id: 'asn_00000001',
        workspaceId,
        actorId: grantorActorId,
        roleId: 'rol_00000001',
        validFrom: timestamp,
        expiresAt: null,
        revokedAt: null,
      });
      await expect(
        fixture.identity.listRoleAssignments(tenantId, workspaceId),
      ).resolves.toHaveLength(1);
      await expect(
        fixture.identity.listRoleAssignments(otherTenantId, workspaceId),
      ).resolves.toHaveLength(0);
      const created = await fixture.delegation.createGrant(tenantId, {
        id: 'dlg_00000001',
        workspaceId,
        grantorActorId,
        granteeActorId,
        actionScope: 'workspace.rename',
        objectScope: workspaceId,
        riskLimit: 2,
        expiresAt: afterTimestamp,
        revokedAt: null,
      });
      expect(created).toMatchObject({ revision: 1, tenantId, workspaceId });
      await expect(
        fixture.delegation.listGrantsForActor(tenantId, workspaceId, granteeActorId),
      ).resolves.toHaveLength(1);
      await expect(
        fixture.delegation.createGrant(otherTenantId, {
          id: 'dlg_00000002',
          workspaceId,
          grantorActorId,
          granteeActorId,
          actionScope: 'workspace.rename',
          objectScope: workspaceId,
          riskLimit: 2,
          expiresAt: null,
          revokedAt: null,
        }),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      await expect(
        fixture.db
          .insertInto('delegation_grants')
          .values({
            id: 'dlg_00000003',
            tenant_id: tenantId,
            workspace_id: otherWorkspaceId,
            grantor_actor_id: grantorActorId,
            grantee_actor_id: granteeActorId,
            action_scope: 'workspace.rename',
            object_scope: workspaceId,
            risk_limit: 2,
            expires_at: null,
            revoked_at: null,
            revision: 1,
          })
          .execute(),
      ).rejects.toThrow(/FOREIGN KEY constraint failed/);
    } finally {
      await fixture.close();
    }
  });
});
