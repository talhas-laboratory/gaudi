import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findDocumentationLinkViolations } from '../scripts/check-documentation-links.mjs';

describe('documentation link checker', () => {
  it('accepts repository documentation links', async () => {
    await expect(findDocumentationLinkViolations()).resolves.toEqual([]);
  });

  it('reports missing local targets while ignoring external links', async () => {
    const rootDirectory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-doc-links-'));
    try {
      await mkdir(path.join(rootDirectory, 'docs'), { recursive: true });
      await writeFile(
        path.join(rootDirectory, 'README.md'),
        '[valid](docs/guide.md) [missing](docs/missing.md) [external](https://example.com)\n',
        'utf8',
      );
      await writeFile(path.join(rootDirectory, 'docs/guide.md'), '# Guide\n', 'utf8');

      await expect(findDocumentationLinkViolations({ rootDirectory })).resolves.toEqual([
        {
          sourcePath: 'README.md',
          target: 'docs/missing.md',
          message: 'target does not exist',
        },
      ]);
    } finally {
      await rm(rootDirectory, { recursive: true, force: true });
    }
  });
});
