import type { Kysely } from 'kysely';
import type { EventEnvelope, GaudiId } from '@gaudi/contracts';
import type {
  ApprovalRecord,
  AuditCausationLookup,
  AuditCausationRecord,
  AuditRepository,
  AuditScope,
  CommandReceipt,
  PolicySnapshot,
} from '@gaudi/kernel';

import { mapApproval } from './approval-repository.js';
import { mapCommandReceiptRow, SqliteCommandReceiptStore } from './command-receipts.js';
import type { CommandReceiptTable, DomainEventTable, SqliteDatabase } from './database.js';
import { mapEvent, SqliteEventOutboxRepository } from './event-outbox-repository.js';
import { SqlitePolicyRepository } from './policy-repository.js';

function isInScope(
  row: { readonly tenant_id: string; readonly workspace_id: string },
  scope: AuditScope,
): boolean {
  return row.tenant_id === scope.tenantId && row.workspace_id === scope.workspaceId;
}

export class SqliteAuditRepository implements AuditRepository {
  readonly #db: Kysely<SqliteDatabase>;
  readonly #receipts: SqliteCommandReceiptStore;
  readonly #events: SqliteEventOutboxRepository;
  readonly #policies: SqlitePolicyRepository;

  constructor(db: Kysely<SqliteDatabase>) {
    this.#db = db;
    this.#receipts = new SqliteCommandReceiptStore(db);
    this.#events = new SqliteEventOutboxRepository(db);
    this.#policies = new SqlitePolicyRepository(db);
  }

  async listCommandReceipts(scope: AuditScope): Promise<readonly CommandReceipt[]> {
    return this.#receipts.list(scope);
  }

  async listEvents(scope: AuditScope): Promise<readonly EventEnvelope<unknown>[]> {
    return this.#events.listEvents(scope.tenantId, scope.workspaceId);
  }

  async listApprovals(
    scope: AuditScope,
    targetType: string,
    targetId: GaudiId,
  ): Promise<readonly ApprovalRecord[]> {
    const rows = await this.#db
      .selectFrom('approvals')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('target_type', '=', targetType)
      .where('target_id', '=', targetId)
      .orderBy('target_revision', 'asc')
      .orderBy('created_at', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapApproval);
  }

  async getPolicySnapshot(scope: AuditScope, snapshotId: GaudiId): Promise<PolicySnapshot | null> {
    const snapshot = await this.#policies.getSnapshot(scope.tenantId, snapshotId);
    return snapshot?.workspaceId === scope.workspaceId ? snapshot : null;
  }

  async resolveCausation(scope: AuditScope, id: GaudiId): Promise<AuditCausationLookup> {
    const [receiptRow, eventRow] = await Promise.all([
      this.#db.selectFrom('command_receipts').selectAll().where('id', '=', id).executeTakeFirst(),
      this.#db.selectFrom('domain_events').selectAll().where('id', '=', id).executeTakeFirst(),
    ]);
    const candidates: Array<
      | { readonly kind: 'command_receipt'; readonly row: CommandReceiptTable }
      | { readonly kind: 'event'; readonly row: DomainEventTable }
    > = [];
    if (receiptRow) candidates.push({ kind: 'command_receipt', row: receiptRow });
    if (eventRow) candidates.push({ kind: 'event', row: eventRow });
    const scoped = candidates.find((candidate) => isInScope(candidate.row, scope));
    if (scoped) {
      const record: AuditCausationRecord =
        scoped.kind === 'command_receipt'
          ? { kind: scoped.kind, receipt: mapCommandReceiptRow(scoped.row) }
          : { kind: scoped.kind, event: mapEvent(scoped.row) };
      return { status: 'found', record };
    }
    return candidates.length > 0 ? { status: 'out_of_scope' } : { status: 'missing' };
  }
}
