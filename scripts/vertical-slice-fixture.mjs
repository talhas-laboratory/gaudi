import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURE_ROOT = path.resolve(
  scriptDirectory,
  '..',
  'fixtures',
  'vertical-slice',
  'notification-preferences',
);
export const MANIFEST_PATH = path.join(FIXTURE_ROOT, 'manifest.json');

function normalize(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function comparePaths(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function assertSafeRelativePath(relativePath) {
  if (
    typeof relativePath !== 'string' ||
    path.isAbsolute(relativePath) ||
    relativePath === '' ||
    relativePath.startsWith('../') ||
    relativePath.includes('/../')
  ) {
    throw new Error(`Fixture manifest contains an unsafe path: ${String(relativePath)}`);
  }
}

async function collectFiles(directoryPath, relativeDirectory = '') {
  const entries = await readdir(directoryPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.name === 'manifest.json' && relativeDirectory === '') continue;
    const relativePath = normalize(path.join(relativeDirectory, entry.name));
    const absolutePath = path.join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(absolutePath, relativePath)));
    } else if (entry.isFile()) {
      files.push(relativePath);
    }
  }

  return files.sort(comparePaths);
}

export async function readFixtureManifest() {
  return JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
}

export async function hashFixtureFile(relativePath) {
  assertSafeRelativePath(relativePath);
  const content = await readFile(path.join(FIXTURE_ROOT, relativePath));
  return createHash('sha256').update(content).digest('hex');
}

export function aggregateRevisionHash(entries) {
  const canonical = [...entries]
    .sort((left, right) => comparePaths(left.path, right.path))
    .map((entry) => `${entry.path}\u0000${entry.sha256}\n`)
    .join('');
  return createHash('sha256').update(canonical).digest('hex');
}

function assertMetadata(entry) {
  for (const field of [
    'path',
    'role',
    'authority',
    'revision',
    'epistemicStatus',
    'determination',
  ]) {
    if (typeof entry[field] !== 'string' || entry[field].length === 0) {
      throw new Error(`Fixture manifest entry ${entry.path ?? '<unknown>'} lacks ${field}.`);
    }
  }
  if (!/^[a-f0-9]{64}$/.test(entry.sha256)) {
    throw new Error(`Fixture manifest entry ${entry.path} has no valid sha256 hash.`);
  }
}

function assertRevisionHash(manifest, revisionKey, entries) {
  const revision = manifest[revisionKey];
  if (revision?.hashAlgorithm !== 'sha256' || typeof revision.contentHash !== 'string') {
    throw new Error(`Fixture manifest has an invalid ${revisionKey} descriptor.`);
  }
  const expected = aggregateRevisionHash(entries);
  if (revision.contentHash !== expected) {
    throw new Error(
      `${revisionKey} content hash mismatch: expected ${expected}, found ${revision.contentHash}.`,
    );
  }
}

export async function verifyVerticalSliceFixture() {
  const manifest = await readFixtureManifest();
  if (manifest.fixtureId !== 'VERTICAL-SLICE-NOTIFICATION-PREFERENCES') {
    throw new Error('Unexpected notification-preferences fixture ID.');
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error('Fixture manifest must declare at least one file.');
  }

  const declared = manifest.files;
  const declaredPaths = new Set();
  for (const entry of declared) {
    assertMetadata(entry);
    assertSafeRelativePath(entry.path);
    if (declaredPaths.has(entry.path)) {
      throw new Error(`Fixture manifest declares ${entry.path} more than once.`);
    }
    declaredPaths.add(entry.path);
  }

  const actualPaths = await collectFiles(FIXTURE_ROOT);
  const actualPathSet = new Set(actualPaths);
  const missing = [...declaredPaths].filter((relativePath) => !actualPathSet.has(relativePath));
  const unexpected = actualPaths.filter((relativePath) => !declaredPaths.has(relativePath));
  if (missing.length > 0 || unexpected.length > 0) {
    throw new Error(
      [
        missing.length > 0 ? `Missing files: ${missing.join(', ')}` : '',
        unexpected.length > 0 ? `Unexpected files: ${unexpected.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }

  const hashedEntries = [];
  for (const entry of declared) {
    const actualHash = await hashFixtureFile(entry.path);
    if (actualHash !== entry.sha256) {
      throw new Error(
        `Hash mismatch for ${entry.path}: expected ${entry.sha256}, found ${actualHash}.`,
      );
    }
    hashedEntries.push({ path: entry.path, sha256: actualHash });
  }

  assertRevisionHash(manifest, 'fixtureRevision', hashedEntries);
  assertRevisionHash(
    manifest,
    'sourceRevision',
    hashedEntries.filter((entry) => entry.path.startsWith('sources/')),
  );
  assertRevisionHash(
    manifest,
    'repositoryRevision',
    hashedEntries.filter((entry) => entry.path.startsWith('repository/')),
  );

  return {
    fixtureId: manifest.fixtureId,
    fileCount: declared.length,
    fixtureRevision: manifest.fixtureRevision.contentHash,
  };
}

export async function generateVerticalSliceManifest() {
  const manifest = await readFixtureManifest();
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error('Fixture manifest must declare files before generation.');
  }

  const actualPaths = await collectFiles(FIXTURE_ROOT);
  const declaredPaths = new Set(manifest.files.map((entry) => entry.path));
  const unexpected = actualPaths.filter((relativePath) => !declaredPaths.has(relativePath));
  const missing = [...declaredPaths].filter((relativePath) => !actualPaths.includes(relativePath));
  if (missing.length > 0 || unexpected.length > 0) {
    throw new Error(
      [
        missing.length > 0 ? `Missing files: ${missing.join(', ')}` : '',
        unexpected.length > 0 ? `Unexpected files: ${unexpected.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }

  const files = [];
  for (const entry of manifest.files) {
    files.push({ ...entry, sha256: await hashFixtureFile(entry.path) });
  }
  manifest.files = files.sort((left, right) => comparePaths(left.path, right.path));

  const hashedEntries = manifest.files.map(({ path: relativePath, sha256 }) => ({
    path: relativePath,
    sha256,
  }));
  manifest.fixtureRevision.contentHash = aggregateRevisionHash(hashedEntries);
  manifest.sourceRevision.contentHash = aggregateRevisionHash(
    hashedEntries.filter((entry) => entry.path.startsWith('sources/')),
  );
  manifest.repositoryRevision.contentHash = aggregateRevisionHash(
    hashedEntries.filter((entry) => entry.path.startsWith('repository/')),
  );

  await writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return {
    fixtureId: manifest.fixtureId,
    fileCount: manifest.files.length,
    fixtureRevision: manifest.fixtureRevision.contentHash,
  };
}

export function isInvokedDirectly(metaUrl) {
  const invokedPath = process.argv[1];
  return invokedPath !== undefined && pathToFileURL(path.resolve(invokedPath)).href === metaUrl;
}
