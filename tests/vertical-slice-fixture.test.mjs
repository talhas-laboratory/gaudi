import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FIXTURE_ROOT,
  readFixtureManifest,
  verifyVerticalSliceFixture,
} from '../scripts/vertical-slice-fixture.mjs';

async function readFixtureJson(relativePath) {
  return JSON.parse(await readFile(path.join(FIXTURE_ROOT, relativePath), 'utf8'));
}

describe('notification-preferences vertical-slice fixture', () => {
  it('matches every hash and revision aggregate in its manifest', async () => {
    const result = await verifyVerticalSliceFixture();
    const manifest = await readFixtureManifest();

    expect(result.fileCount).toBe(manifest.files.length);
    expect(result.fixtureId).toBe('VERTICAL-SLICE-NOTIFICATION-PREFERENCES');
  });

  it('preserves the raw request and the deliberate taxonomy ambiguity', async () => {
    const request = await readFile(path.join(FIXTURE_ROOT, 'sources/raw-request.txt'), 'utf8');
    const ambiguity = await readFixtureJson('expected/ambiguity.json');
    const taxonomy = ambiguity.items.find((item) => item.id === 'OQ-NOTIF-CATEGORY-TAXONOMY');

    expect(request).toBe('Add more control over notification preferences.\n');
    expect(taxonomy).toMatchObject({ status: 'open', determination: 'underdetermined' });
  });

  it('declares the fixture repository elements needed for impact grounding', async () => {
    const impact = await readFixtureJson('expected/impact.json');
    const paths = impact.affectedElements.map((element) => element.path);

    expect(paths).toEqual(
      expect.arrayContaining([
        'repository/src/model/notification-preference.ts',
        'repository/src/api/workspace-settings.ts',
        'repository/src/delivery/notification-policy.ts',
        'repository/src/ui/notification-settings.ts',
        'repository/src/tests/security-alerts.test.ts',
      ]),
    );
  });
});
