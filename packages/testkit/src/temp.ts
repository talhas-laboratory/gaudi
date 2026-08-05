import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface TemporaryDirectory {
  readonly path: string;
  cleanup(): Promise<void>;
}

export interface TemporarySqliteDatabase {
  readonly directoryPath: string;
  readonly databasePath: string;
}

export async function createTemporaryDirectory(
  prefix = 'gaudi-test-',
): Promise<TemporaryDirectory> {
  const directoryPath = await mkdtemp(join(tmpdir(), prefix));
  let cleaned = false;

  return {
    path: directoryPath,
    async cleanup(): Promise<void> {
      if (cleaned) return;
      cleaned = true;
      await rm(directoryPath, { force: true, recursive: true });
    },
  };
}

export async function withTemporaryDirectory<TResult>(
  callback: (directory: TemporaryDirectory) => Promise<TResult> | TResult,
  prefix = 'gaudi-test-',
): Promise<TResult> {
  const directory = await createTemporaryDirectory(prefix);
  try {
    return await callback(directory);
  } finally {
    await directory.cleanup();
  }
}

/**
 * Allocates the path and cleanup boundary for a SQLite database.
 * A driver opens the database in a later persistence task; this helper owns no driver state.
 */
export async function withTemporarySqliteDatabase<TResult>(
  callback: (database: TemporarySqliteDatabase) => Promise<TResult> | TResult,
): Promise<TResult> {
  return withTemporaryDirectory(
    (directory) =>
      callback({
        directoryPath: directory.path,
        databasePath: join(directory.path, 'gaudi.sqlite'),
      }),
    'gaudi-sqlite-',
  );
}
