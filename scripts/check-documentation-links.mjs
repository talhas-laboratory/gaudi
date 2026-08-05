import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MARKDOWN_LINK_PATTERN = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const DOCUMENTATION_ROOTS = ['README.md', 'docs', 'context', 'implementation'];
const IGNORED_DIRECTORY_NAMES = new Set(['.git', 'dist', 'node_modules']);

function normalize(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function isExternalLink(target) {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target) || target.startsWith('#');
}

function stripFragment(target) {
  const hashIndex = target.indexOf('#');
  return hashIndex === -1 ? target : target.slice(0, hashIndex);
}

async function collectMarkdownFiles(rootDirectory, relativePath) {
  const absolutePath = path.join(rootDirectory, relativePath);
  const entries = await readdir(absolutePath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (IGNORED_DIRECTORY_NAMES.has(entry.name)) continue;
    const childRelativePath = path.join(relativePath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectMarkdownFiles(rootDirectory, childRelativePath)));
    } else if (entry.isFile() && path.extname(entry.name).toLowerCase() === '.md') {
      files.push(normalize(childRelativePath));
    }
  }

  return files;
}

async function collectDocumentationFiles(rootDirectory) {
  const files = [];
  for (const documentationRoot of DOCUMENTATION_ROOTS) {
    const absolutePath = path.join(rootDirectory, documentationRoot);
    if (documentationRoot.endsWith('.md')) {
      try {
        await stat(absolutePath);
        files.push(documentationRoot);
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
      continue;
    }
    try {
      const file = await readdir(absolutePath, { withFileTypes: true });
      if (file.length === 0) continue;
      files.push(...(await collectMarkdownFiles(rootDirectory, documentationRoot)));
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
  return files.sort();
}

function resolveTarget(sourcePath, target, rootDirectory) {
  const targetWithoutFragment = stripFragment(decodeURIComponent(target));
  if (targetWithoutFragment === '') return null;
  const sourceDirectory = path.dirname(path.join(rootDirectory, sourcePath));
  const absoluteTarget = path.resolve(sourceDirectory, targetWithoutFragment);
  const relativeTarget = normalize(path.relative(rootDirectory, absoluteTarget));
  if (relativeTarget === '' || relativeTarget.startsWith('../')) return null;
  return absoluteTarget;
}

export async function findDocumentationLinkViolations(options = {}) {
  const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
  const rootDirectory = path.resolve(options.rootDirectory ?? path.join(scriptDirectory, '..'));
  const documentationFiles = await collectDocumentationFiles(rootDirectory);
  const violations = [];

  for (const sourcePath of documentationFiles) {
    const source = await readFile(path.join(rootDirectory, sourcePath), 'utf8');
    for (const match of source.matchAll(MARKDOWN_LINK_PATTERN)) {
      const target = match[1];
      if (isExternalLink(target)) continue;
      let absoluteTarget;
      try {
        absoluteTarget = resolveTarget(sourcePath, target, rootDirectory);
      } catch {
        violations.push({ sourcePath, target, message: 'link target is not valid URI text' });
        continue;
      }
      if (absoluteTarget === null) continue;
      try {
        await readdir(absoluteTarget);
      } catch (directoryError) {
        if (directoryError?.code === 'ENOTDIR') continue;
        if (directoryError?.code !== 'ENOENT') throw directoryError;
        try {
          await readFile(absoluteTarget);
        } catch (fileError) {
          if (fileError?.code === 'ENOENT') {
            violations.push({ sourcePath, target, message: 'target does not exist' });
          } else {
            throw fileError;
          }
        }
      }
    }
  }
  return violations;
}

function formatViolation(violation) {
  return `${violation.sourcePath} -> ${violation.target}: ${violation.message}`;
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  const violations = await findDocumentationLinkViolations({ rootDirectory: process.cwd() });
  if (violations.length > 0) {
    console.error(violations.map(formatViolation).join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Documentation links passed.');
  }
}
