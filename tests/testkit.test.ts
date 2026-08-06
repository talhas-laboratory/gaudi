import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';

import {
  FixedClock,
  SequenceIdGenerator,
  createTemporaryDirectory,
  loadFixture,
  withTemporaryDirectory,
  withTemporarySqliteDatabase,
} from '@gaudi/testkit';

test('FixedClock returns a stable instant and advances deterministically', () => {
  const clock = new FixedClock('2026-08-05T16:00:00.000Z');

  expect(clock.now()).toBe('2026-08-05T16:00:00.000Z');
  expect(clock.advanceBy(1_500)).toBe('2026-08-05T16:00:01.500Z');
  expect(() => new FixedClock('not-a-timestamp' as never)).toThrow(TypeError);
});

test('SequenceIdGenerator produces valid repeatable IDs', () => {
  const generator = new SequenceIdGenerator('cmd');

  expect(generator.next()).toBe('cmd_00000001');
  expect(generator.next()).toBe('cmd_00000002');
  expect(generator.next('evt')).toBe('evt_00000003');
  expect(() => generator.next('INVALID_PREFIX')).toThrow(TypeError);
});

test('parallel temporary directories are isolated and clean up successfully', async () => {
  const directories = await Promise.all(
    Array.from({ length: 8 }, () => createTemporaryDirectory('gaudi-parallel-')),
  );

  try {
    expect(new Set(directories.map(({ path }) => path)).size).toBe(8);
    await Promise.all(
      directories.map(async ({ path }) => {
        await writeFile(join(path, 'state.txt'), path, 'utf8');
        expect(await readFile(join(path, 'state.txt'), 'utf8')).toBe(path);
      }),
    );
  } finally {
    await Promise.all(directories.map(({ cleanup }) => cleanup()));
  }

  await expect(Promise.all(directories.map(({ path }) => stat(path)))).rejects.toThrow();
});

test('withTemporaryDirectory cleans up after success and failure', async () => {
  let successfulPath = '';
  await withTemporaryDirectory(async ({ path }) => {
    successfulPath = path;
    await writeFile(join(path, 'success.txt'), 'ok', 'utf8');
  });
  await expect(stat(successfulPath)).rejects.toThrow();

  let failedPath = '';
  await expect(
    withTemporaryDirectory(async ({ path }) => {
      failedPath = path;
      throw new Error('intentional fixture failure');
    }),
  ).rejects.toThrow('intentional fixture failure');
  await expect(stat(failedPath)).rejects.toThrow();
});

test('SQLite lifecycle helper provides an isolated path and cleans up', async () => {
  let databasePath = '';
  let directoryPath = '';
  await withTemporarySqliteDatabase(async (database) => {
    databasePath = database.databasePath;
    directoryPath = database.directoryPath;
    expect(databasePath).toBe(join(directoryPath, 'gaudi.sqlite'));
    await mkdir(directoryPath, { recursive: true });
  });
  await expect(stat(directoryPath)).rejects.toThrow();
});

test('fixture loader reads JSON and text fixtures', async () => {
  await withTemporaryDirectory(async ({ path }) => {
    const jsonPath = join(path, 'fixture.json');
    const textPath = join(path, 'fixture.txt');
    await writeFile(jsonPath, JSON.stringify({ name: 'fixture', revision: 1 }), 'utf8');
    await writeFile(textPath, 'raw fixture evidence', 'utf8');

    await expect(loadFixture(jsonPath)).resolves.toEqual({ name: 'fixture', revision: 1 });
    await expect(loadFixture(textPath)).resolves.toBe('raw fixture evidence');
  });
});
