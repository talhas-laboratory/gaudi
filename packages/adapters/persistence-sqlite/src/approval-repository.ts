import {
  checkSchema,
  UtcTimestampSchema,
  type ActorId,
  type GaudiId,
  type TenantId,
  type UtcTimestamp,
  type WorkspaceId,
} from '@gaudi/contracts';
import {
  TenantScopeViolation,
  type ApprovalId,
  type ApprovalDecision,
  type ApprovalRecord,
  type ApprovalRepository,
  type ApprovalTarget,
  type CreateApprovalInput,
} from '@gaudi/kernel';
import type { Kysely } from 'kysely';

import type { ApprovalTable, SqliteDatabase } from './database.js';

const APPROVAL_DECISIONS: readonly ApprovalDecision[] = [
  'pending',
  'approved',
  'rejected',
  'expired',
  'revoked',
];

function approvalDecision(value: string): ApprovalDecision {
  if (!APPROVAL_DECISIONS.includes(value as ApprovalDecision)) {
    throw new Error(`Unknown approval decision in database: ${value}`);
  }
  return value as ApprovalDecision;
}

export function mapApproval(row: ApprovalTable): ApprovalRecord {
  return {
    id: row.id as ApprovalId,
    tenantId: row.tenant_id as TenantId,
    workspaceId: row.workspace_id as WorkspaceId,
    targetType: row.target_type,
    targetId: row.target_id as GaudiId,
    targetRevision: row.target_revision,
    approverActorId: row.approver_actor_id as ActorId,
    decision: approvalDecision(row.decision),
    expiresAt: row.expires_at as UtcTimestamp | null,
    revokedAt: row.revoked_at as UtcTimestamp | null,
    evidenceArtifactId: row.evidence_artifact_id as GaudiId | null,
    createdAt: row.created_at as UtcTimestamp,
    updatedAt: row.updated_at as UtcTimestamp,
  };
}

function validateInput(input: CreateApprovalInput): void {
  if (input.targetType.trim().length === 0 || input.targetId.trim().length === 0) {
    throw new Error('Approval target type and ID must not be empty');
  }
  if (!Number.isSafeInteger(input.targetRevision) || input.targetRevision < 1) {
    throw new Error('Approval target revision must be a positive safe integer');
  }
  for (const timestamp of [input.createdAt, input.expiresAt]) {
    if (timestamp !== null && !checkSchema(UtcTimestampSchema, timestamp)) {
      throw new Error(`Invalid approval timestamp: ${timestamp}`);
    }
  }
}

function validateTimestamp(timestamp: UtcTimestamp): void {
  if (!checkSchema(UtcTimestampSchema, timestamp)) {
    throw new Error(`Invalid approval timestamp: ${timestamp}`);
  }
}

export class SqliteApprovalRepository implements ApprovalRepository {
  readonly #db: Kysely<SqliteDatabase>;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
  }

  async createPending(tenantId: TenantId, input: CreateApprovalInput): Promise<ApprovalRecord> {
    validateInput(input);
    await this.#requireScope(tenantId, input.workspaceId, input.approverActorId);
    try {
      const row = await this.#db
        .insertInto('approvals')
        .values({
          id: input.id,
          tenant_id: tenantId,
          workspace_id: input.workspaceId,
          target_type: input.targetType,
          target_id: input.targetId,
          target_revision: input.targetRevision,
          approver_actor_id: input.approverActorId,
          decision: 'pending',
          expires_at: input.expiresAt,
          revoked_at: null,
          evidence_artifact_id: input.evidenceArtifactId,
          created_at: input.createdAt,
          updated_at: input.createdAt,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return mapApproval(row);
    } catch (error) {
      if (error instanceof Error && error.message.includes('FOREIGN KEY constraint failed')) {
        throw new TenantScopeViolation('Approval violated tenant ownership', { cause: error });
      }
      throw error;
    }
  }

  async get(tenantId: TenantId, approvalId: ApprovalId): Promise<ApprovalRecord | null> {
    const row = await this.#db
      .selectFrom('approvals')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('id', '=', approvalId)
      .executeTakeFirst();
    return row ? mapApproval(row) : null;
  }

  async expire(
    tenantId: TenantId,
    approvalId: ApprovalId,
    at: UtcTimestamp,
    updatedAt: UtcTimestamp,
  ): Promise<ApprovalRecord | null> {
    validateTimestamp(at);
    validateTimestamp(updatedAt);
    const row = await this.#db
      .updateTable('approvals')
      .set({ decision: 'expired', updated_at: updatedAt })
      .where('tenant_id', '=', tenantId)
      .where('id', '=', approvalId)
      .where('decision', 'in', ['pending', 'approved'])
      .where('revoked_at', 'is', null)
      .where('expires_at', 'is not', null)
      .where('expires_at', '<=', at)
      .returningAll()
      .executeTakeFirst();
    return row ? mapApproval(row) : null;
  }

  async transitionPending(
    tenantId: TenantId,
    approvalId: ApprovalId,
    decision: Extract<ApprovalDecision, 'approved' | 'rejected'>,
    actorId: ActorId,
    evidenceArtifactId: GaudiId | null,
    updatedAt: UtcTimestamp,
  ): Promise<ApprovalRecord | null> {
    validateTimestamp(updatedAt);
    const row = await this.#db
      .updateTable('approvals')
      .set({
        decision,
        evidence_artifact_id: evidenceArtifactId,
        updated_at: updatedAt,
      })
      .where('tenant_id', '=', tenantId)
      .where('id', '=', approvalId)
      .where('approver_actor_id', '=', actorId)
      .where('decision', '=', 'pending')
      .where('revoked_at', 'is', null)
      .returningAll()
      .executeTakeFirst();
    return row ? mapApproval(row) : null;
  }

  async revoke(
    tenantId: TenantId,
    approvalId: ApprovalId,
    revokedAt: UtcTimestamp,
    updatedAt: UtcTimestamp,
  ): Promise<ApprovalRecord | null> {
    validateTimestamp(revokedAt);
    validateTimestamp(updatedAt);
    const row = await this.#db
      .updateTable('approvals')
      .set({ decision: 'revoked', revoked_at: revokedAt, updated_at: updatedAt })
      .where('tenant_id', '=', tenantId)
      .where('id', '=', approvalId)
      .where('decision', 'in', ['pending', 'approved'])
      .where('revoked_at', 'is', null)
      .returningAll()
      .executeTakeFirst();
    return row ? mapApproval(row) : null;
  }

  async findApplicable(target: ApprovalTarget, at: UtcTimestamp): Promise<ApprovalRecord | null> {
    validateTimestamp(at);
    const row = await this.#db
      .selectFrom('approvals')
      .selectAll()
      .where('tenant_id', '=', target.tenantId)
      .where('workspace_id', '=', target.workspaceId)
      .where('target_type', '=', target.targetType)
      .where('target_id', '=', target.targetId)
      .where('target_revision', '=', target.targetRevision)
      .where('decision', '=', 'approved')
      .where('revoked_at', 'is', null)
      .where((expression) =>
        expression.or([expression('expires_at', 'is', null), expression('expires_at', '>', at)]),
      )
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .executeTakeFirst();
    return row ? mapApproval(row) : null;
  }

  async #requireScope(
    tenantId: TenantId,
    workspaceId: WorkspaceId,
    approverActorId: ActorId,
  ): Promise<void> {
    const [workspace, actor] = await Promise.all([
      this.#db
        .selectFrom('workspaces')
        .select('id')
        .where('tenant_id', '=', tenantId)
        .where('id', '=', workspaceId)
        .executeTakeFirst(),
      this.#db
        .selectFrom('actors')
        .select('id')
        .where('tenant_id', '=', tenantId)
        .where('id', '=', approverActorId)
        .executeTakeFirst(),
    ]);
    if (!workspace || !actor) {
      throw new TenantScopeViolation('Approval references a record outside tenant scope');
    }
  }
}
