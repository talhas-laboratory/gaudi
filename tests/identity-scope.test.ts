import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  TenantScopeViolation,
  type ActorId,
  type RoleId,
  type TenantId,
  type WorkspaceId,
} from '@gaudi/kernel';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
} from '@gaudi/persistence-sqlite';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');

async function createRepository(): Promise<{
  close(): Promise<void>;
  repository: SqliteIdentityRepository;
  db: ReturnType<typeof createSqliteConnection>['db'];
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-identity-'));
  temporaryDirectories.push(directory);
  const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
  const migrations = await loadSqliteMigrations(migrationsPath);
  await new SqliteMigrationRunner(connection.db, migrations).migrateToLatest();
  return {
    close: connection.close,
    repository: new SqliteIdentityRepository(connection.db),
    db: connection.db,
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

const tenantA = 'ten_00000001' as TenantId;
const tenantB = 'ten_00000002' as TenantId;
const workspaceA = 'wsp_00000001' as WorkspaceId;
const workspaceB = 'wsp_00000002' as WorkspaceId;
const actorA = 'act_00000001' as ActorId;
const actorB = 'act_00000002' as ActorId;
const roleA = 'rol_00000001' as RoleId;
const roleB = 'rol_00000002' as RoleId;
const timestamp = '2026-08-05T00:00:00.000Z';

describe('tenant-scoped identity repositories', () => {
  it('creates identity records and hides another tenant through scoped reads', async () => {
    const { close, repository } = await createRepository();
    try {
      await repository.createTenant({
        id: tenantA,
        name: 'Tenant A',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createTenant({
        id: tenantB,
        name: 'Tenant B',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createWorkspace(tenantA, {
        id: workspaceA,
        name: 'Workspace A',
        status: 'provisioning',
        createdAt: timestamp,
      });
      await repository.createWorkspace(tenantB, {
        id: workspaceB,
        name: 'Workspace B',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createActor(tenantA, {
        id: actorA,
        kind: 'human',
        externalRef: 'user-a',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createActor(tenantB, {
        id: actorB,
        kind: 'service',
        externalRef: 'service-b',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createRole(tenantA, {
        id: roleA,
        name: 'operator',
        version: 1,
        status: 'active',
      });
      await repository.createRole(tenantB, {
        id: roleB,
        name: 'operator',
        version: 1,
        status: 'active',
      });

      await expect(repository.getWorkspace(tenantA, workspaceA)).resolves.toMatchObject({
        tenantId: tenantA,
        revision: 1,
      });
      await expect(repository.getWorkspace(tenantB, workspaceA)).resolves.toBeNull();
      await expect(repository.getActor(tenantB, actorA)).resolves.toBeNull();
      await expect(repository.getRole(tenantB, roleA)).resolves.toBeNull();
    } finally {
      await close();
    }
  });

  it('rejects cross-tenant assignments before and at the foreign-key boundary', async () => {
    const { close, repository, db } = await createRepository();
    try {
      await repository.createTenant({
        id: tenantA,
        name: 'Tenant A',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createTenant({
        id: tenantB,
        name: 'Tenant B',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createWorkspace(tenantA, {
        id: workspaceA,
        name: 'Workspace A',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createWorkspace(tenantB, {
        id: workspaceB,
        name: 'Workspace B',
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createActor(tenantA, {
        id: actorA,
        kind: 'human',
        externalRef: null,
        status: 'active',
        createdAt: timestamp,
      });
      await repository.createRole(tenantA, {
        id: roleA,
        name: 'operator',
        version: 1,
        status: 'active',
      });

      await expect(
        repository.assignRole(tenantA, {
          id: 'asn_00000001',
          workspaceId: workspaceB,
          actorId: actorA,
          roleId: roleA,
          validFrom: timestamp,
          expiresAt: null,
          revokedAt: null,
        }),
      ).rejects.toBeInstanceOf(TenantScopeViolation);

      await expect(
        db
          .insertInto('role_assignments')
          .values({
            id: 'asn_00000002',
            tenant_id: tenantA,
            workspace_id: workspaceB,
            actor_id: actorA,
            role_id: roleA,
            valid_from: timestamp,
            expires_at: null,
            revoked_at: null,
          })
          .execute(),
      ).rejects.toThrow(/FOREIGN KEY constraint failed/);
      await expect(db.deleteFrom('tenants').where('id', '=', tenantA).execute()).rejects.toThrow(
        /FOREIGN KEY constraint failed/,
      );
    } finally {
      await close();
    }
  });

  it('starts workspace revisions at one and rejects an illegal lifecycle status', async () => {
    const { close, repository } = await createRepository();
    try {
      await repository.createTenant({
        id: tenantA,
        name: 'Tenant A',
        status: 'active',
        createdAt: timestamp,
      });
      await expect(
        repository.createWorkspace(tenantA, {
          id: workspaceA,
          name: 'Workspace A',
          status: 'unknown' as never,
          createdAt: timestamp,
        }),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        repository.createWorkspace(tenantA, {
          id: workspaceA,
          name: 'Workspace A',
          status: 'provisioning',
          createdAt: timestamp,
        }),
      ).resolves.toMatchObject({ revision: 1, status: 'provisioning' });
    } finally {
      await close();
    }
  });
});
