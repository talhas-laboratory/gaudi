import {
  checkSchema,
  GaudiIdSchema,
  TenantIdSchema,
  WorkspaceIdSchema,
  type EventEnvelope,
  type GaudiId,
  type TenantId,
  type UtcTimestamp,
  type WorkspaceId,
} from '@gaudi/contracts';

import { CommandBusError, type CommandReceipt, type CommandScope } from './command-bus.js';
import type { ApprovalRecord } from './approval.js';
import type { PolicySnapshot } from './policy.js';

export interface AuditScope {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
}

export interface AuditAggregateRef {
  readonly aggregateType: string;
  readonly aggregateId: GaudiId;
}

export interface AuditRevisionRecord {
  readonly revision: number;
  readonly commandIds: readonly string[];
  readonly eventIds: readonly string[];
}

export type AuditCausationRecord =
  | { readonly kind: 'command_receipt'; readonly receipt: CommandReceipt }
  | { readonly kind: 'event'; readonly event: EventEnvelope<unknown> };

export type AuditCausationLookup =
  | { readonly status: 'found'; readonly record: AuditCausationRecord }
  | { readonly status: 'missing' }
  | { readonly status: 'out_of_scope' };

export interface AuditCausationNode {
  readonly id: string;
  readonly kind: AuditCausationRecord['kind'];
  readonly recordType: string;
  readonly aggregateType: string | null;
  readonly aggregateId: GaudiId | null;
  readonly aggregateRevision: number | null;
  readonly occurredAt: UtcTimestamp;
  readonly correlationId: string;
  readonly causationId: GaudiId | null;
}

export interface AuditCausationChain {
  /** The target receipt/event that caused this chain to be reconstructed. */
  readonly seedId: string;
  /** Ordered from the oldest resolvable parent to the seed record. */
  readonly nodes: readonly AuditCausationNode[];
  readonly complete: boolean;
}

export type AuditFindingCode =
  | 'POLICY_SNAPSHOT_NOT_RECORDED'
  | 'POLICY_SNAPSHOT_NOT_BOUND'
  | 'POLICY_SNAPSHOT_NOT_FOUND'
  | 'REVISION_GAP'
  | 'REVISION_WITHOUT_EVENT'
  | 'EVENT_WITHOUT_COMMAND_RECEIPT'
  | 'CAUSATION_MISSING'
  | 'CAUSATION_OUT_OF_SCOPE'
  | 'CAUSATION_CYCLE';

export interface AuditFinding {
  readonly code: AuditFindingCode;
  readonly subjectId: string | null;
  readonly relatedId: string | null;
  readonly revision: number | null;
  readonly message: string;
}

export interface AuditReconstruction {
  readonly scope: AuditScope;
  readonly aggregate: AuditAggregateRef;
  readonly commandReceipts: readonly CommandReceipt[];
  readonly revisions: readonly AuditRevisionRecord[];
  readonly events: readonly EventEnvelope<unknown>[];
  readonly policySnapshots: readonly PolicySnapshot[];
  readonly approvals: readonly ApprovalRecord[];
  readonly causationChain: readonly AuditCausationChain[];
  readonly findings: readonly AuditFinding[];
}

/**
 * Read-only provider-neutral source for reconstructing committed history.
 * Implementations must scope every list/read to the supplied tenant and
 * workspace and must never mutate records while answering these queries.
 */
export interface AuditRepository {
  listCommandReceipts(scope: AuditScope): Promise<readonly CommandReceipt[]>;
  listEvents(scope: AuditScope): Promise<readonly EventEnvelope<unknown>[]>;
  listApprovals(
    scope: AuditScope,
    targetType: string,
    targetId: GaudiId,
  ): Promise<readonly ApprovalRecord[]>;
  getPolicySnapshot(scope: AuditScope, snapshotId: GaudiId): Promise<PolicySnapshot | null>;
  resolveCausation(scope: AuditScope, id: GaudiId): Promise<AuditCausationLookup>;
}

export class AuditValidationError extends CommandBusError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION_FAILED', message, details ? { details } : undefined);
    this.name = 'AuditValidationError';
  }
}

export class AuditNotFoundError extends CommandBusError {
  constructor(aggregate: AuditAggregateRef) {
    super(
      'NOT_FOUND',
      `No committed audit history exists for ${aggregate.aggregateType}:${aggregate.aggregateId}`,
      {
        details: { aggregateType: aggregate.aggregateType, aggregateId: aggregate.aggregateId },
      },
    );
    this.name = 'AuditNotFoundError';
  }
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareTimestampAndId(
  left: { readonly timestamp: string; readonly id: string },
  right: { readonly timestamp: string; readonly id: string },
): number {
  return compareText(left.timestamp, right.timestamp) || compareText(left.id, right.id);
}

function recordId(record: AuditCausationRecord): string {
  return record.kind === 'command_receipt'
    ? (record.receipt.id as unknown as string)
    : (record.event.eventId as unknown as string);
}

function recordTimestamp(record: AuditCausationRecord): UtcTimestamp {
  return record.kind === 'command_receipt' ? record.receipt.createdAt : record.event.occurredAt;
}

function recordCausationId(record: AuditCausationRecord): GaudiId | null {
  return record.kind === 'command_receipt'
    ? (record.receipt.result.causationId as GaudiId | null)
    : (record.event.causationId as GaudiId | null);
}

function recordNode(record: AuditCausationRecord): AuditCausationNode {
  if (record.kind === 'command_receipt') {
    const target = record.receipt.result.target;
    return {
      id: recordId(record),
      kind: record.kind,
      recordType: record.receipt.commandType,
      aggregateType: target?.aggregateType ?? null,
      aggregateId: target?.aggregateId ?? null,
      aggregateRevision: target?.revision ?? null,
      occurredAt: record.receipt.createdAt,
      correlationId: record.receipt.result.correlationId,
      causationId: record.receipt.result.causationId,
    };
  }
  return {
    id: recordId(record),
    kind: record.kind,
    recordType: record.event.eventType,
    aggregateType: record.event.aggregateType,
    aggregateId: record.event.aggregateId,
    aggregateRevision: record.event.aggregateRevision,
    occurredAt: record.event.occurredAt,
    correlationId: record.event.correlationId,
    causationId: record.event.causationId,
  };
}

function targetMatches(receipt: CommandReceipt, aggregate: AuditAggregateRef): boolean {
  const target = receipt.result.target;
  return (
    target !== null &&
    target.aggregateType === aggregate.aggregateType &&
    target.aggregateId === aggregate.aggregateId
  );
}

function validateAggregate(scope: AuditScope, aggregate: AuditAggregateRef): void {
  if (!checkSchema(TenantIdSchema, scope.tenantId)) {
    throw new AuditValidationError('Audit tenant ID is invalid');
  }
  if (!checkSchema(WorkspaceIdSchema, scope.workspaceId)) {
    throw new AuditValidationError('Audit workspace ID is invalid');
  }
  if (!/^[A-Za-z][A-Za-z0-9._:-]{0,127}$/.test(aggregate.aggregateType)) {
    throw new AuditValidationError('Audit aggregate type is invalid');
  }
  if (!checkSchema(GaudiIdSchema, aggregate.aggregateId)) {
    throw new AuditValidationError('Audit aggregate ID is invalid');
  }
}

function sortReceipts(receipts: readonly CommandReceipt[]): CommandReceipt[] {
  return [...receipts].sort((left, right) =>
    compareTimestampAndId(
      { timestamp: left.createdAt, id: left.id },
      { timestamp: right.createdAt, id: right.id },
    ),
  );
}

function sortEvents(events: readonly EventEnvelope<unknown>[]): EventEnvelope<unknown>[] {
  return [...events].sort(
    (left, right) =>
      left.aggregateRevision - right.aggregateRevision ||
      compareTimestampAndId(
        { timestamp: left.occurredAt, id: left.eventId as unknown as string },
        { timestamp: right.occurredAt, id: right.eventId as unknown as string },
      ),
  );
}

function sortApprovals(approvals: readonly ApprovalRecord[]): ApprovalRecord[] {
  return [...approvals].sort(
    (left, right) =>
      left.targetRevision - right.targetRevision ||
      compareTimestampAndId(
        { timestamp: left.createdAt, id: left.id },
        { timestamp: right.createdAt, id: right.id },
      ),
  );
}

function sortFindings(findings: readonly AuditFinding[]): AuditFinding[] {
  return [...findings].sort(
    (left, right) =>
      compareText(left.code, right.code) ||
      compareText(left.subjectId ?? '', right.subjectId ?? '') ||
      compareText(left.relatedId ?? '', right.relatedId ?? '') ||
      (left.revision ?? 0) - (right.revision ?? 0) ||
      compareText(left.message, right.message),
  );
}

function buildRevisionRecords(
  receipts: readonly CommandReceipt[],
  events: readonly EventEnvelope<unknown>[],
): AuditRevisionRecord[] {
  const revisions = new Map<number, { commandIds: string[]; eventIds: string[] }>();
  const ensure = (revision: number) => {
    const existing = revisions.get(revision);
    if (existing) return existing;
    const created = { commandIds: [], eventIds: [] };
    revisions.set(revision, created);
    return created;
  };
  for (const receipt of receipts) {
    const revision = receipt.result.target?.revision;
    if (revision !== undefined) ensure(revision).commandIds.push(receipt.id);
  }
  for (const event of events) ensure(event.aggregateRevision).eventIds.push(event.eventId);
  return [...revisions.entries()]
    .sort(([left], [right]) => left - right)
    .map(([revision, value]) => ({
      revision,
      commandIds: [...value.commandIds].sort(compareText),
      eventIds: [...value.eventIds].sort(compareText),
    }));
}

function addFinding(findings: AuditFinding[], seen: Set<string>, finding: AuditFinding): void {
  const key = JSON.stringify(finding);
  if (seen.has(key)) return;
  seen.add(key);
  findings.push(finding);
}

export class AuditReconstructor {
  readonly #repository: AuditRepository;

  constructor(repository: AuditRepository) {
    this.#repository = repository;
  }

  async reconstruct(scope: AuditScope, aggregate: AuditAggregateRef): Promise<AuditReconstruction> {
    validateAggregate(scope, aggregate);
    const [allReceipts, allEvents, approvals] = await Promise.all([
      this.#repository.listCommandReceipts(scope),
      this.#repository.listEvents(scope),
      this.#repository.listApprovals(scope, aggregate.aggregateType, aggregate.aggregateId),
    ]);
    const commandReceipts = sortReceipts(
      allReceipts.filter((receipt) => targetMatches(receipt, aggregate)),
    );
    const events = sortEvents(
      allEvents.filter(
        (event) =>
          event.aggregateType === aggregate.aggregateType &&
          event.aggregateId === aggregate.aggregateId,
      ),
    );
    const sortedApprovals = sortApprovals(approvals);

    if (commandReceipts.length === 0 && events.length === 0 && sortedApprovals.length === 0) {
      throw new AuditNotFoundError(aggregate);
    }

    const findings: AuditFinding[] = [];
    const findingKeys = new Set<string>();
    const revisions = buildRevisionRecords(commandReceipts, events);
    const maxRevision = revisions.at(-1)?.revision ?? 0;
    const revisionMap = new Map(revisions.map((revision) => [revision.revision, revision]));
    for (let revision = 1; revision <= maxRevision; revision += 1) {
      if (!revisionMap.has(revision)) {
        addFinding(findings, findingKeys, {
          code: 'REVISION_GAP',
          subjectId: aggregate.aggregateId,
          relatedId: null,
          revision,
          message: `Revision ${revision} is absent from committed receipts and events`,
        });
      }
    }
    for (const revision of revisions) {
      if (revision.commandIds.length > 0 && revision.eventIds.length === 0) {
        addFinding(findings, findingKeys, {
          code: 'REVISION_WITHOUT_EVENT',
          subjectId: revision.commandIds[0] ?? null,
          relatedId: aggregate.aggregateId,
          revision: revision.revision,
          message: `Revision ${revision.revision} has a command receipt but no target event`,
        });
      }
      if (revision.eventIds.length > 0 && revision.commandIds.length === 0) {
        addFinding(findings, findingKeys, {
          code: 'EVENT_WITHOUT_COMMAND_RECEIPT',
          subjectId: revision.eventIds[0] ?? null,
          relatedId: aggregate.aggregateId,
          revision: revision.revision,
          message: `Revision ${revision.revision} has an event but no target command receipt`,
        });
      }
    }

    const policySnapshots = new Map<string, PolicySnapshot>();
    for (const receipt of commandReceipts) {
      const snapshotId = receipt.result.policySnapshotId;
      if (snapshotId === undefined) {
        addFinding(findings, findingKeys, {
          code: 'POLICY_SNAPSHOT_NOT_RECORDED',
          subjectId: receipt.id,
          relatedId: null,
          revision: receipt.result.target?.revision ?? null,
          message: 'This receipt predates persisted policy-snapshot linkage',
        });
        continue;
      }
      if (snapshotId === null) {
        addFinding(findings, findingKeys, {
          code: 'POLICY_SNAPSHOT_NOT_BOUND',
          subjectId: receipt.id,
          relatedId: null,
          revision: receipt.result.target?.revision ?? null,
          message: 'Authorization committed without a policy snapshot reference',
        });
        continue;
      }
      if (policySnapshots.has(snapshotId)) continue;
      const snapshot = await this.#repository.getPolicySnapshot(scope, snapshotId);
      if (!snapshot) {
        addFinding(findings, findingKeys, {
          code: 'POLICY_SNAPSHOT_NOT_FOUND',
          subjectId: receipt.id,
          relatedId: snapshotId,
          revision: receipt.result.target?.revision ?? null,
          message: `Referenced policy snapshot was not found in the requested workspace: ${snapshotId}`,
        });
        continue;
      }
      policySnapshots.set(snapshot.id, snapshot);
    }

    const seeds: AuditCausationRecord[] = [
      ...commandReceipts.map((receipt) => ({ kind: 'command_receipt' as const, receipt })),
      ...events.map((event) => ({ kind: 'event' as const, event })),
    ].sort((left, right) =>
      compareTimestampAndId(
        { timestamp: recordTimestamp(left), id: recordId(left) },
        { timestamp: recordTimestamp(right), id: recordId(right) },
      ),
    );
    const causationChain: AuditCausationChain[] = [];
    for (const seed of seeds) {
      const reverseNodes: AuditCausationNode[] = [recordNode(seed)];
      const visited = new Set<string>([recordId(seed)]);
      let current = seed;
      let complete = true;
      while (recordCausationId(current) !== null) {
        const causationId = recordCausationId(current) as GaudiId;
        const lookup = await this.#repository.resolveCausation(scope, causationId);
        if (lookup.status !== 'found') {
          complete = false;
          addFinding(findings, findingKeys, {
            code: lookup.status === 'out_of_scope' ? 'CAUSATION_OUT_OF_SCOPE' : 'CAUSATION_MISSING',
            subjectId: recordId(current),
            relatedId: causationId,
            revision: recordNode(current).aggregateRevision,
            message:
              lookup.status === 'out_of_scope'
                ? `Causation parent is outside the requested tenant/workspace: ${causationId}`
                : `Causation parent is not present in committed history: ${causationId}`,
          });
          break;
        }
        const parentId = recordId(lookup.record);
        if (visited.has(parentId)) {
          complete = false;
          addFinding(findings, findingKeys, {
            code: 'CAUSATION_CYCLE',
            subjectId: recordId(current),
            relatedId: parentId,
            revision: recordNode(current).aggregateRevision,
            message: `Causation cycle detected at ${parentId}`,
          });
          break;
        }
        visited.add(parentId);
        reverseNodes.push(recordNode(lookup.record));
        current = lookup.record;
      }
      causationChain.push({
        seedId: recordId(seed),
        nodes: reverseNodes.reverse(),
        complete,
      });
    }

    return {
      scope,
      aggregate,
      commandReceipts,
      revisions,
      events,
      policySnapshots: [...policySnapshots.values()].sort((left, right) =>
        compareTimestampAndId(
          { timestamp: left.assembledAt, id: left.id },
          { timestamp: right.assembledAt, id: right.id },
        ),
      ),
      approvals: sortedApprovals,
      causationChain,
      findings: sortFindings(findings),
    };
  }

  /** Convenience alias for callers that already model scope as a command scope. */
  async reconstructFromCommandScope(
    scope: CommandScope,
    aggregate: AuditAggregateRef,
  ): Promise<AuditReconstruction> {
    return this.reconstruct(scope, aggregate);
  }
}
