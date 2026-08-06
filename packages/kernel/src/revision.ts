import type { TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';

import type { WorkspaceRecord } from './identity.js';

export interface RevisionedRecord {
  readonly revision: number;
}

export interface WorkspaceScope {
  readonly tenantId: TenantId;
  readonly workspaceId: WorkspaceId;
}

export interface RenameWorkspaceInput {
  readonly name: string;
  readonly updatedAt: UtcTimestamp;
}

export interface RevisionedAggregateRepository<TScope, TAggregate, TMutation> {
  get(scope: TScope): Promise<TAggregate | null>;
  update(scope: TScope, expectedRevision: number, mutation: TMutation): Promise<TAggregate>;
}

export type WorkspaceRevisionRepository = RevisionedAggregateRepository<
  WorkspaceScope,
  WorkspaceRecord,
  RenameWorkspaceInput
>;

export class RevisionValidationError extends Error {
  readonly code = 'VALIDATION_FAILED';

  constructor(message: string) {
    super(message);
    this.name = 'RevisionValidationError';
  }
}

export class RevisionOverflowError extends RevisionValidationError {
  constructor() {
    super('Revision cannot be incremented beyond the safe integer limit');
    this.name = 'RevisionOverflowError';
  }
}

export class StaleRevisionError extends Error {
  readonly code = 'STALE_REVISION';
  readonly expectedRevision: number;
  readonly actualRevision: number;

  constructor(expectedRevision: number, actualRevision: number) {
    super(`Expected revision ${expectedRevision}, but aggregate is at revision ${actualRevision}`);
    this.name = 'StaleRevisionError';
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}

export class RevisionedAggregateNotFoundError extends Error {
  readonly code = 'NOT_FOUND';
  readonly aggregateType: string;
  readonly aggregateId: string;

  constructor(aggregateType: string, aggregateId: string) {
    super(`${aggregateType} ${aggregateId} was not found in the requested scope`);
    this.name = 'RevisionedAggregateNotFoundError';
    this.aggregateType = aggregateType;
    this.aggregateId = aggregateId;
  }
}

export function assertValidRevision(revision: number): void {
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw new RevisionValidationError(`Revision must be a positive safe integer: ${revision}`);
  }
}

export function assertExpectedRevision(actualRevision: number, expectedRevision: number): void {
  assertValidRevision(actualRevision);
  assertValidRevision(expectedRevision);
  if (actualRevision !== expectedRevision) {
    throw new StaleRevisionError(expectedRevision, actualRevision);
  }
}

export function nextRevision(currentRevision: number): number {
  assertValidRevision(currentRevision);
  if (currentRevision === Number.MAX_SAFE_INTEGER) throw new RevisionOverflowError();
  return currentRevision + 1;
}

/**
 * Apply a revisioned mutation without modifying the previous record. The
 * returned record is frozen so accepted callers cannot accidentally rewrite
 * the value after it has been created.
 */
export function advanceRevision<TRecord extends RevisionedRecord>(
  current: TRecord,
  expectedRevision: number,
  replacement: Omit<TRecord, 'revision'>,
): TRecord {
  assertExpectedRevision(current.revision, expectedRevision);
  return Object.freeze({
    ...replacement,
    revision: nextRevision(current.revision),
  }) as TRecord;
}
