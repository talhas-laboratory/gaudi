import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createSqliteConnection, loadSqliteMigrations, SqliteMigrationRunner } from './index.js';

function argumentValue(argumentsList: readonly string[], name: string): string | undefined {
  const index = argumentsList.indexOf(name);
  return index >= 0 ? argumentsList[index + 1] : undefined;
}

function usage(): never {
  throw new Error(
    'Usage: db-migrate [migrate|verify|status|down] [--database PATH] [--migrations PATH]',
  );
}

const [command = 'migrate', ...argumentsList] = process.argv.slice(2);
if (!['migrate', 'verify', 'status', 'down'].includes(command)) usage();

const databasePath =
  argumentValue(argumentsList, '--database') ??
  process.env.GAUDI_DATABASE_PATH ??
  path.join(process.cwd(), '.gaudi', 'gaudi.sqlite');
const migrationsPath =
  argumentValue(argumentsList, '--migrations') ??
  process.env.GAUDI_SQLITE_MIGRATIONS_PATH ??
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    '..',
    'migrations',
    'sqlite',
  );

if (argumentsList.includes('--database') && !argumentValue(argumentsList, '--database')) usage();
if (argumentsList.includes('--migrations') && !argumentValue(argumentsList, '--migrations'))
  usage();

await mkdir(path.dirname(databasePath), { recursive: true });
const connection = createSqliteConnection({ filename: databasePath });
try {
  const migrations = await loadSqliteMigrations(migrationsPath);
  const runner = new SqliteMigrationRunner(connection.db, migrations);
  const status =
    command === 'migrate'
      ? await runner.migrateToLatest()
      : command === 'verify'
        ? await runner.verify()
        : command === 'down'
          ? await runner.migrateDown()
          : await runner.status();
  console.log(
    JSON.stringify(
      {
        command,
        databasePath,
        applied: status.applied.map((migration) => migration.version),
        pending: status.pending.map((migration) => migration.id),
      },
      null,
      2,
    ),
  );
} finally {
  await connection.close();
}
