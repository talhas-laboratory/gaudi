import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findTaskboardViolations } from '../scripts/check-taskboard.mjs';

describe('taskboard validator', () => {
  it('accepts the repository taskboard and all referenced context', async () => {
    await expect(findTaskboardViolations()).resolves.toEqual([]);
  });

  it('reports dependency cycles, unknown context IDs, and missing references', async () => {
    const rootDirectory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-taskboard-'));
    try {
      await mkdir(path.join(rootDirectory, 'implementation', 'milestones'), { recursive: true });
      await mkdir(path.join(rootDirectory, 'implementation', 'templates'), { recursive: true });
      await mkdir(path.join(rootDirectory, 'context'), { recursive: true });
      await writeFile(
        path.join(rootDirectory, 'context', 'README.md'),
        '---\nid: CTX-INDEX\n---\n',
        'utf8',
      );
      await writeFile(
        path.join(rootDirectory, 'implementation', 'milestones', 'M0.md'),
        '---\nid: IMP-M0\n---\n',
        'utf8',
      );
      await writeFile(
        path.join(rootDirectory, 'implementation', 'templates', 'task.md'),
        '# Task\n',
        'utf8',
      );
      await writeFile(
        path.join(rootDirectory, 'implementation', 'taskboard.yaml'),
        `schema_version: 1
project: gaudi
execution_rule: one_task_per_worker_change
status_values: [planned]
context_ids: [CTX-INDEX, CTX-MISSING]
task_packet_template: templates/task.md
handoff_packet_template: templates/missing.md
milestones:
  - { id: M0, title: Foundation, spec: milestones/M0.md, depends_on: [] }
tasks:
  - { id: TASK-M0-001, milestone: M0, title: First, depends_on: [TASK-M0-002], status: planned }
  - { id: TASK-M0-002, milestone: M0, title: Second, depends_on: [TASK-M0-001], status: planned }
`,
        'utf8',
      );

      const violations = await findTaskboardViolations({ rootDirectory });
      expect(violations.map(({ code }) => code)).toEqual(
        expect.arrayContaining(['DEPENDENCY_CYCLE', 'UNKNOWN_CONTEXT_ID', 'MISSING_REFERENCE']),
      );
    } finally {
      await rm(rootDirectory, { recursive: true, force: true });
    }
  });
});
