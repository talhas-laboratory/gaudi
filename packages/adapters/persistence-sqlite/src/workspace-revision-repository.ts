import { checkSchema, UtcTimestampSchema } from '@gaudi/contracts';
import {
  assertExpectedRevision,
  assertValidRevision,
  nextRevision,
  RevisionValidationError,
  RevisionedAggregateNotFoundError,
  type RenameWorkspaceInput,
  type WorkspaceRecord,
  type WorkspaceRevisionRepository,
  type WorkspaceScope,
  type WorkspaceStatus,
} from '@gaudi/kernel';
import { sql, type Kysely } from 'kysely';

import type { SqliteDatabase, WorkspaceTable } from './database.js';

const WORKSPACE_STATUSES: readonly WorkspaceStatus[] = [
  'provisioning',
  'active',
  'suspended',
  'archived',
];

function mapWorkspace(row: WorkspaceTable): WorkspaceRecord {
  if (!WORKSPACE_STATUSES.includes(row.status as WorkspaceStatus)) {
    throw new Error(`Unknown workspace status in database: ${row.status}`);
  }
  return {
    id: row.id as WorkspaceRecord['id'],
    tenantId: row.tenant_id as WorkspaceRecord['tenantId'],
    name: row.name,
    status: row.status as WorkspaceStatus,
    revision: row.revision,
    createdAt: row.created_at as WorkspaceRecord['createdAt'],
    updatedAt: row.updated_at as WorkspaceRecord['updatedAt'],
  };
}

function validateMutation(mutation: RenameWorkspaceInput): void {
  if (mutation.name.trim().length === 0) {
    throw new RevisionValidationError('Workspace name must not be empty');
  }
  if (!checkSchema(UtcTimestampSchema, mutation.updatedAt)) {
    throw new RevisionValidationError(`Invalid workspace update timestamp: ${mutation.updatedAt}`);
  }
}

export class SqliteWorkspaceRevisionRepository implements WorkspaceRevisionRepository {
  readonly #db: Kysely<SqliteDatabase>;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
  }

  async get(scope: WorkspaceScope): Promise<WorkspaceRecord | null> {
    const row = await this.#db
      .selectFrom('workspaces')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('id', '=', scope.workspaceId)
      .executeTakeFirst();
    return row ? mapWorkspace(row) : null;
  }

  async update(
    scope: WorkspaceScope,
    expectedRevision: number,
    mutation: RenameWorkspaceInput,
  ): Promise<WorkspaceRecord> {
    validateMutation(mutation);
    assertValidRevision(expectedRevision);
    nextRevision(expectedRevision);

    const updated = await this.#db
      .updateTable('workspaces')
      .set({
        name: mutation.name,
        updated_at: mutation.updatedAt,
        revision: sql<number>`revision + 1`,
      })
      .where('tenant_id', '=', scope.tenantId)
      .where('id', '=', scope.workspaceId)
      .where('revision', '=', expectedRevision)
      .returningAll()
      .executeTakeFirst();
    if (updated) return mapWorkspace(updated);

    const current = await this.get(scope);
    if (!current) {
      throw new RevisionedAggregateNotFoundError('Workspace', scope.workspaceId);
    }
    assertExpectedRevision(current.revision, expectedRevision);
    throw new Error('Workspace compare-and-increment did not update a matching row');
  }
}
