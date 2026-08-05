---
id: IMP-CROSS-CONTRACTS
title: Cross-Cutting Contracts
status: binding
type: implementation-contract
updated: 2026-08-05
---

# Cross-cutting contracts

## Universal metadata envelope

Every canonical record includes:

```ts
type RecordMeta = {
  id: string;
  tenantId: string;
  workspaceId: string;
  revision: number;
  createdAt: string;
  createdByActorId: string;
  correlationId: string;
  causationId: string | null;
};
```

Records that are globally tenant-scoped but not workspace-scoped use an explicit nullable `workspaceId`; they never infer scope from the request.

## Revision contract

- Aggregate creation starts at revision `1`.
- Every accepted mutation increments revision exactly once.
- Commands that mutate an existing aggregate provide `expectedRevision`.
- A mismatch returns `STALE_REVISION`; no partial effects occur.
- Semantic output revisions are append-only. Supersession creates a relation, not an update to old content.
- Read models may be rebuilt; canonical records may not be rewritten for convenience.

## Command envelope

```ts
type CommandEnvelope<T> = {
  commandId: string;
  commandType: string;
  idempotencyKey: string;
  tenantId: string;
  workspaceId: string;
  actorId: string;
  expectedRevision?: number;
  correlationId: string;
  causationId?: string;
  issuedAt: string;
  payload: T;
};
```

The command handler authenticates actor identity, validates tenant/workspace membership, evaluates authority, checks idempotency and revision, runs domain logic, writes records/events/outbox atomically, and returns a typed result.

## Event envelope

```ts
type EventEnvelope<T> = {
  eventId: string;
  eventType: string;
  schemaVersion: number;
  tenantId: string;
  workspaceId: string;
  aggregateType: string;
  aggregateId: string;
  aggregateRevision: number;
  occurredAt: string;
  actorId: string;
  correlationId: string;
  causationId: string | null;
  payload: T;
};
```

Consumers are idempotent by `eventId`. Events never contain secrets. Large artifacts are referenced by immutable artifact ID and content hash.

## Provenance contract

Every claim, context item, requirement, test case, finding, and verification conclusion links to one or more provenance nodes:

```ts
type ProvenanceRef = {
  sourceId: string;
  sourceRevisionId: string;
  locator: string | null;
  contentHash: string;
  relation: 'quotes' | 'supports' | 'contradicts' | 'interprets' |
    'constrains' | 'implements' | 'validates' | 'supersedes';
};
```

Generated content adds `derivationId`, station/actor identity, operator implementation/version, and determination level.

## Epistemic contract

Use exact enums from `CTX-VOCABULARY`:

```text
observed | reported | inferred | assumed | generated |
validated | disputed | superseded
```

Determination:

```text
determined | bounded | underdetermined | suggestive |
unsupported | contradicted
```

Confidence is supplemental; it never replaces status, evidence, or determination.

## Authority contract

Authority decisions receive:

- actor and active grants;
- action type;
- target record and revision;
- station role;
- risk/severity;
- requested transition;
- policy snapshot;
- approvals and expiry.

They return `ALLOW`, `DENY`, or `REQUIRE_APPROVAL` with rule IDs and reasons. Model text cannot alter the result.

## Error contract

All public failures use a stable envelope:

```ts
type ErrorEnvelope = {
  code: string;
  message: string;
  retryable: boolean;
  correlationId: string;
  details?: Record<string, unknown>;
};
```

Required codes include:

```text
VALIDATION_FAILED
UNAUTHENTICATED
UNAUTHORIZED
NOT_FOUND
TENANT_SCOPE_VIOLATION
STALE_REVISION
IDEMPOTENCY_CONFLICT
ILLEGAL_TRANSITION
MISSING_PREREQUISITE
POLICY_BLOCKED
APPROVAL_REQUIRED
CAPABILITY_UNAVAILABLE
SOURCE_STALE
CONTEXT_INSUFFICIENT
DERIVATION_UNSUPPORTED
EVALUATION_FAILED
RUN_INTERRUPTED
CONFLICTED
```

Domain errors must not expose stack traces or secret values across API boundaries.

## Artifact contract

Artifacts are immutable payloads stored separately from relational metadata:

- content hash and byte length;
- media type and schema identifier/version;
- tenant/workspace scope;
- creator and source run;
- encryption/storage locator;
- provenance and permission classification;
- retention policy.

Replacing an artifact creates a new artifact ID. References remain stable.

## Adapter capability contract

Every adapter reports:

```ts
type CapabilityManifest = {
  adapterType: string;
  adapterId: string;
  version: string;
  capabilities: Array<{
    name: string;
    version: string;
    constraints: Record<string, unknown>;
  }>;
};
```

Mission acceptance checks required capabilities against a snapshotted manifest. Runtime discovery cannot silently downgrade a required capability.

## Hash and canonicalization contract

Any signed, cached, deduplicated, or immutable packet uses deterministic JSON canonicalization before hashing. Arrays whose order is semantically irrelevant must be sorted during construction, not during verification. Hash algorithm and canonicalization version are stored with the hash.

## Transaction contract

Each command transaction contains:

1. idempotency record or lookup;
2. expected revision check;
3. domain writes;
4. domain event writes;
5. outbox writes;
6. command result persistence.

Failure rolls back all six. External side effects occur only after commit through outbox workers.
