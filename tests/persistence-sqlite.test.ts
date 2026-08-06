import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteMigrationRunner,
} from '@gaudi/persistence-sqlite';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories: string[] = [];

async function temporaryDirectory(prefix: string): Promise<string> {
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('SQLite persistence adapter', () => {
  it('opens file-backed databases with foreign keys, WAL, and a busy timeout', async () => {
    const directory = await temporaryDirectory('gaudi-sqlite-');
    const connection = createSqliteConnection({
      filename: path.join(directory, 'gaudi.sqlite'),
      busyTimeoutMs: 1_250,
    });
    try {
      expect(connection.pragmas).toEqual({
        foreignKeys: true,
        journalMode: 'wal',
        busyTimeoutMs: 1_250,
      });
    } finally {
      await connection.close();
    }
  });

  it('migrates a clean database and records an immutable schema version', async () => {
    const directory = await temporaryDirectory('gaudi-sqlite-');
    const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
    try {
      const migrations = await loadSqliteMigrations(
        path.resolve(process.cwd(), 'migrations', 'sqlite'),
      );
      const runner = new SqliteMigrationRunner(connection.db, migrations, {
        now: () => '2026-08-05T00:00:00.000Z',
      });
      const status = await runner.migrateToLatest();
      expect(status.pending).toHaveLength(0);
      expect(status.applied.map((migration) => migration.version)).toEqual([
        '0001_schema-version-index',
        '0002_identity-scope',
        '0003_command-receipts',
        '0004_delegation-grants',
        '0005_approvals',
        '0006_policy-registry',
        '0007_events-outbox',
        '0008_artifact-source-registry',
        '0009_world-model-records',
      ]);
      await expect(runner.verify()).resolves.toMatchObject({ pending: [] });

      const index = await connection.db
        .selectFrom('sqlite_master' as never)
        .select(['name'] as never)
        .where('name' as never, '=', 'schema_versions_applied_at_idx' as never)
        .execute();
      expect(index).toHaveLength(1);
    } finally {
      await connection.close();
    }
  });

  it('upgrades a previous migration fixture and rolls back the latest migration', async () => {
    const directory = await temporaryDirectory('gaudi-sqlite-');
    const migrationDirectory = path.join(directory, 'migrations');
    await mkdir(migrationDirectory, { recursive: true });
    await writeFile(
      path.join(migrationDirectory, '0001_fixture-table.sql'),
      `-- task: TASK-M1-001
-- description: Create fixture table
-- up
CREATE TABLE fixture_records (id TEXT PRIMARY KEY, value TEXT NOT NULL);
-- down
DROP TABLE fixture_records;
`,
      'utf8',
    );
    const databasePath = path.join(directory, 'gaudi.sqlite');
    const connection = createSqliteConnection({ filename: databasePath });
    try {
      const initialMigrations = await loadSqliteMigrations(migrationDirectory);
      const initialRunner = new SqliteMigrationRunner(connection.db, initialMigrations, {
        now: () => '2026-08-05T00:00:00.000Z',
      });
      await initialRunner.migrateToLatest();
      await writeFile(
        path.join(migrationDirectory, '0002_fixture-column.sql'),
        `-- task: TASK-M1-001
-- description: Add fixture column
-- up
ALTER TABLE fixture_records ADD COLUMN note TEXT;
-- down
ALTER TABLE fixture_records DROP COLUMN note;
`,
        'utf8',
      );
      const upgradedRunner = new SqliteMigrationRunner(
        connection.db,
        await loadSqliteMigrations(migrationDirectory),
      );
      const upgraded = await upgradedRunner.migrateToLatest();
      expect(upgraded.applied.map((migration) => migration.version)).toEqual([
        '0001_fixture-table',
        '0002_fixture-column',
      ]);
      const tables = await connection.db.introspection.getTables({
        withInternalKyselyTables: false,
      });
      const fixtureTable = tables.find((table) => table.name === 'fixture_records');
      expect(fixtureTable?.columns.map((column) => column.name)).toContain('note');
      const rolledBack = await upgradedRunner.migrateDown();
      expect(rolledBack.pending.map((migration) => migration.id)).toEqual(['0002_fixture-column']);

      await writeFile(
        path.join(migrationDirectory, '0003_failed-migration.sql'),
        `-- task: TASK-M1-001
-- description: Rollback failed migration
-- up
CREATE TABLE should_rollback (id TEXT PRIMARY KEY);
INSERT INTO missing_table (id) VALUES ('failure');
-- down
DROP TABLE should_rollback;
`,
        'utf8',
      );
      const failingMigrations = (await loadSqliteMigrations(migrationDirectory)).filter(
        (migration) => migration.id !== '0002_fixture-column',
      );
      const failingRunner = new SqliteMigrationRunner(connection.db, failingMigrations);
      await expect(failingRunner.migrateToLatest()).rejects.toMatchObject({
        code: 'MIGRATION_INVALID',
      });
      const afterFailure = await failingRunner.status();
      expect(afterFailure.applied.map((migration) => migration.version)).toEqual([
        '0001_fixture-table',
      ]);
      const tablesAfterFailure = await connection.db.introspection.getTables({
        withInternalKyselyTables: false,
      });
      expect(tablesAfterFailure.some((table) => table.name === 'should_rollback')).toBe(false);
    } finally {
      await connection.close();
    }
  });
});
