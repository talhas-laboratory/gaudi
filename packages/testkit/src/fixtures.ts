import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export async function loadFixture<T = string>(fixturePath: string | URL): Promise<T> {
  const filePath = fixturePath instanceof URL ? fileURLToPath(fixturePath) : fixturePath;
  const contents = await readFile(filePath, 'utf8');
  return path.extname(filePath).toLowerCase() === '.json'
    ? (JSON.parse(contents) as T)
    : (contents as T);
}
