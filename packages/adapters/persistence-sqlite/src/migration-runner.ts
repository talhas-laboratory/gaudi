import { readdir, readFile } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import path from 'node:path';
import { sql, type Kysely, type Transaction } from 'kysely';

import type { SchemaVersionRow, SqliteDatabase } from './database.js';

export const SCHEMA_VERSION_TABLE = 'schema_versions';
const MIGRATION_FILENAME = /^(\d{4}_[a-z0-9-]+)\.sql$/;
const TASK_HEADER = /^--\s*task:\s*(TASK-M\d+-\d{3})\s*$/m;
const DESCRIPTION_HEADER = /^--\s*description:\s*(\S.*)$/m;

export interface SqliteMigration {
  readonly id: string;
  readonly description: string;
  readonly ownerTaskId: string;
  readonly upSql: string;
  readonly downSql: string;
  readonly sourcePath: string;
}

export interface MigrationStatus {
  readonly applied: readonly SchemaVersionRow[];
  readonly pending: readonly SqliteMigration[];
}

export interface SqliteMigrationRunnerOptions {
  readonly now?: () => string;
}

export class MigrationError extends Error {
  readonly code = 'MIGRATION_INVALID';
}

function isMissingPathError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ENOENT'
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseMigrationSections(
  source: string,
  sourcePath: string,
): {
  upSql: string;
  downSql: string;
} {
  const lines = source.split(/\r?\n/);
  const upIndex = lines.findIndex((line) => /^--\s*up\s*$/.test(line));
  const downIndex = lines.findIndex((line) => /^--\s*down\s*$/.test(line));
  if (upIndex < 0 || downIndex <= upIndex) {
    throw new MigrationError(`${sourcePath} must contain -- up followed by -- down`);
  }
  const upSql = lines
    .slice(upIndex + 1, downIndex)
    .join('\n')
    .trim();
  const downSql = lines
    .slice(downIndex + 1)
    .join('\n')
    .trim();
  if (upSql.length === 0 || downSql.length === 0) {
    throw new MigrationError(`${sourcePath} must have non-empty up and down SQL`);
  }
  return { upSql, downSql };
}

export async function loadSqliteMigrations(
  directoryPath: string,
): Promise<readonly SqliteMigration[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(directoryPath, { withFileTypes: true });
  } catch (error) {
    if (isMissingPathError(error)) {
      throw new MigrationError(`Migration directory does not exist: ${directoryPath}`);
    }
    throw error;
  }

  const migrations: SqliteMigration[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.sql')) continue;
    const match = entry.name.match(MIGRATION_FILENAME);
    if (!match) {
      throw new MigrationError(
        `Migration filename must match YYYY_name.sql: ${path.join(directoryPath, entry.name)}`,
      );
    }
    const id = match[1];
    if (!id) {
      throw new MigrationError(`Migration filename did not contain an ID: ${entry.name}`);
    }
    const sourcePath = path.join(directoryPath, entry.name);
    const source = await readFile(sourcePath, 'utf8');
    const task = source.match(TASK_HEADER)?.[1];
    const description = source.match(DESCRIPTION_HEADER)?.[1]?.trim();
    if (!task || !description) {
      throw new MigrationError(`${sourcePath} must declare task and description headers`);
    }
    migrations.push({
      id,
      description,
      ownerTaskId: task,
      ...parseMigrationSections(source, sourcePath),
      sourcePath,
    });
  }
  migrations.sort((left, right) => left.id.localeCompare(right.id));
  validateMigrationRegistry(migrations);
  return migrations;
}

function validateMigrationRegistry(migrations: readonly SqliteMigration[]): void {
  const seen = new Set<string>();
  let previousId = '';
  for (const migration of migrations) {
    if (seen.has(migration.id)) {
      throw new MigrationError(`Duplicate migration ID: ${migration.id}`);
    }
    if (migration.id <= previousId) {
      throw new MigrationError(`Migration IDs must be strictly increasing: ${migration.id}`);
    }
    seen.add(migration.id);
    previousId = migration.id;
  }
}

async function ensureSchemaVersionTable(db: Kysely<SqliteDatabase>): Promise<void> {
  await db.schema
    .createTable(SCHEMA_VERSION_TABLE)
    .ifNotExists()
    .addColumn('version', 'text', (column) => column.primaryKey())
    .addColumn('description', 'text', (column) => column.notNull())
    .addColumn('applied_at', 'text', (column) => column.notNull())
    .execute();
}

function splitSqlStatements(source: string): readonly string[] {
  const statements: string[] = [];
  let current = '';
  let quote: "'" | '"' | '`' | null = null;
  let lineComment = false;
  let blockComment = false;
  let currentWord = '';
  let triggerBodyDepth = 0;

  const flushWord = (): void => {
    if (currentWord.length === 0) return;
    const word = currentWord.toUpperCase();
    if (triggerBodyDepth > 0) {
      if (word === 'BEGIN') triggerBodyDepth += 1;
      if (word === 'END') triggerBodyDepth -= 1;
    } else if (word === 'BEGIN' && /^\s*CREATE\s+TRIGGER\b/i.test(current)) {
      triggerBodyDepth = 1;
    }
    currentWord = '';
  };

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    const nextCharacter = source[index + 1];
    if (lineComment) {
      if (character === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (character === '*' && nextCharacter === '/') {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (!quote && character === '-' && nextCharacter === '-') {
      flushWord();
      lineComment = true;
      index += 1;
      continue;
    }
    if (!quote && character === '/' && nextCharacter === '*') {
      flushWord();
      blockComment = true;
      index += 1;
      continue;
    }
    if (quote) {
      current += character;
      if (character === quote) {
        if (source[index + 1] === quote) {
          current += source[index + 1];
          index += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (character === "'" || character === '"' || character === '`') {
      flushWord();
      quote = character;
      current += character;
      continue;
    }
    if (character !== undefined && /[A-Za-z0-9_]/.test(character)) {
      currentWord += character;
      current += character;
      continue;
    }
    flushWord();
    if (character === ';') {
      if (triggerBodyDepth > 0) {
        current += character;
      } else {
        if (current.trim().length > 0) statements.push(current.trim());
        current = '';
      }
      continue;
    }
    current += character;
  }
  flushWord();
  if (current.trim().length > 0) statements.push(current.trim());
  return statements;
}

async function executeSql(
  executor: Kysely<SqliteDatabase> | Transaction<SqliteDatabase>,
  source: string,
): Promise<void> {
  const statements = splitSqlStatements(source);
  if (statements.length === 0) throw new MigrationError('Migration SQL contains no statements');
  for (const statement of statements) {
    await sql.raw(statement).execute(executor);
  }
}

export class SqliteMigrationRunner {
  readonly #db: Kysely<SqliteDatabase>;
  readonly #migrations: readonly SqliteMigration[];
  readonly #now: () => string;

  constructor(
    db: Kysely<SqliteDatabase>,
    migrations: readonly SqliteMigration[],
    options: SqliteMigrationRunnerOptions = {},
  ) {
    validateMigrationRegistry(migrations);
    this.#db = db;
    this.#migrations = migrations;
    this.#now = options.now ?? (() => new Date().toISOString());
  }

  async status(): Promise<MigrationStatus> {
    await ensureSchemaVersionTable(this.#db);
    const applied = await this.#db
      .selectFrom(SCHEMA_VERSION_TABLE)
      .selectAll()
      .orderBy('version', 'asc')
      .execute();
    const known = new Map(this.#migrations.map((migration) => [migration.id, migration]));
    const appliedIds = new Set<string>();
    for (const [index, row] of applied.entries()) {
      if (appliedIds.has(row.version)) {
        throw new MigrationError(`Duplicate applied migration: ${row.version}`);
      }
      const migration = known.get(row.version);
      if (!migration) {
        throw new MigrationError(`Applied migration is not in the registry: ${row.version}`);
      }
      if (migration.description !== row.description) {
        throw new MigrationError(`Migration description changed after application: ${row.version}`);
      }
      const expected = this.#migrations[index];
      if (expected?.id !== row.version) {
        throw new MigrationError(
          `Applied migrations are not a contiguous prefix at ${row.version}`,
        );
      }
      appliedIds.add(row.version);
    }
    return {
      applied,
      pending: this.#migrations.slice(applied.length),
    };
  }

  async migrateToLatest(): Promise<MigrationStatus> {
    let status = await this.status();
    for (const migration of status.pending) {
      try {
        await this.#db.transaction().execute(async (transaction) => {
          await executeSql(transaction, migration.upSql);
          await transaction
            .insertInto(SCHEMA_VERSION_TABLE)
            .values({
              version: migration.id,
              description: migration.description,
              applied_at: this.#now(),
            })
            .execute();
        });
      } catch (error) {
        throw new MigrationError(`Migration ${migration.id} failed: ${errorMessage(error)}`, {
          cause: error,
        });
      }
      status = await this.status();
    }
    return status;
  }

  async migrateDown(): Promise<MigrationStatus> {
    const status = await this.status();
    const latest = status.applied.at(-1);
    if (!latest) return status;
    const migration = this.#migrations.find((candidate) => candidate.id === latest.version);
    if (!migration) {
      throw new MigrationError(`Applied migration is not in the registry: ${latest.version}`);
    }
    try {
      await this.#db.transaction().execute(async (transaction) => {
        await executeSql(transaction, migration.downSql);
        await transaction
          .deleteFrom(SCHEMA_VERSION_TABLE)
          .where('version', '=', migration.id)
          .execute();
      });
    } catch (error) {
      throw new MigrationError(
        `Rollback of migration ${migration.id} failed: ${errorMessage(error)}`,
        { cause: error },
      );
    }
    return this.status();
  }

  async verify(): Promise<MigrationStatus> {
    const status = await this.status();
    if (status.pending.length > 0) {
      throw new MigrationError(
        `Database has pending migrations: ${status.pending.map((migration) => migration.id).join(', ')}`,
      );
    }
    return status;
  }
}
