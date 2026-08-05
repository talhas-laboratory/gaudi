import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RUNTIME_EXTENSIONS = new Set(['.cjs', '.js', '.mjs', '.ts', '.tsx']);
const IGNORED_DIRECTORY_NAMES = new Set(['.git', 'coverage', 'dist', 'node_modules']);
const SQL_IMPORT_PATTERN = /^(?:better-sqlite3|kysely|node:sqlite|pg)(?:\/|$)/;
const IMPORT_PATTERN =
  /(?:\bimport\s+(?:[\w*\s{},]+?\s+from\s+|)|\bexport\s+(?:[\w*\s{},]+?\s+from\s+)|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;

/**
 * @typedef {{ rule: string, file: string, line: number, specifier: string, message: string }} ArchitectureViolation
 * @typedef {{ rootDirectory?: string }} ArchitectureOptions
 */

function normalizeRelativePath(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function isRuntimeFile(relativePath) {
  const normalized = normalizeRelativePath(relativePath);
  const extension = path.extname(normalized);
  return (
    (normalized.startsWith('apps/') || normalized.startsWith('packages/')) &&
    RUNTIME_EXTENSIONS.has(extension) &&
    !normalized.includes('/test/') &&
    !normalized.includes('/tests/') &&
    !normalized.includes('/fixtures/') &&
    !normalized.endsWith('.test.ts') &&
    !normalized.endsWith('.test.mjs')
  );
}

async function collectFiles(directoryPath, relativeDirectory = '') {
  const entries = await readdir(directoryPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (IGNORED_DIRECTORY_NAMES.has(entry.name)) continue;
    const relativePath = path.join(relativeDirectory, entry.name);
    const absolutePath = path.join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(absolutePath, relativePath)));
    } else if (entry.isFile() && isRuntimeFile(relativePath)) {
      files.push({ absolutePath, relativePath: normalizeRelativePath(relativePath) });
    }
  }

  return files;
}

async function collectWorkspacePackages(rootDirectory) {
  const packageRoots = [];
  const packagesDirectory = path.join(rootDirectory, 'packages');

  async function visit(directoryPath, relativeDirectory) {
    let entries;
    try {
      entries = await readdir(directoryPath, { withFileTypes: true });
    } catch {
      return;
    }

    const packageManifest = entries.find(
      (entry) => entry.isFile() && entry.name === 'package.json',
    );
    if (packageManifest) {
      const manifestPath = path.join(directoryPath, packageManifest.name);
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      if (typeof manifest.name === 'string') {
        packageRoots.push({
          name: manifest.name,
          relativeRoot: normalizeRelativePath(relativeDirectory),
          absoluteRoot: directoryPath,
          kind: relativeDirectory.startsWith('adapters/') ? 'adapter' : 'package',
        });
      }
      return;
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || IGNORED_DIRECTORY_NAMES.has(entry.name)) continue;
      await visit(path.join(directoryPath, entry.name), path.join(relativeDirectory, entry.name));
    }
  }

  await visit(packagesDirectory, 'packages');
  return packageRoots;
}

function boundaryForPath(relativePath) {
  const normalized = normalizeRelativePath(relativePath);
  const appMatch = normalized.match(/^apps\/([^/]+)/);
  if (appMatch) return { kind: 'app', relativeRoot: `apps/${appMatch[1]}` };
  const adapterMatch = normalized.match(/^packages\/adapters\/([^/]+)/);
  if (adapterMatch)
    return { kind: 'adapter', relativeRoot: `packages/adapters/${adapterMatch[1]}` };
  const packageMatch = normalized.match(/^packages\/([^/]+)/);
  if (packageMatch) return { kind: 'package', relativeRoot: `packages/${packageMatch[1]}` };
  return null;
}

function pathInside(relativePath, directory) {
  return relativePath === directory || relativePath.startsWith(`${directory}/`);
}

function packageForImport(specifier, workspacePackages) {
  for (const workspacePackage of workspacePackages) {
    if (specifier === workspacePackage.name) return { workspacePackage, subpath: '' };
    if (specifier.startsWith(`${workspacePackage.name}/`)) {
      return {
        workspacePackage,
        subpath: specifier.slice(workspacePackage.name.length + 1),
      };
    }
  }
  return null;
}

function resolveImportTarget(file, specifier, rootDirectory, workspacePackages) {
  const packageImport = packageForImport(specifier, workspacePackages);
  if (packageImport) {
    const target = packageImport.subpath
      ? path.join(packageImport.workspacePackage.relativeRoot, packageImport.subpath)
      : packageImport.workspacePackage.relativeRoot;
    return { ...packageImport, relativeTarget: normalizeRelativePath(target) };
  }

  if (!specifier.startsWith('.')) return null;
  const absoluteTarget = path.resolve(path.dirname(file.absolutePath), specifier);
  const relativeTarget = normalizeRelativePath(path.relative(rootDirectory, absoluteTarget));
  return { relativeTarget };
}

function lineNumber(source, offset) {
  return source.slice(0, offset).split('\n').length;
}

function violation(rule, file, line, specifier, message) {
  return { rule, file, line, specifier, message };
}

function inspectImport(file, source, match, rootDirectory, workspacePackages) {
  const specifier = match[1];
  const sourceBoundary = boundaryForPath(file.relativePath);
  if (!sourceBoundary) return [];

  const target = resolveImportTarget(file, specifier, rootDirectory, workspacePackages);
  const line = lineNumber(source, match.index);
  const violations = [];

  if (SQL_IMPORT_PATTERN.test(specifier) && sourceBoundary.kind !== 'adapter') {
    violations.push(
      violation(
        'SQL_OUTSIDE_ADAPTER',
        file.relativePath,
        line,
        specifier,
        'SQL drivers may only be imported by adapter packages.',
      ),
    );
  }

  if (target?.relativeTarget) {
    const targetBoundary = boundaryForPath(target.relativeTarget);
    if (
      sourceBoundary.kind === 'package' &&
      (pathInside(target.relativeTarget, 'apps') ||
        pathInside(target.relativeTarget, 'packages/adapters'))
    ) {
      violations.push(
        violation(
          'DOMAIN_IMPORTS_FORBIDDEN_LAYER',
          file.relativePath,
          line,
          specifier,
          'Domain packages may not import applications or adapter implementations.',
        ),
      );
    }

    if (
      targetBoundary &&
      sourceBoundary.relativeRoot !== targetBoundary.relativeRoot &&
      specifier.startsWith('.')
    ) {
      violations.push(
        violation(
          'DEEP_PACKAGE_IMPORT',
          file.relativePath,
          line,
          specifier,
          'Cross-package relative imports bypass the package public entry point.',
        ),
      );
    }
  }

  const packageImport = packageForImport(specifier, workspacePackages);
  if (packageImport?.subpath) {
    violations.push(
      violation(
        'DEEP_PACKAGE_IMPORT',
        file.relativePath,
        line,
        specifier,
        'Workspace packages may only be imported through their declared public entry point.',
      ),
    );
  }

  if (
    /^(?:\.\.\/)*context(?:\/|$)/.test(specifier) ||
    /^(?:\.\.\/)*implementation(?:\/|$)/.test(specifier) ||
    (target?.relativeTarget &&
      (pathInside(target.relativeTarget, 'context') ||
        pathInside(target.relativeTarget, 'implementation')))
  ) {
    violations.push(
      violation(
        'RUNTIME_IMPORTS_SPECIFICATION',
        file.relativePath,
        line,
        specifier,
        'Runtime code may not import the context corpus or implementation manual.',
      ),
    );
  }

  return violations;
}

/**
 * Checks runtime import boundaries in a repository.
 * @param {ArchitectureOptions} [options]
 * @returns {Promise<ArchitectureViolation[]>}
 */
export async function findArchitectureViolations(options = {}) {
  const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
  const rootDirectory = path.resolve(options.rootDirectory ?? path.join(scriptDirectory, '..'));
  const files = await collectFiles(rootDirectory);
  const workspacePackages = await collectWorkspacePackages(rootDirectory);
  const violations = [];

  for (const file of files) {
    const source = await readFile(file.absolutePath, 'utf8');
    for (const match of source.matchAll(IMPORT_PATTERN)) {
      violations.push(...inspectImport(file, source, match, rootDirectory, workspacePackages));
    }
  }
  return violations;
}

function formatViolation(item) {
  return `${item.rule} ${item.file}:${item.line} ${item.specifier} — ${item.message}`;
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  const violations = await findArchitectureViolations({ rootDirectory: process.cwd() });
  if (violations.length > 0) {
    console.error(violations.map(formatViolation).join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Architecture import checks passed.');
  }
}
