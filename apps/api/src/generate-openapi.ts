import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { createOpenApiDocument } from './index.js';

const appDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryDirectory = path.resolve(appDirectory, '../../..');
const outputPath = path.join(repositoryDirectory, 'docs/api/openapi.json');
const execFileAsync = promisify(execFile);

await mkdir(path.dirname(outputPath), { recursive: true });
const document = await createOpenApiDocument();
await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
const biomeExecutable = path.join(
  repositoryDirectory,
  'node_modules/.bin',
  process.platform === 'win32' ? 'biome.cmd' : 'biome',
);
await execFileAsync(biomeExecutable, ['format', '--write', outputPath], {
  cwd: repositoryDirectory,
});
console.log(`Generated ${path.relative(repositoryDirectory, outputPath)}.`);
