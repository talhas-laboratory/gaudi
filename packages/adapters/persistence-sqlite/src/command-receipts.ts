import type { Kysely, Transaction } from 'kysely';
import {
  IdempotencyConflictError,
  type CommandClock,
  type CommandReceipt,
  type CommandReceiptReader,
  type CommandScope,
  type CommandTransaction,
  type CommandTransactionManager,
  type CommandExecutionResult,
  type CommandTransactionScope,
} from '@gaudi/kernel';
import { serializeCanonicalJson, type UtcTimestamp } from '@gaudi/contracts';

import type { CommandReceiptTable, SqliteDatabase } from './database.js';
import { appendDomainEvent, enqueueOutboxMessage } from './event-outbox-repository.js';

type SqliteExecutor = Kysely<SqliteDatabase> | Transaction<SqliteDatabase>;

export function mapCommandReceiptRow(row: CommandReceiptTable): CommandReceipt {
  if (row.status !== 'committed') {
    throw new Error(`Unknown command receipt status in database: ${row.status}`);
  }
  return {
    id: row.id as CommandReceipt['id'],
    tenantId: row.tenant_id as CommandReceipt['tenantId'],
    workspaceId: row.workspace_id as CommandReceipt['workspaceId'],
    idempotencyKey: row.idempotency_key as CommandReceipt['idempotencyKey'],
    commandType: row.command_type,
    payloadHash: row.payload_hash,
    result: JSON.parse(row.result_json) as CommandExecutionResult<unknown>,
    status: 'committed',
    createdAt: row.created_at as CommandReceipt['createdAt'],
  };
}

export class SqliteCommandReceiptStore implements CommandReceiptReader {
  readonly #executor: SqliteExecutor;

  constructor(executor: SqliteExecutor) {
    this.#executor = executor;
  }

  async find(scope: CommandScope): Promise<CommandReceipt | null> {
    const row = await this.#executor
      .selectFrom('command_receipts')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .where('idempotency_key', '=', scope.idempotencyKey)
      .executeTakeFirst();
    return row ? mapCommandReceiptRow(row) : null;
  }

  async list(
    scope: Pick<CommandScope, 'tenantId' | 'workspaceId'>,
  ): Promise<readonly CommandReceipt[]> {
    const rows = await this.#executor
      .selectFrom('command_receipts')
      .selectAll()
      .where('tenant_id', '=', scope.tenantId)
      .where('workspace_id', '=', scope.workspaceId)
      .orderBy('created_at', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return rows.map(mapCommandReceiptRow);
  }

  async save(receipt: CommandReceipt): Promise<void> {
    try {
      await this.#executor
        .insertInto('command_receipts')
        .values({
          id: receipt.id,
          tenant_id: receipt.tenantId,
          workspace_id: receipt.workspaceId,
          idempotency_key: receipt.idempotencyKey,
          command_type: receipt.commandType,
          payload_hash: receipt.payloadHash,
          result_json: serializeCanonicalJson(receipt.result),
          status: receipt.status,
          created_at: receipt.createdAt,
        })
        .execute();
    } catch (error) {
      if (error instanceof Error && /UNIQUE constraint failed/.test(error.message)) {
        throw new IdempotencyConflictError('Command receipt already exists', {
          idempotencyKey: receipt.idempotencyKey,
        });
      }
      throw error;
    }
  }
}

export interface SqliteCommandTransactionManagerOptions {
  readonly clock?: CommandClock;
}

export class SqliteCommandTransactionManager implements CommandTransactionManager {
  readonly #db: Kysely<SqliteDatabase>;
  readonly #clock: CommandClock;

  constructor(db: Kysely<SqliteDatabase>, options: SqliteCommandTransactionManagerOptions = {}) {
    this.#db = db;
    this.#clock = options.clock ?? { now: () => new Date().toISOString() as UtcTimestamp };
  }

  async run<TResult>(
    work: (transaction: CommandTransaction) => Promise<TResult>,
    scope?: CommandTransactionScope,
  ): Promise<TResult> {
    return this.#db.transaction().execute(async (transaction) => {
      const receipts = new SqliteCommandReceiptStore(transaction);
      const commandTransaction: CommandTransaction = {
        recordReceipt: (receipt) => receipts.save(receipt),
        appendEvent: (event) => appendDomainEvent(transaction, event, scope),
        enqueueOutbox: (message) =>
          enqueueOutboxMessage(transaction, message, this.#clock.now(), scope),
      };
      return work(commandTransaction);
    });
  }
}
