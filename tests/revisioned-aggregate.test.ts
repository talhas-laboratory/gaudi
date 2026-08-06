import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  advanceRevision,
  nextRevision,
  RevisionOverflowError,
  RevisionValidationError,
  RevisionedAggregateNotFoundError,
  StaleRevisionError,
} from '@gaudi/kernel';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
  SqliteWorkspaceRevisionRepository,
} from '@gaudi/persistence-sqlite';
import type { TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const tenantId = 'ten_00000001' as TenantId;
const otherTenantId = 'ten_00000002' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const timestamp = '2026-08-05T00:00:00.000Z' as UtcTimestamp;

async function createRepository(): Promise<{
  close(): Promise<void>;
  repository: SqliteWorkspaceRevisionRepository;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-revision-'));
  temporaryDirectories.push(directory);
  const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
  const migrations = await loadSqliteMigrations(migrationsPath);
  await new SqliteMigrationRunner(connection.db, migrations).migrateToLatest();
  const identity = new SqliteIdentityRepository(connection.db);
  await identity.createTenant({
    id: tenantId,
    name: 'Tenant',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createTenant({
    id: otherTenantId,
    name: 'Other tenant',
    status: 'active',
    createdAt: timestamp,
  });
  await identity.createWorkspace(tenantId, {
    id: workspaceId,
    name: 'Before',
    status: 'active',
    createdAt: timestamp,
  });
  return {
    close: connection.close,
    repository: new SqliteWorkspaceRevisionRepository(connection.db),
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('revisioned aggregates', () => {
  it('creates an immutable next record and increments exactly once', () => {
    const current = { name: 'before', revision: 1 };
    const next = advanceRevision(current, 1, { name: 'after' });
    expect(current).toEqual({ name: 'before', revision: 1 });
    expect(next).toEqual({ name: 'after', revision: 2 });
    expect(Object.isFrozen(next)).toBe(true);
  });

  it('rejects invalid and overflowing revision values', () => {
    expect(() => nextRevision(0)).toThrow(RevisionValidationError);
    expect(() => nextRevision(Number.MAX_SAFE_INTEGER)).toThrow(RevisionOverflowError);
    expect(() => advanceRevision({ revision: 2, value: 'x' }, 1, { value: 'y' })).toThrow(
      StaleRevisionError,
    );
  });

  it('atomically compares and increments a workspace revision', async () => {
    const { close, repository } = await createRepository();
    try {
      const scope = { tenantId, workspaceId };
      await expect(repository.get(scope)).resolves.toMatchObject({
        name: 'Before',
        status: 'active',
        revision: 1,
      });
      await expect(
        repository.update(scope, 1, { name: 'After', updatedAt: timestamp }),
      ).resolves.toMatchObject({ name: 'After', status: 'active', revision: 2 });
      await expect(
        repository.update(scope, 1, { name: 'Should not win', updatedAt: timestamp }),
      ).rejects.toMatchObject({
        code: 'STALE_REVISION',
        expectedRevision: 1,
        actualRevision: 2,
      });
      await expect(repository.get(scope)).resolves.toMatchObject({
        name: 'After',
        status: 'active',
        revision: 2,
      });
    } finally {
      await close();
    }
  });

  it('does not infer scope and rejects missing or invalid mutations without writes', async () => {
    const { close, repository } = await createRepository();
    try {
      await expect(
        repository.update({ tenantId: otherTenantId, workspaceId }, 1, {
          name: 'Cross tenant',
          updatedAt: timestamp,
        }),
      ).rejects.toBeInstanceOf(RevisionedAggregateNotFoundError);
      await expect(
        repository.update({ tenantId, workspaceId }, 1, { name: '   ', updatedAt: timestamp }),
      ).rejects.toBeInstanceOf(RevisionValidationError);
      await expect(repository.get({ tenantId, workspaceId })).resolves.toMatchObject({
        name: 'Before',
        revision: 1,
      });
      await expect(
        repository.update({ tenantId, workspaceId: 'wsp_99999999' as WorkspaceId }, 1, {
          name: 'Missing',
          updatedAt: timestamp,
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    } finally {
      await close();
    }
  });
});
