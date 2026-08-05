import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  CANONICALIZATION_VERSION,
  CoreSchemas,
  GAUDI_SCHEMA_VERSION,
  SCHEMA_HASH_ALGORITHM,
  hashSchema,
  serializeSchema,
} from '../dist/index.js';

const packageDirectory = path.dirname(fileURLToPath(import.meta.url));
const schemaDirectory = path.resolve(packageDirectory, '../schemas');

await mkdir(schemaDirectory, { recursive: true });

const schemas = Object.entries(CoreSchemas)
  .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
  .map(([name, schema]) => {
    const filename = `${name}.schema.json`;
    const serialized = serializeSchema(schema);
    return {
      name,
      filename,
      schema,
      serialized,
      hash: hashSchema(schema),
    };
  });

for (const { filename, serialized } of schemas) {
  await writeFile(path.join(schemaDirectory, filename), `${serialized}\n`, 'utf8');
}

const fixture = {
  canonicalizationVersion: CANONICALIZATION_VERSION,
  schemaVersion: GAUDI_SCHEMA_VERSION,
  hashAlgorithm: SCHEMA_HASH_ALGORITHM,
  schemas: schemas.map(({ name, filename, schema, hash }) => ({
    name,
    filename,
    id: schema.$id,
    hash,
  })),
};

await writeFile(
  path.join(schemaDirectory, 'schema-hash-fixture.json'),
  `${JSON.stringify(fixture, null, 2)}\n`,
  'utf8',
);
