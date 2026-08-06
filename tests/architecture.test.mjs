import { expect, test } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { findArchitectureViolations } from '../scripts/check-architecture.mjs';

const repositoryRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const fixtureRoot = path.join(repositoryRoot, 'tests/architecture/fixtures');

test('repository runtime imports satisfy the architecture boundaries', async () => {
  await expect(findArchitectureViolations({ rootDirectory: repositoryRoot })).resolves.toEqual([]);
});

test('architecture checker detects every deliberately invalid fixture edge', async () => {
  const violations = await findArchitectureViolations({ rootDirectory: fixtureRoot });
  const rules = violations.map(({ rule }) => rule);

  expect(rules).toContain('DOMAIN_IMPORTS_FORBIDDEN_LAYER');
  expect(rules).toContain('DEEP_PACKAGE_IMPORT');
  expect(rules).toContain('SQL_OUTSIDE_ADAPTER');
  expect(rules).toContain('RUNTIME_IMPORTS_SPECIFICATION');
  expect(violations).toHaveLength(5);
});
